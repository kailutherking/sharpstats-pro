import { useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Crown, DollarSign, Plus, Ticket, Users, X } from "lucide-react";
import { api } from "../lib/api";
import { cents, day, monthLabel, toCents } from "../lib/marketFormat";
import type { Studio } from "../lib/marketTypes";
import { useAccount } from "../lib/useAccount";
import { useAction } from "../lib/useAction";
import { ActionStatus, Card, labelClass, PicksDisclosure, primaryButton, quietButton } from "../components/market/marketUi";
import { PickList } from "../components/market/PickList";
import { PremiumComingSoon } from "../components/market/PremiumComingSoon";
import { PublishPickModal } from "../components/market/PublishPickModal";
import { TrendChart } from "../components/market/TrendChart";
import { VerifiedRecord } from "../components/market/VerifiedRecord";
import { QueryError } from "../components/QueryError";
import { ScrollTable } from "../components/ScrollTable";
import { ago, units } from "../components/social/socialUi";
import { EmptyState, inputClass, LoadingBlock, Segmented } from "../components/stats/StatsUi";
import { MetricTile, PageHeading } from "../components/WorkspacePage";

const TABS = [
  { value: "overview", label: "Overview" }, { value: "picks", label: "My picks" }, { value: "free", label: "Free picks" }, { value: "premium", label: "Premium picks" },
  { value: "subscribers", label: "Subscribers" }, { value: "earnings", label: "Earnings" }, { value: "performance", label: "Performance" }, { value: "settings", label: "Profile settings" },
] as const;
type Tab = typeof TABS[number]["value"];
const PAID_TABS = new Set<Tab>(["premium", "subscribers", "earnings", "settings"]);
const field = `${inputClass} mt-1.5 w-full`;

/** Applies a studio change and refreshes everything that shows it. */
function useStudioUpdate() {
  const queryClient = useQueryClient();
  return () => Promise.all([["studio"], ["profile"], ["creators"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

function Apply({ studio }: { studio: Studio }) {
  const update = useStudioUpdate();
  const [headline, setHeadline] = useState(studio.headline);
  const [application, setApplication] = useState("");
  const [disclosure, setDisclosure] = useState(studio.disclosure);
  const [accepted, setAccepted] = useState(false);
  const action = useAction();
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!accepted || !studio.eligible) { return; }
    void action.run(async () => { await api.applyAsCreator({ headline: headline.trim(), application: application.trim(), disclosure: disclosure.trim() }); await update(); });
  }
  return <Card title="Sell premium picks" hint={`Approved creators set a monthly price and keep ${100 - studio.terms.commissionPercent}% of it. SharpStats keeps ${studio.terms.commissionPercent}% and pays the card processing fees.`}>
    {studio.status === "rejected" && <p className="mb-4 rounded-lg border border-warning-border bg-warning-subtle px-3 py-2 text-xs text-warning">Your last application wasn&apos;t approved{studio.reviewNote ? `: ${studio.reviewNote}` : "."} You can apply again.</p>}
    <ul className="space-y-1.5">{studio.requirements.map((item) => <li key={item.label} className="flex items-center gap-2 text-xs">{item.met ? <Check size={14} className="text-accent" /> : <X size={14} className="text-muted" />}<span>{item.label}<span className="text-muted">{item.met ? ": met" : ": not yet"}</span></span></li>)}</ul>
    <form onSubmit={submit} className="mt-4 space-y-3">
      <label className={labelClass}>Headline<input value={headline} onChange={(event) => setHeadline(event.target.value)} required minLength={5} maxLength={140} placeholder="NBA totals from a pace model" className={field} /></label>
      <label className={labelClass}>How you make picks (only reviewers see this)<textarea value={application} onChange={(event) => setApplication(event.target.value)} required minLength={30} maxLength={1000} rows={4} className={`${field} resize-none`} /></label>
      <label className={labelClass}>Disclosures, such as sportsbook affiliations (optional)<textarea value={disclosure} onChange={(event) => setDisclosure(event.target.value)} maxLength={500} rows={2} className={`${field} resize-none`} /></label>
      <label className="flex items-start gap-2 text-xs leading-relaxed text-secondary"><input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-checked" /><span>I won&apos;t promise wins or profits, I&apos;ll disclose paid relationships, and I understand my published picks can&apos;t be erased. {studio.terms.refundPolicy}</span></label>
      <button type="submit" aria-disabled={action.busy || !accepted || !studio.eligible} className={primaryButton}>{action.busy ? "Sending…" : "Apply"}</button>
      <ActionStatus action={action} />
    </form>
  </Card>;
}

function Overview({ studio, premium }: { studio: Studio; premium: boolean }) {
  const m = studio.metrics;
  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <MetricTile label="Followers" value={String(m.followers)} icon={<Users size={16} />} />
      {!premium && <MetricTile label="Free picks" value={String(m.freePicks)} icon={<Ticket size={16} />} />}
      {premium && <><MetricTile label="Active subscribers" value={String(m.activeSubscribers)} icon={<Crown size={16} />} note={m.promotionalAccess ? `${m.promotionalAccess} with free access` : undefined} />
      <MetricTile label="Monthly revenue" value={cents(m.monthlyRevenueCents)} icon={<DollarSign size={16} />} note="Your share of renewing plans" />
      <MetricTile label="Waiting to be paid out" value={cents(m.pendingPayoutCents)} icon={<DollarSign size={16} />} note={`${cents(m.totalEarningsCents)} earned in total`} /></>}
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      {premium && <Card title="Earnings by month" hint="Your share after commission and refunds."><TrendChart name="Earnings" points={studio.earningsByMonth.map((item) => ({ label: monthLabel(item.month), value: item.cents / 100 }))} format={(value) => `$${value.toLocaleString()}`} empty="Shows after two months with payments." /></Card>}
      <Card title="Recent activity">{studio.activity.length ? <ul className="space-y-2.5">{studio.activity.map((item) => <li key={`${item.at}-${item.title}`} className="flex justify-between gap-3 text-xs"><span className="text-secondary wrap-anywhere">{item.title}</span><span className="shrink-0 text-muted">{ago(item.at)}</span></li>)}</ul> : <EmptyState>New followers, comments and settled picks show up here.</EmptyState>}</Card>
    </div>
    <Card title="Verified record"><VerifiedRecord performance={studio.performance} /></Card>
  </div>;
}

function Subscribers({ studio, onProfile }: { studio: Studio; onProfile: (handle: string) => void }) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["studio", "subscribers"], queryFn: () => api.studioSubscribers() });
  const [handle, setHandle] = useState("");
  const [days, setDays] = useState("7");
  const action = useAction();
  function grant(event: FormEvent) {
    event.preventDefault();
    void action.run(async () => {
      const name = handle.trim().toLowerCase().replace(/^@/, "");
      queryClient.setQueryData(["studio", "subscribers"], await api.grantAccess(name, Number(days)));
      setHandle("");
      return `@${name} can read your premium picks for ${days} days.`;
    });
  }
  const revoke = (name: string) => action.run(async () => { await api.revokeAccess(name); await query.refetch(); return `@${name} no longer has free access.`; });
  return <div className="space-y-4">
    <Card title="Paying subscribers">{query.isPending ? <p role="status" className="text-xs text-muted">Loading subscribers…</p> : query.isError ? <QueryError message="Couldn’t load subscribers." onRetry={() => void query.refetch()} />
      : query.data.subscriptions.length ? <ScrollTable label="Subscribers"><table className="w-full min-w-[480px] text-xs"><thead><tr className="text-left text-[10px] tracking-wider text-muted"><th className="py-2">SUBSCRIBER</th><th>STATUS</th><th>PRICE</th><th>SINCE</th><th>ACCESS UNTIL</th></tr></thead><tbody>{query.data.subscriptions.map((item) => <tr key={`${item.handle}-${item.since}`} className="border-t border-line"><td className="py-2.5"><button type="button" onClick={() => onProfile(item.handle)} className="font-semibold text-accent">@{item.handle}</button></td><td>{item.cancelling ? "Cancelling" : item.status.replaceAll("_", " ")}</td><td>{cents(item.priceCents)}</td><td>{day(item.since)}</td><td>{item.accessUntil ? day(item.accessUntil) : "—"}</td></tr>)}</tbody></table></ScrollTable> : <EmptyState>No paying subscribers yet.</EmptyState>}</Card>
    {studio.status === "approved" && <Card title="Free promotional access" hint={`Give someone your premium picks for up to ${studio.terms.maxPromoDays} days. It never renews or charges them.`}>
      <form onSubmit={grant} className="flex flex-wrap items-end gap-2"><label className={labelClass}>Handle<input value={handle} onChange={(event) => setHandle(event.target.value)} required maxLength={31} className={`${inputClass} mt-1.5 block`} /></label><label className={labelClass}>Days<input type="number" min={1} max={studio.terms.maxPromoDays} value={days} onChange={(event) => setDays(event.target.value)} className={`${inputClass} mt-1.5 block w-20`} /></label><button type="submit" aria-disabled={action.busy} className={primaryButton}>Give access</button></form>
      <ActionStatus action={action} />
      {query.data?.grants.length ? <ul className="mt-4 divide-y divide-line">{query.data.grants.map((item) => <li key={item.handle} className="flex items-center justify-between gap-3 py-2 text-xs"><span>@{item.handle} until {day(item.expiresAt)}</span><button type="button" onClick={() => void revoke(item.handle)} className={quietButton}>End access</button></li>)}</ul> : null}
    </Card>}
  </div>;
}

function Earnings({ studio }: { studio: Studio }) {
  const query = useQuery({ queryKey: ["studio", "earnings"], queryFn: () => api.studioEarnings() });
  const action = useAction();
  const m = studio.metrics;
  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><MetricTile label="Earned" value={cents(m.totalEarningsCents)} icon={<DollarSign size={16} />} /><MetricTile label="Waiting" value={cents(m.pendingPayoutCents)} icon={<DollarSign size={16} />} /><MetricTile label="On its way" value={cents(m.inTransitCents)} icon={<DollarSign size={16} />} /><MetricTile label="Paid out" value={cents(m.paidOutCents)} icon={<DollarSign size={16} />} /></div>
    <Card title="Payout account" hint={`Stripe verifies you and sends your balance to your bank once it reaches ${cents(studio.terms.minPayoutCents)}. SharpStats doesn’t see your bank or tax details.`}>
      <p className="text-xs">{studio.payoutAccount === "ready" ? "Ready to receive payouts." : studio.payoutAccount === "incomplete" ? "Stripe still needs some details." : "Not set up yet."}</p>
      {studio.payments.enabled ? <button type="button" aria-disabled={action.busy} onClick={() => void action.run(async () => { window.location.assign((await api.payoutAccount()).url); })} className={`${primaryButton} mt-3`}>{studio.payoutAccount === "ready" ? "Update payout details" : "Set up payouts with Stripe"}</button> : <p className="mt-2 text-xs text-muted">{studio.payments.reason}</p>}
      <ActionStatus action={action} />
    </Card>
    <Card title="Payments">{query.isPending ? <p role="status" className="text-xs text-muted">Loading payments…</p> : query.isError ? <QueryError message="Couldn’t load payments." onRetry={() => void query.refetch()} />
      : query.data.earnings.length ? <ScrollTable label="Payments"><table className="w-full min-w-[520px] text-xs tabular-nums"><thead><tr className="text-right text-[10px] tracking-wider text-muted"><th className="py-2 text-left">DATE</th><th>CHARGED</th><th>COMMISSION</th><th>YOUR SHARE</th><th>REFUNDED</th></tr></thead><tbody>{query.data.earnings.map((item) => <tr key={item.id} className="border-t border-line text-right"><td className="py-2.5 text-left">{day(item.paidAt)}{item.dispute && <span className="ms-2 text-danger">Disputed</span>}</td><td>{cents(item.grossCents, item.currency)}</td><td>{cents(item.platformFeeCents, item.currency)}</td><td className="font-semibold">{cents(item.creatorCents, item.currency)}</td><td>{item.refundedCents ? cents(item.refundedCents, item.currency) : "—"}</td></tr>)}</tbody></table></ScrollTable> : <EmptyState>No payments yet.</EmptyState>}</Card>
    <Card title="Payouts">{query.data?.payouts.length ? <ul className="divide-y divide-line">{query.data.payouts.map((item) => <li key={item.createdAt} className="flex justify-between gap-3 py-2 text-xs"><span>{day(item.createdAt)} · {item.status.replaceAll("_", " ")}{item.failure ? `: ${item.failure}` : ""}</span><span className="font-semibold tabular-nums">{cents(item.amountCents, item.currency)}</span></li>)}</ul> : <p className="text-xs text-muted">No payouts yet.</p>}</Card>
  </div>;
}

function Settings({ studio, onGo }: { studio: Studio; onGo: (page: string) => void }) {
  const update = useStudioUpdate();
  const { terms, plan } = studio;
  const [headline, setHeadline] = useState(studio.headline);
  const [disclosure, setDisclosure] = useState(studio.disclosure);
  const [name, setName] = useState(plan?.name ?? "Monthly");
  const [description, setDescription] = useState(plan?.description ?? "");
  const [price, setPrice] = useState(((plan?.priceCents ?? terms.priceTiersCents[0] ?? terms.minPriceCents) / 100).toFixed(2));
  const [trial, setTrial] = useState(String(plan?.trialDays ?? 0));
  const profile = useAction();
  const pricing = useAction();
  const amount = toCents(price);
  function saveProfile(event: FormEvent) {
    event.preventDefault();
    void profile.run(async () => { await api.updateCreator({ headline: headline.trim(), disclosure: disclosure.trim() }); await update(); return "Saved."; });
  }
  function savePlan(event: FormEvent) {
    event.preventDefault();
    if (amount === null) { return; }
    void pricing.run(async () => { await api.setPlan({ name: name.trim(), description: description.trim(), priceCents: amount, trialDays: Number(trial) }); await update(); return "Your plan is on sale. Current subscribers keep the price they agreed to."; });
  }
  return <div className="grid items-start gap-4 lg:grid-cols-2">
    <Card title="Creator profile"><form onSubmit={saveProfile} className="space-y-3">
      <label className={labelClass}>Headline<input value={headline} onChange={(event) => setHeadline(event.target.value)} required minLength={5} maxLength={140} className={field} /></label>
      <label className={labelClass}>Disclosures<textarea value={disclosure} onChange={(event) => setDisclosure(event.target.value)} maxLength={500} rows={3} className={`${field} resize-none`} /></label>
      <button type="submit" aria-disabled={profile.busy} className={primaryButton}>Save profile</button><ActionStatus action={profile} />
    </form><p className="mt-4 text-xs text-muted">Your picture, bio and social links are in <button type="button" onClick={() => onGo("Settings")} className="font-semibold text-accent underline">Settings</button>.</p></Card>
    {studio.status === "approved" && <Card title="Subscription plan" hint={`${cents(terms.minPriceCents)} to ${cents(terms.maxPriceCents)} a month. One plan at a time.`}><form onSubmit={savePlan} className="space-y-3">
      <label className={labelClass}>Name<input value={name} onChange={(event) => setName(event.target.value)} required minLength={2} maxLength={60} className={field} /></label>
      <label className={labelClass}>What subscribers get<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={300} rows={2} className={`${field} resize-none`} /></label>
      <div><label className={labelClass}>Monthly price (USD)<input value={price} onChange={(event) => setPrice(event.target.value)} inputMode="decimal" required className={field} /></label><div className="mt-2 flex flex-wrap gap-1.5">{terms.priceTiersCents.map((tier) => <button key={tier} type="button" aria-pressed={amount === tier} onClick={() => setPrice((tier / 100).toFixed(2))} className={quietButton}>{cents(tier)}</button>)}</div></div>
      <label className={labelClass}>Free trial days (0 to {terms.maxPromoDays})<input type="number" min={0} max={terms.maxPromoDays} value={trial} onChange={(event) => setTrial(event.target.value)} className={field} /></label>
      {amount !== null && <p className="text-xs text-secondary">You keep {cents(amount - Math.round(amount * terms.commissionPercent / 100))} of each {cents(amount)} payment.</p>}
      <div className="flex flex-wrap gap-2"><button type="submit" aria-disabled={pricing.busy || amount === null} className={primaryButton}>{plan ? "Update plan" : "Start selling"}</button>{plan && <button type="button" aria-disabled={pricing.busy} onClick={() => void pricing.run(async () => { await api.setPlan(null); await update(); return "New subscriptions are closed. Current ones keep renewing."; })} className={quietButton}>Stop selling</button>}</div>
      <ActionStatus action={pricing} />
    </form></Card>}
  </div>;
}

export function CreatorStudioPage({ onProfile, onGo }: { onProfile: (handle: string) => void; onGo: (page: string) => void }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [publishing, setPublishing] = useState(false);
  const account = useAccount();
  const signedIn = account.data?.signedIn === true;
  const premium = account.data?.features.premium === true;
  const query = useQuery({ queryKey: ["studio"], queryFn: api.studio, enabled: signedIn });
  const studio = query.data;
  const picks = (access?: "free" | "premium") => <PickList key={access ?? "all"} base={{ access, scope: "mine" }} onProfile={onProfile} empty={<>No picks yet. <button type="button" onClick={() => setPublishing(true)} className="font-semibold text-accent underline">Publish one</button></>} />;
  const banner = studio && { none: null, rejected: null, approved: null, pending: "Your application is being reviewed. You can publish free picks meanwhile.", suspended: `Your creator account is suspended${studio.reviewNote ? `: ${studio.reviewNote}` : "."} New subscriptions are closed and renewals have stopped.` }[studio.status];
  return <section>
    <PageHeading eyebrow="CREATORS" title="Creator Studio" subtitle={premium ? "Publish picks and run your subscription." : "Publish free picks and track your record."} action={studio && <button type="button" onClick={() => setPublishing(true)} className={primaryButton}><Plus size={14} />Publish a pick</button>} />
    {account.isPending || (signedIn && query.isPending) ? <LoadingBlock label="Loading Creator Studio…" />
      : account.isError || query.isError ? <QueryError message="Couldn’t load Creator Studio." onRetry={() => { void account.refetch(); void query.refetch(); }} />
        : !studio ? <Card title="Creator Studio needs an account" hint="Your free picks work without one. An account keeps your record yours on any device."><button type="button" onClick={() => onGo("Account")} className={primaryButton}>Sign in or create an account</button></Card>
          : <div className="space-y-4">
            {banner && <p role="status" className="rounded-xl border border-warning-border bg-warning-subtle px-4 py-3 text-xs text-warning">{banner}</p>}
            {premium ? (studio.status === "none" || studio.status === "rejected") && <Apply studio={studio} /> : <PremiumComingSoon />}
            <Segmented label="Studio section" value={tab} onChange={setTab} options={TABS.filter((item) => premium || !PAID_TABS.has(item.value))} />
            {tab === "overview" && <Overview studio={studio} premium={premium} />}
            {tab === "picks" && picks()}
            {tab === "free" && picks("free")}
            {tab === "premium" && picks("premium")}
            {tab === "subscribers" && <Subscribers studio={studio} onProfile={onProfile} />}
            {tab === "earnings" && <Earnings studio={studio} />}
            {tab === "performance" && <><Card title="Units over time" hint="Cumulative units from verified picks."><TrendChart name="Units" points={studio.unitsCurve.map((item) => ({ label: day(item.date), value: item.units }))} format={(value) => units(value, 1)} empty="Shows after two verified results." /></Card><Card title="Verified record"><VerifiedRecord performance={studio.performance} /></Card></>}
            {tab === "settings" && (studio.status === "none" ? <p className="text-xs text-muted">Apply above to set up your creator profile.</p> : <Settings key={studio.plan?.id ?? 0} studio={studio} onGo={onGo} />)}
            <PicksDisclosure paid={premium} />
          </div>}
    {publishing && <PublishPickModal access={premium && tab === "premium" && studio?.status === "approved" ? "premium" : "free"} canSell={premium && studio?.status === "approved"} onClose={() => setPublishing(false)} onPublished={() => setTab("picks")} />}
  </section>;
}
