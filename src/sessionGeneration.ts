/**
 * Number of the current session, bumped by every logout.
 *
 * An operation reads it before its first `await` and compares it once the
 * answer comes back: if a logout happened in between, the answer belongs to a
 * session that is over and gets dropped. It lives at module level because
 * `logout()` is also called directly, outside of any `UserProvider`.
 */
let generation = 0

export const getSessionGeneration = (): number => generation

export const nextSessionGeneration = (): number => ++generation
