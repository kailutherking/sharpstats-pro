import type { BookPrice, OddsSport, Selection } from "./oddsTypes";
import type { SlipLeg } from "./simTypes";

/** A bet slip leg for one sportsbook's price on an odds board selection. */
export function slipLegFor(sport: OddsSport, selection: Selection, price: BookPrice, event: string, bookName: string): Omit<SlipLeg, "stake"> {
  const subject = selection.participant ? `${selection.participant} ${selection.selection}` : selection.selection;
  const line = price.point === null ? "" : selection.type === "spread" ? ` ${price.point > 0 ? "+" : ""}${price.point === 0 ? "PK" : price.point}` : ` ${price.point}`;
  return {
    key: selection.id, kind: "market", sport, gameId: selection.gameId, selectionId: selection.id, book: price.book, american: price.american,
    label: `${subject}${line} · ${selection.marketLabel}`, event, bookName,
  };
}

/** The best-priced book for a selection, with its line. */
export function bestPrice(selection: Selection): BookPrice | null {
  if (!selection.best) { return null; }
  return selection.books.find((price) => price.book === selection.best!.book && price.priced) ?? null;
}
