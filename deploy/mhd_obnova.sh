#!/bin/bash
# Týdenní obnova jízdních řádů MHD na serveru (zive/mhd.json), bez nového releasu mapy.
# GTFS IDS JMK platí jen pár týdnů dopředu. nginx dává /mhd.json nejdřív ze zive/, pak z aktivního releasu.
#
#   deploy/mhd_obnova.sh                stáhne GTFS, vyrobí site/mhd.json, zkontroluje ho a nahraje do zive/
#   deploy/mhd_obnova.sh -n             jen vyrobí a zkontroluje, nic nenahrává
#   deploy/mhd_obnova.sh --instaluj     naplánuje běh v launchd každé pondělí v 7:15 (macOS)
#   deploy/mhd_obnova.sh --odinstaluj   plán zruší
#
# Úloha launchd na pozadí nesmí bez zvláštního povolení macOS do ~/Documents, ~/Desktop ani ~/Downloads
# (při iCloud Drive tam leží repo). Plánuje se proto z vlastního klonu repa mimo tyto složky (docs/RUNBOOK.md),
# který si před během stáhne z GitHubu poslední kód a mesto.json (IZOMAPA_MHD_PULL=1 v plánu launchd).
# Pracovní složky build/, site/, data*/ sdílí s hlavním repem přes symlinky (deploy/prace_odkazy.sh),
# zámek build/.lock s deploy/publikuj.sh. Kompatibilní s /bin/bash 3.2 (macOS).
set -euo pipefail

notify() { osascript -e "display notification \"$1\" with title \"Izomapa: obnova MHD\"" >/dev/null 2>&1 || true; }
die() { echo "CHYBA: $*" >&2; notify "$*"; exit 1; }

# Celý běh je ve funkci: bash ji načte celou předem, takže git pull může skript přepsat i za běhu.
main() {
  cd "$(dirname "$0")/.."
  KOREN="$(pwd -P)"

  REZIM="obnova"
  case "${1:-}" in
    "") ;;
    -n) REZIM="nanecisto" ;;
    --instaluj) REZIM="instaluj" ;;
    --odinstaluj) REZIM="odinstaluj" ;;
    -h|--help) sed -n '2,15p' "$0"; return 0 ;;
    *) die "neznámý parametr: $1 (viz --help)" ;;
  esac

  [ -f .env ] || die "chybí .env v kořeni repa (vzor .env.example)"
  set -a; . ./.env; set +a
  : "${IZOMAPA_SSH:?chybí IZOMAPA_SSH v .env}"
  : "${IZOMAPA_DIR:?chybí IZOMAPA_DIR v .env}"
  LABEL="izomapa.$(basename "$IZOMAPA_DIR").mhd"
  PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
  LOG="$HOME/Library/Logs/$LABEL.log"

  if [ "$REZIM" = "instaluj" ]; then
    case "$KOREN/" in
      "$HOME"/Documents/*|"$HOME"/Desktop/*|"$HOME"/Downloads/*|"$HOME/Library/Mobile Documents"/*)
        die "odtud launchd skript nespustí (ochrana složek macOS). Naplánuj ho z klonu repa mimo Dokumenty (docs/RUNBOOK.md)" ;;
    esac
    [ -x .venv/bin/python ] || die "v $KOREN chybí .venv"
    mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
    cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$KOREN/deploy/mhd_obnova.sh</string></array>
  <key>WorkingDirectory</key><string>$KOREN</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <key>IZOMAPA_MHD_PULL</key><string>1</string>
  </dict>
  <key>StartCalendarInterval</key>
  <dict><key>Weekday</key><integer>1</integer><key>Hour</key><integer>7</integer><key>Minute</key><integer>15</integer></dict>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
EOF
    plutil -lint "$PLIST" >/dev/null || die "neplatný $PLIST"
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
    launchctl bootstrap "gui/$(id -u)" "$PLIST"
    echo "› naplánováno každé pondělí v 7:15: $LABEL"
    echo "  log: $LOG"
    echo "  vyzkoušet hned: launchctl kickstart gui/$(id -u)/$LABEL"
    return 0
  fi
  if [ "$REZIM" = "odinstaluj" ]; then
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
    rm -f "$PLIST"
    echo "› plán $LABEL zrušen"
    return 0
  fi

  echo "› $(date '+%Y-%m-%d %H:%M:%S') obnova MHD ($REZIM) v $KOREN"
  # klon pro launchd: poslední kód a mesto.json z GitHubu (jen fast-forward, jinak se jede se stávajícím)
  if [ "${IZOMAPA_MHD_PULL:-0}" = "1" ]; then
    git pull -q --ff-only || echo "POZOR: git pull selhal, beru stávající kód"
  fi

  RSYNC=""
  for r in /opt/homebrew/bin/rsync /usr/local/bin/rsync "$(command -v rsync || true)"; do
    if [ -x "$r" ] && ! "$r" --version 2>&1 | grep -qi openrsync; then RSYNC="$r"; break; fi
  done
  [ -n "$RSYNC" ] || die "chybí GNU rsync (macOS: brew install rsync)"
  PY=.venv/bin/python
  [ -x "$PY" ] || die "chybí .venv/bin/python"

  # zámek sdílený s deploy/publikuj.sh (build/ je u obou stejná pracovní složka), čeká nejvýš 30 min
  mkdir -p build/
  local i=0
  until mkdir build/.lock 2>/dev/null; do
    i=$((i + 1)); [ "$i" -le 60 ] || die "build/.lock drží přes 30 min jiná publikace nebo obnova MHD"
    sleep 30
  done
  trap 'rmdir "$KOREN/build/.lock" 2>/dev/null || true' EXIT

  deploy/prace_odkazy.sh > /dev/null
  PYTHONUTF8=1 "$PY" mhd.py --stahnout || die "mhd.py selhal (viz $LOG)"
  PYTHONUTF8=1 "$PY" dubnany/mhd_filtr.py || die "dubnany/mhd_filtr.py selhal (viz $LOG)"   # jen linky přes Dubňany

  # kontrola: platný JSON s linkami a spoji; jízdní řád má platit aspoň týden dopředu
  local rc=0
  PYTHONUTF8=1 "$PY" -I - <<'PY' || rc=$?
import json, sys, time
m = json.load(open('site/mhd.json', encoding='utf-8'))
if not m.get('routes') or not m.get('trips'):
    print('mhd.json nemá linky nebo spoje'); sys.exit(2)
do = max(v[2] for v in m['services'].values())
print(f"› feed {m.get('feed')}: linek {len(m['routes'])}, spojů {len(m['trips'])}, platí do {do}")
sys.exit(0 if do >= int(time.strftime('%Y%m%d', time.localtime(time.time() + 7 * 86400))) else 3)
PY
  case "$rc" in
    0) ;;
    3) echo "POZOR: jízdní řád končí dřív než za týden"; notify "jízdní řád MHD končí dřív než za týden, zkontroluj zdroj GTFS" ;;
    *) die "site/mhd.json neprošel kontrolou" ;;
  esac

  if [ "$REZIM" = "nanecisto" ]; then echo "› nanečisto: nic nenahráno"; return 0; fi

  # zive/mhd.json: rsync zapíše dočasný soubor a přejmenuje ho, nginx nikdy nedá napůl zapsaný
  "$RSYNC" -a --chmod=Fu=rw,Fgo=r -e "ssh -o BatchMode=yes -o ConnectTimeout=10" \
    site/mhd.json "$IZOMAPA_SSH:$IZOMAPA_DIR/zive/mhd.json" || die "nahrání do zive/ selhalo"

  # ověření na webu: musí vracet právě nahraný soubor
  URL="$(python3 -I -c "import json; print(json.load(open('mesto.json', encoding='utf-8')).get('url', ''))")"
  if [ -n "$URL" ]; then
    L="$(shasum -a 256 < site/mhd.json | cut -d' ' -f1)"
    W="$(curl -fsS -m 30 "$URL/mhd.json" | shasum -a 256 | cut -d' ' -f1 || true)"
    [ "$L" = "$W" ] || die "web $URL/mhd.json vrací jiný soubor než nahraný"
    echo "› web $URL/mhd.json vrací nový jízdní řád"
  fi
  echo "› $(date '+%Y-%m-%d %H:%M:%S') hotovo"
}

main "$@"; exit
