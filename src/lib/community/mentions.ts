export type Mention = { id: string; name: string };
export type Tag = Mention & { start: number };

export function mentionQuery(text: string, cursor: number) {
  const match = text.slice(0, cursor).match(/(?:^|[\s([{"'“‘])@([^@\n\r]{0,60})$/u);
  return match ? { start: cursor - match[1].length - 1, end: cursor, query: match[1] } : null;
}

// Store character positions in PostgreSQL code points, including after emoji.
export function tagsFor(body: string, selected: Mention[]): Tag[] {
  const names = [...selected].sort((a, b) => b.name.length - a.name.length);
  const tags: Tag[] = [];
  let end = 0;
  for (const m of body.matchAll(/(?:^|[\s([{"'“‘])@/gu)) {
    const at = m.index + m[0].length - 1;
    if (at < end) continue;
    const found = names.find(({ name }) => body.slice(at + 1, at + 1 + name.length).toLowerCase() === name.toLowerCase() &&
      !/^[\p{L}\p{M}\p{N}_]/u.test(body.slice(at + 1 + name.length)));
    if (!found) continue;
    tags.push({ id: found.id, name: body.slice(at + 1, at + 1 + found.name.length), start: Array.from(body.slice(0, at)).length });
    end = at + 1 + found.name.length;
  }
  return tags;
}
