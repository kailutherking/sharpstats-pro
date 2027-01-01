import { useDeferredValue, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { cents, day, monthLabel, toCents } from "../lib/marketFormat";
import type { PlatformSettings } from "../lib/marketTypes";
import { resultLabel } from "../lib/shareCard";
import { useAccount } from "../lib/useAccount";
import { useAction } from "../lib/useAction";
import { ActionStatus, Card, labelClass, primaryButton, quietButton, sheetClass } from "../components/market/marketUi";
import { TrendChart } from "../components/market/TrendChart";
import { Modal, ModalCloseButton } from "../components/Modal";
import { QueryError } from "../components/QueryError";
import { ScrollTable } from "../components/ScrollTable";
import { EmptyState, inputClass, LoadingBlock, Segmented, StatTile } from "../components/stats/StatsUi";
import { PageHeading } from "../components/WorkspacePage";

const TABS = [{ value: "revenue", label: "Revenue" }, { value: "reports", label: "Reports" }, { value: "creators", label: "Creators" }, { value: "users", label: "Users" }, { value: "picks", label: "Picks" }, { value: "payments", label: "Payments" }, { value: "settings", label: "Settings" }, { value: "audit", label: "Audit log" }] as const;
type Tab = typeof TABS[number]["value"];
type Prompt = { title: string; confirm: string; required: boolean; extra?: ReactNode; run: (note: string) => Promise<void> };
type Ask = (prompt: Prompt) => void;
const field = `${inputClass} mt-1.5 w-full`;
const th = "py-2 pe-3 text-left text-[10px] tracking-wider text-muted";
const td = "py-2.5 pe-3 align-top";

/** Every admin change asks for a reason, which the API writes to the audit log. */
function ReasonDialog({ prompt, onClose }: { prompt: Prompt; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const action = useAction();
  function submit(event: FormEvent) {
    event.preventDefault();
    void action.run(async () => { await prompt.run(note.trim()); await queryClient.invalidateQueries({ queryKey: ["admin"] }); onClose(); });
  }
  return <Modal aria-label={prompt.title} onClose={onClose} className={sheetClass}><form onSubmit={submit}>
    <div className="flex items-start justify-between gap-3"><h3 className="font-display text-lg font-bold">{prompt.title}</h3><ModalCloseButton onClose={onClose} /></div>
    {prompt.extra}
    <label className={`${labelClass} mt-4`}>{prompt.required ? "Reason" : "Note (optional)"}<textarea value={note} onChange={(event) => setNote(event.target.value)} required={prompt.required} minLength={prompt.required ? 3 : undefined} maxLength={300} rows={3} className={`${field} resize-none`} /></label>
    <ActionStatus action={action} /><button type="submit" aria-disabled={action.busy} className={`${primaryButton} mt-4 w-full`}>{action.busy ? "Working…" : prompt.confirm}</button>
  </form></Modal>;
}

function Loaded<T>({ query, children }: { query: { data: T | undefined; isPending: boolean; refetch: () => Promise<object> }; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) { return children(query.data); }
  return query.isPending ? <LoadingBlock label="Loading…" /> : <QueryError message="Couldn’t load this." onRetry={() => void query.refetch()} />;
}

function Revenue() {
  const query = useQuery({ queryKey: ["admin", "revenue"], queryFn: api.adminRevenue });
  return <Loaded query={query}>{(data) => <div className="space-y-4">
    <p className="rounded-xl border border-info-border bg-info-subtle px-4 py-3 text-xs text-info">Payments: {data.payments.mode === "live" ? "live" : data.payments.reason}</p>
    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
      <StatTile label="Gross sales" value={cents(data.grossCents)} /><StatTile label="Commission" value={cents(data.platformCents)} /><StatTile label="Creators’ share" value={cents(data.creatorCents)} /><StatTile label="Net revenue" value={cents(data.netCents)} sub="Commission less refunds and Stripe fees, before tax" highlight={data.netCents > 0} />
      <StatTile label="Active subscriptions" value={String(data.activeSubscriptions)} sub={`${data.cancelling} cancelling`} /><StatTile label="Monthly recurring" value={cents(data.mrrCents)} /><StatTile label="Cancelled, 30 days" value={String(data.cancelled30d)} /><StatTile label="Failed payments, 30 days" value={String(data.failedPayments30d)} />
      <StatTile label="Refunded" value={cents(data.refundedCents)} /><StatTile label="Open disputes" value={String(data.openDisputes)} /><StatTile label="Stripe fees" value={cents(data.processingFeeCents)} sub={data.paymentsMissingFees ? `${data.paymentsMissingFees} not reported yet` : undefined} /><StatTile label="Paid to creators" value={cents(data.paidOutCents)} />
    </div>
    <Card title="Gross sales by month"><TrendChart name="Gross sales" points={data.months.map((item) => ({ label: monthLabel(item.month), value: item.grossCents / 100 }))} format={(value) => `$${value.toLocaleString()}`} empty="Shows after two months with payments." /></Card>
  </div>}</Loaded>;
}

function Reports({ ask, onProfile }: { ask: Ask; onProfile: (handle: string) => void }) {
  const [status, setStatus] = useState("open");
  const query = useQuery({ queryKey: ["admin", "reports", status], queryFn: () => api.adminReports(status) });
  return <div className="space-y-4"><Segmented label="Report status" value={status} onChange={setStatus} options={[{ value: "open", label: "Open" }, { value: "actioned", label: "Actioned" }, { value: "dismissed", label: "Dismissed" }]} />
    <Loaded query={query}>{(data) => <>
      {data.suspicious.length > 0 && <Card title="Suspicious activity" hint="Patterns worth a look. Nothing happens automatically."><ul className="space-y-1.5 text-xs">{data.suspicious.map((item) => <li key={`${item.userId}-${item.signal}`}><button type="button" onClick={() => onProfile(item.handle)} className="font-semibold text-accent">@{item.handle}</button> · {item.signal}: {item.count}</li>)}</ul></Card>}
      {data.reports.length ? data.reports.map((report) => <article key={report.id} className="rounded-2xl border border-line bg-panel p-4 text-xs">
        <p className="font-semibold">{report.reason} · {report.targetType}{report.handle && <> by <button type="button" onClick={() => onProfile(report.handle ?? "")} className="text-accent">@{report.handle}</button></>}</p>
        <p className="mt-1 text-muted">Reported by {report.reporter} on {day(report.createdAt)}</p>
        {report.excerpt && <blockquote className="mt-2 border-s-2 border-line ps-3 text-secondary wrap-anywhere">{report.excerpt}</blockquote>}
        {report.details && <p className="mt-2 wrap-anywhere">{report.details}</p>}
        {report.status === "open" ? <div className="mt-3 flex flex-wrap gap-2">
          {report.targetType !== "profile" && <button type="button" onClick={() => ask({ title: `Remove this ${report.targetType}?`, confirm: "Remove content", required: false, run: (note) => api.adminResolveReport(report.id, "remove_content", note) })} className={quietButton}>Remove content</button>}
          <button type="button" onClick={() => ask({ title: "Mark as handled?", confirm: "Mark handled", required: false, run: (note) => api.adminResolveReport(report.id, "none", note) })} className={quietButton}>Handled</button>
          <button type="button" onClick={() => ask({ title: "Dismiss this report?", confirm: "Dismiss", required: false, run: (note) => api.adminResolveReport(report.id, "dismiss", note) })} className={quietButton}>Dismiss</button>
        </div> : report.resolution && <p className="mt-2 text-muted">{report.resolution}</p>}
      </article>) : <EmptyState>No {status} reports.</EmptyState>}
    </>}</Loaded></div>;
}

function Creators({ ask, onProfile }: { ask: Ask; onProfile: (handle: string) => void }) {
  const query = useQuery({ queryKey: ["admin", "creators"], queryFn: () => api.adminCreators() });
  const review = (id: number, name: string, status: "approved" | "rejected" | "suspended", verb: string) => ask({ title: `${verb} ${name}?`, confirm: verb, required: false, run: (note) => api.adminReviewCreator(id, status, note), extra: status === "suspended" ? <p className="mt-2 text-xs text-muted">Closes new subscriptions and stops every renewal. Subscribers keep the time they paid for.</p> : undefined });
  return <Loaded query={query}>{({ creators }) => creators.length ? <div className="space-y-3">{creators.map((item) => <article key={item.userId} className="rounded-2xl border border-line bg-panel p-4 text-xs">
    <p className="text-sm font-semibold"><button type="button" onClick={() => onProfile(item.handle)} className="text-accent">@{item.handle}</button> · {item.status}</p>
    <p className="mt-1 text-muted">{item.email} ({item.emailVerified ? "confirmed" : "not confirmed"}) · applied {day(item.appliedAt)} · {item.verifiedSample} verified results, {item.units}u · {item.subscribers} subscribers · payouts {item.payoutsEnabled ? "ready" : "not set up"}</p>
    <p className="mt-2 font-semibold wrap-anywhere">{item.headline}</p><p className="mt-1 whitespace-pre-wrap text-secondary wrap-anywhere">{item.application}</p>{item.disclosure && <p className="mt-1 text-muted wrap-anywhere">Disclosure: {item.disclosure}</p>}
    <div className="mt-3 flex gap-2">{item.status !== "approved" && <button type="button" onClick={() => review(item.userId, item.name, "approved", "Approve")} className={primaryButton}>Approve</button>}{item.status === "pending" && <button type="button" onClick={() => review(item.userId, item.name, "rejected", "Reject")} className={quietButton}>Reject</button>}{item.status === "approved" && <button type="button" onClick={() => review(item.userId, item.name, "suspended", "Suspend")} className={quietButton}>Suspend</button>}</div>
  </article>)}</div> : <EmptyState>No creator applications.</EmptyState>}</Loaded>;
}

function UserList({ ask, onProfile }: { ask: Ask; onProfile: (handle: string) => void }) {
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim());
  const query = useQuery({ queryKey: ["admin", "users", q], queryFn: () => api.adminUsers(q) });
  return <div className="space-y-3"><input type="search" aria-label="Search users" placeholder="Name, handle or email" value={search} onChange={(event) => setSearch(event.target.value)} className={`${inputClass} w-full sm:w-72`} />
    <Loaded query={query}>{({ users }) => <ScrollTable label="Users"><table className="w-full min-w-[640px] text-xs"><thead><tr><th className={th}>USER</th><th className={th}>EMAIL</th><th className={th}>JOINED</th><th className={th}>PICKS</th><th className={th}>REPORTS</th><th className={th}>POSTING</th></tr></thead><tbody>{users.map((user) => <tr key={user.id} className="border-t border-line">
      <td className={td}>{user.handle ? <button type="button" onClick={() => onProfile(user.handle ?? "")} className="font-semibold text-accent">@{user.handle}</button> : user.name}{user.role === "admin" && " · admin"}</td><td className={td}>{user.email ?? "Anonymous"}</td><td className={td}>{day(user.joinedAt)}</td><td className={td}>{user.picks}</td><td className={td}>{user.reports}</td>
      <td className={td}>{user.restricted ? <><p className="mb-1 text-danger">{user.restricted}</p><button type="button" onClick={() => ask({ title: `Lift the restriction on ${user.name}?`, confirm: "Lift restriction", required: false, run: () => api.adminRestrict(user.id, null) })} className={quietButton}>Lift</button></> : <button type="button" onClick={() => ask({ title: `Restrict ${user.name}?`, confirm: "Restrict", required: true, run: (note) => api.adminRestrict(user.id, note) })} className={quietButton}>Restrict</button>}</td>
    </tr>)}</tbody></table></ScrollTable>}</Loaded></div>;
}

function CorrectButton({ id, ask }: { id: number; ask: Ask }) {
  return <select aria-label="Correct the result" value="" onChange={(event) => { const { value } = event.target; if (value === "win" || value === "loss" || value === "push" || value === "void") { ask({ title: `Change this result to ${resultLabel(value)}?`, confirm: "Change result", required: true, run: (note) => api.adminCorrectResult(id, value, note), extra: <p className="mt-2 text-xs text-muted">The old result and your reason show in the pick&apos;s public history.</p> }); } }} className={inputClass}><option value="">Correct…</option><option value="win">Won</option><option value="loss">Lost</option><option value="push">Push</option><option value="void">Void</option></select>;
}

function PicksTable({ ask }: { ask: Ask }) {
  const [offset, setOffset] = useState(0);
  const query = useQuery({ queryKey: ["admin", "picks", offset], queryFn: () => api.adminPicks(offset) });
  return <Loaded query={query}>{({ picks }) => <><ScrollTable label="Picks"><table className="w-full min-w-[720px] text-xs"><thead><tr><th className={th}>CREATOR</th><th className={th}>PICK</th><th className={th}>TYPE</th><th className={th}>RESULT</th><th className={th}>SOURCE</th><th className={th}>FIX</th></tr></thead><tbody>{picks.map((pick) => <tr key={pick.id} className="border-t border-line"><td className={td}>@{pick.handle}</td><td className={td}><p>{pick.selection}</p><p className="text-muted">{pick.event}</p></td><td className={td}>{pick.selfReported ? "self-reported" : pick.access}{pick.removedBy && ` · hidden by ${pick.removedBy}`}</td><td className={td}>{resultLabel(pick.result)}</td><td className={td}>{pick.source ?? "—"}</td><td className={td}>{!pick.selfReported && <CorrectButton id={pick.id} ask={ask} />}</td></tr>)}</tbody></table></ScrollTable>
    <div className="mt-3 flex gap-2"><button type="button" disabled={!offset} onClick={() => setOffset(offset - 50)} className={quietButton}>Newer</button><button type="button" disabled={picks.length < 50} onClick={() => setOffset(offset + 50)} className={quietButton}>Older</button></div></>}</Loaded>;
}

function RefundDialog({ payment, onClose }: { payment: { id: number; subscriber: string; remaining: number }; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState((payment.remaining / 100).toFixed(2));
  const [endAccess, setEndAccess] = useState(false);
  const [reason, setReason] = useState("");
  const action = useAction();
  const value = toCents(amount);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (value === null || value > payment.remaining) { return; }
    void action.run(async () => { await api.adminRefund(payment.id, { amountCents: value, endAccess, reason: reason.trim() }); await queryClient.invalidateQueries({ queryKey: ["admin"] }); onClose(); });
  }
  return <Modal aria-label="Refund payment" onClose={onClose} className={sheetClass}><form onSubmit={submit} className="space-y-3">
    <div className="flex items-start justify-between gap-3"><h3 className="font-display text-lg font-bold">Refund {payment.subscriber}</h3><ModalCloseButton onClose={onClose} /></div>
    <label className={labelClass}>Amount, up to {cents(payment.remaining)}<input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" required className={field} /></label>
    <label className={labelClass}>Reason<input value={reason} onChange={(event) => setReason(event.target.value)} required minLength={3} maxLength={300} className={field} /></label>
    <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={endAccess} onChange={(event) => setEndAccess(event.target.checked)} className="h-4 w-4 accent-checked" />Cancel the subscription and end access now</label>
    <p className="text-xs text-muted">The creator&apos;s share and the commission are both reversed.</p>
    <ActionStatus action={action} /><button type="submit" aria-disabled={action.busy || value === null || value > payment.remaining} className={`${primaryButton} w-full`}>{action.busy ? "Refunding…" : "Refund"}</button>
  </form></Modal>;
}

function Payments() {
  const query = useQuery({ queryKey: ["admin", "payments"], queryFn: () => api.adminPayments() });
  const [refund, setRefund] = useState<Parameters<typeof RefundDialog>[0]["payment"] | null>(null);
  return <Loaded query={query}>{(data) => <div className="space-y-4">
    <Card title="Payments">{data.payments.length ? <ScrollTable label="Payments"><table className="w-full min-w-[680px] text-xs tabular-nums"><thead><tr><th className={th}>DATE</th><th className={th}>SUBSCRIBER</th><th className={th}>CREATOR</th><th className={th}>GROSS</th><th className={th}>COMMISSION</th><th className={th}>REFUNDED</th><th className={th}>DISPUTE</th><th className={th}>REFUND</th></tr></thead><tbody>{data.payments.map((item) => <tr key={item.id} className="border-t border-line"><td className={td}>{day(item.paidAt)}</td><td className={td}>{item.subscriber}</td><td className={td}>{item.creator}</td><td className={td}>{cents(item.grossCents)}</td><td className={td}>{cents(item.platformCents)}</td><td className={td}>{cents(item.refundedCents)}</td><td className={td}>{item.dispute ?? "—"}</td><td className={td}>{item.refundedCents < item.grossCents && <button type="button" onClick={() => setRefund({ id: item.id, subscriber: item.subscriber, remaining: item.grossCents - item.refundedCents })} className={quietButton}>Refund</button>}</td></tr>)}</tbody></table></ScrollTable> : <p className="text-xs text-muted">No payments yet.</p>}</Card>
    <Card title="Stripe events" hint="Failed events come first. Stripe sends them again automatically.">{data.events.length ? <ul className="space-y-1.5 text-xs">{data.events.map((item) => <li key={item.id} className="wrap-anywhere"><span className={item.status === "failed" ? "font-semibold text-danger" : "text-secondary"}>{item.status}</span> · {item.type} · {new Date(item.at).toLocaleString()}{item.error && ` · ${item.error}`}</li>)}</ul> : <p className="text-xs text-muted">No events received.</p>}</Card>
    {refund && <RefundDialog payment={refund} onClose={() => setRefund(null)} />}
  </div>}</Loaded>;
}

const dollars = (value: string) => toCents(value) ?? Number.NaN;
function SettingsForm({ initial }: { initial: PlatformSettings }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    commissionPercent: String(initial.commissionPercent), tiers: initial.priceTiersCents.map((tier) => (tier / 100).toFixed(2)).join(", "), minPrice: (initial.minPriceCents / 100).toFixed(2), maxPrice: (initial.maxPriceCents / 100).toFixed(2), minPayout: (initial.minPayoutCents / 100).toFixed(2),
    maxPromoDays: String(initial.maxPromoDays), pastDueGraceDays: String(initial.pastDueGraceDays), minAccountAgeDays: String(initial.eligibility.minAccountAgeDays), minVerifiedPicks: String(initial.eligibility.minVerifiedPicks), refundPolicy: initial.refundPolicy,
  });
  const action = useAction();
  const FIELDS: Array<[Exclude<keyof typeof form, "refundPolicy">, string]> = [["commissionPercent", "Commission (%)"], ["tiers", "Suggested prices (USD)"], ["minPrice", "Lowest price (USD)"], ["maxPrice", "Highest price (USD)"], ["minPayout", "Smallest payout (USD)"], ["maxPromoDays", "Longest trial or free access (days)"], ["pastDueGraceDays", "Access after a failed payment (days)"], ["minAccountAgeDays", "Creator: minimum profile age (days)"], ["minVerifiedPicks", "Creator: minimum verified picks"]];
  function submit(event: FormEvent) {
    event.preventDefault();
    void action.run(async () => {
      await api.adminSaveSettings({
        commissionPercent: Number(form.commissionPercent), priceTiersCents: form.tiers.split(",").map(dollars), minPriceCents: dollars(form.minPrice), maxPriceCents: dollars(form.maxPrice), minPayoutCents: dollars(form.minPayout), maxPromoDays: Number(form.maxPromoDays), pastDueGraceDays: Number(form.pastDueGraceDays),
        refundPolicy: form.refundPolicy.trim(), eligibility: { minAccountAgeDays: Number(form.minAccountAgeDays), minVerifiedPicks: Number(form.minVerifiedPicks) },
      });
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
      return "Settings saved.";
    });
  }
  return <Card title="Platform settings" hint="A new commission applies to new subscriptions. Existing ones keep the split they started with."><form onSubmit={submit}>
    <div className="grid gap-3 sm:grid-cols-2">{FIELDS.map(([key, label]) => <label key={key} className={labelClass}>{label}<input value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} required className={field} /></label>)}</div>
    <label className={`${labelClass} mt-3`}>Refund policy shown to subscribers<textarea value={form.refundPolicy} onChange={(event) => setForm({ ...form, refundPolicy: event.target.value })} rows={4} maxLength={1000} required className={`${field} resize-none`} /></label>
    <button type="submit" aria-disabled={action.busy} className={`${primaryButton} mt-4`}>Save settings</button><ActionStatus action={action} />
  </form></Card>;
}
function Settings() {
  const query = useQuery({ queryKey: ["admin", "settings"], queryFn: api.adminSettings });
  return <Loaded query={query}>{({ settings }) => <SettingsForm initial={settings} />}</Loaded>;
}

function Audit() {
  const query = useQuery({ queryKey: ["admin", "audit"], queryFn: () => api.adminAudit() });
  return <Loaded query={query}>{({ entries }) => entries.length ? <ul className="divide-y divide-line rounded-2xl border border-line bg-panel px-4">{entries.map((entry) => <li key={entry.id} className="py-3 text-xs"><p><span className="font-semibold">{entry.admin}</span> · {entry.action.replaceAll("_", " ")} · {entry.target}</p><p className="mt-1 text-muted wrap-anywhere">{new Date(entry.at).toLocaleString()} · {JSON.stringify(entry.details)}</p></li>)}</ul> : <EmptyState>No admin actions yet.</EmptyState>}</Loaded>;
}

export function AdminPage({ onProfile }: { onProfile: (handle: string) => void }) {
  const account = useAccount();
  const [tab, setTab] = useState<Tab>("revenue");
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  if (account.isPending) { return <LoadingBlock label="Loading…" />; }
  if (!account.data?.isAdmin) { return <EmptyState>This page is for administrators.</EmptyState>; }
  return <section>
    <PageHeading eyebrow="TOOLS" title="Admin" subtitle="Moderation, creators and money. Every change is logged with your name." />
    <div className="mb-4"><Segmented label="Admin section" value={tab} onChange={setTab} options={[...TABS]} /></div>
    {tab === "revenue" && <Revenue />}
    {tab === "reports" && <Reports ask={setPrompt} onProfile={onProfile} />}
    {tab === "creators" && <Creators ask={setPrompt} onProfile={onProfile} />}
    {tab === "users" && <UserList ask={setPrompt} onProfile={onProfile} />}
    {tab === "picks" && <PicksTable ask={setPrompt} />}
    {tab === "payments" && <Payments />}
    {tab === "settings" && <Settings />}
    {tab === "audit" && <Audit />}
    {prompt && <ReasonDialog prompt={prompt} onClose={() => setPrompt(null)} />}
  </section>;
}
