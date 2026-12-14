#!/usr/bin/env bash
# Publie la version de package.json sur npm, sans jeton : npm échange l'identité
# OIDC du workflow GitHub Actions contre un droit de publication (npm >= 11.5.1).
set -euo pipefail

NAME=$(node -p "require('./package.json').name")
VERSION=$(node -p "require('./package.json').version")

if npm view "$NAME@$VERSION" version >/dev/null 2>&1; then
  echo "$NAME@$VERSION est déjà sur npm, rien à publier."
  exit 0
fi

pnpm run build
npm publish --provenance --access public
git tag "v$VERSION"
git push origin "v$VERSION"
