import { useRef, useState } from "react";
import { errorText } from "./marketFormat";

/** Runs one request at a time and keeps its busy, error and success text for the form that started it. */
export function useAction() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  async function run(action: () => Promise<string | void>, fallback = "Something went wrong. Try again.") {
    if (running.current) { return; }
    running.current = true;
    setBusy(true);
    setError("");
    setDone("");
    try { setDone(await action() ?? ""); }
    catch (error_) { setError(errorText(error_, fallback)); }
    finally {
      running.current = false;
      setBusy(false);
    }
  }
  return { busy, error, done, run };
}
