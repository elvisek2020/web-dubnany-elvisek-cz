"""Doplněk dubnany_panel: čtverce mapy pro záložku MHD (linky, jejichž trasa mapou neprojíždí, se nenabízí)."""
from typing import Any


def build_overlay(ctx: dict[str, Any]) -> dict[str, Any]:
    return {'ctverce': [list(c) for c in ctx['mesto'].get('ctverce') or []]}
