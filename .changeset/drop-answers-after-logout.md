---
"react-jwt-session": patch
---

Un `logout()` fait pendant un `getUser` en cours ne ressuscite plus la session : `UserProvider` jette la réponse de `getUser`, `refreshUser`, `authenticator` et `authenticatorWithJwt` arrivée après un logout (du contexte ou importé du paquet). Pas d'utilisateur dans le contexte ni dans le stockage, pas d'`onUserChange` ni d'`onLoginSuccess`, pas de second `logout` si la réponse est une erreur ; l'opération résout `undefined` et `status` revient à `idle`.
