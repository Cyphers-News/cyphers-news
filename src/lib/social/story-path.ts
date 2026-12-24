/** A story photo's path in storage: <member id>/stories/<file>.webp, nothing else. */
const STORY_PATH = /^[0-9a-f-]{36}\/stories\/[A-Za-z0-9._-]+\.webp$/i;

/** Only ever a file in a member's own stories folder; with an author, that member's. */
export function isStoryPath(path: string | null | undefined, author?: string | null): path is string {
  if (!path || !STORY_PATH.test(path) || path.includes("..")) return false;
  return !author || path.startsWith(`${author}/stories/`);
}
