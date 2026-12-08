# react-jwt-session

## 0.3.0

### Minor Changes

- 27c7cf6: `useUserContext()` expose `status` (`idle`, `loading`, `error`) et `error` : l'état de `authenticator`, `authenticatorWithJwt` et de la restauration de la session.
- 2fcb2cd: Nouvelle option `clockSkewSeconds` dans `setUserConfig` : `isLogged` et `hasRole` tolèrent un token expiré depuis moins de ce nombre de secondes, pour une horloge client en avance. Valeur par défaut : `0` (comportement inchangé).
- 9ced86f: `decodeJwt` décode désormais les segments en base64url (RFC 7515) : un JWT dont le header ou le payload contient `-` ou `_` (accents, emojis…) ne lève plus `InvalidCharacterError`.

  Un token illisible (autre chose que trois segments, base64url, UTF-8 ou JSON invalide, header ou payload qui n'est pas un objet) ne lève plus d'exception : `decodeJwt` renvoie `null`, `getTokenDecrypted()` renvoie `undefined`, et `isLogged()` / `hasRole()` renvoient `false`.

  Le type de retour de `decodeJwt` devient `JwtDecoded | null` : les appelants directs de `decodeJwt` doivent gérer `null`. `getTokenDecrypted`, `isLogged` et `hasRole` gardent leur type.

- 5807a18: `UserProvider` suit désormais la session des autres onglets via l'événement `storage` : une déconnexion y remet `user` à `undefined`, une connexion recharge l'utilisateur.

### Patch Changes

- 0f6c724: Un `logout()` fait pendant un `getUser` en cours ne ressuscite plus la session : `UserProvider` jette la réponse de `getUser`, `refreshUser`, `authenticator` et `authenticatorWithJwt` arrivée après un logout (du contexte ou importé du paquet). Pas d'utilisateur dans le contexte ni dans le stockage, pas d'`onUserChange` ni d'`onLoginSuccess`, pas de second `logout` si la réponse est une erreur ; l'opération résout `undefined` et `status` revient à `idle`.
- 236ed3d: Le `logout` de `useUserContext()` vide aussi l'utilisateur du contexte : après `await logout()`, `user` vaut `undefined` et `onUserChange` reçoit `null`, dans l'onglet même qui se déconnecte.

## 0.2.1

### Patch Changes

- 5a167e3: Move the package to the hermez-agency organization: author, repository, bugs and homepage now point to Hermez and hermez-agency/react-jwt-session.

## 0.2.0

### Minor Changes

- 27dcf79: Covers the whole lifecycle of a LexikJWT session, without breaking the 0.1 API.

  - Refresh token: `setUserToken({ token, refreshToken })` stores it under its own
    key; `getRefreshToken` / `setRefreshToken` / `clearRefreshToken`.
  - Configurable transport, with no HTTP client dependency: `refreshTokenRequest`
    and `revokeRefreshToken` in `setUserConfig`, or a `fetch` on `refreshUrl` /
    `logoutUrl`.
  - `refreshSession()`: concurrent calls share one exchange; a 4xx clears the
    refresh token, a 5xx or a network failure keeps it.
  - `keepSessionAlive()`: renews before expiry (`renewalMargin`, two minutes by
    default), and again when the tab becomes visible or the network comes back.
  - `logout()` now returns a promise: it revokes the refresh token on the API and
    never rejects. The storage is still cleared as soon as it is called.
  - `loadSession()` resolves `{ user, roles, token }` or `null`, renewing first
    when needed; `invalidateSession()` forces a new read.
  - `TooManyLoginAttemptsError` for a 429 on sign-in.
  - New `react-jwt-session/resource-view` sub-path:
    `createScopeAuthorization({ roles })` protects a react-resource-view 0.12
    scope in one line. `react-resource-view` is an optional peer dependency, never
    imported by the main entry.
