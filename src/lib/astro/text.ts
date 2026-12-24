/**
 * Words for the placements: what each sign does in each role, what each
 * house holds, how the elements get on. Written for this platform.
 */

export type Role = "sun" | "moon" | "rising" | "venus" | "mars" | "jupiter" | "saturn" | "mc" | "node";

export const SIGN_TEXT: Record<string, Record<Role, string>> = {
  Aries: {
    sun: "Here to start things. Direct, quick, brave, and bored the moment the fight is won.",
    moon: "Feelings arrive hot and leave fast. Needs to act on a mood rather than sit in it.",
    rising: "Comes in leading with the chin. People read you as decisive before you have decided anything.",
    venus: "Loves the chase and says so. Attraction is instant, declared, and wants an answer.",
    mars: "Drive in its home sign: fast, frontal, impatient, and very effective in short bursts.",
    jupiter: "Luck follows nerve. The gamble taken early pays.",
    saturn: "The lesson is patience and the courage to go second. Anger at delay is the teacher.",
    mc: "A public life of firsts: pioneering, independent, seen as a starter and a fighter.",
    node: "Growing toward self-reliance and the right to want things, away from keeping the peace.",
  },
  Taurus: {
    sun: "Here to make things last. Steady, sensual, loyal, and slow to move or be moved.",
    moon: "Settled by comfort, food, touch and routine. Security is felt in the body first.",
    rising: "Calm, solid, pleasant to be near. People bring you their chaos to steady.",
    venus: "Venus at home: loyal, tactile, generous with pleasure and slow to let go.",
    mars: "Drive that builds rather than charges. Immovable once committed, and not fast to start.",
    jupiter: "Luck in land, money and patience. What is tended grows.",
    saturn: "The lesson is worth beyond possessions. Fear of lack is the teacher.",
    mc: "A reputation for reliability and good taste. Builds a career like a wall, one course at a time.",
    node: "Growing toward simplicity, self-worth and the pleasures of the ordinary, away from crisis and intensity.",
  },
  Gemini: {
    sun: "Here to connect and to ask. Curious, quick, two-sided, never done learning.",
    moon: "Feels by talking it through. Restless when bored; soothed by words and movement.",
    rising: "Light, chatty, alert; people see a mind in motion and a face that is hard to pin down.",
    venus: "Falls for conversation. Needs variety, wit and room; bored love is dead love.",
    mars: "Energy in the mind and the hands. Fights with words and wins by being faster.",
    jupiter: "Luck in networks, writing, trade and the right question at the right time.",
    saturn: "The lesson is depth and finishing. The fear of being stupid is the teacher.",
    mc: "Known for communicating: writer, teacher, broker, voice. More than one career at once.",
    node: "Growing toward listening and local life, away from preaching and the far horizon.",
  },
  Cancer: {
    sun: "Here to care and to belong. Protective, tidal, home-making, with a long memory.",
    moon: "The Moon at home: deep feeling, strong intuition, moods that move with the tide and need shelter.",
    rising: "Guarded at first, then warm. People see someone to be looked after by, and looked after.",
    venus: "Loves by nurturing. Wants to be needed and to be safe; gives home as the gift.",
    mars: "Drive that is indirect and defensive, fierce for family. Fights sideways.",
    jupiter: "Luck in home, land, family and the people you feed. Generosity returns.",
    saturn: "The lesson is to mother yourself. Fear of being unloved is the teacher.",
    mc: "A public role as carer, provider, host or protector. Work that feels like family.",
    node: "Growing toward feeling and home, away from control and the ladder.",
  },
  Leo: {
    sun: "The Sun at home: warm, proud, generous, creative, and in need of an audience that loves you.",
    moon: "Feels big and wants it seen. Soothed by praise, play and being the centre of somebody's world.",
    rising: "Arrives like weather. People see confidence and expect a performance, and usually get one.",
    venus: "Loves grandly and loyally. Wants romance, courtship and to be adored out loud.",
    mars: "Drive with flair: dramatic, brave, proud, sustained by applause.",
    jupiter: "Luck in performance, children, leadership and being generous first.",
    saturn: "The lesson is to shine without needing the light. Fear of being ordinary is the teacher.",
    mc: "A career in the spotlight: leader, performer, brand. Known by name.",
    node: "Growing toward the heart and the stage, away from the crowd and the cool distance.",
  },
  Virgo: {
    sun: "Here to improve things. Precise, useful, modest, and harder on yourself than on anyone.",
    moon: "Feels through usefulness. Anxious when things are untidy; soothed by order and small tasks done.",
    rising: "Neat, observant, a little reserved. People see competence and ask you to fix it.",
    venus: "Loves by helping. Shows it in acts, notices everything, and needs to be appreciated for it.",
    mars: "Drive in the detail. Works hard, criticises hard, finishes what others start.",
    jupiter: "Luck in craft, health, service and being the one who read the manual.",
    saturn: "The lesson is good enough. Fear of imperfection is the teacher.",
    mc: "Known for skill, analysis and service: the expert, the editor, the healer.",
    node: "Growing toward craft and the real, away from escape and the vague.",
  },
  Libra: {
    sun: "Here to relate and to balance. Charming, fair, aesthetic, and lost without a mirror.",
    moon: "Feels through other people. Needs harmony to rest; conflict is felt in the stomach.",
    rising: "Graceful, agreeable, well put together. People see a partner and a diplomat.",
    venus: "Venus at home: romance, beauty, manners and a horror of the ugly scene.",
    mars: "Drive that works through others and through charm. Fights for fairness, indirectly.",
    jupiter: "Luck through partners, contracts, art and being liked.",
    saturn: "The lesson is to choose and to stand alone. Fear of disapproval is the teacher.",
    mc: "A public life in partnership, law, art or design. Known for taste and fairness.",
    node: "Growing toward the other person, away from going it alone.",
  },
  Scorpio: {
    sun: "Here to go deep. Intense, private, loyal, and transformed more than once in a life.",
    moon: "Feels everything and shows little. Needs trust absolutely; betrayal is never forgotten.",
    rising: "Still, watchful, magnetic. People sense power and tell you their secrets.",
    venus: "Loves all or nothing. Possessive, devoted, and in it for the merging.",
    mars: "Mars in its old home: strategic, relentless, controlled until it is not.",
    jupiter: "Luck in other people's resources, research, crisis and depth.",
    saturn: "The lesson is to trust and to release control. Fear of being overpowered is the teacher.",
    mc: "Known for depth and power: investigator, surgeon, financier, the one who handles the crisis.",
    node: "Growing toward intimacy and shared risk, away from comfort and holding on.",
  },
  Sagittarius: {
    sun: "Here to find out what is true and go there. Honest, restless, lucky, and allergic to small rooms.",
    moon: "Feels free or feels trapped; nothing in between. Soothed by distance, ideas and the next trip.",
    rising: "Open, direct, a little too honest. People see an adventurer and a teacher.",
    venus: "Loves freely and philosophically. Needs a companion for the road, not a cage.",
    mars: "Drive aimed at the horizon. Bold, broad, careless of detail.",
    jupiter: "Jupiter at home: faith, travel, teaching and the kind of luck that looks like optimism.",
    saturn: "The lesson is commitment and the discipline of one path. Fear of being wrong is the teacher.",
    mc: "A public life in teaching, travel, publishing, belief. Known for vision.",
    node: "Growing toward meaning and the long view, away from gossip and the data.",
  },
  Capricorn: {
    sun: "Here to build something that outlasts you. Ambitious, dry, dutiful, and younger as you age.",
    moon: "Feels responsible before it feels anything else. Soothed by achievement and by being needed.",
    rising: "Serious, capable, reserved. People see authority and hand you the job.",
    venus: "Loves carefully and for keeps. Shows it in commitment and provision, not words.",
    mars: "Drive with a plan. Patient, strategic, and in the end the one still standing.",
    jupiter: "Luck in institutions, time and hard work rewarded late but well.",
    saturn: "Saturn at home: the lesson is to carry the weight without becoming it.",
    mc: "The Midheaven's own sign: career as destiny, authority earned, the summit as the point.",
    node: "Growing toward responsibility and public work, away from the family's expectations.",
  },
  Aquarius: {
    sun: "Here to see what is coming and say so. Original, detached, principled, and loyal to ideas.",
    moon: "Feels at a distance, and needs it. Soothed by friends, causes and the long view.",
    rising: "Unusual, friendly, a little cool. People see the one who is different and expect ideas.",
    venus: "Loves as a friend first. Needs freedom and equality; romance that respects the mind.",
    mars: "Drive for the group and the future. Rebels on principle, works in bursts.",
    jupiter: "Luck in networks, invention, the collective and being early.",
    saturn: "The lesson is to belong without conforming. Fear of being ordinary is the teacher.",
    mc: "Known for originality: inventor, reformer, technologist, the odd one who was right.",
    node: "Growing toward the group and the cause, away from the ego and the stage.",
  },
  Pisces: {
    sun: "Here to feel the whole thing. Compassionate, porous, imaginative, and in need of an edge to lean on.",
    moon: "Feels everyone's weather. Needs solitude, water, music and sleep to come back to itself.",
    rising: "Soft, dreamy, hard to read. People see a mirror and tell you who they are.",
    venus: "Loves without limit and often without sense. The romantic and the rescuer.",
    mars: "Drive that moves like water: indirect, intuitive, strong when it has a channel.",
    jupiter: "Luck in compassion, art, faith and being in the right place by accident.",
    saturn: "The lesson is form and boundaries. Fear of the hard edge is the teacher.",
    mc: "Known for imagination, healing, music or service. A career that is a calling.",
    node: "Growing toward surrender and the unseen, away from control and the checklist.",
  },
};

export const HOUSE_TEXT: string[] = [
  "the self: body, manner, how you begin",
  "money, possessions, what you value",
  "mind, siblings, the neighbourhood, daily words",
  "home, family, roots, the private self",
  "pleasure, romance, children, what you create",
  "work, health, routine, service",
  "partners, marriage, contracts, open enemies",
  "shared resources, intimacy, debt, transformation",
  "travel, belief, higher learning, publishing",
  "career, reputation, the public role",
  "friends, groups, hopes, the future",
  "solitude, the unconscious, endings, what is hidden",
];

/** How two elements get on, for Sun, Moon or Venus comparisons. */
export function elementPair(a: string, b: string): string {
  const key = [a, b].sort().join("-");
  const T: Record<string, string> = {
    "Fire-Fire": "Two fires: heat, speed and honesty, and a risk of burning through each other. Needs a shared project.",
    "Air-Fire": "Air feeds fire. Ideas and action, talk and dare; the easiest pairing to start and to keep lively.",
    "Fire-Water": "Steam. Passion meets feeling; thrilling and volatile. One wants to act, one wants to be felt.",
    "Earth-Fire": "Earth slows fire and fire warms earth. Friction that becomes productive once pace is agreed.",
    "Air-Air": "Two airs: endless conversation, friendship first, and a danger of never quite landing.",
    "Air-Water": "Head and heart. Each has what the other lacks and cannot always find the words for it.",
    "Air-Earth": "Plans and ground. The idea and the person who can build it; slow to warm, solid when it does.",
    "Water-Water": "Two waters: deep, intuitive, merged, and in need of an edge or the moods flood both.",
    "Earth-Water": "The garden. Feeling held by form, form softened by feeling; the classic lasting match.",
    "Earth-Earth": "Two earths: loyal, practical, slow, secure; needs something to keep it from becoming furniture.",
  };
  return T[key] ?? "";
}

/** Numerology: which life paths naturally pair. */
const FRIENDS: Record<number, number[]> = {
  1: [1, 3, 5, 7], 2: [2, 4, 6, 8, 9], 3: [1, 3, 5, 6, 9], 4: [2, 4, 6, 7, 8], 5: [1, 3, 5, 7, 9],
  6: [2, 3, 4, 6, 8, 9], 7: [1, 4, 5, 7], 8: [2, 4, 6, 8], 9: [2, 3, 5, 6, 9], 11: [2, 4, 6, 8, 11, 22], 22: [4, 6, 8, 11, 22], 33: [6, 9, 33],
};

export function lifePathPair(a: number, b: number): { score: 0 | 1 | 2; text: string } {
  if (a === b) return { score: 2, text: `Two ${a}s: you recognise each other at once and share the same blind spot. Easy company; the growth is in what neither of you does well.` };
  const ab = FRIENDS[a]?.includes(b), ba = FRIENDS[b]?.includes(a);
  if (ab && ba) return { score: 2, text: `${a} and ${b} are natural allies: your paths pull the same way, and each supplies something the other is short of.` };
  if (ab || ba) return { score: 1, text: `${a} and ${b} can work, with translation: one of you finds this easier than the other, and that one will do more of the adjusting.` };
  return { score: 0, text: `${a} and ${b} run on different clocks. Not impossible, but it has to be chosen, and the differences are the point, not a problem to fix.` };
}
