import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { cents, day } from "../../lib/marketFormat";
import { useNavStore } from "../../lib/navStore";
import { useAccount } from "../../lib/useAccount";
import { useAction } from "../../lib/useAction";
import { Modal, ModalCloseButton } from "../Modal";
import { QueryError } from "../QueryError";
import { ActionStatus, PicksDisclosure, primaryButton, sheetClass } from "./marketUi";

/** Plan terms and consent. Payment happens on Stripe's page; access starts when Stripe confirms it to the API. */
export function SubscribeDialog({ handle, name, onClose }: { handle: string; name: string; onClose: () => void }) {
  const go = useNavStore((state) => state.go);
  const account = useAccount();
  const profile = useQuery({ queryKey: ["profile", handle], queryFn: () => api.publicProfile(handle) });
  const [accepted, setAccepted] = useState(false);
  const action = useAction();
  const creator = profile.data?.creator;
  const plan = creator?.plan;
  const price = plan ? cents(plan.priceCents, plan.currency) : "";
  function subscribe() {
    if (!plan || !accepted) { return; }
    void action.run(async () => {
      const { url } = await api.startCheckout(plan.id);
      window.location.assign(url);
      return "Opening Stripe checkout…";
    });
  }
  let body;
  if (profile.isPending || account.isPending) { body = <p role="status" className="mt-4 text-sm text-muted">Loading the plan…</p>; }
  else if (!profile.data || !account.data) { body = <div className="mt-4"><QueryError message="Couldn’t load this creator’s plan." onRetry={() => { void profile.refetch(); void account.refetch(); }} /></div>; }
  else if (!account.data.features.premium) { body = <p className="mt-4 text-sm text-secondary">Premium Picks are coming soon. Nothing is on sale yet.</p>; }
  else if (creator?.hasAccess) { body = <p className="mt-4 text-sm text-secondary">You already have access{creator.accessUntil ? ` until ${day(creator.accessUntil)}` : ""}.</p>; }
  else if (!plan) { body = <p className="mt-4 text-sm text-secondary">{name} isn&apos;t selling a subscription right now.</p>; }
  else {
    body = <>
      <div className="mt-4 rounded-xl border border-accent-border bg-accent-subtle p-4">
        <p className="text-sm font-semibold">{plan.name}</p>
        <p className="mt-1 font-display text-2xl font-extrabold">{price}<span className="text-xs font-medium text-muted"> / month</span></p>
        {plan.trialDays > 0 && <p className="mt-1 text-xs text-secondary">Free for {plan.trialDays} days, then {price} a month.</p>}
        {plan.description && <p className="mt-2 text-xs leading-relaxed text-secondary">{plan.description}</p>}
      </div>
      {creator?.disclosure && <p className="mt-3 text-xs leading-relaxed text-muted">From the creator: {creator.disclosure}</p>}
      {!creator?.canSubscribe ? <p className="mt-4 rounded-xl border border-warning-border bg-warning-subtle px-4 py-3 text-xs text-warning">{account.data.features.payments.enabled ? "This creator hasn’t finished setting up payouts, so subscriptions aren’t open yet." : account.data.features.payments.reason}</p>
        : !account.data.signedIn ? <div className="mt-4"><p className="text-xs text-secondary">You need an account so your subscription follows you to any device.</p><button type="button" onClick={() => { onClose(); go("Account"); }} className={`${primaryButton} mt-3 w-full`}>Sign in or create an account</button></div>
          : <>
            {account.data.features.payments.mode === "test" && <p className="mt-4 rounded-xl border border-info-border bg-info-subtle px-4 py-3 text-xs text-info">Stripe test mode: no real charge is made.</p>}
            <label className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-secondary"><input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-checked" />
              <span>I agree to be charged {price} every month{plan.trialDays > 0 ? ` after the ${plan.trialDays}-day trial` : ""} until I cancel. I can cancel at any time in Subscriptions and keep access until the end of the paid period.</span></label>
            <ActionStatus action={action} />
            <button type="button" onClick={subscribe} aria-busy={action.busy} aria-disabled={action.busy || !accepted} className={`${primaryButton} mt-4 w-full`}>{action.busy ? "Opening checkout…" : "Continue to Stripe checkout"}</button>
          </>}
    </>;
  }
  return <Modal aria-label={`Subscribe to ${name}`} onClose={onClose} className={sheetClass}>
    <div className="flex items-start justify-between gap-3"><div><p className="mb-1 text-[10px] font-bold tracking-[0.17em] text-accent">PREMIUM PICKS</p><h3 className="font-display text-lg font-bold wrap-anywhere">Subscribe to {name}</h3></div><ModalCloseButton onClose={onClose} /></div>
    {body}
    <div className="mt-4"><PicksDisclosure paid /></div>
  </Modal>;
}
