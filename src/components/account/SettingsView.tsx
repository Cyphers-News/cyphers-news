"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { CursorSize } from "@/components/account/CursorSize";
import { DeleteAccount } from "@/components/account/DeleteAccount";
import { useCalc } from "@/components/calc/store";
import { historySync, useHistorySync } from "@/components/community/history-sync";
import { Confirm, PageHead } from "@/components/community/ui";
import {MediaPicker} from "../PersonalMedia";
import { RainControls } from "@/components/RainControls";
import { setPackInCycle, usePacksInCycle } from "@/components/mode-store";
import { useSession } from "@/components/session-store";
import { SignOutButton } from "@/components/SignOutButton";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { User } from "@supabase/supabase-js";
import { profile as profileApi } from "@/lib/community/api";
import type { FriendPolicy, ProfileSettings } from "@/lib/community/types";
import { EVERYONE, MEMBERS, NOTICE_URL, ORIGINAL_URL, SOURCE_URL } from "@/lib/membership";
import { PACKS } from "@/lib/nav";
import { PRIVACY_SHORT } from "@/lib/privacy-short";
import styles from "./settings.module.css";

/**
 * Settings: every choice about the account, made right here. A deck of lit
 * tiles, one per section, and one stage that shows the section picked
 * (settings.module.css): Appearance (the code rain, the
 * cursor size), Privacy (the switches themselves, saved as you press them,
 * and in four lines what is kept), Account (for a member: the email, how they
 * log in, linking Discord or Google, a new password, log out; folded in from
 * the profile's Account tab 16 Dec), Membership (what is free and what an
 * account adds), Your data (the history sync and a download of it)
 * and, for a member, Delete account in red, as three steps so no one press
 * can do it (components/account/DeleteAccount). The section is kept in the
 * address (#privacy, #delete…), so a link can open one; the older
 * #delete-account, #history and #your-data still land in the
 * right place. Reached from the menu by the member's picture and pinned at
 * the foot of the Spine.
 */

type SectionId = "appearance" | "membership" | "privacy" | "account" | "data" | "delete";

const SECTIONS: { id: SectionId; name: string; hint: string; a: string; b: string; icon: ReactNode; member?: boolean }[] = [
  { id: "appearance", name: "Appearance", hint: "Background · starterpacks · rain · cursor size", a: "#a2ff57", b: "#7fe7ff", icon: <EyeIcon /> },
  { id: "privacy", name: "Privacy", hint: "Who sees you", a: "#a9c2ff", b: "#7fe7ff", icon: <LockIcon /> },
  { id: "account", name: "Account", hint: "Email · log-in · password", a: "#7fe7ff", b: "#a2ff57", icon: <KeyIcon />, member: true },
  { id: "membership", name: "Membership", hint: "Free · what's included", a: "#ffd36b", b: "#a2ff57", icon: <StarIcon /> },
  { id: "data", name: "Your data", hint: "Sync · download", a: "#8dffd2", b: "#36d9ff", icon: <DataIcon /> },
  { id: "delete", name: "Delete account", hint: "Gone for good", a: "#ff5a6e", b: "#ff8fa3", icon: <BinIcon />, member: true },
];

/** Older links into Settings, and the address the delete check's email link comes back to. */
const ALIASES: Record<string, SectionId> = { "delete-account": "delete", history: "data", "your-data": "data" };

const HASH_EVENT = "cyphers:settings-section";

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener(HASH_EVENT, onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener(HASH_EVENT, onChange);
  };
}

function sectionOf(hash: string): SectionId {
  const h = hash.replace(/^#/, "");
  if (SECTIONS.some((s) => s.id === h)) return h as SectionId;
  return ALIASES[h] ?? "appearance";
}

/** Show a section, and keep it in the address without the page jumping to it. */
function openSection(id: SectionId) {
  window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}#${id}`);
  window.dispatchEvent(new Event(HASH_EVENT));
}

// the glow follows the pointer
const glow = (e: PointerEvent<HTMLElement>) => {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
};

export function SettingsView() {
  const s = useSession();
  const member = s.status === "in";
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash, () => "");
  const shown = SECTIONS.filter((x) => !x.member || member);
  const asked = sectionOf(hash);
  // Delete is for members: a visitor (once the sign-in has settled) sees Appearance instead
  const id = shown.some((x) => x.id === asked) || s.status === "loading" ? asked : "appearance";
  const cur = SECTIONS.find((x) => x.id === id) ?? SECTIONS[0];

  // on a phone the deck is one swipeable row: bring the picked tile into it
  const deckRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const deck = deckRef.current;
    const tile = document.getElementById(`settings-tab-${id}`);
    if (!deck || !tile || deck.scrollWidth <= deck.clientWidth) return;
    const left = deck.scrollLeft + tile.getBoundingClientRect().left - deck.getBoundingClientRect().left - 12;
    deck.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  }, [id]);

  // arrow keys move along the deck, as tabs do
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const at = shown.findIndex((x) => x.id === id);
    const next = shown[(at + step + shown.length) % shown.length];
    openSection(next.id);
    document.getElementById(`settings-tab-${next.id}`)?.focus();
  };

  return (
    <div className="flex flex-col gap-5 max-w-[1100px]">
      <PageHead kicker="Account" title="Settings" />

      <div className={styles.layout}>
        <div ref={deckRef} role="tablist" aria-label="Settings sections" aria-orientation="vertical" className={styles.deck}>
          {shown.map((x) => (
            <button
              key={x.id}
              id={`settings-tab-${x.id}`}
              type="button"
              role="tab"
              aria-selected={x.id === id}
              aria-controls="settings-stage"
              tabIndex={x.id === id ? 0 : -1}
              onClick={() => openSection(x.id)}
              onKeyDown={onKey}
              onPointerMove={glow}
              data-danger={x.id === "delete" || undefined}
              className={styles.tile}
              style={{ "--a": x.a, "--b": x.b } as CSSProperties}
            >
              <span className={styles.tileIcon}>{x.icon}</span>
              <span className={styles.tileText}>
                <span className={styles.tileName}>{x.name}</span>
                <span className={styles.tileHint}>{x.hint}</span>
              </span>
            </button>
          ))}
        </div>

        <section
          key={cur.id}
          id="settings-stage"
          role="tabpanel"
          aria-labelledby={`settings-tab-${cur.id}`}
          onPointerMove={glow}
          className={styles.stage}
          style={{ "--a": cur.a, "--b": cur.b } as CSSProperties}
        >
          <span aria-hidden="true" className={styles.mark}>
            {cur.icon}
          </span>
          <header className={styles.head}>
            <h2 className={styles.title}>{cur.name}</h2>
            <Note id={id} member={member} loading={s.status === "loading"} />
          </header>
          {id === "appearance" && <Appearance />}
          {id === "membership" && <Membership member={member} loading={s.status === "loading"} />}
          {id === "privacy" && <Privacy userId={s.userId} loading={s.status === "loading"} />}
          {id === "account" && (member ? <AccountDetails /> : <p className={styles.small}>Loading…</p>)}
          {id === "data" && <Data member={member} />}
          {id === "delete" &&
            (member ? (
              <div className={styles.blocks}>
                <div className={styles.block}>
                  <DeleteAccount />
                </div>
              </div>
            ) : (
              <p className={styles.small}>Loading…</p>
            ))}
        </section>
      </div>
    </div>
  );
}

/** One short line beside the section's name, in place of a paragraph above it. */
function Note({ id, member, loading }: { id: SectionId; member: boolean; loading: boolean }) {
  if (id === "data") return <DataNote />;
  const text =
    id === "appearance"
      ? "Kept in this browser"
      : id === "privacy"
        ? "Saved as you press"
        : id === "account"
          ? "Only you see this"
        : id === "membership" && !loading
          ? member
            ? "Your account is free · everything is on"
            : "Free for everyone · an account adds the rest"
          : null;
  return text ? <p className={styles.lede}>{text}</p> : null;
}

function DataNote() {
  const n = useCalc().history.length;
  return (
    <p className={styles.lede}>
      {n.toLocaleString("en-GB")} {n === 1 ? "phrase" : "phrases"} in your calculator history
    </p>
  );
}

/* ---- Appearance ------------------------------------------------------------ */

function Appearance() {
  return (
    <>
      <div className={styles.blocks}>
        <div className={styles.block}><MediaPicker kind="wallpaper" /></div>
        <PacksInCycle />
      </div>
      <div className={`${styles.blocks} ${styles.blocks2}`}>
        <div className={styles.block}>
          <h3 className={styles.blockTitle}>Code rain</h3>
          <RainControls />
        </div>
        <div className={styles.block}>
          <h3 className={styles.blockTitle}>Cursor size</h3>
          <CursorSize />
        </div>
      </div>
    </>
  );
}

/** Which starterpacks the ◆ button by the logo flips through: one tile each, kept in this browser (every pack stays in its ▾ list, and one always stays on). */
function PacksInCycle() {
  const inCycle = usePacksInCycle();
  return (
    <div className={styles.block}>
      <h3 className={styles.blockTitle}>Starterpacks</h3>
      <ul className={styles.flagGrid}>
        {PACKS.map((pack) => (
          <li key={pack.id}>
            <Switch tile tint={pack.light} label={pack.label} hint={pack.pages.map((pg) => pg.label).join(" · ")} on={inCycle.includes(pack.id)} onChange={(v) => setPackInCycle(pack.id, v)} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---- Account --------------------------------------------------------------- */

type AccountInfo = { id: string; email: string | null; providers: string[]; since: string };

const PROVIDER_NAMES: Record<string, string> = { email: "Email and password", discord: "Discord", google: "Google" };

/** The member's sign-in, seen by them only: email, how they log in, since when, their member ID; then link Discord or Google, a new password, log out. */
function AccountDetails() {
  const [info, setInfo] = useState<AccountInfo | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void supabaseBrowser()
      .auth.getUser()
      .then(({ data }: { data: { user: User | null } }) => {
        const u = data.user;
        if (!live || !u) return;
        setInfo({
          id: u.id,
          email: u.email ?? null,
          providers: [...new Set((u.identities ?? []).map((i) => i.provider))],
          since: new Date(u.created_at).toLocaleDateString("en-GB", { dateStyle: "long" }),
        });
      });
    return () => {
      live = false;
    };
  }, []);

  async function link(provider: "discord" | "google") {
    // back here afterwards (the sign-in callback keeps the #section)
    const next = encodeURIComponent("/settings#account");
    const { error } = await supabaseBrowser().auth.linkIdentity({ provider, options: { redirectTo: `${window.location.origin}/auth/callback?next=${next}` } });
    if (error) setNote(error.message);
  }

  if (!info) return <p className={styles.small}>Loading…</p>;
  const rows: [string, string, boolean?][] = [
    ["Email", info.email ?? "–"],
    ["Log in with", info.providers.length ? info.providers.map((x) => PROVIDER_NAMES[x] ?? x).join(", ") : "Email and password"],
    ["Member since", info.since],
    ["Member ID", info.id, true],
  ];
  return (
    <div className={`${styles.blocks} ${styles.blocks2}`}>
      <div className={styles.block}>
        <h3 className={styles.blockTitle}>Signed in</h3>
        <dl className={styles.rows}>
          {rows.map(([k, v, mono]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd data-mono={mono || undefined}>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className={styles.block}>
        <h3 className={styles.blockTitle}>Log-in</h3>
        <div className={styles.actions}>
          {!info.providers.includes("discord") && (
            <button type="button" onClick={() => void link("discord")} className={styles.next}>
              Link Discord
            </button>
          )}
          {!info.providers.includes("google") && (
            <button type="button" onClick={() => void link("google")} className={styles.next}>
              Link Google
            </button>
          )}
          <Link href="/forgot-password" className={styles.next}>
            Change password
          </Link>
          <SignOutButton className={styles.quiet} />
        </div>
        {note && (
          <p role="alert" className={styles.small}>
            {note}
          </p>
        )}
      </div>
    </div>
  );
}

/* ---- Membership ------------------------------------------------------------ */

function Membership({ member, loading }: { member: boolean; loading: boolean }) {
  return (
    <>
      <div className={`${styles.blocks} ${styles.blocks2}`}>
        <Checks title="Everyone" items={EVERYONE} on />
        <Checks title="With a free account" items={MEMBERS} on={member} />
      </div>
      {!member && !loading && (
        <div className={styles.actions}>
          <Link href="/signup" className={styles.next}>
            Join free
          </Link>
          <Link href="/login" className={styles.quiet}>
            Log in
          </Link>
        </div>
      )}
      <p className={styles.small}>
        No tiers, no card, no clock. The site’s own code is open source under GPL-2.0:{" "}
        <a href={SOURCE_URL} target="_blank" rel="noreferrer">
          the code
        </a>
        .{" "}
        <a href={ORIGINAL_URL} target="_blank" rel="noreferrer">
          The older calculator’s
        </a>{" "}
        is public too. Some parts are other people’s work,{" "}
        <a href={NOTICE_URL} target="_blank" rel="noreferrer">
          on other terms
        </a>
        .
      </p>
    </>
  );
}

function Checks({ title, items, on }: { title: string; items: string[]; on: boolean }) {
  return (
    <div className={styles.block}>
      <h3 className={styles.blockTitle}>{title}</h3>
      <ul className={styles.checks} data-on={on || undefined}>
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </div>
  );
}

/* ---- Privacy --------------------------------------------------------------- */

const POLICIES: { key: FriendPolicy; label: string; emoji: string }[] = [
  { key: "everyone", label: "Anyone", emoji: "🌍" },
  { key: "members", label: "Members", emoji: "🔑" },
  { key: "friends_of_friends", label: "Friends of friends", emoji: "👥" },
  { key: "nobody", label: "No one", emoji: "🚫" },
];

type Flag = "public_profile" | "show_online" | "show_last_active" | "show_mutuals" | "show_friend_count" | "forum_notifications";

/** What others can see of you: one tile each, and All on / All off sets the five at once. */
const SEEN: { key: Flag; label: string; hint: string }[] = [
  { key: "public_profile", label: "Public profile", hint: "Off: only friends can open it" },
  { key: "show_online", label: "Online now", hint: "The green dot by your name" },
  { key: "show_last_active", label: "Last active", hint: "When you were last here" },
  { key: "show_mutuals", label: "Mutual friends", hint: "Friends you share" },
  { key: "show_friend_count", label: "Friend count", hint: "How many friends you have" },
];

/** Not about who sees you, so apart from the five and left alone by All on / All off. */
const ALERTS: { key: Flag; label: string; hint: string }[] = [
  { key: "forum_notifications", label: "Lodge alerts", hint: "New topics and @mentions, under the bell" },
];

/** The five SEEN switches all set to one value, for All on / All off. */
function allSeen(on: boolean): Partial<Pick<ProfileSettings, Flag>> {
  return Object.fromEntries(SEEN.map((f) => [f.key, on]));
}

function Privacy({ userId, loading }: { userId: string | null; loading: boolean }) {
  // one box: the switches take the panel's whole width, so their tiles sit side by side (Lodge alerts the sixth, filling the gap), and What is kept goes under them
  return (
    <div className={styles.blocks}>
      {userId ? (
        <Switches userId={userId} />
      ) : (
        <div className={styles.block}>
          {loading ? <p className={styles.blockText}>Loading…</p> : <LogInFirst what="set who sees you" />}
          <Kept />
        </div>
      )}
    </div>
  );
}

/** Where your things are kept, in plain words, one line each (the policy's short version, shared with /privacy). */
function Kept() {
  return (
    <div className={styles.field}>
      <span className={styles.fieldName}>Where your stuff is kept</span>
      <ul className={styles.keptList}>
        {PRIVACY_SHORT.map((k) => (
          <li key={k.title}>
            <span aria-hidden="true" className={styles.keptEmoji}>
              {k.emoji}
            </span>
            <span>
              <b>{k.title}</b> {k.text}
            </span>
          </li>
        ))}
      </ul>
      <Link href="/privacy" className={styles.small}>
        📜 Read the full policy →
      </Link>
    </div>
  );
}

/** The privacy switches, the same ones as the profile's Privacy tab, saved to the profile as they change (and put back if the save fails). */
function Switches({ userId }: { userId: string }) {
  const [p, setP] = useState<ProfileSettings | null | undefined>(undefined);
  const [note, setNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const saving = useRef(0);

  useEffect(() => {
    let alive = true;
    profileApi.load(userId).then(
      (row) => alive && setP(row),
      (e: Error) => {
        if (!alive) return;
        setP(null);
        setNote({ tone: "bad", text: e.message });
      },
    );
    return () => {
      alive = false;
    };
  }, [userId]);

  const save = useCallback(
    async (fields: Partial<Pick<ProfileSettings, Flag | "friend_policy">>) => {
      if (!p) return;
      const before = p;
      setP({ ...p, ...fields });
      const n = ++saving.current;
      setNote(null);
      try {
        await profileApi.update(userId, fields);
        if (n === saving.current) setNote({ tone: "ok", text: "Saved" });
      } catch (e) {
        setP(before);
        setNote({ tone: "bad", text: (e as Error).message });
      }
    },
    [p, userId],
  );

  if (p === undefined) return <div className={styles.block}>Loading…</div>;
  if (p === null)
    return (
      <div className={styles.block}>
        <p className={styles.blockText}>Your switches didn&apos;t load{note ? `: ${note.text}` : "."}</p>
      </div>
    );
  const allOn = SEEN.every((f) => p[f.key]);
  const allOff = SEEN.every((f) => !p[f.key]);

  return (
    <div className={styles.block}>
      <h3 className={styles.blockTitle}>
        Who sees you
        {note && (
          <span className={styles.saved} data-tone={note.tone} role="status">
            {note.tone === "ok" ? `✓ ${note.text}` : note.text}
          </span>
        )}
      </h3>
      {/* bigger than the rest, so it is easy to see and press */}
      <div className={`${styles.field} ${styles.bigField}`}>
        <span className={styles.bigFieldName}>
          <span aria-hidden="true">🤝</span> Who can send you friend requests
        </span>
        <span className={`${styles.pills} ${styles.bigPills}`} role="radiogroup" aria-label="Who can send you a friend request">
          {POLICIES.map((o) => (
            <button key={o.key} type="button" role="radio" aria-checked={p.friend_policy === o.key} onClick={() => void save({ friend_policy: o.key })} className={`${styles.pill} ${styles.bigPill}`}>
              <span aria-hidden="true">{o.emoji}</span>
              {o.label}
            </button>
          ))}
        </span>
      </div>
      <div className={styles.field}>
        <span className={styles.fieldRow}>
          <span className={styles.fieldName}>What others see</span>
          <span className={styles.allBtns}>
            <button type="button" className={styles.allBtn} data-tone="on" disabled={allOn} onClick={() => void save(allSeen(true))}>
              All on
            </button>
            <button type="button" className={styles.allBtn} data-tone="off" disabled={allOff} onClick={() => void save(allSeen(false))}>
              All off
            </button>
          </span>
        </span>
        {/* Lodge alerts is the sixth tile, the same size as the five, so the grid has no gap: under Last active three across, under Mutual friends two across. All on / All off still leave it alone. */}
        <ul className={styles.flagGrid}>
          {[...SEEN, ...ALERTS].map((f) => (
            <li key={f.key}>
              <Switch tile label={f.label} hint={f.hint} on={p[f.key]} onChange={(v) => void save({ [f.key]: v })} />
            </li>
          ))}
        </ul>
      </div>
      <Kept />
    </div>
  );
}

/** One on/off switch: green and "On" when on, red and "Off" when off (the word so it never rests on colour alone). tile: drawn as a tile tinted by its state. tint: a tile in its own colour instead (a starterpack's light), only the switch green or red. */
function Switch({ label, hint, on, onChange, tile, tint }: { label: string; hint: string; on: boolean; onChange: (v: boolean) => void; tile?: boolean; tint?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      data-tint={tint ? "" : undefined}
      style={tint ? ({ "--tint": tint } as CSSProperties) : undefined}
      className={tile ? `${styles.switchRow} ${styles.flagTile}` : styles.switchRow}
    >
      <span className={styles.switchText}>
        <span className={styles.switchName}>{label}</span>
        <span className={styles.switchHint}>{hint}</span>
      </span>
      <span aria-hidden="true" className={styles.switchState}>
        {on ? "On" : "Off"}
      </span>
      <span aria-hidden="true" className={styles.switch}>
        <span className={styles.knob} />
      </span>
    </button>
  );
}

/* ---- Your data ------------------------------------------------------------- */

/** One CSV cell: quoted, and a phrase that a spreadsheet would run as a formula kept as text. */
function cell(v: string): string {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
}

function Data({ member }: { member: boolean }) {
  const s = useCalc();
  const sync = useHistorySync();
  const working = sync.status === "saving" || sync.status === "loading";
  const n = s.history.length;

  const download = () => {
    const csv = ["phrase", ...s.history.map(cell)].join("\r\n");
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `cyphers-history-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <>
      <div className={`${styles.blocks} ${styles.blocks2}`}>
        <div className={styles.block}>
          <h3 className={styles.blockTitle}>Download</h3>
          <p className={styles.blockText}>Every phrase, one per row, as a spreadsheet file.</p>
          <div className={styles.actions}>
            <button type="button" onClick={download} disabled={n === 0} className={styles.next}>
              Download history (.csv)
            </button>
          </div>
        </div>

        <div className={styles.block}>
          <h3 className={styles.blockTitle}>Sync to your account</h3>
          {member ? (
            <>
              <p className={styles.status}>
                <span aria-hidden="true" className={styles.statusDot} data-state={sync.status} />
                {sync.message || "Not syncing"}
                {sync.savedCount !== null && <span className={styles.statusNum}>{sync.savedCount.toLocaleString("en-GB")} saved</span>}
              </p>
              <Switch label="Automatic" hint="Every phrase you enter, on every device" on={sync.auto} onChange={(v) => historySync.setAuto(v)} />
              <div className={styles.actions}>
                <button type="button" onClick={() => void historySync.now()} disabled={working} className={styles.next}>
                  Sync now
                </button>
                <Confirm label="Clear saved copy" confirm="Clear the synced table? Your all-time archive in Saved is separate." danger className={styles.quiet} onConfirm={() => historySync.clearSaved()} />
              </div>
            </>
          ) : (
            <LogInFirst what="keep your history on every device" />
          )}
        </div>
      </div>
    </>
  );
}

function LogInFirst({ what }: { what: string }) {
  return (
    <p className={styles.blockText}>
      <Link href="/login?next=/settings">Log in</Link> or <Link href="/signup">join free</Link> to {what}.
    </p>
  );
}

/* ---- icons ----------------------------------------------------------------- */

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

function EyeIcon() {
  return (
    <Svg>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </Svg>
  );
}

function StarIcon() {
  return (
    <Svg>
      <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" />
    </Svg>
  );
}

function KeyIcon() {
  return (
    <Svg>
      <circle cx="8" cy="15" r="4" />
      <path d="M11 12l8-8M16 7l2 2M14 9l2 2" />
    </Svg>
  );
}

function LockIcon() {
  return (
    <Svg>
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3" />
    </Svg>
  );
}

function DataIcon() {
  return (
    <Svg>
      <ellipse cx="12" cy="6" rx="7" ry="2.8" />
      <path d="M5 6v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6" />
      <path d="M5 12v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-6" />
    </Svg>
  );
}

function BinIcon() {
  return (
    <Svg>
      <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" />
      <path d="M10 11v5.5M14 11v5.5" />
    </Svg>
  );
}
