import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { communityTarget, pageFromLocation } from "../../lib/appRoutes";
import { readAccountLink } from "../../lib/session";
import { shareDetails } from "../../lib/shareCard";
import type { PostView } from "../../lib/socialTypes";
import { PickCard } from "./PickCard";

const mockSavePick = jest.fn<Promise<{ post: PostView }>, [number, boolean]>();
const mockAccount = jest.fn(() => Promise.resolve({ signedIn: false, features: { premium: true } }));
jest.mock("../../lib/api", () => ({ api: { account: () => mockAccount(), savePick: (id: number, saved: boolean) => mockSavePick(id, saved) } }));

const free: PostView = {
  id: 7, kind: "pick", author: { userId: 2, handle: "sharp_sam", name: "Sam", avatarUrl: null, xp: 0 }, body: "Rest edge", visibility: "public", createdAt: "2027-01-02T12:00:00Z",
  access: "free", unlocked: true, selfReported: false, saved: false, revisions: 0, reactions: { like: 0, fire: 0, lock: 0, tail: 0, fade: 0 }, mine: [], comments: 0, isMine: false,
  pick: { sport: "NBA", league: "NBA", event: "Miami Heat at Boston Celtics", eventId: "g1", market: "spreads", betType: "Spread", selection: "Boston Celtics", line: -4.5, odds: 1.91, american: -110, participant: null, priceSeenAt: null, closingAmerican: null, clvPct: null, settlementSource: null,
    units: 1, sportsbook: "DraftKings", eventStart: "2027-01-03T00:00:00Z", locked: true, result: "pending", resultUnits: null, autoGraded: false, settledAt: null, tail: null },
};
/** What a subscriber or the creator receives: premium, but readable. */
const premium: PostView = { ...free, access: "premium" };
/** What everyone else receives. */
const locked: PostView = { ...premium, unlocked: false, body: "", pick: free.pick && { ...free.pick, event: null, eventId: null, market: null, selection: null, line: null, odds: null, american: null, units: null, sportsbook: null, eventStart: null } };
const show = (post: PostView) => render(<QueryClientProvider client={new QueryClient()}><PickCard post={post} /></QueryClientProvider>);

test("shared premium picks stay locked even when the sharer can read them", () => {
  const shared = JSON.stringify(shareDetails(premium, "https://example.org"));
  for (const secret of ["Celtics", "Heat", "4.5", "110", "Spread", "DraftKings", "Rest edge"]) { expect(shared).not.toContain(secret); }
  expect(shareDetails(premium, "https://example.org")).toMatchObject({ title: "Premium NBA pick", url: "https://example.org/p/7", status: "PENDING" });
});

test("free picks share their terms, and hand-entered ones say they're unverified", () => {
  expect(shareDetails(free, "https://example.org").title).toBe("Boston Celtics -4.5 -110");
  expect(shareDetails({ ...free, selfReported: true }, "https://example.org").lines).toContain("Self-reported: odds not verified");
});

test("a locked pick offers a subscription, not its contents or its comments", async () => {
  show(locked);
  expect(await screen.findByRole("button", { name: "Subscribe to creator" })).toBeInTheDocument();
  expect(screen.queryByText(/Show comments/)).not.toBeInTheDocument();
});

test("a locked pick sells nothing while premium is coming soon", async () => {
  mockAccount.mockResolvedValueOnce({ signedIn: false, features: { premium: false } });
  show(locked);
  expect(await screen.findByText("Premium Picks are coming soon.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Subscribe/ })).not.toBeInTheDocument();
});

test("saves a free pick and shows results in words", async () => {
  mockSavePick.mockResolvedValue({ post: { ...free, saved: true } });
  show({ ...free, pick: free.pick && { ...free.pick, result: "loss", resultUnits: -1 } });
  expect(screen.getByText(/LOST -1.00u/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("button", { name: "Saved" })).toHaveAttribute("aria-pressed", "true");
  expect(mockSavePick).toHaveBeenCalledWith(7, true);
});

test("public profile and pick links open in Community", () => {
  expect(communityTarget("/u/Sharp_Sam/")).toEqual({ handle: "sharp_sam" });
  expect(communityTarget("/p/42")).toEqual({ postId: 42 });
  expect(communityTarget("/p/42abc")).toBeNull();
  expect(pageFromLocation({ hash: "", pathname: "/u/sharp_sam" })).toBe("Community");
  expect(pageFromLocation({ hash: "", pathname: "/creator-studio" })).toBe("Creator Studio");
});

test("reads only well-formed emailed account links", () => {
  expect(readAccountLink(`#reset=${"a".repeat(43)}`)).toEqual({ purpose: "reset", token: "a".repeat(43) });
  expect(readAccountLink("#reset=short")).toBeNull();
  expect(readAccountLink("#Stats")).toBeNull();
});
