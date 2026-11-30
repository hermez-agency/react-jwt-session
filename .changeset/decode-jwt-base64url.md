---
"react-jwt-session": minor
---

`decodeJwt` décode désormais les segments en base64url (RFC 7515) : un JWT dont le header ou le payload contient `-` ou `_` (accents, emojis…) ne lève plus `InvalidCharacterError`.

Un token illisible (autre chose que trois segments, base64url, UTF-8 ou JSON invalide, header ou payload qui n'est pas un objet) ne lève plus d'exception : `decodeJwt` renvoie `null`, `getTokenDecrypted()` renvoie `undefined`, et `isLogged()` / `hasRole()` renvoient `false`.

Le type de retour de `decodeJwt` devient `JwtDecoded | null` : les appelants directs de `decodeJwt` doivent gérer `null`. `getTokenDecrypted`, `isLogged` et `hasRole` gardent leur type.
