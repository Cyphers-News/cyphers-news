/**
 * The numbers the community watches for. A headline, or a name in one,
 * whose value in a cypher that is on lands on one of these is marked on
 * the Decode tab, with the shorthand here as its reason. The list is the
 * usual suspects: repeating digits, and the handful of numbers gematria
 * talk keeps coming back to. Add or remove freely; nothing else reads it.
 */
export const NOTABLE: ReadonlyMap<number, string> = new Map<number, string>([
  [11, "eleven"],
  [13, "thirteen"],
  [22, "twenty-two"],
  [33, "thirty-three"],
  [42, "forty-two"],
  [44, "forty-four"],
  [47, "forty-seven"],
  [55, "fifty-five"],
  [56, "fifty-six"],
  [66, "sixty-six"],
  [77, "seventy-seven"],
  [88, "eighty-eight"],
  [93, "ninety-three"],
  [99, "ninety-nine"],
  [111, "triple one"],
  [119, "one one nine"],
  [144, "a gross"],
  [201, "two-oh-one"],
  [222, "triple two"],
  [322, "three twenty-two"],
  [333, "triple three"],
  [444, "triple four"],
  [555, "triple five"],
  [666, "the number of the Beast"],
  [777, "triple seven"],
  [888, "triple eight"],
  [911, "nine eleven"],
  [999, "triple nine"],
  [1111, "eleven eleven"],
  [1776, "seventeen seventy-six"],
]);
