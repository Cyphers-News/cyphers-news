/**
 * A courtesy check before a message leaves the page: the shapes a person
 * trips over by accident (an email address, a phone number, a link). The
 * database runs the real filter inside chat_send, forum_post and
 * forum_topic_create, where it cannot be skipped; this only saves a round
 * trip and tells the writer before they press send.
 */
export const MESSAGE_MAX = 500;
/** The Lodges' limit as the database has it (mod_settings.max_len). */
export const FORUM_MAX = 500;

const SHAPES: [RegExp, string][] = [
  // an address: the @ (or "(at)") belongs to the name in front of it ...
  [/[a-z0-9._%+-]+(@|\s*(\(at\)|\[at\])\s*)[a-z0-9.-]+\s*(\.|\(dot\)|\[dot\])\s*[a-z]{2,}/i, "email addresses are not allowed"],
  // ... or stands apart. A full stop and a space after it end a sentence: "thanks @neo. Great work"
  [/[a-z0-9._%+-]+\s*@\s*([a-z0-9.-]*[a-z0-9-]\.|[a-z0-9.-]+(\s+\.|\s*(\(dot\)|\[dot\]))\s*)[a-z]{2,}/i, "email addresses are not allowed"],
  [/(\+?\d[\s().-]?){9,}/, "phone numbers are not allowed"],
  [/\b0\d{3}[\s-]?\d{6,7}\b/, "phone numbers are not allowed"],
  [/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/, "postcodes are not allowed"],
  [/\b\d{1,3}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}\b/, "coordinates are not allowed"],
  [/https?:\/\//i, "links are not allowed"],
  [/www\.[a-z0-9-]+/i, "links are not allowed"],
  [/[a-z0-9-]+\.(com|net|org|co\.uk|io|me|gg|ly|xyz|info|biz|tv|link|site|app)\b/i, "links are not allowed"],
  [/<[a-z/][^>]*>/i, "HTML is not allowed"],
];

/** Null when the text may be sent, otherwise why not. */
export function messageProblem(text: string, max = MESSAGE_MAX): string | null {
  const trimmed = text.trim();
  if (!trimmed) return "Nothing to send";
  if (trimmed.length > max) return `Too long: ${max} characters at most`;
  for (const [re, why] of SHAPES) if (re.test(text)) return `Not sent: ${why}`;
  return null;
}
