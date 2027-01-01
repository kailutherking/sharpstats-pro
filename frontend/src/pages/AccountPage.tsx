import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { AccountStatus } from "../lib/marketTypes";
import { accountLink, restartAs } from "../lib/session";
import { useAccount } from "../lib/useAccount";
import { useAction } from "../lib/useAction";
import { ActionStatus, Card, labelClass, primaryButton, quietButton } from "../components/market/marketUi";
import { QueryError } from "../components/QueryError";
import { inputClass, LoadingBlock, Segmented } from "../components/stats/StatsUi";
import { PageHeading } from "../components/WorkspacePage";

const field = `${inputClass} mt-1.5 w-full`;

function SignIn({ features }: { features: AccountStatus["features"] }) {
  const canReset = features.email;
  const { registration, policies } = features;
  const [mode, setMode] = useState<"register" | "login" | "forgot">(registration ? "register" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [adult, setAdult] = useState(false);
  const action = useAction();
  function submit(event: FormEvent) {
    event.preventDefault();
    if (mode === "register" && !adult) { return; }
    void action.run(async () => {
      if (mode === "forgot") { await api.forgotPassword(email.trim()); return "If that email has an account, a reset link is on its way."; }
      const { token } = mode === "register" ? await api.register(email.trim(), password) : await api.login(email.trim(), password);
      restartAs(token, "/account");
      return "";
    });
  }
  return <Card title={mode === "register" ? "Create an account" : mode === "login" ? "Sign in" : "Reset your password"}
    hint={mode === "register" ? "Keeps everything in this browser’s profile (bankroll, bets, picks and level) and lets you open it on other devices." : mode === "login" ? "This browser switches to your account’s profile. Its current anonymous profile isn’t merged." : undefined}>
    <Segmented label="Account form" value={mode} onChange={setMode} options={[...(registration ? [{ value: "register" as const, label: "Create account" }] : []), { value: "login", label: "Sign in" }, ...(canReset ? [{ value: "forgot" as const, label: "Forgot password" }] : [])]} />
    {!registration && <p role="status" className="mt-4 rounded-xl border border-info-border bg-info-subtle px-4 py-3 text-xs text-info">Sign-up opens soon. Everything in this browser works without an account, including free picks and following.</p>}
    <form onSubmit={submit} className="mt-4 space-y-3">
      <label className={labelClass}>Email<input type="email" required autoComplete="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className={field} /></label>
      {mode !== "forgot" && <label className={labelClass}>Password{mode === "register" && " (at least 10 characters)"}<input type="password" required minLength={mode === "register" ? 10 : 1} maxLength={200} autoComplete={mode === "register" ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} className={field} /></label>}
      {mode === "register" && <label className="flex items-start gap-2 text-xs text-secondary"><input type="checkbox" required checked={adult} onChange={(event) => setAdult(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-checked" />I&apos;m 21 or older.</label>}
      {mode === "register" && (policies.terms || policies.privacy) && <p className="text-xs text-muted">Read the {policies.terms && <a href={policies.terms} target="_blank" rel="noreferrer" className="text-accent underline">Terms of Service</a>}{policies.terms && policies.privacy && " and "}{policies.privacy && <a href={policies.privacy} target="_blank" rel="noreferrer" className="text-accent underline">Privacy Policy</a>} before you create an account.</p>}
      <button type="submit" aria-busy={action.busy} aria-disabled={action.busy} className={`${primaryButton} w-full`}>{action.busy ? "Working…" : mode === "register" ? "Create account" : mode === "login" ? "Sign in" : "Send reset link"}</button>
      {mode === "login" && !canReset && <p className="text-xs text-muted">Password reset by email isn&apos;t set up on this server yet.</p>}
      <ActionStatus action={action} />
    </form>
  </Card>;
}

function PasswordForm({ resetToken }: { resetToken?: string }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const action = useAction();
  function submit(event: FormEvent) {
    event.preventDefault();
    void action.run(async () => {
      const { token } = resetToken ? await api.resetPassword(resetToken, next) : await api.changePassword(current, next);
      restartAs(token, "/account");
      return "Password changed.";
    });
  }
  return <Card title={resetToken ? "Choose a new password" : "Change password"} hint="Signs you out everywhere else.">
    <form onSubmit={submit} className="space-y-3">
      {!resetToken && <label className={labelClass}>Current password<input type="password" required autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} className={field} /></label>}
      <label className={labelClass}>New password (at least 10 characters)<input type="password" required minLength={10} maxLength={200} autoComplete="new-password" value={next} onChange={(event) => setNext(event.target.value)} className={field} /></label>
      <button type="submit" aria-disabled={action.busy} className={primaryButton}>{action.busy ? "Saving…" : "Save password"}</button>
      <ActionStatus action={action} />
    </form>
  </Card>;
}

export function AccountPage() {
  const queryClient = useQueryClient();
  const account = useAccount();
  const verify = useAction();
  const resend = useAction();
  const signOut = useAction();
  const started = useRef(false);
  const { run } = verify;
  useEffect(() => {
    if (started.current || accountLink?.purpose !== "verify") { return; }
    const { token } = accountLink;
    started.current = true;
    void run(async () => {
      await api.verifyEmail(token);
      await queryClient.invalidateQueries({ queryKey: ["account"] });
      return "Your email is confirmed.";
    });
  }, [run, queryClient]);
  const status = account.data;
  return <section>
    <PageHeading eyebrow="TOOLS" title="Account" subtitle="Optional. Keeps your picks, followers and research on every device." />
    {new URLSearchParams(window.location.search).has("ended") && !status?.signedIn && <p role="status" className="mb-4 rounded-xl border border-warning-border bg-warning-subtle px-4 py-3 text-xs text-warning">Your session ended. Sign in again to open your account.</p>}
    <ActionStatus action={verify} />
    {accountLink?.purpose === "reset" ? <div className="max-w-lg"><PasswordForm resetToken={accountLink.token} /></div>
      : account.isPending ? <LoadingBlock label="Loading your account…" /> : !status ? <QueryError message="Couldn’t load your account." onRetry={() => void account.refetch()} />
        : !status.signedIn ? <div className="max-w-lg"><SignIn features={status.features} /></div>
          : <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Signed in">
              <p className="text-sm font-semibold wrap-anywhere">{status.email}</p>
              <p className="mt-1 text-xs text-muted">{status.emailVerified ? "Email confirmed" : status.features.email ? "Email not confirmed yet" : "Email confirmation isn’t set up on this server yet"}</p>
              {status.restricted && <p className="mt-3 rounded-lg border border-danger-border bg-danger-subtle px-3 py-2 text-xs text-danger">Posting is restricted: {status.restricted}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                {!status.emailVerified && status.features.email && <button type="button" aria-disabled={resend.busy} onClick={() => void resend.run(async () => ((await api.resendVerification()).sent ? "Confirmation email sent." : "The email couldn’t be sent. Try again later."))} className={quietButton}>Resend confirmation</button>}
                <button type="button" aria-disabled={signOut.busy} onClick={() => void signOut.run(async () => { await api.logout(); restartAs(null, "/overview"); })} className={quietButton}>Sign out</button>
              </div>
              <p className="mt-3 text-xs text-muted">After you sign out, this browser starts a new anonymous profile.</p>
              <ActionStatus action={resend} /><ActionStatus action={signOut} />
            </Card>
            <PasswordForm />
          </div>}
  </section>;
}
