"""Dubňany: místa a příběhy (mista.json), jejich zdroje (dubnany/zdroje_mist.json) a doplněk dubnany_mista."""
import importlib.util
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HOOK = ROOT / 'doplnky' / 'dubnany_mista' / 'overlay_hook.py'


def nacti_hook():
    spec = importlib.util.spec_from_file_location('dubnany_mista_hook', HOOK)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class HookTest(unittest.TestCase):
    def test_promitne_a_vynecha_neuplne(self):
        h = nacti_hook()
        out = h.mista([{'nazev': 'A', 'lat': 49.0, 'lon': 17.0}, {'nazev': '', 'lat': 1, 'lon': 2}, {'lat': 1, 'lon': 2}, 'x'],
                      lambda lat, lon: (lon * 10, lat * 10, 0))
        self.assertEqual(out, [{'n': 'A', 'xy': [170.0, 490.0]}])


@unittest.skipUnless((ROOT / 'mista.json').exists(), 'jen s mista.json')
class MistaTest(unittest.TestCase):
    def setUp(self):
        self.mista = json.loads((ROOT / 'mista.json').read_text(encoding='utf-8'))
        self.zdroje = json.loads((ROOT / 'dubnany' / 'zdroje_mist.json').read_text(encoding='utf-8'))

    def test_mista_maji_nazev_polohu_a_text(self):
        for m in self.mista:
            self.assertTrue(m.get('nazev') and m.get('text'), m)
            self.assertTrue(48.85 < m['lat'] < 49.0 and 17.0 < m['lon'] < 17.2, m)

    def test_kazde_misto_ma_zdroj_polohy(self):
        zdroj = {z['nazev']: z for z in self.zdroje['mista']}
        for m in self.mista:
            self.assertIn(m['nazev'], zdroj, f'{m["nazev"]}: chybí v dubnany/zdroje_mist.json')
            self.assertTrue(zdroj[m['nazev']].get('zdroj_polohy'), m['nazev'])

    def test_zakazane_zdroje_poloh(self):
        for z in self.zdroje['mista']:
            s = str(z.get('zdroj_polohy', '')).lower()
            for zakaz in ('google', 'mapy.cz', 'apple'):
                self.assertNotIn(zakaz, s, z['nazev'])


    def test_fotky_existuji_a_jsou_bez_exif(self):
        from PIL import Image
        for m in self.mista:
            if not m.get('foto'):
                continue
            f = ROOT / 'dubnany' / 'foto' / m['foto']
            self.assertTrue(f.is_file(), f'{m["nazev"]}: chybí {f}')
            with Image.open(f) as im:
                self.assertFalse(dict(im.getexif()), f'{f.name}: fotka má EXIF (poloha, fotoaparát)')
                self.assertLessEqual(max(im.size), 1200, f.name)

if __name__ == '__main__':
    unittest.main()
