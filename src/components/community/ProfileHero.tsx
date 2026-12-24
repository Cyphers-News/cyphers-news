"use client";

import type { ReactNode } from "react";
import { Avatar } from "@/components/ui";

/** One number under the name: "33 published", or with labelFirst "member since 3 August 2026". */
export type HeroStat = { value: ReactNode; label: string; labelFirst?: boolean };

/**
 * The top of a profile page, laid out like a modern music profile but in the
 * site's own green: a wide banner (the member's picture, or a matrix fallback),
 * the round avatar cut into its bottom edge, a small label, the name large,
 * and a row of numbers. Buttons that belong on the banner go in bannerActions;
 * the avatar can be swapped for a picker through avatarSlot; the children are
 * the actions, at the right of the name (under it on a phone).
 */
export function ProfileHero({
  banner,
  avatar,
  name,
  kicker,
  stats,
  bannerActions,
  avatarSlot,
  children,
}: {
  banner: string | null;
  avatar: string | null;
  name: string;
  /** The small line over the name (a member's page: online, friends); none on your own. */
  kicker?: ReactNode;
  stats: HeroStat[];
  bannerActions?: ReactNode;
  avatarSlot?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="flex flex-col">
      <div className="relative h-[150px] desk:h-[230px] border border-line overflow-hidden bg-inset">
        {banner ? (
          // eslint-disable-next-line @next/next/no-img-element -- the member's own picture, straight from storage
          <img src={banner} alt="" className="absolute inset-0 w-full h-full object-cover" />
        ) : (
          <BannerFallback name={name} />
        )}
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-2/5 bg-linear-to-t from-page-base/70 to-transparent" />
        {bannerActions && <div className="absolute top-2 right-2 left-2 flex flex-wrap justify-end gap-1 pointer-events-none [&>*]:pointer-events-auto">{bannerActions}</div>}
      </div>

      <div className="flex flex-wrap items-start gap-x-5 gap-y-2 px-3 desk:px-6">
        <div className="relative z-10 shrink-0 -mt-[58px] rounded-full p-[3px] bg-page-base">{avatarSlot ?? <Avatar src={avatar} name={name} size={112} />}</div>
        <div className="min-w-0 basis-full desk:basis-0 desk:flex-1 pt-1">
          {kicker && (
            <p className="microcap m-0 mb-[0.35em] text-primary flex items-center gap-[0.5em]">
              <span aria-hidden="true" className="inline-block w-[7px] h-[7px] rounded-full bg-primary" />
              <span>{kicker}</span>
            </p>
          )}
          <h1 className="m-0 text-display desk:text-hero font-semibold text-ink-1 leading-[1.05] break-words">{name}</h1>
          <p className="m-0 mt-[0.5em] flex flex-wrap items-baseline gap-x-4 gap-y-1 text-small text-ink-3">
            {stats.map((s) => (
              <span key={s.label} className="whitespace-nowrap">
                {s.labelFirst && <>{s.label} </>}
                <b className="font-mono font-normal text-ink-1">{s.value}</b>
                {!s.labelFirst && <> {s.label}</>}
              </span>
            ))}
          </p>
        </div>
        {/* the buttons (Edit profile, View as others see it; on a member's page, Add friend) sit at the right, beside the name on a big screen */}
        {children && <div className="basis-full desk:basis-auto desk:self-center flex flex-wrap items-center justify-end gap-2 mt-2 desk:mt-0">{children}</div>}
      </div>
    </section>
  );
}

/** No banner yet: the chrome's own greens, scanlines, and the member's initial fading out at the right. */
function BannerFallback({ name }: { name: string }) {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 overflow-hidden"
      style={{ background: "linear-gradient(112deg, var(--breakdown-bg-accent) 0%, var(--menu-bg-accent) 46%, color-mix(in srgb, var(--cyphers-primary) 26%, var(--menu-bg-accent2)) 100%)" }}
    >
      <div className="absolute inset-0" style={{ backgroundImage: "repeating-linear-gradient(0deg, transparent 0 3px, rgba(0, 0, 0, 0.22) 3px 4px)" }} />
      <span className="absolute right-[3%] -bottom-[0.22em] font-mono font-semibold leading-none select-none text-primary/15" style={{ fontSize: "min(30vw, 240px)" }}>
        {name.slice(0, 1).toUpperCase()}
      </span>
    </div>
  );
}
