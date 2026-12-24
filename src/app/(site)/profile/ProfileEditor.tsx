"use client";
import {framePhoto} from "@/lib/uploads/frame-photo";

import { MemberView } from "../members/[id]/MemberView";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { members, phrases as phrasesApi, profile as api } from "@/lib/community/api";
import { shrinkImage } from "@/lib/community/image";
import { EMPTY_EXTRAS, MAX_LINKS, extras as extrasApi, schemaMissing, type ProfileExtras } from "@/lib/community/profile-extras";
import type { MemberProfile, PhraseRow, ProfileSettings, RoleOption } from "@/lib/community/types";
import { CYPHERS, CYPHER_BY_NAME } from "@/lib/cyphers/engine";
import { normalizeUsername } from "@/lib/username";
import { PhraseList } from "@/components/community/PhraseList";
import { Card, FeaturedCard, FeaturedStrip, LinksCard, LinksEditor, PhraseLine, PhrasePicker, PinnedCard, RoleChip, usePhraseRows } from "@/components/community/ProfileCards";
import { UpdatesFeed } from "@/components/community/UpdatesSection";
import { ProfileHero, type HeroStat } from "@/components/community/ProfileHero";
import { usePaged } from "@/components/community/use-paged";
import { Confirm, Notice, Tabs } from "@/components/community/ui";
import { inputClass, miniBtn, primaryBtn } from "@/components/form-styles";
import { UsernameField, type UsernameStatus } from "@/components/UsernameField";
import {MediaPicker,ProfileAvatar} from "@/components/PersonalMedia";
import { Panel } from "@/components/ui";
import { PICTURE_RULE } from "@/lib/uploads/rules";
import { PictureHeld } from "@/lib/uploads/client";

const MAX_ROLES = 5;
const MAX_FAVS = 4;
const IMAGE_TYPES = "image/png,image/jpeg,image/webp,image/gif";

type Account = { email: string | null; providers: string[]; since: string; tier: string };
type Section = "overview" | "phrases" | "favourites" | "about";
type Note = { tone: "ok" | "bad"; text: string };

/**
 * The tabs under the hero; on a phone the row scrolls. About (the username and
 * the links) is not a tab: Edit profile opens it. Privacy and Account went to
 * Settings (16 Dec), so the old ?tab=privacy and ?tab=account links go there.
 */
const SECTIONS: { key: Section; label: string }[] = [
  { key: "about", label: "Details" },
  { key: "overview", label: "Overview" },
  { key: "phrases", label: "Your phrases" },
  { key: "favourites", label: "Favourites" },
];
const IN_SETTINGS = new Set(["privacy", "account"]);

/** A button in the row of actions under the name. */
const actionBtn = "inline-flex items-center gap-[0.4em] bg-btn border border-line-ctrl text-ink-1 text-small font-semibold px-[0.9em] py-[0.45em] leading-control cursor-pointer hover:bg-btn-hover disabled:opacity-60 disabled:cursor-default";
/** A button laid over the banner. */
const overlayBtn = "inline-flex items-center gap-[0.4em] bg-page-base/70 border border-line-ctrl text-ink-1 text-tiny px-[0.7em] py-[0.35em] leading-control cursor-pointer hover:bg-page-base disabled:opacity-60 disabled:cursor-default";

/**
 * Legacy: the member's own profile, laid out as a profile page: the banner
 * and the avatar, the name and the numbers, the featured phrase, then the
 * overview in cards (the featured phrase in the favourite cyphers, the pinned
 * Top Picks, the latest phrases; the favourite cyphers, the interests, the
 * numbers), with the phrases and favourites behind the tabs and the username
 * and links behind Edit profile. Every change saves on its own, to the
 * same profiles row the original calculator reads, so both sites show the
 * same person.
 */
export function ProfileEditor({ userId, account, initial }: { userId: string; account: Account; initial: ProfileSettings | null }) {
  const tab = useSearchParams().get("tab");
  if (!tab) return <MemberView id={userId} viewer={userId} />;
  return <EditMode key={tab} userId={userId} account={account} initial={initial}/>;
}

function EditMode({ userId, account, initial }: { userId: string; account: Account; initial: ProfileSettings | null }) {
  const [p, setP] = useState<ProfileSettings | null>(initial);
  const [stats, setStats] = useState<MemberProfile | null>(null);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [x, setX] = useState<ProfileExtras>(EMPTY_EXTRAS);
  const [xMissing, setXMissing] = useState(false);
  // a link can open a tab (?tab=phrases) or the editor (?tab=about)
  const asked = useSearchParams().get("tab");
  const [section, setSection] = useState<Section>(() => (asked === "about" ? "about" : (SECTIONS.find((x) => x.key === asked)?.key ?? "overview")));
  const [picking, setPicking] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const [busyAvatar, setBusyAvatar] = useState(false);
  const [busyBanner, setBusyBanner] = useState(false);
  const avatarInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);
  const saving = useRef(0);
  const router = useRouter();
  const bad = useCallback((text: string) => setNote({ tone: "bad", text }), []);

  // the profile's old Privacy and Account tabs live in Settings now
  useEffect(() => {
    if (asked && IN_SETTINGS.has(asked)) window.location.replace(`/settings#${asked}`);
  }, [asked]);

  /** Open the editor (username, links) and bring it into view. */
  const editRef = useRef<HTMLDivElement>(null);
  const openEdit = () => {
    setSection("about");
    requestAnimationFrame(() => editRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  useEffect(() => {
    api.roles().then(setRoles).catch(() => setRoles([]));
    members.profile(userId).then(setStats).catch(() => setStats(null));
    if (!initial) api.load(userId).then(setP).catch((e) => bad((e as Error).message));
    extrasApi
      .loadOwn(userId)
      .then(setX)
      .catch((e: Error) => (schemaMissing(e.message) ? setXMissing(true) : bad(e.message)));
  }, [userId, initial, bad]);

  /** Save a few fields, showing them at once and putting them back if the database says no. */
  const save = useCallback(
    async (fields: Partial<Omit<ProfileSettings, "id" | "discord_avatar">>, done = "Saved") => {
      if (!p) return;
      const before = p;
      setP({ ...p, ...fields });
      const id = ++saving.current;
      try {
        await api.update(userId, fields);
        if (id === saving.current) setNote({ tone: "ok", text: done });
      } catch (e) {
        setP(before);
        bad((e as Error).message);
      }
    },
    [p, userId, bad],
  );

  /** The same for the banner, the featured phrase and the pins. */
  const saveX = useCallback(
    async (fields: Partial<ProfileExtras>, done = "Saved") => {
      const before = x;
      setX({ ...x, ...fields });
      const id = ++saving.current;
      try {
        await extrasApi.save(userId, fields);
        if (id === saving.current) setNote({ tone: "ok", text: done });
      } catch (e) {
        setX(before);
        bad((e as Error).message);
      }
    },
    [x, userId, bad],
  );

  async function pickAvatar(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return bad("Use a PNG, JPEG, WebP or GIF.");
    setBusyAvatar(true);
    try {
      const framed=await framePhoto(file,"avatar");if(!framed)return;
      const { blob } = await shrinkImage(framed, 512);
      const url = await api.uploadAvatar(userId, blob);
      setP((cur) => (cur ? { ...cur, avatar_url: url } : cur));
      setNote({ tone: "ok", text: "Picture saved" });
      router.refresh();
    } catch (e) {
      if (e instanceof PictureHeld) setNote({ tone: "ok", text: e.message });
      else bad((e as Error).message);
    } finally {
      setBusyAvatar(false);
      if (avatarInput.current) avatarInput.current.value = "";
    }
  }

  async function removeAvatar() {
    try {
      await api.removeAvatar(userId);
      setP((cur) => (cur ? { ...cur, avatar_url: null } : cur));
      setNote({ tone: "ok", text: "Picture removed" });
      router.refresh();
    } catch (e) {
      bad((e as Error).message);
    }
  }

  async function pickBanner(file: File | undefined) {
    if (!file) return;
    setBusyBanner(true);
    try {
      const framed=await framePhoto(file,"header");if(!framed)return;
      const url = await extrasApi.uploadBanner(userId, framed);
      setX((cur) => ({ ...cur, banner_url: url }));
      setNote({ tone: "ok", text: "Header saved" });
    } catch (e) {
      if (e instanceof PictureHeld) setNote({ tone: "ok", text: e.message });
      else bad((e as Error).message);
    } finally {
      setBusyBanner(false);
      if (bannerInput.current) bannerInput.current.value = "";
    }
  }

  async function removeBanner() {
    try {
      await extrasApi.removeBanner(userId);
      setX((cur) => ({ ...cur, banner_url: null }));
      setNote({ tone: "ok", text: "Header removed" });
    } catch (e) {
      bad((e as Error).message);
    }
  }

  const name = p?.username ?? account.email ?? "?";
  const avatar = p?.avatar_url ?? p?.discord_avatar ?? null;
  const favs = useMemo(() => p?.fav_ciphers ?? [], [p?.fav_ciphers]);
  const featuredPhrase = x.featured_phrase;
  const featuredIds = useMemo(() => (featuredPhrase ? [featuredPhrase] : []), [featuredPhrase]);
  const featured = usePhraseRows(featuredIds);

  const heroStats: HeroStat[] = [
    { value: stats?.submissions ?? "–", label: "published" },
    { value: stats?.rank ? `#${stats.rank}` : "–", label: "rank" },
    { value: stats?.friends ?? "–", label: "friends" },
    { value: account.since, label: "member since", labelFirst: true },
  ];

  const openPicker = () => setPicking((v) => !v);
  const [picRules, setPicRules] = useState(false);

  return (
    <div className="memberGlass flex flex-col gap-4 max-w-[1100px]">
      <input ref={avatarInput} type="file" accept={IMAGE_TYPES} className="hidden" onChange={(e) => pickAvatar(e.target.files?.[0])} />
      <input ref={bannerInput} type="file" accept={IMAGE_TYPES} className="hidden" onChange={(e) => pickBanner(e.target.files?.[0])} />

      <ProfileHero
        banner={x.banner_url}
        avatar={avatar}
        name={p?.username ?? "Choose a username"}
        stats={heroStats}
        avatarSlot={<ProfileAvatar id={userId} src={avatar} name={name} />}
        bannerActions={
          // everything for the two pictures is here: change, remove (✕, pressed twice), and the rules behind ⓘ
          <>
            <button type="button" onClick={() => avatarInput.current?.click()} disabled={busyAvatar} className={overlayBtn}>
              <span aria-hidden="true">⇪</span> {busyAvatar ? "Uploading…" : "Change photo"}
            </button>
            {p?.avatar_url && <Confirm label="✕" title="Remove the photo" confirm="Remove photo?" onConfirm={removeAvatar} className={`${overlayBtn} text-danger-text!`} />}
            <button type="button" onClick={() => bannerInput.current?.click()} disabled={busyBanner} className={overlayBtn}>
              <span aria-hidden="true">⇪</span> {busyBanner ? "Uploading…" : "Change header"}
            </button>
            {x.banner_url && <Confirm label="✕" title="Remove the header" confirm="Remove header?" onConfirm={removeBanner} className={`${overlayBtn} text-danger-text!`} />}
            <button type="button" onClick={() => setPicRules((v) => !v)} aria-expanded={picRules} aria-controls="picture-rules" title="Picture rules" aria-label="Picture rules" className={overlayBtn}>
              ⓘ
            </button>
            {picRules && (
              // a whole line of its own under the buttons, the note at its right end
              <div className="basis-full flex justify-end">
                <div id="picture-rules" role="note" className="max-w-[30em] flex flex-col gap-1 rounded-[10px] border border-line-ctrl bg-page-base/90 glass p-3 text-tiny text-ink-2">
                  <p className="m-0">PNG, JPEG, WebP or GIF (GIFs become still pictures). Each picture is resized and checked before it goes up: 512 px for the photo, 1600 px across for the header. Location and camera details are removed.</p>
                  <p className="m-0 text-ink-1">{PICTURE_RULE}</p>
                </div>
              </div>
            )}
          </>
        }
      >
        <Link href="/profile" className={actionBtn}>Done</Link>
        {note && (
          <span role="status" className={`text-tiny ${note.tone === "bad" ? "text-danger-text" : "text-ok-text"}`}>
            {note.text}
          </span>
        )}
      </ProfileHero>
<div className="surface-card p-4"><MediaPicker kind="video"/></div>

      {xMissing && <p className="m-0 text-tiny text-warn-1">The header, the featured phrase and the pins switch on once the profile columns are added: supabase/migrations/20261213150000_profile_banner_and_pins.sql.</p>}

      <FeaturedStrip row={featured.rows[0] ?? null} has={!!x.featured_phrase} canEdit picking={picking} onChoose={openPicker} onClear={() => saveX({ featured_phrase: null }, "Featured phrase cleared")} />
      {picking && (
        <PhrasePicker
          userId={userId}
          selected={featuredIds}
          max={1}
          labels={{ on: "Featured", off: "Feature" }}
          onPick={(row, on) => {
            void saveX({ featured_phrase: on ? row.submission_id : null }, on ? "Featured phrase saved" : "Featured phrase cleared");
            if (on) setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      )}

      <TabRow value={section} onChange={setSection} />

      {!p ? (
        <Notice>Loading your profile…</Notice>
      ) : section === "overview" ? (
        <div className="grid gap-4 desk:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
          <div className="flex flex-col gap-4 min-w-0">
            <FeaturedCard row={featured.rows[0] ?? null} has={!!x.featured_phrase} favs={favs} userId={userId} owner={userId} patch={featured.patch} canEdit onChoose={openPicker} onError={bad} />
            <UpdatesFeed userId={userId} author={userId} compose limit={3} title="Your updates" moreHref={`/sync?tab=updates&by=${userId}`} />
            <PinnedCard owner={userId} userId={userId} ids={x.pinned_phrases} canEdit onChange={(ids) => void saveX({ pinned_phrases: ids }, ids.length > x.pinned_phrases.length ? "Pinned" : "Unpinned")} onError={bad} />
            <LatestCard userId={userId} onAll={() => setSection("phrases")} onError={bad} />
          </div>
          <div className="flex flex-col gap-4 min-w-0">
            <LinksCard links={x.links} canEdit onEdit={openEdit} />
            <Card
              title="Favourite cyphers"
              tag="Pinned"
              action={
                <button type="button" onClick={() => setSection("favourites")} className={miniBtn}>
                  Edit
                </button>
              }
            >
              {favs.length ? (
                <div className="flex flex-wrap gap-1">
                  {favs.map((n) => (
                    <span key={n} className="inline-flex items-center border border-line-ctrl bg-btn px-[0.6em] py-[0.25em] text-small font-semibold" style={{ color: CYPHER_BY_NAME.get(n)?.colour }}>
                      {n}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="m-0 text-small text-ink-3">Pin the cyphers you read in. Up to {MAX_FAVS}.</p>
              )}
            </Card>
            <Card
              title="What you are into"
              action={
                <button type="button" onClick={() => setSection("favourites")} className={miniBtn}>
                  Edit
                </button>
              }
            >
              {(p.roles ?? []).length ? (
                <div className="flex flex-wrap gap-[6px]">
                  {(p.roles ?? []).map((k) => (
                    <RoleChip key={k} id={k} options={roles} />
                  ))}
                </div>
              ) : (
                <p className="m-0 text-small text-ink-3">Say what you are here for. Up to {MAX_ROLES}.</p>
              )}
            </Card>
            <NumbersCard stats={stats} />
          </div>
        </div>
      ) : section === "phrases" ? (
        <OwnPhrases userId={userId} />
      ) : section === "favourites" ? (
        <>
          <Panel title={`Favourite cyphers · up to ${MAX_FAVS}`}>
            <FavPicker value={favs} onChange={(v) => save({ fav_ciphers: v }, "Favourites saved")} />
          </Panel>
          <Panel title={`What you are into · up to ${MAX_ROLES}`}>
            <RolePicker options={roles} value={p.roles ?? []} onChange={(v) => save({ roles: v }, "Roles saved")} />
          </Panel>
        </>
      ) : section === "about" ? (
        <div ref={editRef} className="flex flex-col gap-4 scroll-mt-24">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="display m-0 text-[1.9rem] leading-none">Edit profile</h2>
            <span className="text-small text-ink-3">Each part saves on its own</span>
            <button type="button" onClick={() => router.push("/profile")} className={`${actionBtn} ml-auto`}>
              Done
            </button>
          </div>
          <Panel title="Username">
            <UsernameEditor current={p.username} onSaved={(u) => setP({ ...p, username: u })} onNote={setNote} />
          </Panel>
          <Panel title={`Links · up to ${MAX_LINKS}`}>
            <p className="m-0 mb-3 text-small text-ink-3">Your sites and socials, shown on your page. Addresses start with https://.</p>
            <LinksEditor key={JSON.stringify(x.links)} value={x.links} onSave={(links) => void saveX({ links }, "Links saved")} />
          </Panel>
        </div>
      ) : null}
    </div>
  );
}

/** The row of tabs: plain words with a green line under the one that is on. On a phone it scrolls sideways, its scrollbar hidden. */
function TabRow({ value, onChange }: { value: Section; onChange: (s: Section) => void }) {
  return (
    <div role="tablist" aria-label="Profile sections" className="flex items-end gap-x-5 overflow-x-auto border-b border-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {SECTIONS.map((s) => (
        <button
          key={s.key}
          role="tab"
          type="button"
          aria-selected={value === s.key}
          onClick={() => onChange(s.key)}
          className={`shrink-0 bg-transparent border-b-2 -mb-px px-0 pt-1 pb-[0.6em] text-small font-semibold whitespace-nowrap cursor-pointer transition-colors ${
            value === s.key ? "text-ink-1 border-primary" : "text-ink-3 border-transparent hover:text-ink-1"
          }`}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}

/** The member's newest phrases, five of them, with the way to the rest. */
function LatestCard({ userId, onAll, onError }: { userId: string; onAll: () => void; onError: (m: string) => void }) {
  const fetcher = useCallback((cursor: unknown) => phrasesApi.byContributor(userId, "recent", cursor, 5), [userId]);
  const list = usePaged<PhraseRow>(fetcher);
  return (
    <Card
      title="Latest published"
      action={
        <button type="button" onClick={onAll} className={miniBtn}>
          All your phrases{list.total !== null ? ` · ${list.total}` : ""}
        </button>
      }
    >
      {list.error && <p className="m-0 text-tiny text-danger-text">{list.error}</p>}
      {!list.busy && !list.error && list.rows.length === 0 ? (
        <p className="m-0 text-small text-ink-3">Nothing published yet. Publish from News.</p>
      ) : (
        <ul className="m-0 p-0 list-none">
          {list.rows.slice(0, 5).map((row) => (
            <PhraseLine key={row.submission_id} row={row} userId={userId} owner={userId} patch={list.patch} onError={onError} />
          ))}
        </ul>
      )}
    </Card>
  );
}

/** The numbers member_profile keeps, counted live. */
function NumbersCard({ stats }: { stats: MemberProfile | null }) {
  const rows: [string, string | number][] = [
    ["Published", stats?.submissions ?? "–"],
    ["Rank", stats?.rank ? `#${stats.rank}` : "–"],
    ["Friends", stats?.friends ?? "–"],
    ["Cyphers used", stats?.ciphers_used ?? "–"],
    ["Reactions received", stats?.reactions_received ?? "–"],
    ["Best phrase", stats?.top_phrase_reactions ?? "–"],
  ];
  return (
    <Card title="Your numbers">
      <p className="m-0 -mt-2 text-tiny text-ink-3">Counted live.</p>
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3">
        {rows.map(([k, v]) => (
          <div key={k} className="border-t border-line pt-2">
            <dt className="microcap">{k}</dt>
            <dd className="m-0 font-mono text-value text-ink-1 leading-none mt-[0.2em]">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function UsernameEditor({ current, onSaved, onNote }: { current: string | null; onSaved: (u: string) => void; onNote: (n: Note) => void }) {
  const [value, setValue] = useState(current ?? "");
  const [status, setStatus] = useState<UsernameStatus>("idle");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const name = normalizeUsername(value);
  const unchanged = name === (current ?? "");
  const onStatus = useCallback((s: UsernameStatus) => setStatus(s), []);

  async function submit() {
    setBusy(true);
    try {
      const { error } = await supabaseBrowser().from("profiles").update({ username: name }).eq("id", (await supabaseBrowser().auth.getUser()).data.user?.id ?? "");
      if (error) throw new Error(error.message);
      onSaved(name);
      onNote({ tone: "ok", text: "Username saved" });
      router.refresh();
    } catch (e) {
      onNote({ tone: "bad", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 max-w-[28em]">
      <UsernameField value={value} onChange={setValue} onStatus={onStatus} />
      <div className="flex items-center gap-3">
        <button type="button" onClick={submit} disabled={busy || unchanged || status !== "ok"} className={primaryBtn}>
          {busy ? "Saving…" : "Save username"}
        </button>
        <span className="text-tiny text-ink-3">Your name in the feed, chat and forum.</span>
      </div>
    </div>
  );
}

function RolePicker({ options, value, onChange }: { options: RoleOption[]; value: string[]; onChange: (v: string[]) => void }) {
  const full = value.length >= MAX_ROLES;
  return (
    <div className="flex flex-wrap gap-1">
      {options.map((o) => {
        const on = value.includes(o.key);
        return (
          <button
            key={o.key}
            type="button"
            aria-pressed={on}
            disabled={!on && full}
            onClick={() => onChange(on ? value.filter((k) => k !== o.key) : [...value, o.key])}
            className={`${miniBtn} ${on ? "bg-btn-active text-ink-1 border-ok-border" : ""} disabled:opacity-50 disabled:cursor-default`}
          >
            <span aria-hidden="true">{o.emoji}</span>&nbsp;{o.label}
          </button>
        );
      })}
      {options.length === 0 && <span className="text-tiny text-ink-3">Loading…</span>}
    </div>
  );
}

function FavPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState("");
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return CYPHERS.filter((c) => c.name.toLowerCase().includes(t) && !value.includes(c.name)).slice(0, 8);
  }, [q, value]);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1 min-h-[1.8em]">
        {value.map((n) => (
          <button key={n} type="button" onClick={() => onChange(value.filter((x) => x !== n))} title="Remove" className={`${miniBtn} bg-btn-active`} style={{ color: CYPHER_BY_NAME.get(n)?.colour }}>
            {n} <span className="text-ink-4">×</span>
          </button>
        ))}
        {value.length === 0 && <span className="text-tiny text-ink-3">None yet. Search below.</span>}
      </div>
      {value.length < MAX_FAVS && (
        <div className="relative max-w-[22em]">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a cypher" aria-label="Find a cypher" className={inputClass} />
          {matches.length > 0 && (
            <ul className="absolute left-0 right-0 top-full z-10 m-0 p-0 list-none border border-line bg-menu-2 max-h-[14em] overflow-y-auto">
              {matches.map((c) => (
                <li key={c.name}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange([...value, c.name]);
                      setQ("");
                    }}
                    className="w-full text-left bg-transparent border-0 px-3 py-[0.35em] text-small hover:bg-btn-hover cursor-pointer"
                    style={{ color: c.colour }}
                  >
                    {c.name} <span className="text-ink-4 text-tiny">· {c.cat}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function OwnPhrases({ userId }: { userId: string }) {
  const [order, setOrder] = useState<"recent" | "top" | "az" | "value">("recent");
  const fetcher = useCallback((cursor: unknown) => phrasesApi.byContributor(userId, order, cursor), [userId, order]);
  const list = usePaged<PhraseRow>(fetcher);
  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="microcap m-0">Published{list.total !== null ? ` · ${list.total}` : ""}</p>
        <Tabs
          label="Order"
          value={order}
          onChange={setOrder}
          items={[
            { key: "recent", label: "Recent" },
            { key: "top", label: "Most reacted" },
            { key: "az", label: "A to Z" },
            { key: "value", label: "By value" },
          ]}
        />
      </div>
      {list.error && <Notice tone="bad">{list.error}</Notice>}
      <PhraseList noContributor rows={list.rows} userId={userId} patch={list.patch} hasMore={list.hasMore} busy={list.busy} more={list.more} failed={list.error !== null} empty="Nothing published yet. Publish from News." />
    </section>
  );
}
