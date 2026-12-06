import { create } from "zustand";

const KEY = "sharpstats:pause-updates";

function savedPause() {
  try { return localStorage.getItem(KEY) === "true"; }
  catch { return false; }
}

const useAutoRefreshSettings = create<{ paused: boolean; setPaused: (paused: boolean) => void }>((set) => ({
  paused: savedPause(),
  setPaused: (paused) => {
    try { localStorage.setItem(KEY, String(paused)); }
    catch { /* Storage is optional. */ }
    set({ paused });
  },
}));

export const useUpdatesPaused = () => useAutoRefreshSettings((state) => state.paused);
export const useSetUpdatesPaused = () => useAutoRefreshSettings((state) => state.setPaused);

export function useRefreshInterval(interval: number | false) {
  return useUpdatesPaused() ? false : interval;
}
