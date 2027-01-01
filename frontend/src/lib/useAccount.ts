import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

/** Premium Picks are closed unless the server says otherwise. */
export const usePremiumOpen = () => useAccount().data?.features.premium === true;

/** Whether someone is signed in, and which optional features this server has turned on. */
export function useAccount() {
  return useQuery({ queryKey: ["account"], queryFn: api.account, staleTime: 5 * 60_000 });
}
