import type { Mark } from "@/lib/year/label";
import type { Draft } from "./NoteEditor";

/** What was being written on a day: the note box's words and what goes with them, and the full editor when it was open. */
export type Unsaved = { text: string; yearly: boolean; mark: Mark | undefined; until: string | null; editor: Draft | null };
const NOTHING: Unsaved = { text: "", yearly: false, mark: undefined, until: null, editor: null };

/**
 * Words typed but not added yet, by day, for as long as the page is open: a
 * day that closes, or steps aside for Colours, gives them back when it opens
 * again (a note half typed was thrown away before).
 */
export function createUnsaved() {
  const days = new Map<string, Unsaved>();
  return {
    of: (day: string): Unsaved => days.get(day) ?? NOTHING,
    keep(day: string, patch: Partial<Unsaved>) {
      const next = { ...NOTHING, ...days.get(day), ...patch };
      if (next.text || next.editor) days.set(day, next);
      else days.delete(day);
    },
  };
}
export type UnsavedDays = ReturnType<typeof createUnsaved>;
