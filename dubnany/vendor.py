"""Písma a OpenSeadragon z vlastního webu místo Google Fonts a cdnjs (soukromí návštěvníků).

  .venv/bin/python dubnany/vendor.py     # po build_html.py; pouští ho i deploy/publikuj.sh

Zkopíruje dubnany/vendor/ do site/vendor/ a v site/index*.html přepíše odkazy. Obecný kód izomapy se nemění.
Opakované spuštění nic nemění. Když v HTML zůstane odkaz na cizí písma nebo knihovnu, skončí chybou.
"""
import hashlib
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ZDROJ = ROOT / 'dubnany' / 'vendor'
CIZI = re.compile(r'https?://[^"\'\s)]*(?:googleapis\.com|gstatic\.com|cdnjs\.cloudflare\.com)')


def verze(nazev: str) -> str:
    """Krátký otisk obsahu do URL, ať prohlížeč po změně nedrží starý soubor."""
    return hashlib.sha256((ZDROJ / nazev).read_bytes()).hexdigest()[:8]


def prepis(html: str) -> str:
    html = re.sub(r'<link rel="preconnect" href="https://fonts\.(?:googleapis|gstatic)\.com"[^>]*>\n?', '', html)
    html = re.sub(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com/[^"]*">',
                  f'<link rel="stylesheet" href="vendor/pisma.css?v={verze("pisma.css")}">', html)
    return re.sub(r'<script src="https://cdnjs\.cloudflare\.com/ajax/libs/openseadragon/4\.1\.0/openseadragon\.min\.js"[^>]*>',
                  f'<script src="vendor/openseadragon.min.js?v={verze("openseadragon.min.js")}">', html)


def main(site: Path = ROOT / 'site') -> None:
    shutil.copytree(ZDROJ, site / 'vendor', dirs_exist_ok=True, ignore=shutil.ignore_patterns('.DS_Store'))
    for f in sorted(site.glob('index*.html')):
        stare = f.read_text(encoding='utf-8')
        nove = prepis(stare)
        zbylo = CIZI.search(nove)
        if zbylo:
            sys.exit(f'{f.name}: zůstal odkaz na cizí server {zbylo[0]} (změnila se šablona izomapy? uprav dubnany/vendor.py)')
        if nove != stare: f.write_text(nove, encoding='utf-8')
        print(f'{f.name}: písma a OpenSeadragon z vendor/')


if __name__ == '__main__':
    main()
