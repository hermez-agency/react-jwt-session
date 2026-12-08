import { ReactNode, useCallback, useEffect, useRef, useState } from "react"
import { UserContext } from "./UserContext"
import { getUserInLocalStorage, setUserInLocalStorage, UserInterface } from "@/user"
import { AuthStatus, getUserConfig, UserContextInterface } from "@/UserConfig"
import { LoginRequestInterface } from "@/LoginRequestInterface"
import { isLogged } from "@/isLogged"
import { setUserToken } from "@/UserToken"
import { invalidateSession } from "@/loadSession"
import { keyStorageUser, userKey } from "@/storageKeys"

interface UserProviderProps {
  children: ReactNode
  context?: Partial<UserContextInterface>
}

export const UserProvider = ({
  children,
  context: baseContext,
}: UserProviderProps) => {
  const userConfig = {
    ...getUserConfig(),
    ...baseContext,
  } as UserContextInterface

  const [user, setUser] = useState<UserInterface | undefined>(undefined)
  const [status, setStatus] = useState<AuthStatus>("idle")
  const [error, setError] = useState<unknown>(undefined)
  const hasFetched = useRef<boolean>(false)

  // Runs an operation while reporting it through `status` and `error`: the
  // previous error is dropped when a new attempt starts, and a failure is
  // recorded then thrown again, so callers keep their own handling.
  const track = async <T,>(operation: () => Promise<T>): Promise<T> => {
    setStatus("loading")
    setError(undefined)
    try {
      const result = await operation()
      setStatus("idle")
      return result
    } catch (e) {
      setError(e)
      setStatus("error")
      throw e
    }
  }

  const updateUser = useCallback((newUser: UserInterface | undefined) => {
    if (!newUser) {
      userConfig.logout()
    }
    setUserInLocalStorage(newUser as UserInterface)
    invalidateSession()
    setUser(newUser)
  }, [])

  // Replaces the `logout` of the config: the storage is emptied first, then the
  // user of the context, so this tab follows its own logout — the `storage`
  // event only reaches the other tabs.
  const logout = useCallback(() => {
    const done = Promise.resolve(userConfig.logout())
    setUser(undefined)
    return done
  }, [])

  const authenticator = useCallback(
    (loginRequest: LoginRequestInterface) =>
      track(async () => {
        const loginResponse = await userConfig.authenticator(loginRequest)

        if (userConfig.getUser) {
          const authenticatedUser = await userConfig.getUser()
          updateUser(authenticatedUser)

          if (userConfig.onLoginSuccess && authenticatedUser) {
            await userConfig.onLoginSuccess({ user: authenticatedUser })
          }
        }

        return loginResponse
      }),
    [userConfig, updateUser]
  )

  const getUser = useCallback(async () => {
    if (!user) {
      const currentUser = await userConfig.getUser()
      updateUser(currentUser)
      return currentUser
    }
    return user
  }, [user, userConfig, updateUser])

  const refreshUser = useCallback(async () => {
    let refreshedUser: UserInterface | undefined = undefined
    setStatus("loading")
    setError(undefined)
    try {
      refreshedUser = await userConfig.getUser()
      setStatus("idle")
    } catch (e) {
      console.warn("user not found")
      setError(e)
      setStatus("error")
    }

    updateUser(refreshedUser)
    return refreshedUser
  }, [user, userConfig, updateUser])

  const uriId = useCallback(() => getUserInLocalStorage()?.["@id"], [])

  const authenticatorWithJwt = (token: string) =>
    track(async () => {
      setUserToken({ token })
      const user = await refreshUser()
      if (!user) {
        throw new Error("Authentification with jwt has failed")
      }
      await userConfig.onLoginSuccess({ user })
      return user
    })

  useEffect(() => {
    if (!user && isLogged()) {
      if (!hasFetched.current) {
        hasFetched.current = true
        refreshUser()
      }
    }
  }, [user])

  // Follows the session of the other tabs: the `storage` event only fires in
  // the tabs that did not make the change. Nothing is written back here, so two
  // tabs cannot keep waking each other up.
  useEffect(() => {
    if (typeof window === "undefined") return

    const onStorage = (event: StorageEvent) => {
      // `key` is null when the whole storage was cleared.
      if (
        event.key !== null &&
        event.key !== keyStorageUser &&
        event.key !== userKey
      ) {
        return
      }

      invalidateSession()

      if (!isLogged()) {
        setUser(undefined)
        return
      }

      const storedUser = getUserInLocalStorage()
      if (storedUser) {
        setUser(storedUser)
      } else {
        // Signed in elsewhere, profile not stored yet: fetch it.
        hasFetched.current = true
        refreshUser()
      }
    }

    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [])

  // Lets the application follow the session — attaching the user to an error
  // reporter, resetting analytics… The library stays unaware of which tool that
  // is; it only reports who is signed in, and `null` once they are not.
  useEffect(() => {
    userConfig.onUserChange?.(user ?? null)
  }, [user])

  return (
    <UserContext.Provider
      value={{
        ...userConfig,
        user,
        status,
        error,
        uriId,
        refreshUser,
        getUser,
        authenticator,
        authenticatorWithJwt,
        logout,
      }}
    >
      {children}
    </UserContext.Provider>
  )
}
