import { getTokenDecrypted } from "@/getTokenDecrypted"
import { getClockSkewSeconds } from "@/sessionExpiry"

export function isLogged(): boolean {
  const tokenDecrypted = getTokenDecrypted()

  if (!tokenDecrypted) return false

  if (!tokenDecrypted.payload.exp) return false

  return Date.now() <=
    (tokenDecrypted.payload.exp + getClockSkewSeconds()) * 1000
}
