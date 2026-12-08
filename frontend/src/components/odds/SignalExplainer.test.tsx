import { fireEvent, render, screen, within } from "@testing-library/react";
import { SignalBadges, TierBadge } from "./OddsUi";
import type { SideSignals, SignalValidation } from "../../lib/oddsTypes";

const validation = (kind: "ev" | "steam", checks: SignalValidation["checks"]): SignalValidation => ({
  kind, valid: checks.every((check) => check.pass), checks, rejectedBy: checks.filter((check) => !check.pass).map((check) => check.check), checkedAt: "2026-11-08T19:00:00Z",
});

const signals: SideSignals = {
  steam: true, sharp: false, reverse: false, moves: 3, lastMoveAt: "2026-11-08T18:58:00Z",
  steamAssessment: {
    status: "steam", badge: true, direction: 1, books: ["betmgm", "draftkings", "fanduel"], opposingBooks: [], medianCents: 30, windowMinutes: 15,
    firstMoveAt: "2026-11-08T18:45:00Z", lastMoveAt: "2026-11-08T18:58:00Z",
    moves: [
      { book: "draftkings", fromAmerican: -110, toAmerican: -145, fromPoint: 15.5, toPoint: 15.5, cents: 35, probabilityDelta: 0.07, direction: 1, firstAt: "2026-11-08T18:45:00Z", lastAt: "2026-11-08T18:58:00Z" },
    ],
    reasons: ["3 books moved toward this side in 15 min"],
  },
};

describe("explainable signal badges", () => {
  it("opens the steam evidence: market, previous and current prices, books and checks", () => {
    render(<SignalBadges signals={signals} explain={{ title: "Dillon Brooks Over 15.5", subtitle: "Points", validation: validation("steam", [{ check: "steam_evidence", pass: true, detail: "3 books moved" }]) }} />);
    fireEvent.click(screen.getByRole("button", { name: /steam move/i }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Steam detected")).toBeInTheDocument();
    expect(within(dialog).getByText("Dillon Brooks Over 15.5 · Points")).toBeInTheDocument();
    expect(within(dialog).getByText("15.5 -110")).toBeInTheDocument();
    expect(within(dialog).getByText("15.5 -145")).toBeInTheDocument();
    expect(within(dialog).getByText("35¢ toward")).toBeInTheDocument();
    expect(within(dialog).getByText("Steam evidence")).toBeInTheDocument();
    expect(within(dialog).getByText(/does not assume a move means sharp money/)).toBeInTheDocument();
  });

  it("opens the EV calculation with the stated formula", () => {
    render(<TierBadge tier="elite" explain={{
      title: "Houston Rockets", book: "draftkings", american: 120, decimal: 2.2, fairProbability: 0.5, fairSource: "Pinnacle no-vig", ev: 0.1,
      validation: validation("ev", [{ check: "ev_math", pass: true, detail: "50.0% × 1.200 − 50.0% × 1 = 10.00%" }]),
    }} />);
    fireEvent.click(screen.getByRole("button"));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("EV = P(win) × net profit − P(lose) × stake")).toBeInTheDocument();
    expect(within(dialog).getByText(/= 50\.0% × 1\.200 − 50\.0% × 1 = \+10\.00% per unit staked/)).toBeInTheDocument();
    expect(within(dialog).getByText("EV calculation")).toBeInTheDocument();
  });

  it("keeps plain badges when no evidence is passed", () => {
    render(<SignalBadges signals={signals} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("STEAM")).toBeInTheDocument();
  });
});
