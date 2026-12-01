"""Doplněk dubnany_akce: akce z assets/doplnky/dubnany_akce.json v pixelech mapy.

Formát: {"akce": [{"nazev", "od", "do"?, "cas_znamy"?, "misto", "lat", "lon", "url"?, "popis"?, "zdroj"?}]}
od/do: ISO 8601 s posunem (2026-12-13T16:00:00+01:00), nebo jen datum (2026-12-13) pro celodenní akci.
"""
from __future__ import annotations

import json
import re
from datetime import date, datetime
from pathlib import Path
from typing import Any

DATA = Path('assets/doplnky/dubnany_akce.json')
URL = re.compile(r'https?://', re.I)


def cas(v: Any) -> str | None:
    """ISO datum nebo datum a čas s posunem -> stejný text; neplatné -> None"""
    if not isinstance(v, str) or not v:
        return None
    try:
        if len(v) == 10:
            date.fromisoformat(v)
        else:
            d = datetime.fromisoformat(v)
            if d.tzinfo is None:
                return None                                   # čas bez posunu by se v prohlížeči četl v jiném pásmu
    except ValueError:
        return None
    return v


def akce(raw: list[Any], project_xy) -> tuple[list[dict[str, Any]], list[str]]:
    """[{nazev, od, …}] -> ([{n, od, do, cz, m, xy, url, p}], chyby); vynechá neúplné, odkaz jen http(s)"""
    out, chyby = [], []
    for i, a in enumerate(raw):
        if not isinstance(a, dict) or not a.get('nazev'):
            chyby.append(f'#{i}: chybí název'); continue
        od, do = cas(a.get('od')), cas(a.get('do')) if a.get('do') else None
        if not od or (a.get('do') and not do):
            chyby.append(f'{a["nazev"]}: neplatné od/do'); continue
        try:
            x, y = project_xy(float(a['lat']), float(a['lon']))[:2]
        except (KeyError, TypeError, ValueError):
            chyby.append(f'{a["nazev"]}: chybí poloha'); continue
        q = {'n': str(a['nazev']), 'od': od, 'm': str(a.get('misto') or ''), 'xy': [round(float(x), 1), round(float(y), 1)]}
        if do: q['do'] = do
        if a.get('cas_znamy') is False or len(od) == 10: q['cz'] = 0
        if a.get('url') and URL.match(str(a['url'])): q['url'] = str(a['url'])
        if a.get('popis'): q['p'] = str(a['popis'])
        out.append(q)
    out.sort(key=lambda q: q['od'])
    return out, chyby


def build_overlay(ctx: dict[str, Any]) -> dict[str, Any] | bool:
    if not DATA.is_file():
        return False
    d = json.loads(DATA.read_text(encoding='utf-8'))
    body, chyby = akce(d.get('akce') or [], ctx['project_xy'])
    for c in chyby:
        print('dubnany_akce:', c)
    return {'akce': body}
