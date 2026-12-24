"use client";
import { framePhoto } from "@/lib/uploads/frame-photo";

import { previewNotice } from "@/lib/social/preview-notices";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Credits } from "./ProjectCredits";
import Image from "next/image";
import { members } from "@/lib/community/api";
import type { MemberCard } from "@/lib/community/types";
import { previewFeedback } from "@/lib/community/posts";
import { CATEGORIES, NotSetUp, projects, categoryLabel, hostOf, type Category } from "@/lib/social/api";
import { uploadPicture } from "@/lib/uploads/client";
import { Avatar } from "@/components/ui";
import d from "./discover.module.css";

function https(input: string) {
  const raw = input.trim();
  if (/^[a-z]+:\/\//i.test(raw) && !/^https:\/\//i.test(raw)) return "";
  if (!raw || /[\s<>"\\]/.test(raw)) return "";
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw);
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      !/^([a-z0-9-]+\.)+[a-z0-9-]+$/i.test(u.hostname) ||
      u.href.length > 2048
    )
      return "";
    return u.href;
  } catch {
    return "";
  }
}
function suggestion(link: string) {
  if (!link) return "";
  const u = new URL(link);
  const name = /^(github.com|gitlab.com)$/.test(u.hostname) ? u.pathname.split("/")[2] : null;
  return (name || hostOf(link).split(".")[0])
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 80);
}

type Maker = {
  id: number;
  kind: "member" | "external" | "me";
  name: string;
  site: string;
  maker: MemberCard | null;
  role: string;
};
function emptyMaker(id: number): Maker {
  return { id, kind: "member", name: "", site: "", maker: null, role: "" };
}
function creditName({ kind, name, maker }: Maker) {
  return kind === "me" ? "You" : kind === "external" ? name.trim() : maker?.display_name;
}
function MakerEditor({
  item,
  userId,
  update,
}: {
  item: Maker;
  userId: string;
  update: (patch: Partial<Maker>) => void;
}) {
  const { kind, name, site, maker } = item;
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<{ q: string; items: MemberCard[]; failed?: boolean } | null>(null);
  const q = query.trim().replace(/^@/, "");
  const searching = kind === "member" && !maker && q.length >= 2;
  useEffect(() => {
    if (!searching) return;
    let active = true;
    const timer = setTimeout(
      () =>
        members
          .search(q, 6)
          .then((rows) => {
            if (active) setHits({ q, items: rows.filter((r) => r.id !== userId && r.state !== "blocked") });
          })
          .catch(() => {
            if (active) setHits({ q, items: [], failed: true });
          }),
      220,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q, searching, userId]);
  return (
    <>
      {" "}
      <div className={d.options} role="group" aria-label="Who made it?">
        {(
          [
            ["member", "Another member"],
            ["external", "Outside Cyphers"],
            ["me", "I made it"],
          ] as const
        ).map(([key, label]) => (
          <button
            type="button"
            key={key}
            aria-pressed={key === kind}
            onClick={() => {
              update({ kind: key });
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {kind === "member" &&
        (maker ? (
          <div className={d.match}>
            <Avatar src={maker.avatar} name={maker.display_name} size={32} />
            <strong>{maker.display_name}</strong>
            <button
              type="button"
              onClick={() => {
                update({ maker: null });
                setQuery("");
              }}
            >
              Change
            </button>
          </div>
        ) : (
          <div>
            <label>
              Credit the maker
              <input
                placeholder="Search by name or @username"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                maxLength={80}
              />
            </label>
            {searching && (
              <div className={d.results} aria-live="polite">
                {hits?.q !== q ? (
                  "Looking for members…"
                ) : hits.failed ? (
                  "Member search unavailable. Try again."
                ) : hits.items.length ? (
                  hits.items.map((m) => (
                    <button
                      type="button"
                      key={m.id}
                      onClick={() => {
                        update({ maker: m });
                      }}
                    >
                      <Avatar src={m.avatar} name={m.display_name} size={28} />
                      {m.display_name} {m.username && <small>@{m.username}</small>}
                      <b>Credit</b>
                    </button>
                  ))
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      update({ kind: "external", name: query });
                    }}
                  >
                    No match. Use “{query}” as an outside creator ↗
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      {kind === "external" && (
        <label>
          Creator name
          <input
            maxLength={80}
            placeholder="Person, artist or team"
            value={name}
            onChange={(e) => update({ name: e.target.value })}
          />
        </label>
      )}
      {kind === "external" && (
        <label>
          Creator website (optional)
          <input
            type="url"
            maxLength={2048}
            value={site}
            onChange={(e) => update({ site: e.target.value })}
            placeholder="https://"
          />
        </label>
      )}
    </>
  );
}
export function SubmitSheet({
  userId,
  initialMaker,
  onSent,
}: {
  userId: string;
  initialMaker: string | null;
  onSent: () => void;
}) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState<string | null>(null);
  const [category, setCategory] = useState<Category>("other");
  const [about, setAbout] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [image, setImage] = useState("");

  const [team, setTeam] = useState<Maker[]>([emptyMaker(0)]);
  const next = useRef(1);
  const [ceo, setCeo] = useState<number | null>(null);

  const credits = team.map((t) => ({
    name: creditName(t) || "…",
    role: ceo === null ? "Maker" : ceo === t.id ? "CEO" : t.role.trim() || "Team",
  }));
  function resetReview() {
    setError("");
    setReview(false);
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [review, setReview] = useState(false);
  const link = https(url);
  const project = title ?? suggestion(link);
  useEffect(
    () => () => {
      if (image) URL.revokeObjectURL(image);
    },
    [image],
  );
  useEffect(() => {
    if (!initialMaker || initialMaker === userId) return;
    let active = true;
    members
      .profile(initialMaker)
      .then((m) => {
        if (active && m && m.state !== "blocked")
          setTeam((rows) =>
            rows.map((row) => (row.id === 0 && !row.maker && row.kind === "member" ? { ...row, maker: m } : row)),
          );
      })
      .catch(() => {
        if (active) setError("Choose the maker below.");
      });
    return () => {
      active = false;
    };
  }, [initialMaker, userId]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError("");
    if (!link) return setError("Enter a project link that supports HTTPS.");
    if (!project.trim()) return setError("Give the project a title.");

    const seen = new Set<string>();
    for (const [i, item] of team.entries()) {
      const label = "Maker " + (i + 1);
      if (!creditName(item)) return setError(label + " needs a name or a selected member.");
      if (item.kind === "external" && item.site.trim() && !https(item.site))
        return setError("Check the website for " + label + ".");
      if (ceo !== null && item.id !== ceo && /^(ceo|chief executive officer)$/i.test(item.role.trim()))
        return setError("Use Make CEO to switch leaders.");
      const key =
        item.kind === "external"
          ? "external:" + item.name.trim().toLowerCase()
          : item.kind === "me"
            ? userId
            : item.maker!.id;
      if (seen.has(key)) return setError("Each maker can only be credited once.");
      seen.add(key);
    }

    if (cover && (!/^image\/(png|jpeg|webp)$/.test(cover.type) || cover.size > 8 * 1024 * 1024))
      return setError("Choose a JPEG, PNG or WebP under 8 MB.");
    if (previewFeedback) {
      const summary = [link, categoryLabel(category), about.trim(), ...credits.map((c) => c.name + " · " + c.role)]
        .filter(Boolean)
        .join("\n");
      previewNotice(userId, "project_submitted", project.trim(), undefined, summary);
      for (const row of team)
        if (row.kind === "member" && row.maker)
          previewNotice(
            row.maker.id,
            "credit_request",
            project.trim(),
            { id: userId, name: "A member" },
            link + "\nYour credit · " + credits[team.indexOf(row)].role,
          );
      setReview(true);
      return;
    }
    setBusy(true);
    try {
      const coverUrl = cover ? (await uploadPicture("cover", cover)).url : null;
      await projects.submit({
        title: project.trim(),
        url: link,
        category,
        description: about.trim() || null,
        coverUrl,
        makers: team.map((t, i) => ({
          member: t.kind === "me" ? userId : t.kind === "member" ? t.maker!.id : null,
          name: t.kind === "external" ? t.name.trim() : null,
          site: t.kind === "external" && t.site.trim() ? https(t.site) || null : null,
          role: credits[i].role,
        })),
      });
      onSent();
    } catch (e) {
      setError(e instanceof NotSetUp ? "Sharing isn’t available yet." : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className={d.composer}
      onSubmit={submit}
      noValidate
      onChange={() => {
        setError("");
        setReview(false);
      }}
    >
      <fieldset disabled={busy} className={d.fields}>
        <h2>Project details</h2>
        <label>
          Project link
          <input
            type="url"
            inputMode="url"
            placeholder="Paste a link or type a website"
            value={url}
            maxLength={2048}
            onChange={(e) => {
              setUrl(e.target.value);
              if (!e.target.value) setTitle(null);
            }}
          />
        </label>
        <div className={d.pair}>
          <label>
            Project title
            <input
              maxLength={80}
              value={project}
              placeholder="Suggested from the link"
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label>
            Category
            <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
              {CATEGORIES.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <>
          <h2>Maker credits</h2>
          <div className={d.options} role="group" aria-label="Credit structure">
            <button
              type="button"
              aria-pressed={ceo === null}
              onClick={() => {
                resetReview();
                setCeo(null);
              }}
            >
              Equal makers
            </button>
            <button
              type="button"
              aria-pressed={ceo !== null}
              onClick={() => {
                resetReview();
                setCeo(ceo ?? team[0].id);
              }}
            >
              CEO + team
            </button>
          </div>
        </>
        {team.map((item, i) => {
          const update = (patch: Partial<Maker>) => {
            resetReview();
            setTeam((rows) => rows.map((row) => (row.id === item.id ? { ...row, ...patch } : row)));
          };
          return (
            <div key={item.id} className={d.maker} role="group" aria-label={"Maker " + (i + 1)}>
              <div className={d.row}>
                <b>{ceo === item.id ? "CEO" : "Maker " + (i + 1)}</b>
                {ceo !== null && ceo !== item.id && (
                  <button
                    type="button"
                    onClick={() => {
                      resetReview();
                      setCeo(item.id);
                    }}
                  >
                    Make CEO
                  </button>
                )}
                {team.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      resetReview();
                      setTeam(team.filter((t) => t.id !== item.id));
                      if (ceo === item.id) setCeo(null);
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
              <MakerEditor item={item} userId={userId} update={update} />
              {ceo !== null && ceo !== item.id && (
                <label>
                  Role (optional)
                  <input
                    placeholder="Design, development, music…"
                    maxLength={40}
                    value={item.role}
                    onChange={(e) => update({ role: e.target.value })}
                  />
                </label>
              )}
            </div>
          );
        })}
        {team.length < 12 && (
          <button
            type="button"
            className={d.more}
            onClick={() => {
              resetReview();
              setTeam([...team, emptyMaker(next.current++)]);
            }}
          >
            ＋ Add maker
          </button>
        )}
        <details>
          <summary>
            Cover & description <small>Optional</small>
          </summary>
          <label>
            Description
            <textarea
              maxLength={400}
              rows={3}
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              placeholder="What makes it worth a look?"
            />
          </label>
          <label>
            Cover · JPEG, PNG or WebP under 8 MB
            <input
              ref={fileInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) {
                  try {
                    const framed = await framePhoto(file, "cover");
                    if (!framed) return;
                    setCover(framed);
                    setImage(URL.createObjectURL(framed));
                    setReview(false);
                  } catch (e) {
                    setCover(null);
                    setImage("");
                    setError((e as Error).message);
                    return;
                  }
                }
              }}
            />
          </label>
          {cover && (
            <button
              type="button"
              onClick={() => {
                setCover(null);
                setImage("");
                setReview(false);
              }}
            >
              Remove {cover.name}
            </button>
          )}
        </details>
      </fieldset>
      <div className={d.side}>
        <div className={d.preview}>
          <div className={d.art}>
            {cover && image ? (
              <Image fill unoptimized src={image} alt="Local project cover" />
            ) : (
              <button type="button" disabled={busy} onClick={() => fileInput.current?.click()}>
                ＋ Add a cover
              </button>
            )}
            <small>Preview</small>
          </div>
          <div className={d.info}>
            <small>{categoryLabel(category)}</small>
            <h3>{project.trim() || "Project title"}</h3>
            {about && <p>{about}</p>}
            <Credits credits={credits} />
            {link && <strong>{hostOf(link)} ↗</strong>}
          </div>
        </div>
        <p>
          {previewFeedback
            ? "Local preview only. Nothing is uploaded or sent."
            : "An admin reviews each project before it appears."}{" "}
          {!previewFeedback &&
            team.some((t) => t.kind === "member") &&
            "Tagged members confirm their credit after approval."}
        </p>
        {error && <div role="alert">{error}</div>}
        {review && <div role="status">Preview saved to your local notifications. Nothing was sent.</div>}
        <button type="submit" disabled={busy} className={d.primary}>
          {busy ? "Sending…" : previewFeedback ? "Test submission" : "Send for review"} ↗
        </button>
      </div>
    </form>
  );
}
