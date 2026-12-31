#!/bin/bash
# Denní obnova akcí z kalendáře města a KIC na serveru (zive/akce.json), bez nového releasu mapy. Se souhlasem města.
#
#   deploy/akce_obnova.sh                stáhne kalendář, vyrobí site/akce.json a nahraje ho do zive/
#   deploy/akce_obnova.sh -n             jen vypíše akce, nic nezapíše ani nenahraje
#   deploy/akce_obnova.sh --instaluj     naplánuje běh v launchd každý den v 6:40 (macOS), z klonu repa mimo Dokumenty
#   deploy/akce_obnova.sh --odinstaluj   plán zruší
#
# Stejná pravidla jako deploy/mhd_obnova.sh (vlastní klon repa, git pull před během). Když město kalendář změní nebo
# web neodpovídá, skript skončí chybou a na webu zůstanou poslední akce. Kompatibilní s /bin/bash 3.2.
set -euo pipefail

notify() { osascript -e "display notification \"$1\" with title \"Izomapa: obnova akcí\"" >/dev/null 2>&1 || true; }
die() { echo "CHYBA: $*" >&2; notify "$*"; exit 1; }

main() {
  cd "$(dirname "$0")/.."
  KOREN="$(pwd -P)"
  [ -f .env ] || die "chybí .env v kořeni repa (vzor .env.example)"
  set -a; . ./.env; set +a
  : "${IZOMAPA_SSH:?chybí IZOMAPA_SSH v .env}"
  : "${IZOMAPA_DIR:?chybí IZOMAPA_DIR v .env}"
  LABEL="izomapa.$(basename "$IZOMAPA_DIR").akce"
  PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
  LOG="$HOME/Library/Logs/$LABEL.log"
  PY=.venv/bin/python
  [ -x "$PY" ] || die "v $KOREN chybí .venv"

  case "${1:-}" in
    "") ;;
    -n) PYTHONUTF8=1 "$PY" dubnany/akce_mesto.py --ukaz; return 0 ;;
    --instaluj)
      case "$KOREN/" in
        "$HOME"/Documents/*|"$HOME"/Desktop/*|"$HOME"/Downloads/*|"$HOME/Library/Mobile Documents"/*)
          die "odtud launchd skript nespustí (ochrana složek macOS). Naplánuj ho z klonu repa mimo Dokumenty (docs/RUNBOOK.md)" ;;
      esac
      mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
      cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$KOREN/deploy/akce_obnova.sh</string></array>
  <key>WorkingDirectory</key><string>$KOREN</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <key>IZOMAPA_AKCE_PULL</key><string>1</string>
  </dict>
  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>6</integer><key>Minute</key><integer>40</integer></dict>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
PL
      plutil -lint "$PLIST" >/dev/null || die "neplatný $PLIST"
      launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
      launchctl bootstrap "gui/$(id -u)" "$PLIST"
      echo "› naplánováno každý den v 6:40: $LABEL"
      echo "  log: $LOG"
      echo "  vyzkoušet hned: launchctl kickstart gui/$(id -u)/$LABEL"
      return 0 ;;
    --odinstaluj)
      launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
      rm -f "$PLIST"; echo "› plán $LABEL zrušen"; return 0 ;;
    -h|--help) sed -n '2,10p' "$0"; return 0 ;;
    *) die "neznámý parametr: $1 (viz --help)" ;;
  esac

  echo "› $(date '+%Y-%m-%d %H:%M:%S') obnova akcí v $KOREN"
  if [ "${IZOMAPA_AKCE_PULL:-0}" = "1" ]; then
    git pull -q --ff-only || echo "POZOR: git pull selhal, beru stávající kód"
  fi
  RSYNC=""
  for r in /opt/homebrew/bin/rsync /usr/local/bin/rsync "$(command -v rsync || true)"; do
    if [ -x "$r" ] && ! "$r" --version 2>&1 | grep -qi openrsync; then RSYNC="$r"; break; fi
  done
  [ -n "$RSYNC" ] || die "chybí GNU rsync (macOS: brew install rsync)"

  PYTHONUTF8=1 "$PY" dubnany/akce_mesto.py || die "stažení akcí selhalo (viz $LOG)"
  "$RSYNC" -a --chmod=Fu=rw,Fgo=r -e "ssh -o BatchMode=yes -o ConnectTimeout=10" \
    site/akce.json "$IZOMAPA_SSH:$IZOMAPA_DIR/zive/akce.json" || die "nahrání do zive/ selhalo"

  URL="$(python3 -I -c "import json; print(json.load(open('mesto.json', encoding='utf-8')).get('url', ''))")"
  if [ -n "$URL" ]; then
    L="$(shasum -a 256 < site/akce.json | cut -d' ' -f1)"
    W="$(curl -fsS -m 30 "$URL/akce.json" | shasum -a 256 | cut -d' ' -f1 || true)"
    [ "$L" = "$W" ] || die "web $URL/akce.json vrací jiný soubor než nahraný"
    echo "› web $URL/akce.json vrací nové akce"
  fi
  echo "› $(date '+%Y-%m-%d %H:%M:%S') hotovo"
}

main "$@"; exit
