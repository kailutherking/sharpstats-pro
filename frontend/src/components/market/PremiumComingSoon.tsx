import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellRing, Crown } from "lucide-react";
import { api } from "../../lib/api";
import { useAction } from "../../lib/useAction";
import { ActionStatus, primaryButton, quietButton } from "./marketUi";

/** Shown while the server keeps Premium Picks closed. There is nothing to buy here. */
export function PremiumComingSoon() {
  const queryClient = useQueryClient();
  const interest = useQuery({ queryKey: ["premium-interest"], queryFn: api.premiumInterest });
  const action = useAction();
  const interested = interest.data?.interested === true;
  function toggle() {
    void action.run(async () => {
      // A first load still on its way would otherwise overwrite the new choice.
      await queryClient.cancelQueries({ queryKey: ["premium-interest"] });
      queryClient.setQueryData(["premium-interest"], await api.setPremiumInterest(!interested));
      return interested ? "We won’t notify you." : "You’ll get a notification in SharpStats when Premium Picks open.";
    });
  }
  return <div className="rounded-2xl border border-accent-border bg-accent-subtle p-6 text-center sm:p-10">
    <Crown aria-hidden="true" size={28} className="mx-auto text-accent" />
    <p className="mt-3 text-[10px] font-bold tracking-[0.17em] text-accent">PREMIUM PICKS</p>
    <h2 className="mt-1 font-display text-2xl font-extrabold">Coming Soon</h2>
    <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-secondary">Exclusive creator picks and premium research are coming to SharpStats Pro. Follow your favorite creators and stay tuned for future updates.</p>
    <button type="button" aria-pressed={interested} aria-disabled={action.busy} onClick={toggle} className={`${interested ? quietButton : primaryButton} mt-5`}>{interested ? <BellRing size={14} /> : <Bell size={14} />}{interested ? "Notification on" : "Notify me"}</button>
    <ActionStatus action={action} />
  </div>;
}
