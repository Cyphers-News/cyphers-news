import { dex, type DexEntry } from "@/components/dex/dex-store";
import { kept, type KeptDate } from "@/components/dates/kept-store";
import { saved, type Saved } from "@/lib/reports/saved";
import { cleanLogEntry, log, type LogEntry } from "@/components/log/log-store";
import { cleanSaved, keyOf, savedPhrases, SAVED_PHRASE_MAX, type SavedPhrase } from "@/components/community/saved-store";
import { cut } from "@/lib/cut";
import { joinCopies } from "@/lib/tarot/note";
import { createListSync, stampOf } from "./sync";

/**
 * The lists saved to the member's account, each to its own table
 * (supabase/migrations/20261214070000_dex_dates_reports.sql,
 * 20261215020000_log_entries.sql and 20261217100000_saved_phrases.sql). Started and stopped with the session by
 * MemberRuntime.
 */

const now = () => new Date().toISOString();
const when = (v: string) => stampOf(v) || now();

type DexRow = { user_id: string; n: number; title: string; notes: string; added_at: string; updated_at: string };

export const dexSync = createListSync<DexEntry, DexRow>({
  store: "dex",
  table: "dex_entries",
  keyColumn: "n",
  noun: "your caught numbers",
  key: (e) => String(e.n),
  stamp: (e) => e.updated || e.added,
  toRow: (e, uid) => ({ user_id: uid, n: e.n, title: cut(e.title, 80), notes: cut(e.notes, 4000), added_at: when(e.added), updated_at: when(e.updated || e.added) }),
  fromRow: (r) => (Number.isInteger(Number(r.n)) ? { n: Number(r.n), title: r.title ?? "", notes: r.notes ?? "", added: stampOf(r.added_at), updated: stampOf(r.updated_at) } : null),
  pushable: (e) => Number.isInteger(e.n) && e.n >= 0 && e.n <= 9_999_999,
  source: { all: dex.all, reread: dex.reread, subscribe: dex.subscribe, replace: dex.replace },
});

type DateRow = { user_id: string; id: string; day: string; label: string; added_at: string; updated_at: string };
const DAY = /^-?[0-9]{4,6}-[0-9]{2}-[0-9]{2}$/;

export const datesSync = createListSync<KeptDate, DateRow>({
  store: "dates",
  table: "kept_dates",
  keyColumn: "id",
  noun: "your kept dates",
  key: (k) => k.id,
  stamp: (k) => k.updated || k.added,
  toRow: (k, uid) => ({ user_id: uid, id: k.id, day: k.iso, label: cut(k.label, 80), added_at: when(k.added), updated_at: when(k.updated || k.added) }),
  fromRow: (r) => (r.id && DAY.test(r.day) ? { id: r.id, iso: r.day, label: r.label ?? "", added: stampOf(r.added_at), updated: stampOf(r.updated_at) } : null),
  pushable: (k) => k.id.length > 0 && k.id.length <= 64 && DAY.test(k.iso),
  source: {
    all: kept.all,
    reread: kept.reread,
    subscribe: kept.subscribe,
    // in the order they were kept, as the page has always listed them
    replace: (next) => kept.replace([...next].sort((x, y) => (stampOf(x.added) || "").localeCompare(stampOf(y.added) || ""))),
  },
});

type ReportRow = { user_id: string; id: string; kind: string; title: string; subtitle: string; body: string; saved_at: string };

export const reportsSync = createListSync<Saved, ReportRow>({
  store: "reports",
  table: "saved_reports",
  keyColumn: "id",
  noun: "your saved reports",
  key: (s) => s.id,
  // A saved report is kept or removed; only a logged tarot reading's name and
  // note change later. An edit stamps it newer than the account copy, so it is
  // pushed; the row has no time of its own for that. So the stamp comes off
  // again once the account has the edit: left on, this browser would put its
  // copy back over what another device wrote since, at every visit.
  stamp: (s) => s.editedAt ?? s.savedAt,
  sent: (s) => ({ ...s, editedAt: undefined, was: undefined }),
  merge: (here, there, from) => {
    if (!here.editedAt || here.kind !== "tarot") return here.editedAt ? here : there;
    const both = joinCopies(there, here, from ?? here.was);
    if (both.title === there.title && both.text === there.text) return there;
    return { ...there, ...both, editedAt: here.editedAt, was: { title: there.title, text: there.text } };
  },
  toRow: (s, uid) => ({ user_id: uid, id: s.id, kind: cut(s.kind, 40), title: cut(s.title, 200), subtitle: cut(s.subtitle, 400), body: cut(s.text, 60000), saved_at: when(s.savedAt) }),
  fromRow: (r) => (r.id && r.kind ? { id: r.id, kind: r.kind, title: r.title ?? "", subtitle: r.subtitle ?? "", text: r.body ?? "", savedAt: stampOf(r.saved_at) } : null),
  pushable: (s) => s.id.length > 0 && s.id.length <= 40 && s.kind.length > 0,
  source: { all: saved.all, reread: saved.reread, subscribe: saved.subscribe, replace: saved.replace },
});

type LogRow = { user_id: string; id: string; seen_at: string; what: string; n: number | string | null; kind: string; place: string; note: string; mood: string; added_at: string; updated_at: string };
const SEEN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export const logSync = createListSync<LogEntry, LogRow>({
  store: "log",
  table: "log_entries",
  keyColumn: "id",
  noun: "your sightings",
  key: (e) => e.id,
  stamp: (e) => e.updated || e.added,
  toRow: (e, uid) => ({ user_id: uid, id: e.id, seen_at: e.at, what: cut(e.what, 200), n: e.n, kind: e.kind, place: cut(e.where, 120), note: cut(e.note, 4000), mood: e.mood, added_at: when(e.added), updated_at: when(e.updated || e.added) }),
  // the Log's own check: a row it would refuse is skipped, not pushed back or removed
  fromRow: (r) => (r.id && SEEN.test(r.seen_at) ? cleanLogEntry({ id: r.id, at: r.seen_at, what: r.what ?? "", n: r.n === null || r.n === undefined ? null : Number(r.n), kind: r.kind, where: r.place ?? "", note: r.note ?? "", mood: r.mood ?? "", added: stampOf(r.added_at), updated: stampOf(r.updated_at) }) : null),
  pushable: (e) => e.id.length > 0 && e.id.length <= 40 && SEEN.test(e.at) && (e.n === null || (Number.isInteger(e.n) && e.n >= 0 && e.n <= 9_999_999_999)),
  source: { all: log.all, reread: log.reread, subscribe: log.subscribe, replace: log.replace },
});

type SavedRow = { user_id: string; phrase_key: string; phrase: string; saved_from: string; added_at: string };

export const savedSync = createListSync<SavedPhrase, SavedRow>({
  store: "saved",
  table: "saved_phrases",
  keyColumn: "phrase_key",
  noun: "what you save",
  key: (e) => e.key,
  // a saved phrase is kept or taken out, never edited
  stamp: (e) => e.added,
  toRow: (e, uid) => ({ user_id: uid, phrase_key: e.key, phrase: e.phrase, saved_from: cut(e.by, 80), added_at: when(e.added) }),
  fromRow: (r) => {
    const e = cleanSaved({ phrase: r.phrase, by: r.saved_from ?? "", added: stampOf(r.added_at) });
    // the row's key names it; one whose phrase no longer gives that key is skipped
    return e && e.key === r.phrase_key ? e : null;
  },
  pushable: (e) => e.phrase.length > 0 && e.phrase.length <= SAVED_PHRASE_MAX && e.key === keyOf(e.phrase),
  source: { all: savedPhrases.all, reread: savedPhrases.reread, subscribe: savedPhrases.subscribe, replace: savedPhrases.replace },
});

export const accountLists = [dexSync, datesSync, reportsSync, logSync, savedSync];
