---
"react-jwt-session": patch
---

Le `logout` de `useUserContext()` vide aussi l'utilisateur du contexte : après `await logout()`, `user` vaut `undefined` et `onUserChange` reçoit `null`, dans l'onglet même qui se déconnecte.
