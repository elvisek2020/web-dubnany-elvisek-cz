#!/bin/bash
# Publikace vyrenderované mapy (site/) na server jako nový release: releases/<RRRRMMDD.HHMM>/.
# Skript jen nahrává. Aktivní verzi přepíná deployment agent na serveru (docs/RUNBOOK.md, postup C).
#
# Použití (spouštět kdekoli, skript si najde kořen repa):
#   deploy/publikuj.sh                     nový release ze site/ (mapa hotová, commitnutá a pushnutá)
#   deploy/publikuj.sh --rozpracovano      povolí necommitnuté/nepushnuté změny (jen dokud web nese noindex)
#   deploy/publikuj.sh --placeholder DIR   nahraje statickou stránku z DIR (první nasazení, bez kontrol buildu)
#   deploy/publikuj.sh -n                  zkouška nanečisto (rsync -n), na serveru se nic nezapíše
#
# Cíl je v .env v kořeni repa (mimo git, vzor .env.example):
#   IZOMAPA_SSH=uzivatel@server        IZOMAPA_DIR=/cesta/k/projektu/na/serveru
# Přerušená publikace se při dalším spuštění dokončí do stejného adresáře (build/publikace.verze).
# Nezměněné soubory se díky --link-dest jen pevně propojí s předchozí verzí, nezabírají místo navíc.
# Kompatibilní s /bin/bash 3.2 (macOS). Potřebuje GNU rsync (na macOS `brew install rsync`): openrsync,
# který je v macOS jako /usr/bin/rsync, se se serverovým rsync 3.x u tisíců souborů náhodně zasekne.
set -euo pipefail

cd "$(dirname "$0")/.."
KOREN="$(pwd)"

die() { echo "CHYBA: $*" >&2; exit 1; }

REZIM="release"; DRY=""; PLACEHOLDER_DIR=""; ROZPRACOVANO=0
while [ $# -gt 0 ]; do
  case "$1" in
    -n|--nanecisto) DRY="-n" ;;
    --rozpracovano) ROZPRACOVANO=1 ;;
    --placeholder) REZIM="placeholder"; PLACEHOLDER_DIR="${2:-}"; shift
                   [ -d "$PLACEHOLDER_DIR" ] || die "--placeholder potřebuje existující adresář" ;;
    -h|--help) sed -n '2,16p' "$0"; exit 0 ;;
    *) die "neznámý parametr: $1 (viz --help)" ;;
  esac
  shift
done

[ -f .env ] || die "chybí .env v kořeni repa (vzor .env.example)"
set -a; . ./.env; set +a
: "${IZOMAPA_SSH:?chybí IZOMAPA_SSH v .env}"
: "${IZOMAPA_DIR:?chybí IZOMAPA_DIR v .env}"

RSYNC=""
for r in /opt/homebrew/bin/rsync /usr/local/bin/rsync "$(command -v rsync || true)"; do
  if [ -x "$r" ] && ! "$r" --version 2>&1 | grep -qi openrsync; then RSYNC="$r"; break; fi
done
[ -n "$RSYNC" ] || die "chybí GNU rsync (macOS: brew install rsync). openrsync z macOS se u tisíců souborů zasekává"
SSH="ssh -o BatchMode=yes -o ConnectTimeout=10"
REL="$IZOMAPA_DIR/releases"
remote() { $SSH "$IZOMAPA_SSH" "$@"; }

# Zámek sdílený s deploy/mhd_obnova.sh, ať se publikace a obnova MHD nepotkají.
mkdir -p build
mkdir build/.lock 2>/dev/null || die "běží jiná publikace nebo obnova MHD (build/.lock). Pokud ne, smaž build/.lock."
trap 'rmdir "$KOREN/build/.lock" 2>/dev/null || true' EXIT

echo "› server: kontrola cíle"
remote "command -v rsync >/dev/null" || die "na serveru chybí rsync (postup A1)"
remote "test -d '$REL' && test -w '$REL'" || die "na serveru chybí zapisovatelný adresář releases/ (postup A2)"

# Verze: navázání na nedokončenou publikaci, jinak nová podle času.
STAV=build/publikace.verze
if [ -f "$STAV" ]; then
  VERZE="$(cat "$STAV")"; echo "› navazuju na nedokončenou publikaci $VERZE"
else
  VERZE="$(date +%Y%m%d.%H%M)"
  if remote "test -e '$REL/$VERZE/.hotovo'"; then die "release $VERZE už na serveru je, zkus to za minutu"; fi
fi
[ -n "$DRY" ] || echo "$VERZE" > "$STAV"

COMMIT="$(git rev-parse --short=7 HEAD)"
UPSTREAM="$(git merge-base HEAD upstream/main 2>/dev/null | cut -c1-7 || true)"
DIRTY=false
if ! git diff --quiet HEAD -- 2>/dev/null; then DIRTY=true; fi

if [ "$REZIM" = "placeholder" ]; then
  SRC=build/placeholder_release
  rm -rf "$SRC"; mkdir -p "$SRC"; cp -R "$PLACEHOLDER_DIR"/. "$SRC"/
  find "$SRC" -name .DS_Store -delete
else
  SRC=site
  # MHD jen s linkami přes Dubňany (postav.sh pouští mhd.py, který bere všechny linky přes mapu); opakované spuštění nic nemění
  [ -f site/mhd.json ] && { PYTHONUTF8=1 .venv/bin/python dubnany/mhd_filtr.py || die "dubnany/mhd_filtr.py selhal"; }
  # písma a OpenSeadragon z vlastního webu místo Google Fonts a cdnjs
  python3 -I dubnany/vendor.py || die "dubnany/vendor.py selhal"
  echo "› kontrola buildu (site/)"
  python3 -I - <<'PY' || die "mapa není hotová (viz výše)"
import json, sys, os
chyby = []
if not os.path.isfile('site/index.html'): chyby.append('chybí site/index.html (build_html.py)')
try:
    t = json.load(open('site/tiles.json', encoding='utf-8'))
    o = json.load(open('site/overlay.json', encoding='utf-8'))
    m = json.load(open('mesto.json', encoding='utf-8'))
except Exception as e:
    print('nejde načíst site/tiles.json, site/overlay.json nebo mesto.json:', e); sys.exit(1)
if t.get('base', {}).get('status') != 'hotovo': chyby.append('čtverec 0,0 není hotový (tiles.json base.status)')
for k, c in t.get('chunks', {}).items():
    if c.get('status') != 'hotovo': chyby.append(f'čtverec {k} není hotový (tiles.json)')
for k, s in o.get('chunks', {}).items():
    if s != 'hotovo': chyby.append(f'čtverec {k} není hotový (overlay.json)')
for i, j in m.get('ctverce', []):
    if (i, j) != (0, 0) and f'c{i}_{j}' not in t.get('chunks', {}): chyby.append(f'čtverec {i},{j} z mesto.json chybí v tiles.json')
for c in chyby: print(' -', c)
sys.exit(1 if chyby else 0)
PY
  # AGPL: na veřejný web smí jen kód, který je ve veřejném forku.
  if [ "$ROZPRACOVANO" -eq 0 ]; then
    echo "› kontrola gitu (commit a push)"
    [ "$DIRTY" = false ] || die "necommitnuté změny ve sledovaných souborech. Commit a push, nebo --rozpracovano"
    git fetch -q origin || die "git fetch origin selhal"
    [ -z "$(git rev-list '@{u}..HEAD')" ] || die "commity nejsou pushnuté. Push, nebo --rozpracovano"
  else
    URL="$(python3 -I -c "import json;print(json.load(open('mesto.json',encoding='utf-8')).get('url',''))")"
    if [ -n "$URL" ] && H="$(curl -s -m 10 -o /dev/null -D - "$URL/health" 2>/dev/null)" && [ -n "$H" ]; then
      echo "$H" | grep -qi '^x-robots-tag:.*noindex' || die "--rozpracovano jen dokud web nese noindex ($URL)"
    fi
    echo "› POZOR: rozpracovaný release (dirty=$DIRTY, commit $COMMIT nemusí být ve forku)"
  fi
fi

# Konfliktní kopie od synchronizace (iCloud Drive a spol. při přepsání souboru vyrobí „název 2.webp“).
# Izomapa takové názvy nevyrábí, na server nepatří a zdvojnásobily by release.
# -H: site může být symlink do pracovní složky mimo iCloud (deploy/prace_odkazy.sh), BSD find ho jinak nesleduje
KOPIE="$(find -H "$SRC" -type f \( -name '* [2-9].*' -o -name '* [2-9]' \) | head -3)"
[ -z "$KOPIE" ] || die "v $SRC/ jsou konfliktní kopie od synchronizace (např. ${KOPIE%%$'\n'*}). Smaž je, nebo dej projekt mimo synchronizovanou složku"
# verze.json: verze mapy, ze kterého commitu vznikla a s jakým upstreamem (vrací /verze.json).
VERZE="$VERZE" COMMIT="$COMMIT" UPSTREAM="$UPSTREAM" DIRTY="$DIRTY" REZIM="$REZIM" SRC="$SRC" python3 -I - <<'PY'
import json, os, time
d = {'mapa': os.environ['VERZE'], 'commit': os.environ['COMMIT'], 'upstream': os.environ['UPSTREAM'],
     'dirty': os.environ['DIRTY'] == 'true', 'typ': os.environ['REZIM'], 'vytvoreno': time.strftime('%Y-%m-%dT%H:%M:%S%z')}
if os.environ['REZIM'] == 'release':
    m = json.load(open('mesto.json', encoding='utf-8'))
    d['rozliseni'] = m.get('rozliseni'); d['ctverce'] = len(m.get('ctverce', []))
p = os.path.join(os.environ['SRC'], 'verze.json')
json.dump(d, open(p + '.tmp', 'w', encoding='utf-8'), ensure_ascii=False, indent=1); os.replace(p + '.tmp', p)
PY

PREV="$(remote "readlink '$REL/current' 2>/dev/null || true")"
case "$PREV" in */*) die "releases/current musí být relativní symlink, je: $PREV" ;; esac
[ "$PREV" != "$VERZE" ] || die "verze $VERZE je už aktivní"
LINK=""
if [ "$REZIM" = "release" ] && [ -n "$PREV" ] && remote "test -d '$REL/$PREV'"; then
  LINK="--link-dest=$REL/$PREV"
fi

echo "› nahrávám $SRC/ → releases/$VERZE/ ${LINK:+(nezměněné soubory propojím s $PREV)}"
"$RSYNC" -a $DRY --exclude .DS_Store --exclude .hotovo \
  --chmod=Du=rwx,Dgo=rx,Fu=rw,Fgo=r $LINK \
  -e "$SSH" "$SRC/" "$IZOMAPA_SSH:$REL/$VERZE/"

if [ -n "$DRY" ]; then echo "› nanečisto: hotovo, nic nezapsáno"; exit 0; fi

LOKAL="$(find -H "$SRC" -type f ! -name .DS_Store | wc -l | tr -d ' ')"
VZDAL="$(remote "find '$REL/$VERZE' -type f ! -name .hotovo | wc -l" | tr -d ' ')"
[ "$LOKAL" = "$VZDAL" ] || die "nesedí počet souborů (lokálně $LOKAL, server $VZDAL). Spusť znovu, naváže se."

# Značka dokončeného nahrání: agent přepne jen release, který ji má.
printf '%s %s\n' "$VERZE" "$LOKAL" > build/.hotovo
"$RSYNC" -a --chmod=Fu=rw,Fgo=r -e "$SSH" build/.hotovo "$IZOMAPA_SSH:$REL/$VERZE/.hotovo"
rm -f build/.hotovo "$STAV"

# Kopie vydaného webu do zálohované složky (vydano/ v repu). Release je už nahraný, chyba ho neruší.
if [ "$REZIM" = "release" ]; then
  deploy/vydano.sh || echo "POZOR: kopie do vydano/ selhala, release je nahraný. Zopakuj deploy/vydano.sh" >&2
fi

cat <<EOF

✓ Nahráno: releases/$VERZE ($LOKAL souborů, commit mapy $COMMIT, typ $REZIM).
Zpráva pro deployment agenta:
----------------------------------------------------------------------
Dubňany: prosím publikuj mapu verze $VERZE (commit mapy $COMMIT, $LOKAL souborů),
nahranou do releases/$VERZE. Postup C. Předchozí aktivní verze: ${PREV:-žádná}.
Nic jiného neměň. Výsledek pošli zpět.
----------------------------------------------------------------------
EOF
