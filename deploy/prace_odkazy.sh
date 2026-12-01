#!/bin/bash
# Pracovní složky izomapy mimo složku synchronizovanou s iCloud Drive (nebo Dropboxem, OneDrivem).
# Render přepisuje tisíce souborů a synchronizace z nich dělá konfliktní kopie „název 2.webp“.
# Proto build/, site/, data/, data_all/ a data_c<i>_<j>/ leží v $IZOMAPA_PRACE (.env) a v repu jsou na ně symlinky.
#
#   deploy/prace_odkazy.sh            založí chybějící cíle a odkazy (i pro nové čtverce z mesto.json);
#                                     pouštět před ./postav.sh, hlavně po rozšíření mapy
#   deploy/prace_odkazy.sh --presun   jednorázově přesune existující složky z repa do $IZOMAPA_PRACE
#
# Pozor: symlinknutá složka se v repu nikdy nemaže celá. „rm -rf site“ smaže jen odkaz (a pipeline pak založí
# skutečnou složku v iCloudu), „rm -rf site/“ smaže celý cíl. Maže se jen obsah: find site/ -mindepth 1 -delete.
# .venv a node_modules zůstávají v repu: render do nich nepíše a venv ani npm install symlink nesnesou.
# Kompatibilní s /bin/bash 3.2 (macOS).
set -euo pipefail

cd "$(dirname "$0")/.."
KOREN="$(pwd -P)"

die() { echo "CHYBA: $*" >&2; exit 1; }

PRESUN=0
case "${1:-}" in
  --presun) PRESUN=1 ;;
  "") ;;
  -h|--help) sed -n '2,14p' "$0"; exit 0 ;;
  *) die "neznámý parametr: $1 (viz --help)" ;;
esac

if [ -f .env ]; then set -a; . ./.env; set +a; fi
: "${IZOMAPA_PRACE:?chybí IZOMAPA_PRACE v .env (absolutní cesta mimo iCloud, vzor .env.example)}"
case "$IZOMAPA_PRACE" in /*) ;; *) die "IZOMAPA_PRACE musí být absolutní cesta" ;; esac
case "$IZOMAPA_PRACE/" in "$KOREN"/*) die "IZOMAPA_PRACE nesmí být uvnitř repa" ;; esac

# Názvy: pevné složky, data všech čtverců z mesto.json a data_c* složky nebo odkazy, které už v repu jsou.
NAZVY="build site data data_all $(python3 -I -c '
import json
for i, j in json.load(open("mesto.json", encoding="utf-8"))["ctverce"]:
    if (i, j) != (0, 0):
        print(f"data_c{i}_{j}")
')"
for d in data_c*; do
  if [ -e "$d" ] || [ -L "$d" ]; then NAZVY="$NAZVY $d"; fi
done

mkdir -p "$IZOMAPA_PRACE"
odkazu=0; presunuto=0; zalozeno=0
for n in $(printf '%s\n' $NAZVY | sort -u); do
  cil="$IZOMAPA_PRACE/$n"
  if [ -L "$n" ]; then
    [ "$(readlink "$n")" = "$cil" ] || die "$n je odkaz jinam ($(readlink "$n")), čekal jsem $cil"
    # visící odkaz by v pipeline shodil os.makedirs
    if [ ! -d "$cil" ]; then mkdir -p "$cil"; zalozeno=$((zalozeno + 1)); fi
    odkazu=$((odkazu + 1))
  elif [ -d "$n" ]; then
    [ "$PRESUN" -eq 1 ] || die "$n je v repu skutečná složka (synchronizuje se). Přesun: deploy/prace_odkazy.sh --presun"
    [ ! -e "$cil" ] || die "$cil už existuje, $n nepřesouvám (porovnej a vyřeš ručně)"
    echo "› přesouvám $n ($(du -sh "$n" | cut -f1)) → $cil"
    mv "$n" "$cil"
    ln -s "$cil" "$n"
    presunuto=$((presunuto + 1)); odkazu=$((odkazu + 1))
  elif [ -e "$n" ]; then
    die "$n je soubor, čekal jsem složku"
  else
    mkdir -p "$cil"
    ln -s "$cil" "$n"
    zalozeno=$((zalozeno + 1)); odkazu=$((odkazu + 1))
  fi
done

echo "› pracovní složky: $odkazu odkazů do $IZOMAPA_PRACE (přesunuto $presunuto, nově založeno $zalozeno)"
