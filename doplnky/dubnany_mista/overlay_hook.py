"""Doplněk dubnany_mista: polohy míst z mista.json v pixelech mapy (pro značky při oddálení)."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any


def mista(raw: list[dict[str, Any]], project_xy) -> list[dict[str, Any]]:
    """[{nazev, lat, lon, ...}] -> [{n, xy}]; vynechá záznamy bez názvu nebo polohy."""
    out = []
    for m in raw:
        if not isinstance(m, dict) or not m.get('nazev') or 'lat' not in m or 'lon' not in m:
            continue
        x, y = project_xy(float(m['lat']), float(m['lon']))[:2]
        out.append({'n': str(m['nazev']), 'xy': [round(float(x), 1), round(float(y), 1)], **({'kat': str(m['kategorie'])} if m.get('kategorie') else {})})
    return out


def build_overlay(ctx: dict[str, Any]) -> dict[str, Any] | bool:
    f = Path('mista.json')
    if not f.is_file():
        return False
    body = mista(json.loads(f.read_text(encoding='utf-8')), ctx['project_xy'])
    return {'mista': body} if body else False
