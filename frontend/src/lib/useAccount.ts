import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

/** Whether someone is signed in, and which optional features this server has turned on. */
export function useAccount() {
  return useQuery({ queryKey: ["account"], queryFn: api.account, staleTime: 5 * 60_000 });
}
