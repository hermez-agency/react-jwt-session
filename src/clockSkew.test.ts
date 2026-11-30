import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { setUserToken } from "@/UserToken"
import { defaultClockSkewSeconds, getClockSkewSeconds } from "@/sessionExpiry"
import { setUserConfig } from "@/UserConfig"
import { isLogged } from "@/isLogged"
import { hasRole } from "@/hasRole"
import { buildToken } from "@/test/buildToken"

const now = new Date("2026-01-01T12:00:00Z")
const exp = Math.floor(now.getTime() / 1000)

const signIn = (payload: Record<string, unknown>) =>
  setUserToken({ token: buildToken({ exp, roles: ["ROLE_ADMIN"], ...payload }) })

describe("clockSkewSeconds", () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    setUserConfig({ clockSkewSeconds: undefined })
    signIn({})
  })
  afterEach(() => {
    vi.useRealTimers()
    setUserConfig({ clockSkewSeconds: undefined })
  })

  const at = (secondsAfterExp: number) =>
    vi.setSystemTime(now.getTime() + secondsAfterExp * 1000)

  it("defaults to no tolerance", () => {
    expect(defaultClockSkewSeconds).toBe(0)
    expect(getClockSkewSeconds()).toBe(0)
  })

  it("keeps the strict check without a skew", () => {
    at(0)
    expect(isLogged()).toBe(true)
    at(0.001)
    expect(isLogged()).toBe(false)
  })

  it("accepts a token expired for less than the skew", () => {
    setUserConfig({ clockSkewSeconds: 30 })
    at(29)
    expect(isLogged()).toBe(true)
    expect(hasRole("ROLE_ADMIN")).toBe(true)
  })

  it("accepts a token expired for exactly the skew", () => {
    setUserConfig({ clockSkewSeconds: 30 })
    at(30)
    expect(isLogged()).toBe(true)
  })

  it("refuses a token expired for more than the skew", () => {
    setUserConfig({ clockSkewSeconds: 30 })
    at(30.001)
    expect(isLogged()).toBe(false)
    expect(hasRole("ROLE_ADMIN")).toBe(false)
  })

  it("still refuses a token without exp", () => {
    setUserConfig({ clockSkewSeconds: 30 })
    signIn({ exp: undefined })
    at(0)
    expect(isLogged()).toBe(false)
  })
})
