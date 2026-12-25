/** A row of the member's saved history. One without an id is not in the account yet. */
export type HistoryRow = { id?: string; phrase: string; position: number };

/** What was pressed on a page, phrase by phrase: false for one taken out, true for one put back. */
export type Pressed = ReadonlyMap<string, boolean>;

/**
 * The account's rows with what was pressed on one page done to them. A phrase
 * put back goes after the one it follows on that page (`here`). Every other
 * row stays as the account has it, whether the page has seen it or not.
 */
export function carry(rows: readonly HistoryRow[], pressed: Pressed, here: readonly string[]): HistoryRow[] {
  const next = rows.filter((r) => pressed.get(r.phrase) !== false);
  here.forEach((phrase, i) => {
    if (!pressed.get(phrase) || next.some((r) => r.phrase === phrase)) return;
    let at = 0;
    for (let j = i - 1; j >= 0 && at === 0; j--) at = next.findIndex((r) => r.phrase === here[j]) + 1;
    next.splice(at, 0, { phrase, position: at > 0 ? next[at - 1].position + 1 : (next[0]?.position ?? 1) - 1 });
  });
  return next;
}
