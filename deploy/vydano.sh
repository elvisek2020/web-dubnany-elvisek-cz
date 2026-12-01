#!/bin/bash
# Kopie hotového webu (site/) do zálohované složky: výchozí vydano/ v repu, cíl jde změnit v .env (IZOMAPA_VYDANO).
# Pouští ho deploy/publikuj.sh po nahrání releasu, jde spustit i ručně.
#
# Kopíruje jen změněné soubory a přepisuje je na místě (--inplace). Synchronizace (iCloud Drive) pak vidí změnu
# souboru, ne smazání a nové založení, ze kterého dělá konfliktní kopie „název 2.webp“. Co v site/ už není, smaže.
# Kompatibilní s /bin/bash 3.2 (macOS).
set -euo pipefail

cd "$(dirname "$0")/.."

die() { echo "CHYBA: $*" >&2; exit 1; }

if [ -f .env ]; then set -a; . ./.env; set +a; fi
CIL="${IZOMAPA_VYDANO:-vydano}"
case "$CIL" in site|site/*|./site|./site/*) die "IZOMAPA_VYDANO nesmí být site/" ;; esac

RSYNC=""
for r in /opt/homebrew/bin/rsync /usr/local/bin/rsync "$(command -v rsync || true)"; do
  if [ -x "$r" ] && ! "$r" --version 2>&1 | grep -qi openrsync; then RSYNC="$r"; break; fi
done
[ -n "$RSYNC" ] || die "chybí GNU rsync (macOS: brew install rsync)"

[ -f site/verze.json ] || die "chybí site/verze.json (web ještě nebyl publikovaný, deploy/publikuj.sh)"
VERZE="$(python3 -I -c 'import json; print(json.load(open("site/verze.json", encoding="utf-8"))["mapa"])')"

mkdir -p "$CIL"
echo "› kopíruju vydanou verzi $VERZE do $CIL/ (jen změny)"
"$RSYNC" -a --delete --inplace --exclude .DS_Store site/ "$CIL/"
echo "› $CIL/: verze $VERZE, $(find -H "$CIL" -type f | wc -l | tr -d ' ') souborů"
