import { reduce } from "@/lib/numerology/core";

/**
 * What can be said about a number you saw, kept to two plain kinds: facts
 * of arithmetic (it is prime, it repeats, it reads both ways), and what
 * modern numerology calls it, labelled as such. No reading is offered as
 * fact about the world.
 */
export type Fact = { text: string; kind: "maths" | "numerology" };

function isPrime(n: number): boolean {
  if (n < 2 || !Number.isSafeInteger(n)) return false;
  if (n % 2 === 0) return n === 2;
  for (let i = 3; i * i <= n; i += 2) if (n % i === 0) return false;
  return true;
}

export function numberFacts(n: number): Fact[] {
  const out: Fact[] = [];
  const s = String(n);
  const root = reduce(n, true);
  const master = reduce(n);
  out.push({ text: `Digit root ${root}`, kind: "maths" });
  if (s.length >= 2 && /^(\d)\1+$/.test(s)) out.push({ text: "Repeating digits", kind: "maths" });
  else if (s.length >= 3 && s === [...s].reverse().join("")) out.push({ text: "Reads the same both ways", kind: "maths" });
  if (s.length >= 3 && ("0123456789".includes(s) || "9876543210".includes(s))) out.push({ text: "A run of digits", kind: "maths" });
  if (s.length >= 4 && s.length % 2 === 0 && s.slice(0, s.length / 2) === s.slice(s.length / 2)) out.push({ text: "Doubled", kind: "maths" });
  if (isPrime(n)) out.push({ text: "Prime", kind: "maths" });
  const sq = Math.round(Math.sqrt(n));
  if (n > 3 && sq * sq === n) out.push({ text: `${sq} squared`, kind: "maths" });
  const tri = Math.round((Math.sqrt(8 * n + 1) - 1) / 2);
  if (n > 9 && (tri * (tri + 1)) / 2 === n) out.push({ text: `Triangle of ${tri}`, kind: "maths" });
  if (master !== root) out.push({ text: `Master number ${master} in modern numerology`, kind: "numerology" });
  if ((s.length >= 3 && /^(\d)\1+$/.test(s)) || (s.length >= 3 && "0123456789".includes(s))) out.push({ text: "Called an angel number in modern numerology", kind: "numerology" });
  return out;
}
