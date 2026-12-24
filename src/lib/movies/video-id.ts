/**
 * Whether a text is a YouTube video's id: eleven letters, figures, dashes
 * and underscores. It is put into addresses (the player's, the picture's),
 * so nothing else gets through. The database checks the same shape
 * (movie_tapes.trailer).
 */
export const isVideoId = (id: unknown): id is string => typeof id === "string" && /^[A-Za-z0-9_-]{11}$/.test(id);
