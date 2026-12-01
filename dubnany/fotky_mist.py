"""Fotky míst pro kartu v mapě: fotky/mista/<kód nebo název>.jpg -> dubnany/foto/<kód>.webp a "foto" v mista.json.

Fotka se zmenší (delší strana nejvýš 1200 px), otočí podle EXIF a uloží jako WebP bez EXIF (poloha, fotoaparát).
Kód místa (P01, V09…) je z dubnany/zdroje_mist.json; soubor se páruje podle kódu na začátku názvu, jinak podle názvu místa.

  .venv/bin/python dubnany/fotky_mist.py [--autor "Jméno"] [--licence "CC BY 4.0"]

Autor a licence se zapíšou jen k nově přidaným fotkám (u ostatních zůstanou). Originály ve fotky/ jsou mimo git.
"""
from __future__ import annotations

import argparse
import json
import re
import unicodedata
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
ZDROJ = ROOT / 'fotky' / 'mista'
CIL = ROOT / 'dubnany' / 'foto'
MISTA = ROOT / 'mista.json'
ZDROJE = ROOT / 'dubnany' / 'zdroje_mist.json'
MAX = 1200
PRIPONY = {'.jpg', '.jpeg', '.png', '.webp'}


def norm(s: str) -> str:
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


def kod_souboru(nazev: str, kody: dict[str, str]) -> str | None:
    """'P01 Kostel sv. Josefa' -> 'P01'; bez kódu podle názvu místa (kody: norm(název) -> kód)"""
    m = re.match(r'([A-Za-z]{1,2}\d{1,2})\b', nazev)
    if m and m.group(1).upper() in kody.values():
        return m.group(1).upper()
    return kody.get(norm(nazev))


def zmensi(src: Path, dst: Path) -> tuple[int, int]:
    im = ImageOps.exif_transpose(Image.open(src)).convert('RGB')
    im.thumbnail((MAX, MAX), Image.LANCZOS)
    im.save(dst, 'WEBP', quality=80, method=6)            # bez exif=: WebP se uloží bez EXIF
    return im.size


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--autor'); ap.add_argument('--licence')
    a = ap.parse_args()
    zdroje = json.loads(ZDROJE.read_text(encoding='utf-8'))['mista']
    kody = {norm(z['nazev']): z['id'] for z in zdroje}
    nazev_kodu = {z['id']: z['nazev'] for z in zdroje}
    mista = json.loads(MISTA.read_text(encoding='utf-8'))
    podle_nazvu = {m['nazev']: m for m in mista}
    CIL.mkdir(parents=True, exist_ok=True)
    for src in sorted(ZDROJ.glob('*')) if ZDROJ.is_dir() else []:
        if src.suffix.lower() not in PRIPONY:
            continue
        kod = kod_souboru(src.stem, kody)
        m = podle_nazvu.get(nazev_kodu.get(kod, ''))
        if not m:
            print(f'? {src.name}: nevím, ke kterému místu patří (dej na začátek kód místa, např. P01)'); continue
        dst = CIL / f'{kod}.webp'
        if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
            w, h = zmensi(src, dst); print(f'✓ {src.name} -> {dst.relative_to(ROOT)} ({w} × {h}, {dst.stat().st_size // 1024} kB)')
        if m.get('foto') != dst.name:
            m['foto'] = dst.name
            if a.autor: m['foto_autor'] = a.autor
            if a.licence: m['foto_licence'] = a.licence
    MISTA.write_text(json.dumps(mista, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print('míst s fotkou:', sum(1 for m in mista if m.get('foto')), 'z', len(mista))


if __name__ == '__main__':
    main()
