# Izometrické Dubňany: architektura

Interaktivní izometrická pixel-art mapa Dubňan (okres Hodonín) včetně Jarohněvic,
https://dubnany.elvisek.cz. Mapa je postavená nástrojem [izomapa](https://github.com/adamklatovsky/izomapa)
od Adama Klatovského (AGPL-3.0-or-later). Tento repozitář je jeho veřejný fork: obecný kód izomapy
se tu mění jen výjimečně (volba „azimut“ pro pohled kamery od jihu, vhodná jako PR do upstreamu),
jinak přibývají jen data města, vlastní doplňky a nasazení.

## Co kde vzniká

| Část | Kde | Poznámka |
|---|---|---|
| Data a render mapy | build stroj (Mac s GPU) | `./postav.sh` stáhne ČÚZK, Overture/OSM a vyrenderuje dlaždice do `site/` (GB, tisíce souborů). Do gitu ani do image nepatří |
| Konfigurace města | git (`mesto.json`, `mista.json`, `assets/…`) | výjimky v bloku „Dubňany (fork)“ v `.gitignore` |
| Vlastní vrstvy | `doplnky/dubnany_*` + `assets/doplnky/dubnany_*.json` | doplňky izomapy (`plugins.py`, `window.Izomapa`) bez úprav obecného kódu |
| Web server | Docker image `ghcr.io/elvisek2020/web-dubnany-elvisek-cz` | jen nginx a konfigurace (`deploy/web/`), staví GitHub Actions (`.github/workflows/docker.yml`) |
| Obsah na serveru | `releases/<verze>/` + symlink `releases/current` | nahrává `deploy/publikuj.sh` (rsync), přepíná správce serveru |
| Jízdní řády MHD | `zive/mhd.json` | obnova jednou týdně z build stroje, přebíjí `mhd.json` z releasu |

```
build stroj (GPU)                                 server: adresář projektu
 ./postav.sh → site/                               docker-compose.yml, .env
 deploy/publikuj.sh ── rsync --link-dest ───────▶  releases/<RRRRMMDD.HHMM>/   (+ .hotovo)
                                                   releases/current → <verze> (relativní symlink)
 týdně mhd.py ── rsync ─────────────────────────▶  zive/mhd.json
GitHub Actions ── GHCR ──▶ docker pull ─────────▶  kontejner 431_dubnany_app (nginx, port 8000, read-only)
reverzní proxy (TLS) dubnany.elvisek.cz ────────▶  431_dubnany_app:8000
```

## nginx (`deploy/web/`)

- Základ je oficiální `nginx` (alpine) upravený na běh bez roota (uživatel nginx, UID 101), naslouchá na portu 8000
  a nemá publikovaný port. Verzi základu hlídat podle https://nginx.org/en/security_advisories.html.
  Přístup jde jen přes reverzní proxy ve sdílené síti `proxy_network`.
- `root /srv/releases/current`. Symlink se čte při každém požadavku, takže přepnutí verze je okamžité
  a bez restartu. Návrat = přepnout symlink zpět.
- Cache:

  | soubory | Cache-Control | důvod |
  |---|---|---|
  | `tiles/**` | `immutable` na rok | URL nese `?v=<verze čtverce>` |
  | vše ostatní (`index.html`, `*.json`, `doplnky/**`, `preview/`, `stromy/`, ikony) | `no-cache` (ETag, odpověď 304) | mění se bez změny URL |
  | `/health` | `no-store` | |

- `/mhd.json` hledá nejdřív `zive/mhd.json`, pak `mhd.json` z aktivního releasu.
- `/api/*` a `/admin` vrací 404. Serverové funkce izomapy (letadla, sypače ŘSD, hlášení
  nepřesností) jsou psané pro Cloudflare. Prohlížeč po 404 přestane volat a vrstva se tiše vypne.
- `X-Robots-Tag` z proměnné `ROBOTS_TAG` (do zveřejnění `noindex, nofollow`), bezpečnostní
  hlavičky, gzip, bez access logu (má ho reverzní proxy).
- `/health` vrací `{"status","version","commit"}` **image**. `/verze.json` vrací verzi **mapy**
  `{"mapa","commit","upstream","dirty","rozliseni","ctverce"}`.

## Verze

- **Image:** `deploy/version.json` (`RRRRMMDD.HHMM`, zvyšuje se při změně `deploy/`), commit z buildu.
  Tagy `latest` a `sha-<7 znaků>`.
- **Mapa:** název adresáře releasu `RRRRMMDD.HHMM` a `verze.json`, zapisuje je `deploy/publikuj.sh`.
- **Izomapa:** fork je zafixovaný na commitu upstreamu. Novinky se přebírají vědomě (viz RUNBOOK),
  protože změna rendereru znamená přerenderovat celou mapu.

## Licence

- **Kód** (izomapa i úpravy tohoto forku): AGPL-3.0-or-later (`LICENSE`). Odkaz na zdrojový kód
  běžící verze je v mapě v „O projektu“.
- **Data města:** viz [DATA-LICENCE.md](../DATA-LICENCE.md).
