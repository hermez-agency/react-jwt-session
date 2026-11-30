/** Encodes a value the way a JWT segment is: base64url (RFC 7515 §2), unpadded. */
export const base64UrlEncode = (value: unknown): string =>
  btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")

/** Builds a signed-looking JWT — the signature is never verified client-side. */
export const buildToken = (payload: Record<string, unknown>): string =>
  `${base64UrlEncode({ alg: "HS256", typ: "JWT" })}.${base64UrlEncode(payload)}.signature`

/** Seconds since the epoch, `seconds` from now. */
export const expiresIn = (seconds: number) => Math.floor(Date.now() / 1000) + seconds
