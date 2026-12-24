/** As the calculator's admin suggested it: each word capitalised, words already in capitals (acronyms) left alone. */
function suggestCaps(phrase: string): string {
  return phrase
    .split(" ")
    .map((word) => {
      if (!word) return word;
      const letters = word.replace(/[^a-zA-Z]/g, "");
      if (letters.length > 1 && letters === letters.toUpperCase()) return word;
      return word
        .split("-")
        .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1).toLowerCase() : part))
        .join("-");
    })
    .join(" ");
}

export const lineFor = (p: { phrase: string; final_text: string | null }) => p.final_text || suggestCaps(p.phrase);

export function verifiedEntries<T extends { phrase: string; final_text: string | null }>(rows: T[], database: string) {
  const [header, ...lines] = database.split(/\r?\n/);
  if (header !== "CREATE_GEMATRO_DB") throw Error("Invalid database");
  const live = new Set(lines.map((line) => line.trim().toLowerCase()));
  return rows.filter((row) => live.has(lineFor(row).trim().toLowerCase()));
}
