# Izometrické Dubňany: runbook

Obecný provozní postup. Hodnoty konkrétního serveru (adresa, uživatel, cesta) jsou jen v lokálním
`.env` a v neveřejných instrukcích pro správce serveru. Popis architektury je v
[ARCHITEKTURA.md](ARCHITEKTURA.md).

## 1. Prostředí

| | Build stroj | Lokální kontrola image | Produkce |
|---|---|---|---|
| Adresa | http://localhost:8000 (`npm run nahled`) | http://localhost:8431 | https://dubnany.elvisek.cz |
| Obsah | `site/` | `./site` (nebo placeholder) | `releases/current` na serveru |
| Spuštění | `npm run nahled` | `docker compose -f docker-compose.local.yml up -d --build` | `docker compose up -d --wait` |

## 2. Nová verze mapy (bez změny image)

1. Na build stroji: úprava dat → `./postav.sh render` (dlaždice), nebo `.venv/bin/python overlay.py`
   a `.venv/bin/python build_html.py` (místa, doplňky, texty, bez renderu).
2. Kontrola: `./tests/run.sh`, `.venv/bin/ruff check .`, náhled v prohlížeči.
3. `deploy/kontrola_pred_pushem.sh`, commit a push. Kvůli AGPL musí být nasazený kód ve veřejném forku.
4. `deploy/publikuj.sh` (případně nejdřív `-n` nanečisto). Skript ověří stav buildu a gitu, nahraje
   `site/` do nového `releases/<verze>/` a vypíše zprávu pro správce serveru.
5. Správce serveru provede **postup C**:
   - zkontroluje `.hotovo`, `verze.json` a počet souborů
   - přepne `current`:
     `cd releases && ln -s <verze> .current.new && mv -Tf .current.new current`
   - zkopíruje `mhd.json` releasu do `zive/`
   - ověří `/verze.json`
6. Ověření zvenku:
   - `curl -s https://dubnany.elvisek.cz/verze.json`
   - `curl -sI https://dubnany.elvisek.cz/` (hlavičky)

**Přerušené nahrávání:** spusť `deploy/publikuj.sh` znovu, naváže do stejného adresáře
(`build/publikace.verze`).

**Build stroj s macOS:** `publikuj.sh` potřebuje GNU rsync (`brew install rsync`). Systémový
`/usr/bin/rsync` je openrsync a se serverovým rsync 3.x se u tisíců souborů náhodně zasekne.
**Repo ve složce synchronizované s iCloud Drive** (výchozí `~/Documents`): render přepisuje tisíce
souborů a iCloud z nich dělá konfliktní kopie `název 2.webp` (`publikuj.sh` takový `site/` odmítne).
Pracovní složky proto leží mimo synchronizaci:
- `IZOMAPA_PRACE` v `.env` (absolutní cesta mimo iCloud) a jednou `deploy/prace_odkazy.sh --presun`:
  přesune `build/`, `site/`, `data/`, `data_all/`, `data_c*/` a v repu nechá symlinky.
- Před `./postav.sh` (hlavně po přidání čtverců) `deploy/prace_odkazy.sh`: založí chybějící odkazy, jinak by
  pipeline založila skutečnou složku v iCloudu.
- Symlinknutou složku nikdy nemazat celou (`rm -rf site` smaže odkaz, `rm -rf site/` celý cíl), jen obsah:
  `find site/ -mindepth 1 -delete`.
- `.venv` a `node_modules` zůstávají v repu (render do nich nepíše, venv ani npm symlink nesnesou).
- Po publikaci `publikuj.sh` spustí `deploy/vydano.sh`: hotový web zkopíruje do `vydano/` v repu
  (jen změny, na místě), takže vydaná verze je v iCloudu.

## 3. Návrat

- **Mapa:** přepnout `releases/current` zpět na předchozí verzi stejným příkazem jako v postupu C.
  Restart kontejneru není potřeba.
- **Image:** v `docker-compose.yml` dát místo `:latest` tag `sha-<commit>`, `docker compose up -d --wait`.
  Při další aktualizaci vrátit `:latest`.

## 4. Nová verze image (změna `deploy/`)

1. Zvýšit `deploy/version.json`:
   `printf '{"version": "%s"}\n' "$(date +%Y%m%d.%H%M)" > deploy/version.json`
2. Commit a push. GitHub Actions (`docker`) otestuje konfiguraci a postaví image `latest` a `sha-<7>`.
3. Správce serveru: `docker compose pull && docker compose up -d --wait`, kontrola `/health`.
   Commit v `/health` = poslední commit, který měnil `deploy/`.

## 5. Jízdní řády MHD

- Zdroj: GTFS IDS JMK (KORDIS JMK, data.brno.cz, CC BY). Feed se obnovuje týdně a platí jen několik
  týdnů dopředu.
- Obnova (build stroj, jednou týdně): `deploy/mhd_obnova.sh` stáhne GTFS (`mhd.py --stahnout`),
  zkontroluje `site/mhd.json` (linky, spoje, platnost aspoň týden dopředu), nahraje ho do `zive/mhd.json`
  a ověří, že ho web vrací. Nanečisto `deploy/mhd_obnova.sh -n`. Při chybě ukáže upozornění na Macu.
- Plán v launchd (každé pondělí 7:15) běží z **vlastního klonu repa mimo `~/Documents`**, protože úloha
  na pozadí do Dokumentů (iCloud Drive) bez zvláštního povolení macOS nesmí. Jednorázové založení:
  ```bash
  cd "$IZOMAPA_PRACE" && git clone https://github.com/elvisek2020/web-dubnany-elvisek-cz.git repo-mhd
  cp <repo>/.env repo-mhd/ && cp -R <repo>/.venv repo-mhd/   # .venv: kopie, launchd z Dokumentů číst nesmí
  cd repo-mhd && deploy/prace_odkazy.sh && deploy/mhd_obnova.sh -n && deploy/mhd_obnova.sh --instaluj
  launchctl kickstart gui/$(id -u)/izomapa.<adresář projektu>.mhd             # zkušební běh, log v ~/Library/Logs/
  ```
  Klon si před každým během stáhne z GitHubu poslední kód a `mesto.json` (`git pull --ff-only`), takže
  jízdní řády odpovídají naposledy pushnuté konfiguraci. Zrušení: `deploy/mhd_obnova.sh --odinstaluj`.
- Po vypršení feedu mapa nezhasne, vozidla jezdí podle dne v týdnu ze starého řádu. Obnovu je
  přesto potřeba hlídat.

### Akce z kalendáře města a KIC

- `deploy/akce_obnova.sh` (build stroj, denně v 6:40) stáhne kalendář z dubnany.eu (`dubnany/akce_mesto.py`), nahraje
  `zive/akce.json` a ověří, že ho web vrací. nginx dává `/akce.json` ze `zive/`, jinak z aktivního releasu.
- Provozovatel webu města s tím souhlasil (31. 12. 2026). Bez souhlasu nepouštět, `robots.txt` webu roboty zakazuje.
- Ručně doplněné akce (`assets/doplnky/dubnany_akce.json`) zůstávají a mají přednost před stejnou akcí z kalendáře.
- Neznámé místo konání je v seznamu bez značky v mapě a skript ho vypíše jako „bez polohy“: doplnit do `MISTA`.
- Nanečisto `deploy/akce_obnova.sh -n`, plán `--instaluj` ze stejného klonu jako MHD, zrušení `--odinstaluj`.
- Při chybě Mac ukáže upozornění a na webu zůstanou poslední akce.

## 6. Aktualizace z upstreamu izomapy

1. `git fetch upstream` a přečíst poznámky k vydání.
2. Větev `aktualizace-upstream`: `git merge upstream/main` (případně konkrétní tag nebo commit).
3. `./tests/run.sh`, `ruff`. Při změně `render.html`, `render.mjs`, `dzi.py` nebo three.js se
   přerenderuje celá mapa (`./postav.sh render` to pozná podle otisku).
4. Kontrola v prohlížeči, merge do `main`, nový release.

Tlačítko „Sync fork“ na GitHubu merguje upstream rovnou do `main`. Nepoužívat.

## 7. Diagnostika

| Příznak | Kde hledat | Pravděpodobná příčina |
|---|---|---|
| 404 na všechno | `readlink releases/current` | `current` neukazuje na existující release |
| 403 | práva souborů v releasu | release nahraný bez `--chmod` (nginx běží jako UID 101) |
| MHD chybí | `/mhd.json` | prázdné `zive/` a release bez `mhd.json`, nebo neplatný JSON |
| staré jízdní řády | pole `feed` v `/mhd.json` | neproběhla týdenní obnova (log launchd na build stroji) |
| 502 zvenku, `/health` uvnitř funguje | reverzní proxy | proxy host, síť `proxy_network` |
| prohlížeč ukazuje starou verzi | `Cache-Control` | cache v reverzní proxy (u proxy hostu musí být vypnutá) |
