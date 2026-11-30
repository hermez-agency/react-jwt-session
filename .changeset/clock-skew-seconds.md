---
"react-jwt-session": minor
---

Nouvelle option `clockSkewSeconds` dans `setUserConfig` : `isLogged` et `hasRole` tolèrent un token expiré depuis moins de ce nombre de secondes, pour une horloge client en avance. Valeur par défaut : `0` (comportement inchangé).
