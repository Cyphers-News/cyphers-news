/*
 * The Love and Career readings (lib/reports/builders.ts) in the bestie voice
 * of the chart Reading (bestie.ts): said to you, warm, plain and practical.
 * Astrology and numerology are traditions of interpretation, not science, so
 * the lines say what the tradition reads into a placement rather than what
 * will happen. Written for this platform.
 */

/** Venus by sign: how you love and what draws you in. */
export const VENUS_LOVE: Record<string, string> = {
  Aries: "You fall fast and you say so. You love the chase, you like a bit of a challenge, and you’d rather hear yes or no than be left guessing.",
  Taurus: "You love slowly and for keeps. Touch, good food, time together: you show love with your hands and your presence, and you stay loyal once you’re in.",
  Gemini: "You fall for a mind first. Banter, voice notes, long chats at 2am: if they can’t keep the conversation going, the spark goes.",
  Cancer: "You love by looking after people. You remember the little things and make them feel at home, and you need to feel safe before you open up.",
  Leo: "You love big and generously, and you want to be adored back. Grand gestures, loyalty, a bit of showing off together: you like love people can see.",
  Virgo: "You show love by doing things: fixing, helping, remembering. You notice everything, so let the small flaws go and say the sweet thing out loud.",
  Libra: "You’re a romantic who loves being a pair. Charm, beauty and fairness matter to you, and you hate a fight, so say what you want before you smooth it over.",
  Scorpio: "All or nothing. You love deeply, privately and with total loyalty, and you need trust before you let anyone see the real you.",
  Sagittarius: "You need love with room in it. Adventure, honesty and laughing together keep you close; feeling fenced in makes you bolt.",
  Capricorn: "You take love seriously. Slow to commit, steady once you do, you show it by building a life together, step by step.",
  Aquarius: "Friends first, always. You love on your own terms, you need space to be yourself, and you fall for someone a little different.",
  Pisces: "You love with your whole heart and a lot of imagination. You’re the romantic and sometimes the rescuer, so check you’re seeing the real person, not the dream.",
};

/** Mars by sign: desire, the first move, and how you argue. */
export const MARS_LOVE: Record<string, string> = {
  Aries: "You make the first move. Desire comes quick and direct, and so does your temper: it flares and then it’s gone.",
  Taurus: "You take your time, then you don’t let go. A slow burn, very physical, and hard to shift once your mind is made up.",
  Gemini: "Words are your foreplay. You flirt by talking, and anyone who can’t play along loses you fast.",
  Cancer: "You go after people sideways, testing the water first. When you’re hurt you go quiet or snappy; saying it straight works better.",
  Leo: "You pursue with warmth and confidence, and you want to be wanted back, loudly.",
  Virgo: "You show desire through attention and effort. You can overthink the move, so sometimes just make it.",
  Libra: "You chase with charm and like it to feel mutual. You’d rather keep the peace than argue, which can store up trouble.",
  Scorpio: "Intense, magnetic and private. When you want someone they know it, and a betrayal is hard for you to forgive.",
  Sagittarius: "Playful, bold and up for anything. You go after what you want with honesty, sometimes a bit too much of it.",
  Capricorn: "Patient and strategic. You go after what you want with a plan, and you’re in it for the long game.",
  Aquarius: "Minds and surprises draw you in. You need freedom in how you want and how you’re wanted.",
  Pisces: "You follow your feelings and the vibe. Gentle, intuitive and romantic, you’d rather drift into it than chase.",
};

/** The Moon by sign: what you need to feel safe with someone. */
export const MOON_LOVE: Record<string, string> = {
  Aries: "To feel safe you need honesty, action and room to let off steam. Sulking games don’t work on you.",
  Taurus: "To feel safe you need calm, comfort and someone who’s still there tomorrow. Routine is romance to you.",
  Gemini: "To feel safe you need to talk it through. A partner who listens and laughs with you settles you fast.",
  Cancer: "To feel safe you need closeness, care and a home that feels like yours. Feelings first, logic later.",
  Leo: "To feel safe you need warmth, praise and to feel special. Being taken for granted hurts more than you let on.",
  Virgo: "To feel safe you need order and small, reliable kindnesses. Someone who helps without being asked wins you over.",
  Libra: "To feel safe you need harmony and a real partner. Tension in the air unsettles you more than anything.",
  Scorpio: "To feel safe you need total trust. You feel everything deeply, and you need someone who can handle that.",
  Sagittarius: "To feel safe you need freedom and a bit of fun. Being tied down too tight makes you restless.",
  Capricorn: "To feel safe you need someone dependable. You keep feelings private, so you need a person who’s patient with that.",
  Aquarius: "To feel safe you need space and acceptance. A partner who’s also your friend, and lets you be you, is gold.",
  Pisces: "To feel safe you need gentleness, quiet time and someone who gets your moods without you explaining them.",
};

/** The sign on the 7th house: who astrology says you’re drawn to. Finishes “you’re drawn to …”. */
export const SEVENTH: Record<string, string> = {
  Aries: "people who are bold, direct and a bit of a challenge, and you grow with someone who pushes you",
  Taurus: "steady, sensual, loyal people who make life feel calm and solid",
  Gemini: "quick, curious, chatty people who keep your mind busy",
  Cancer: "caring, protective people who feel like home",
  Leo: "warm, confident people who light up a room and make you feel seen",
  Virgo: "thoughtful, capable people who show love by helping",
  Libra: "charming, fair-minded people, and you want a real equal",
  Scorpio: "intense, deep, loyal people; a partnership is all or nothing for you",
  Sagittarius: "free-spirited, funny people who make your world bigger",
  Capricorn: "grounded, ambitious people who take commitment seriously",
  Aquarius: "independent, unusual people who are friends first",
  Pisces: "gentle, dreamy, kind people; just check they’re real and not a fantasy",
};

/** The sign on the 5th house: how you flirt and have fun. Finishes “you flirt and have fun …”. */
export const FIFTH: Record<string, string> = {
  Aries: "boldly and on impulse: spontaneous dates and a bit of friendly competition",
  Taurus: "slowly and sensually: good food, music, comfort",
  Gemini: "with words: banter, games and a lot of messages",
  Cancer: "softly: cosy nights in and dates that feel like home",
  Leo: "out loud: big nights, dressing up, being the main character",
  Virgo: "thoughtfully: well-planned dates and small gestures that land",
  Libra: "with charm: pretty places, art and good company",
  Scorpio: "intensely: slow-burn, private and all in",
  Sagittarius: "on the move: trips, adventures, laughing until it hurts",
  Capricorn: "with a plan: classy, low-key, built to last",
  Aquarius: "your own way: unusual dates, group hangs, friends first",
  Pisces: "dreamily: music, films, water and a bit of magic",
};

/** Venus and Mars by element: what you love and how you go after it, read together. Keyed by the two elements in alphabetical order. */
const VENUS_MARS: Record<string, string> = {
  "Fire-Fire": "what you love and how you chase it match, fast and fiery. Just leave room for the slow moments.",
  "Air-Fire": "you want excitement and good conversation, and you go after it with words and nerve.",
  "Fire-Water": "passion meets deep feeling, so love can feel like a rollercoaster. Name the feeling before you act on it.",
  "Earth-Fire": "part of you wants it now and part of you wants it to last. Let the slow side pick who, and the quick side make the move.",
  "Air-Air": "you love with your head first. Talking is how you get close; remember to show it too.",
  "Air-Water": "head and heart pull different ways: you think it, then you feel it. Give yourself time for both.",
  "Air-Earth": "you want ideas and you want something real. Plans you can actually build together suit you.",
  "Water-Water": "you love deeply and on instinct. Keep your boundaries so you don’t lose yourself in someone.",
  "Earth-Water": "feeling and loyalty go hand in hand for you: slow, steady and very caring.",
  "Earth-Earth": "you’re steady, loyal and practical in love. Keep a little surprise in it so it never goes stale.",
};

/** Your Venus and Mars read together, by their signs' elements. */
export function venusMars(venus: string, mars: string): string {
  const key = [venus, mars].sort().join("-");
  const lead = venus === mars ? `Your Venus and Mars are both in ${venus.toLowerCase()} signs` : `Your Venus is in ${an(venus.toLowerCase())} sign and your Mars in ${an(mars.toLowerCase())} one`;
  return `${lead}, so ${VENUS_MARS[key] ?? "the two work together in their own way."}`;
}

/** The Midheaven by sign: the public direction astrology reads in it. */
export const MC_WORK: Record<string, string> = {
  Aries: "a career of firsts: leading, starting things, being your own boss. People see you as the go-getter.",
  Taurus: "a career built slowly and solidly: money, design, food, anything real you can touch. People see you as reliable, with great taste.",
  Gemini: "a career in words and ideas: writing, media, teaching, sales. People see you as smart and quick.",
  Cancer: "a career looking after people: care, home, food, the family business. People see you as the safe pair of hands.",
  Leo: "a career where you’re seen: performing, leading, creating. You’re meant to have your name on it.",
  Virgo: "a career in getting it right: health, editing, analysis, craft. People see you as the expert who fixes things.",
  Libra: "a career in people and beauty: design, law, partnerships, diplomacy. People see you as fair and charming.",
  Scorpio: "a career that goes deep: research, psychology, finance, anything with power or secrets. People see you as intense and capable.",
  Sagittarius: "a career with big horizons: travel, teaching, publishing, ideas. People see you as the inspiring one.",
  Capricorn: "a career climbed one rung at a time: management, structure, an empire of your own. People see you as the authority.",
  Aquarius: "a career that does it differently: tech, causes, communities, the future. People see you as the innovator.",
  Pisces: "a career that feels like a calling: art, music, healing, service. People see you as the creative or the carer.",
};

/** Mars by sign: how you hustle. */
export const MARS_WORK: Record<string, string> = {
  Aries: "You work fast and like to be first. Short sprints and a clear target bring out your best; waiting around kills it.",
  Taurus: "Slow to start, impossible to stop. Give yourself a steady pace and you’ll outlast everyone.",
  Gemini: "You work best juggling a few things at once. Variety keeps your energy up; one dull task drains it.",
  Cancer: "You work hardest for people you care about. A team that feels like family gets your best.",
  Leo: "You bring the energy and you like the credit. Lead the project and you’ll go the extra mile.",
  Virgo: "You hustle through detail and care. You’re the one who makes it work properly; just don’t burn out perfecting it.",
  Libra: "You work best with a partner or a team. Fair deals and good people motivate you more than pressure does.",
  Scorpio: "You’re quietly relentless. Once you commit, you go all in and you don’t give up.",
  Sagittarius: "You need a mission you believe in. Freedom and a big goal and you’ll run with it.",
  Capricorn: "Hard work and long goals come naturally. Ambition is your fuel; schedule the rest too.",
  Aquarius: "You work your own way and push for better systems. Rules for the sake of rules drive you up the wall.",
  Pisces: "You work in waves, led by inspiration. Creative or caring work keeps you going better than a strict grind.",
};

/** Saturn by sign: the lesson work keeps teaching you. Finishes “For you: …”. */
export const SATURN_WORK: Record<string, string> = {
  Aries: "patience. Going second, or going slower, can still win.",
  Taurus: "your worth is more than what you earn or own.",
  Gemini: "focus. Finish one thing before you start the next, and trust what you already know.",
  Cancer: "look after yourself as well as everyone else, and try not to take work personally.",
  Leo: "confidence that doesn’t need applause, and leading without needing to be liked.",
  Virgo: "knowing when good is good enough. Done beats perfect.",
  Libra: "making the call and standing by it, even when someone’s unhappy.",
  Scorpio: "trust, and letting go of control. You don’t have to carry it all alone.",
  Sagittarius: "commitment. Stick with something long enough for it to pay off.",
  Capricorn: "you’re more than your job title. Success means little if you’re running on empty.",
  Aquarius: "belonging. Work with the group without losing what makes you you.",
  Pisces: "boundaries and structure, so your gifts don’t drain away.",
};

/** Jupiter by sign: where luck finds you at work. */
export const JUPITER_WORK: Record<string, string> = {
  Aries: "Luck comes when you go first: start the thing, pitch the idea, take the risk early.",
  Taurus: "Luck comes through patience, money sense and making things that last.",
  Gemini: "Luck comes through talking, networking, writing and learning new things.",
  Cancer: "Luck comes through people who feel like family, work from home and trusting your gut.",
  Leo: "Luck comes when you put yourself out there: create, perform, lead.",
  Virgo: "Luck comes through skill, service and doing the small things brilliantly.",
  Libra: "Luck comes through partnerships, collaborations and the people you know.",
  Scorpio: "Luck comes through going deep: research, shared money and a bold change of course.",
  Sagittarius: "Luck comes through travel, teaching, study and the big idea.",
  Capricorn: "Luck comes through hard work that adds up, and saying yes to responsibility.",
  Aquarius: "Luck comes through groups, tech, causes and doing it differently.",
  Pisces: "Luck comes through creativity, kindness and following a hunch.",
};

/** How each sign goes about things, for the houses of work and money. Finishes “you earn … / you climb …”. */
export const SIGN_HOW: Record<string, string> = {
  Aries: "boldly and fast, on your own terms",
  Taurus: "steadily, building something that lasts",
  Gemini: "through talk, ideas and doing a few things at once",
  Cancer: "by looking after people and trusting your gut",
  Leo: "in plain sight, with your name on it",
  Virgo: "by getting the details right and being useful",
  Libra: "through people, partnerships and good taste",
  Scorpio: "privately and intensely, all in or not at all",
  Sagittarius: "with room to roam and a reason to believe in it",
  Capricorn: "patiently, one rung at a time",
  Aquarius: "your own way, with a group or a big idea behind you",
  Pisces: "by following your gut, your imagination and what moves you",
};

/** A core number at work (life path or expression), said to you as a whole clause. */
export const NUM_WORK: Record<number, string> = {
  1: "you’re at your best leading, starting things and working on your own terms.",
  2: "you shine in partnerships, teams and anything that needs tact and patience.",
  3: "you’re made for work where you talk, write, create or perform.",
  4: "you’re the one who builds the system that works and makes the plan real.",
  5: "you need variety, movement and change; a job that’s the same every day drains you.",
  6: "you thrive looking after people: care, teaching, design, anything that helps or makes life lovelier.",
  7: "you’re the researcher and the specialist: deep focus, real expertise and time to think.",
  8: "you’re built for business: running things, money and big decisions.",
  9: "you want work with meaning, the kind that helps a lot of people.",
  11: "you’re the one who inspires: teaching, guiding, putting a vision into words.",
  22: "you’re the master builder: big projects, organisations, plans that outlive you.",
  33: "you’re the teacher and the healer: work that serves people and lifts them up.",
};

/** The soul urge in love: what you want most from closeness. Finishes “which for you is …”. */
export const NUM_LOVE: Record<number, string> = {
  1: "being met as an equal, with room to stay your own person.",
  2: "real partnership: closeness, tenderness and someone on your side.",
  3: "joy: someone to laugh with, play with and talk to for hours.",
  4: "security: loyalty, honesty and a love you can count on.",
  5: "freedom and adventure, a love that keeps life interesting.",
  6: "loving and being loved at home: family, care and a shared nest.",
  7: "depth: someone who gets your inner world and respects your alone time.",
  8: "a power couple: respect, ambition and building something together.",
  9: "a big-hearted love with meaning, one that makes you both better people.",
  11: "a soul connection: someone who feels like they were meant to find you.",
  22: "a partner to build a whole life with, the big plan and the everyday.",
  33: "a love that heals: deep care given and, just as much, received.",
};

/** Numerology's personal year in love, 1 to 9 (11, 22 and 33 read as 2, 4 and 6). */
export const PY_LOVE_BESTIE: Record<number, string> = {
  1: "A fresh-start year for love. Meet new people, open a new chapter with someone, or finally ask.",
  2: "The year of the pair. Go slow, be patient, let closeness build; it’s not a year to force things.",
  3: "Light and social. Flirt, go out, have fun; keep it playful and love goes well.",
  4: "A building year. Commitment, routines and the unglamorous work that makes love last.",
  5: "A changeable year. Attraction runs strong and restless, so hold things loosely and decide late.",
  6: "The home year. Moving in, family, looking after each other: numerology reads it as a strong year to commit.",
  7: "A quieter, inward year. Get to know your own heart first: fewer people, more honesty.",
  8: "Love meets ambition. The relationship that helps you both grow is the one to back.",
  9: "A letting-go year. Release what’s finished so there’s room for what comes next.",
};

/** Numerology's personal year at work, 1 to 9. */
export const PY_WORK_BESTIE: Record<number, string> = {
  1: "Launch year. Start the business, take the job, put your name on it.",
  2: "A patient year. Work with others, negotiate, and wait for the right moment to push.",
  3: "Get seen. Pitch, post, publish, present: it’s the year for your work to be noticed.",
  4: "Build. Systems, skills and the steady graft that pays off later.",
  5: "A change of direction. New field, new city, new way of working; stay flexible.",
  6: "Step up. More responsibility, leading or looking after a team.",
  7: "Study and plan. Research, retrain, think it through; not the year for the big launch.",
  8: "Harvest. Money, standing and recognition: the results year of your cycle.",
  9: "Wrap up. Finish the project, close the chapter, clear your desk for what’s next.",
};

/** "a" or "an", by the word's first letter. */
function an(w: string): string {
  return `${/^[aeiou]/i.test(w) ? "an" : "a"} ${w}`;
}
