import { act, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getInStorage, setInStorage, removeInStorage } from "ssr-safe-storage"
import { UserProvider } from "./UserProvider"
import useUserContext from "./useUserContext"
import { keyStorageUser, userKey } from "@/storageKeys"
import { logout } from "@/logout"
import { buildToken, expiresIn } from "@/test/buildToken"

const alice = { "@id": "/users/1", firstName: "A", lastName: "B", email: "a@b.c" }

const Probe = () => {
  const { user } = useUserContext()
  return <p data-testid="email">{user?.email ?? "none"}</p>
}

const renderProvider = (getUser = vi.fn().mockResolvedValue(alice)) =>
  render(
    <UserProvider context={{ getUser, logout: vi.fn() } as never}>
      <Probe />
    </UserProvider>
  )

const fire = (key: string | null) =>
  act(() => {
    window.dispatchEvent(new StorageEvent("storage", { key }))
  })

describe("UserProvider storage sync", () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => localStorage.clear())

  it("clears the user when another tab logs out", async () => {
    setInStorage(keyStorageUser, { token: buildToken({ exp: expiresIn(600) }) })
    setInStorage(userKey, alice)
    renderProvider()
    await screen.findByText("a@b.c")

    removeInStorage(keyStorageUser)
    removeInStorage(userKey)
    fire(keyStorageUser)

    expect(screen.getByTestId("email").textContent).toBe("none")
  })

  it("loads the user when another tab logs in", async () => {
    renderProvider()
    expect(screen.getByTestId("email").textContent).toBe("none")

    setInStorage(keyStorageUser, { token: buildToken({ exp: expiresIn(600) }) })
    setInStorage(userKey, alice)
    fire(userKey)

    expect(await screen.findByText("a@b.c")).toBeTruthy()
  })

  it("ignores unrelated keys and removes its listener on unmount", () => {
    const remove = vi.spyOn(window, "removeEventListener")
    const { unmount } = renderProvider()
    fire("other")
    unmount()
    expect(remove).toHaveBeenCalledWith("storage", expect.any(Function))
  })
})

describe("UserProvider status and error", () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => localStorage.clear())

  let ctx: ReturnType<typeof useUserContext>
  const Capture = () => {
    ctx = useUserContext()
    return null
  }
  const renderWith = (config: Record<string, unknown>) =>
    render(
      <UserProvider context={{ logout: vi.fn(), ...config } as never}>
        <Capture />
      </UserProvider>
    )
  const deferred = <T,>() => {
    let resolve!: (v: T) => void
    const promise = new Promise<T>((res) => {
      resolve = res
    })
    return { promise, resolve }
  }

  it("is idle at first", () => {
    renderWith({})
    expect(ctx.status).toBe("idle")
    expect(ctx.error).toBeUndefined()
  })

  it("is loading during authenticator then idle on success", async () => {
    const login = deferred<{ token: string }>()
    renderWith({
      authenticator: () => login.promise,
      getUser: vi.fn().mockResolvedValue(alice),
    })
    let done!: Promise<unknown>
    act(() => {
      done = ctx.authenticator({ email: "a", password: "b" } as never)
    })
    expect(ctx.status).toBe("loading")
    await act(async () => {
      login.resolve({ token: "t" })
      await done
    })
    expect(ctx.status).toBe("idle")
    expect(ctx.error).toBeUndefined()
  })

  it("keeps the thrown error, rejects, and clears it on the next attempt", async () => {
    const failure = new Error("bad credentials")
    const authenticator = vi
      .fn()
      .mockRejectedValueOnce(failure)
      .mockResolvedValue({ token: "t" })
    renderWith({ authenticator, getUser: vi.fn().mockResolvedValue(alice) })

    await act(async () => {
      await expect(ctx.authenticator({} as never)).rejects.toBe(failure)
    })
    expect(ctx.status).toBe("error")
    expect(ctx.error).toBe(failure)

    await act(async () => {
      await ctx.authenticator({} as never)
    })
    expect(ctx.status).toBe("idle")
    expect(ctx.error).toBeUndefined()
  })

  it("reports authenticatorWithJwt loading, success and failure", async () => {
    const profile = deferred<typeof alice>()
    const getUser = vi.fn().mockReturnValueOnce(profile.promise)
    renderWith({ getUser, onLoginSuccess: vi.fn() })
    let done!: Promise<unknown>
    act(() => {
      done = ctx.authenticatorWithJwt(buildToken({ exp: expiresIn(600) }))
    })
    expect(ctx.status).toBe("loading")
    await act(async () => {
      profile.resolve(alice)
      await done
    })
    expect(ctx.status).toBe("idle")

    getUser.mockRejectedValue(new Error("nope"))
    vi.spyOn(console, "warn").mockImplementation(() => {})
    await act(async () => {
      await expect(
        ctx.authenticatorWithJwt(buildToken({ exp: expiresIn(600) }))
      ).rejects.toThrow()
    })
    expect(ctx.status).toBe("error")
    expect(ctx.error).toBeInstanceOf(Error)
  })

  it("is loading while the session is restored on mount", async () => {
    setInStorage(keyStorageUser, { token: buildToken({ exp: expiresIn(600) }) })
    const profile = deferred<typeof alice>()
    renderWith({ getUser: () => profile.promise })
    expect(ctx.status).toBe("loading")
    await act(async () => {
      profile.resolve(alice)
    })
    expect(ctx.status).toBe("idle")
    expect(ctx.user).toEqual(alice)
  })

  it("reports a failed restoration", async () => {
    setInStorage(keyStorageUser, { token: buildToken({ exp: expiresIn(600) }) })
    const failure = new Error("down")
    vi.spyOn(console, "warn").mockImplementation(() => {})
    renderWith({ getUser: vi.fn().mockRejectedValue(failure) })
    await act(async () => {})
    expect(ctx.status).toBe("error")
    expect(ctx.error).toBe(failure)
  })
})

describe("UserProvider logout", () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => localStorage.clear())

  let ctx: ReturnType<typeof useUserContext>
  const Capture = () => {
    ctx = useUserContext()
    return null
  }

  it("clears the user of the context once the storage is emptied", async () => {
    setInStorage(keyStorageUser, { token: buildToken({ exp: expiresIn(600) }) })
    setInStorage(userKey, alice)
    const logout = vi.fn(async () => {
      removeInStorage(keyStorageUser)
      removeInStorage(userKey)
    })
    const onUserChange = vi.fn()
    render(
      <UserProvider
        context={
          {
            getUser: vi.fn().mockResolvedValue(alice),
            logout,
            onUserChange,
          } as never
        }
      >
        <Capture />
      </UserProvider>
    )
    await act(async () => {})
    expect(ctx.user).toEqual(alice)

    await act(() => ctx.logout())

    expect(ctx.user).toBeUndefined()
    expect(onUserChange).toHaveBeenLastCalledWith(null)
    expect(logout).toHaveBeenCalledTimes(1)
  })
})

describe("UserProvider responses arriving after a logout", () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  let ctx: ReturnType<typeof useUserContext>
  const Capture = () => {
    ctx = useUserContext()
    return null
  }
  const deferred = <T,>() => {
    let resolve!: (v: T) => void
    let reject!: (e: unknown) => void
    const promise = new Promise<T>((res, rej) => {
      resolve = res
      reject = rej
    })
    return { promise, resolve, reject }
  }
  const signIn = () =>
    setInStorage(keyStorageUser, { token: buildToken({ exp: expiresIn(600) }) })
  const renderWith = (config: Record<string, unknown>) => {
    const onUserChange = vi.fn()
    const logout = vi.fn(async () => {
      removeInStorage(keyStorageUser)
      removeInStorage(userKey)
    })
    render(
      <UserProvider context={{ logout, onUserChange, ...config } as never}>
        <Capture />
      </UserProvider>
    )
    return { onUserChange, logout }
  }
  const expectSignedOut = (onUserChange: ReturnType<typeof vi.fn>) => {
    expect(ctx.user).toBeUndefined()
    expect(getInStorage(userKey)).toBeNull()
    expect(onUserChange).not.toHaveBeenCalledWith(alice)
    expect(ctx.status).toBe("idle")
    expect(ctx.error).toBeUndefined()
  }

  it("drops the user of a getUser() resolved after ctx.logout()", async () => {
    const profile = deferred<typeof alice>()
    const { onUserChange } = renderWith({ getUser: () => profile.promise })

    let done!: Promise<unknown>
    act(() => {
      done = ctx.getUser()
    })
    await act(() => ctx.logout())
    await act(async () => {
      profile.resolve(alice)
      await expect(done).resolves.toBeUndefined()
    })

    expectSignedOut(onUserChange)
  })

  it("drops the user of authenticator() and skips onLoginSuccess", async () => {
    const profile = deferred<typeof alice>()
    const onLoginSuccess = vi.fn()
    const { onUserChange } = renderWith({
      authenticator: vi.fn().mockResolvedValue({ token: "t" }),
      getUser: () => profile.promise,
      onLoginSuccess,
    })

    let done!: Promise<unknown>
    act(() => {
      done = ctx.authenticator({ email: "a", password: "b" } as never)
    })
    await act(async () => {})
    await act(() => ctx.logout())
    await act(async () => {
      profile.resolve(alice)
      await expect(done).resolves.toBeUndefined()
    })

    expectSignedOut(onUserChange)
    expect(onLoginSuccess).not.toHaveBeenCalled()
  })

  it("drops the user restored on mount", async () => {
    signIn()
    const profile = deferred<typeof alice>()
    const { onUserChange } = renderWith({ getUser: () => profile.promise })
    expect(ctx.status).toBe("loading")

    await act(() => ctx.logout())
    await act(async () => {
      profile.resolve(alice)
    })

    expectSignedOut(onUserChange)
  })

  it("drops the user when logout() is imported from the package", async () => {
    signIn()
    const profile = deferred<typeof alice>()
    const { onUserChange } = renderWith({ getUser: () => profile.promise })

    let done!: Promise<unknown>
    act(() => {
      done = ctx.getUser()
    })
    await act(() => logout())
    await act(async () => {
      profile.resolve(alice)
      await expect(done).resolves.toBeUndefined()
    })

    expect(getInStorage(userKey)).toBeNull()
    expect(onUserChange).not.toHaveBeenCalledWith(alice)
    expect(ctx.status).toBe("idle")
  })

  it("does not log out a second time when the late getUser() rejects", async () => {
    signIn()
    vi.spyOn(console, "warn").mockImplementation(() => {})
    const profile = deferred<typeof alice>()
    const { logout: configLogout } = renderWith({
      getUser: () => profile.promise,
    })

    await act(() => ctx.logout())
    expect(configLogout).toHaveBeenCalledTimes(1)
    await act(async () => {
      profile.reject(new Error("401"))
    })

    expect(configLogout).toHaveBeenCalledTimes(1)
    expect(ctx.status).toBe("idle")
    expect(ctx.error).toBeUndefined()
  })

  it("resolves authenticatorWithJwt to undefined without throwing", async () => {
    const profile = deferred<typeof alice>()
    const onLoginSuccess = vi.fn()
    const { onUserChange } = renderWith({
      getUser: () => profile.promise,
      onLoginSuccess,
    })

    let done!: Promise<unknown>
    act(() => {
      done = ctx.authenticatorWithJwt(buildToken({ exp: expiresIn(600) }))
    })
    await act(() => ctx.logout())
    await act(async () => {
      profile.resolve(alice)
      await expect(done).resolves.toBeUndefined()
    })

    expectSignedOut(onUserChange)
    expect(onLoginSuccess).not.toHaveBeenCalled()
  })

  it("still fails authenticatorWithJwt when getUser() rejects, even if the config logout is the package one", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})
    renderWith({
      getUser: vi.fn().mockRejectedValue(new Error("nope")),
      logout,
    })

    await act(async () => {
      await expect(
        ctx.authenticatorWithJwt(buildToken({ exp: expiresIn(600) }))
      ).rejects.toThrow("Authentification with jwt has failed")
    })
    expect(ctx.status).toBe("error")
  })
})
