/**
 * Username rules, mirrored from the database for instant feedback.
 *
 * The database decides (public.username_check / the profiles trigger): it also
 * knows the reserved names and whether a name is taken. This file only covers
 * the shape of a name so a member sees a problem before they submit.
 */

export const USERNAME_MIN = 2;
export const USERNAME_MAX = 32;

/** Tidy a name the way the database does: NFKC, trimmed, inner whitespace collapsed. */
export function normalizeUsername(raw: string): string {
  return raw.normalize("NFKC").trim().replace(/\s+/g, " ");
}

/** A readable reason the name's shape is not acceptable, or null when it looks fine. */
export function usernameShapeProblem(raw: string): string | null {
  const name = normalizeUsername(raw);
  if (!name) return "Choose a username.";
  if (name.length < USERNAME_MIN || name.length > USERNAME_MAX) {
    return `Use between ${USERNAME_MIN} and ${USERNAME_MAX} characters.`;
  }
  if (!/^[A-Za-z0-9 ._-]+$/.test(name)) {
    return "Use letters, numbers, spaces, dots, dashes and underscores only.";
  }
  if (!/^[A-Za-z0-9]/.test(name) || !/[A-Za-z0-9]$/.test(name)) {
    return "Start and end with a letter or a number.";
  }
  if (/[ ._-]{2}/.test(name)) {
    return "Do not put two spaces, dots, dashes or underscores together.";
  }
  return null;
}

/** Password rules shown on the form. Supabase enforces its own minimum length as well. */
export const PASSWORD_MIN = 10;
export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
    return "Include an uppercase letter, a lowercase letter and a number.";
  }
  return null;
}
