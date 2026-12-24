/**
 * What each thing earns in Thanks, the site's points. The database counts the
 * same in leaderboard_top_page, points_of and member_profile
 * (supabase/migrations/20261223210000_social_round.sql). A film earns when it
 * was not in the shop in any way: not in its stock, not on a member's tape,
 * and not among the new releases.
 *
 * Posts on Sync, stories and comments (on Sync, under a story or a film, and
 * notes on News) earn up to a limit, so that filling the site is not the way
 * up the board: in any 24 hours the first 10 posts and stories and the first
 * 20 comments, 3 of them in one place. A comment needs three letters or a
 * photo, and earns nothing under one's own post unless it answers somebody;
 * the same words again earn nothing for a week. What is deleted gives its
 * Thanks back.
 *
 * On its own, away from shared.ts, because the server uses it too.
 */
export const POINTS = { post: 100, story: 100, comment: 50, phrase: 1, tape: 100, segment: 2 } as const;

/**
 * How they are earned, for the leaderboards, in one line of a phone. A post,
 * a story and a new film are worth the same, so one number speaks for the
 * three; what a film's segment earns is on the button that adds one.
 */
export const HOW_EARNED = `${POINTS.post} a post, story or film, ${POINTS.comment} a comment, ${POINTS.phrase} a phrase`;

/** How much of it counts, as z_earn holds it to: said where the board is read, or the eleventh post of a day looks like a fault. */
export const HOW_MANY = "Each day the first 10 posts and stories count, and the first 20 comments, 3 of them in one place.";
