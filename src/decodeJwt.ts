interface JwtPayload {
  sub?: string // Subject (souvent l'utilisateur)
  name?: string // Nom de l'utilisateur
  iat?: number // Issued At (timestamp de création)
  exp?: number // Expiration Time (timestamp d'expiration)
  roles?: string[]

  [key: string]: any // On permet d'autres propriétés facultatives
}

interface JwtHeader {
  alg: string // Algorithme utilisé, ex: "HS256"
  typ: string // Type, généralement "JWT"
  [key: string]: any // On permet d'autres propriétés facultatives
}

export interface JwtDecoded {
  header: JwtHeader
  payload: JwtPayload
  signature: string
}

const utf8 = new TextDecoder("utf-8", { fatal: true })

/**
 * Decodes one base64url segment (RFC 7515 §2: `-` and `_` for `+` and `/`, no
 * `=`) into UTF-8 text. Throws on anything else.
 */
function base64UrlDecode(segment: string): string {
  const base64 = segment.replace(/-/g, "+").replace(/_/g, "/")
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=")

  return utf8.decode(Uint8Array.from(atob(padded), (c) => c.charCodeAt(0)))
}

function parseObject(segment: string): Record<string, any> {
  const value: unknown = JSON.parse(base64UrlDecode(segment))

  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TypeError("JWT segment is not a JSON object")
  }

  return value as Record<string, any>
}

/**
 * Decodes a JWT without verifying it. `null` when the token cannot be read:
 * not three segments, a segment that is not base64url, not UTF-8, not JSON, or
 * a header or payload that is not an object.
 */
export function decodeJwt(token: string): JwtDecoded | null {
  const parts = token.split(".")

  if (parts.length !== 3) {
    return null
  }

  try {
    return {
      header: parseObject(parts[0]) as JwtHeader,
      payload: parseObject(parts[1]) as JwtPayload,
      signature: parts[2],
    }
  } catch {
    return null
  }
}
