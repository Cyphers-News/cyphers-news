"use client";

import { StoryComposer } from "@/components/social/StoryComposer";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { members, phrases as api, profile as profileApi } from "@/lib/community/api";
import { extras as extrasApi, type ProfileExtras } from "@/lib/community/profile-extras";
import type { MemberProfile, PhraseRow, RoleOption } from "@/lib/community/types";
import { isOnline, timeAgo } from "@/lib/community/time";
import { CYPHER_BY_NAME } from "@/lib/cyphers/engine";
import { FriendButton } from "@/components/community/FriendButton";
import { PhraseList } from "@/components/community/PhraseList";
import { Card, FeaturedCard, FeaturedStrip, LinksCard, PinnedCard, RoleChip, usePhraseRows } from "@/components/community/ProfileCards";
import { CreatorProjects } from "@/components/social/CreatorProjects";
import { UpdatesFeed } from "@/components/community/UpdatesSection";
import {ProfileAvatar} from "@/components/PersonalMedia";
import { ProfileHero, type HeroStat } from "@/components/community/ProfileHero";
import { ReportForm } from "@/components/community/ReportForm";
import { usePaged } from "@/components/community/use-paged";
import { Confirm, Notice, Skeleton, Tabs } from "@/components/community/ui";
import { miniBtn } from "@/components/form-styles";
import { ReportContent } from "@/components/community/ReportContent";
import { ReportPicture } from "@/components/community/ReportPicture";

type Order = "recent" | "top" | "az" | "value";

/**
 * A member's page as others see it: the banner and the avatar, the name and
 * the numbers, where you two stand, their featured phrase, then their pinned
 * Top Picks and everything they published beside their favourite cyphers,
 * their interests and their numbers.
 */
export function MemberView({ id, viewer }: { id: string; viewer: string }) {
  const [p, setP] = useState<MemberProfile | null | undefined>(undefined);
  const [x, setX] = useState<ProfileExtras | null>(null);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reportingPic, setReportingPic] = useState(false);
  const [story, setStory] = useState(false);
  const [reportingLinks, setReportingLinks] = useState(false);
  const [order, setOrder] = useState<Order>("recent");

  const load = useCallback(() => {
    members
      .profile(id)
      .then(setP)
      .catch((e) => setError((e as Error).message));
    extrasApi
      .ofMember(id)
      .then(setX)
      .catch(() => setX(null));
  }, [id]);
  useEffect(load, [load]);
  useEffect(() => {
    profileApi.roles().then(setRoles).catch(() => setRoles([]));
  }, []);

  const fetcher = useCallback((cursor: unknown) => api.byContributor(id, order, cursor), [id, order]);
  const list = usePaged<PhraseRow>(fetcher);
  const featuredPhrase = x?.featured_phrase ?? null;
  const featuredIds = useMemo(() => (featuredPhrase ? [featuredPhrase] : []), [featuredPhrase]);
  const featured = usePhraseRows(featuredIds);

  if (error) return <Notice tone="bad">{error}</Notice>;
  if (p === undefined) return <Skeleton rows={4} />;
  if (p === null)
    return (
      <div className="max-w-[760px]">
        <Notice>This member keeps their profile private.</Notice>
        {id === viewer && <Link className={miniBtn} href="/profile?tab=about">Edit profile</Link>}
      </div>
    );

  const online = isOnline(p.last_active_at);
  const heroStats: HeroStat[] = [
    ...(p.username ? ([{ value: `@${p.username}`, label: "" }] as HeroStat[]) : []),
    { value: p.submissions, label: "published" },
    { value: p.rank ? `#${p.rank}` : "–", label: "rank" },
    ...(p.friends !== null ? ([{ value: p.friends, label: "friends" }] as HeroStat[]) : []),
    { value: new Date(p.joined_at).toLocaleDateString("en-GB", { month: "short", year: "numeric" }), label: "joined", labelFirst: true },
  ];
  const numbers: [string, string | number][] = [
    ["Published", p.submissions],
    ["Rank", p.rank ? `#${p.rank}` : "–"],
    ["Cyphers used", p.ciphers_used],
    ["Reactions", p.reactions_received],
    ["Best phrase", p.top_phrase_reactions],
    ...(p.friends !== null ? ([["Friends", p.friends]] as [string, number][]) : []),
  ];
  const kicker = (
    <>
      Member{p.is_admin ? " · admin" : ""}
      {online ? " · online" : p.last_active_at ? ` · active ${timeAgo(p.last_active_at)}` : ""}
      {p.mutuals ? ` · ${p.mutuals} mutual` : ""}
    </>
  );

  return (
    <div className="memberGlass flex flex-col gap-4 max-w-[1100px]">
      <ProfileHero avatarSlot={<ProfileAvatar id={id} src={p.avatar} name={p.display_name}/>} banner={x?.banner_url ?? null} avatar={p.avatar} name={p.display_name} kicker={kicker} stats={heroStats}>
        {p.id!==viewer && p.state!=="blocked" && <Link className={miniBtn} href={`/discover?maker=${p.id}` as never}>＋ Add their project</Link>}
        {id === viewer ? <>
          <Link className={miniBtn} href="/profile?tab=about">Edit profile</Link>
          <button className={miniBtn + " text-primary"} type="button" onClick={() => setStory(true)}>+ Add story</button>
        </> : <FriendButton id={p.id} state={p.state} onChange={(st) => setP({ ...p, state: st })} />}
        {p.state !== "self" && (
          <span className="flex gap-1">
            <button type="button" onClick={() => setReporting((r) => !r)} className={miniBtn}>
              Report
            </button>
            {(p.avatar || x?.banner_url) && (
              <button type="button" onClick={() => setReportingPic((r) => !r)} className={miniBtn}>
                Report picture
              </button>
            )}
            {x && x.links.length > 0 && (
              <button type="button" onClick={() => setReportingLinks((r) => !r)} className={miniBtn}>
                Report links
              </button>
            )}
            {p.state === "blocked" ? (
              <button type="button" onClick={() => members.unblock(p.id).then(load)} className={miniBtn}>
                Unblock
              </button>
            ) : (
              <Confirm label="Block" confirm="Block them?" danger onConfirm={() => members.block(p.id).then(load)} />
            )}
          </span>
        )}
        {note && (
          <span role="status" className={note === "Story shared on Sync." ? "text-tiny text-primary" : "text-tiny text-danger-text"}>
            {note}
          </span>
        )}
      </ProfileHero>
      {story && id === viewer && <StoryComposer onClose={() => setStory(false)} onPosted={() => {setStory(false); setNote("Story shared on Sync.");}} />}
      {reporting && <ReportForm target={p.id} onDone={() => setReporting(false)} />}
      {reportingLinks && <ReportContent kind="profile" target={p.id} onDone={() => setReportingLinks(false)} />}
      {reportingPic && (
        <ReportPicture
          target={p.id}
          pictures={[
            ...(p.avatar ? [{ kind: "avatar" as const, url: p.avatar, label: "Profile picture" }] : []),
            ...(x?.banner_url ? [{ kind: "banner" as const, url: x.banner_url, label: "Header" }] : []),
          ]}
          onDone={() => setReportingPic(false)}
        />
      )}

      {p.state !== "blocked" && <CreatorProjects key={p.id} maker={p.id} own={p.id === viewer} />}
      {x?.featured_phrase && <FeaturedStrip row={featured.rows[0] ?? null} has canEdit={false} />}

      <div className="grid gap-4 desk:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
        <div className="flex flex-col gap-4 min-w-0">
          {x?.featured_phrase && <FeaturedCard row={featured.rows[0] ?? null} has favs={p.fav_ciphers} userId={viewer} owner={p.id} patch={featured.patch} canEdit={false} onError={setNote} />}
          {x && x.pinned_phrases.length > 0 && <PinnedCard owner={p.id} userId={viewer} ids={x.pinned_phrases} canEdit={false} onError={setNote} />}
          <UpdatesFeed userId={viewer} author={p.id} compose={false} limit={5} title="Updates" moreHref={`/sync?tab=updates&by=${p.id}`} />
          <section className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="microcap m-0">Published phrases{list.total !== null ? ` · ${list.total}` : ""}</p>
              <Tabs<Order>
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
            <PhraseList noContributor owner={p.display_name} rows={list.rows} userId={viewer} patch={list.patch} hasMore={list.hasMore} busy={list.busy} more={list.more} failed={list.error !== null} empty={p.state === "self" ? "You have not published a phrase yet. Do it from News." : "Nothing published yet."} />
          </section>
        </div>

        <div className="flex flex-col gap-4 min-w-0">
          {x && x.links.length > 0 && <LinksCard links={x.links} canEdit={false} />}
          <Card title="Favourite cyphers" tag={p.fav_ciphers.length ? "Pinned" : undefined}>
            {p.fav_ciphers.length ? (
              <div className="flex flex-wrap gap-1">
                {p.fav_ciphers.map((c) => (
                  <span key={c} className="inline-flex items-center border border-line-ctrl bg-btn px-[0.6em] py-[0.25em] text-small font-semibold" style={{ color: CYPHER_BY_NAME.get(c)?.colour }}>
                    {c}
                  </span>
                ))}
              </div>
            ) : (
              <p className="m-0 text-small text-ink-3">None pinned yet.</p>
            )}
          </Card>
          <Card title="Into">
            {p.roles.length ? (
              <div className="flex flex-wrap gap-[6px]">
                {p.roles.map((k) => (
                  <RoleChip key={k} id={k} options={roles} />
                ))}
              </div>
            ) : (
              <p className="m-0 text-small text-ink-3">Nothing said yet.</p>
            )}
          </Card>
          <Card title="Numbers">
            <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3">
              {numbers.map(([k, v]) => (
                <div key={k} className="border-t border-line pt-2">
                  <dt className="microcap">{k}</dt>
                  <dd className="m-0 font-mono text-value text-ink-1 leading-none mt-[0.2em]">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
