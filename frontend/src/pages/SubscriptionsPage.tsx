import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { cents, day } from "../lib/marketFormat";
import type { MySubscriptions } from "../lib/marketTypes";
import { useAccount } from "../lib/useAccount";
import { useAction } from "../lib/useAction";
import { ConfirmAction } from "../components/ConfirmAction";
import { ActionStatus, Card, PicksDisclosure, primaryButton, quietButton } from "../components/market/marketUi";
import { QueryError } from "../components/QueryError";
import { ScrollTable } from "../components/ScrollTable";
import { UserChip } from "../components/social/socialUi";
import { EmptyState, LoadingBlock } from "../components/stats/StatsUi";
import { PageHeading } from "../components/WorkspacePage";

const STATUS: Record<string, string> = { active: "Active", trialing: "Free trial", past_due: "Payment failed", unpaid: "Unpaid", canceled: "Ended", incomplete: "Payment not finished", incomplete_expired: "Payment not finished", paused: "Paused" };
type Subscription = MySubscriptions["subscriptions"][number];
const RUNNING = new Set(["active", "trialing", "past_due"]);

function statusLine(item: Subscription): string {
  if (item.status === "past_due") { return `Update your payment method${item.accessUntil ? ` by ${day(item.accessUntil)}` : ""} to keep access.`; }
  if (item.cancelling && item.accessUntil) { return `Cancelled. Access until ${day(item.accessUntil)}; you won’t be charged again.`; }
  if (RUNNING.has(item.status) && item.renewsAt) { return `Renews ${day(item.renewsAt)} for ${cents(item.priceCents)}.`; }
  return item.hasAccess && item.accessUntil ? `Access until ${day(item.accessUntil)}.` : "No access. Subscribe again from the creator’s profile.";
}

export function SubscriptionsPage({ onProfile, onGo }: { onProfile: (handle: string) => void; onGo: (page: string) => void }) {
  const queryClient = useQueryClient();
  const account = useAccount();
  const signedIn = account.data?.signedIn === true;
  const query = useQuery({ queryKey: ["subscriptions"], queryFn: api.subscriptions, enabled: signedIn });
  const [cancelling, setCancelling] = useState<Subscription | null>(null);
  const action = useAction();
  async function setCancellation(id: number, cancel: boolean) {
    queryClient.setQueryData(["subscriptions"], await api.setCancellation(id, cancel));
    void queryClient.invalidateQueries({ queryKey: ["profile"] });
  }
  const data = query.data;
  return <section>
    <PageHeading eyebrow="TOOLS" title="Subscriptions" subtitle="Creators you pay for, renewals and receipts." />
    {account.isPending || (signedIn && query.isPending) ? <LoadingBlock label="Loading subscriptions…" />
      : account.isError || query.isError ? <QueryError message="Couldn’t load your subscriptions." onRetry={() => { void account.refetch(); void query.refetch(); }} />
        : !signedIn || !data ? <Card title="Sign in to see your subscriptions" hint="Subscriptions belong to an account, so they work on every device."><button type="button" onClick={() => onGo("Account")} className={primaryButton}>Sign in or create an account</button></Card>
          : <div className="space-y-4">
            {!data.payments.enabled && <p className="rounded-xl border border-info-border bg-info-subtle px-4 py-3 text-xs text-info">{data.payments.reason}</p>}
            <Card title="Your creators">
              {data.subscriptions.length ? <ul className="divide-y divide-line">{data.subscriptions.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0"><UserChip name={item.name} handle={item.handle} avatarUrl={item.avatarUrl} onOpen={onProfile} /><p className="mt-2 text-xs text-secondary"><span className="font-semibold">{STATUS[item.status] ?? item.status}</span> · {statusLine(item)}</p></div>
                {RUNNING.has(item.status) && data.payments.enabled && (item.cancelling ? <button type="button" aria-disabled={action.busy} onClick={() => void action.run(async () => { await setCancellation(item.id, false); return "Your subscription will renew."; })} className={quietButton}>Keep subscription</button>
                  : <button type="button" onClick={() => setCancelling(item)} className={quietButton}>Cancel subscription</button>)}
              </li>)}</ul> : <EmptyState><div>You aren&apos;t subscribed to anyone. <button type="button" onClick={() => onGo("Discover Creators")} className="font-semibold text-accent underline">Discover creators</button></div></EmptyState>}
              <ActionStatus action={action} />
              {data.payments.enabled && data.subscriptions.length > 0 && <div className="mt-4 border-t border-line pt-4"><button type="button" aria-disabled={action.busy} onClick={() => void action.run(async () => { window.location.assign((await api.billingPortal()).url); })} className={quietButton}>Payment methods and invoices</button><p className="mt-2 text-xs text-muted">Opens Stripe. SharpStats never sees your card number.</p></div>}
            </Card>
            {data.promotional.length > 0 && <Card title="Free promotional access" hint="Ends by itself. You won’t be charged."><ul className="space-y-2">{data.promotional.map((item) => <li key={item.handle} className="text-xs"><button type="button" onClick={() => onProfile(item.handle)} className="font-semibold text-accent underline">{item.name}</button> until {day(item.expiresAt)}</li>)}</ul></Card>}
            <Card title="Payment history">{data.history.length ? <ScrollTable label="Payment history"><table className="w-full min-w-[420px] text-xs tabular-nums"><thead><tr className="text-left text-[10px] tracking-wider text-muted"><th className="py-2">DATE</th><th>CREATOR</th><th className="text-right">AMOUNT</th><th className="text-right">REFUNDED</th></tr></thead><tbody>{data.history.map((item) => <tr key={item.id} className="border-t border-line"><td className="py-2.5">{day(item.paidAt)}</td><td>{item.creator}</td><td className="text-right">{cents(item.amountCents, item.currency)}</td><td className="text-right">{item.refundedCents ? cents(item.refundedCents, item.currency) : "—"}</td></tr>)}</tbody></table></ScrollTable> : <p className="text-xs text-muted">No payments yet.</p>}</Card>
            <Card title="Refunds"><p className="text-xs leading-relaxed text-secondary">{data.refundPolicy}</p></Card>
            <PicksDisclosure paid />
          </div>}
    {cancelling && <ConfirmAction title={`Cancel your subscription to ${cancelling.name}?`} confirmLabel="Cancel subscription" cancelLabel="Keep it" onClose={() => setCancelling(null)} onConfirm={async () => { await setCancellation(cancelling.id, true); setCancelling(null); }}>
      <p>You won&apos;t be charged again{cancelling.renewsAt ? `, and you keep access until ${day(cancelling.renewsAt)}` : ""}.</p>
    </ConfirmAction>}
  </section>;
}
