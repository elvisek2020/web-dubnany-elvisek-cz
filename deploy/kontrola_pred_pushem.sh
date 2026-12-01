#!/bin/bash
# Kontrola před pushem do veřejného forku: do gitu nesmí jít údaje o interní infrastruktuře
# (názvy a adresy serverů, uživatelé, cesty na serveru) ani lokální soubory s nimi.
# Konkrétní hodnoty patří jen do _docs/ a .env (obojí mimo git).
# Použití: deploy/kontrola_pred_pushem.sh   (kontroluje sledované i připravené soubory)
set -uo pipefail
cd "$(dirname "$0")/.."

chyba=0
# Vzory se skládají z kousků, aby je tento soubor sám neobsahoval doslova.
VZOR="SRV""-[A-Z]|10\\.1\\.[0-9]{1,3}\\.[0-9]{1,3}|docker""user|/opt""/docker|mnd\\.local"
if git grep -n -I -E "$VZOR" -- . ':!deploy/kontrola_pred_pushem.sh'; then
  echo "CHYBA: ve sledovaných souborech jsou údaje o infrastruktuře (viz výše)."; chyba=1
fi
if git ls-files | grep -E '(^|/)_docs/|settings\.local\.json$|(^|/)\.env$|(^|/)CLAUDE\.local\.md$|\.sqlite$'; then
  echo "CHYBA: v gitu jsou lokální soubory, které do veřejného repa nepatří (viz výše)."; chyba=1
fi
# Symlinky pracovních složek (deploy/prace_odkazy.sh) nesou místní cestu a do gitu nepatří.
if git ls-files -s | awk '$1 == "120000" {print $4}' | grep .; then
  echo "CHYBA: v gitu jsou symlinky (viz výše), nejspíš pracovní složky mimo iCloud."; chyba=1
fi
[ $chyba = 0 ] && echo "kontrola před pushem: OK"
exit $chyba
