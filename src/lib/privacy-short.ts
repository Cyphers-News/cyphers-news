/**
 * The privacy policy's short version, one plain line each: shown in
 * Settings › Privacy and at the top of /privacy. Every line has to stay
 * true to the full policy (src/app/(site)/privacy/page.tsx).
 */
export const PRIVACY_SHORT: { emoji: string; title: string; text: string }[] = [
  { emoji: "💻", title: "Not logged in?", text: "What you save stays in this browser only. We don’t keep a copy." },
  { emoji: "🔐", title: "Logged in?", text: "Most of what you save goes with your account to any device you log in on. Only you can see it." },
  { emoji: "🌍", title: "What others see:", text: "Only what you share: phrases you publish, films, segments and comments you add in Movies, your posts and messages, and the parts of your profile your switches allow." },
  { emoji: "🚫", title: "Never:", text: "No ads, no tracking, and we never sell your data." },
];
