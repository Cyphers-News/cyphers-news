/** Words cut to so many letters at most, and never through the middle of an emoji: the account refuses half of one, and everything sent with it. */
export const cut = (words: string, most: number) => words.slice(0, most).replace(/[\ud800-\udbff]$/, "");
