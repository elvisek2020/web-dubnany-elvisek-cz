"""Dubňany: doplněk dubnany_akce (hook) a data assets/doplnky/dubnany_akce.json."""
import importlib.util
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HOOK = ROOT / 'doplnky' / 'dubnany_akce' / 'overlay_hook.py'
DATA = ROOT / 'assets' / 'doplnky' / 'dubnany_akce.json'


def nacti_hook():
    spec = importlib.util.spec_from_file_location('dubnany_akce_hook', HOOK)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


PXY = lambda lat, lon: (lon * 10, lat * 10, 0)  # noqa: E731


class HookTest(unittest.TestCase):
    def test_platna_akce_a_razeni(self):
        h = nacti_hook()
        out, chyby = h.akce([
            {'nazev': 'B', 'od': '2026-12-13', 'misto': 'nám.', 'lat': 48.9, 'lon': 17.1},
            {'nazev': 'A', 'od': '2026-12-05T16:00:00+01:00', 'do': '2026-12-05T20:00:00+01:00', 'misto': 'KD', 'lat': 48.9, 'lon': 17.1,
             'url': 'https://example.org/a'},
        ], PXY)
        self.assertEqual(chyby, [])
        self.assertEqual([a['n'] for a in out], ['A', 'B'])
        self.assertEqual(out[0]['url'], 'https://example.org/a')
        self.assertEqual(out[1]['cz'], 0)

    def test_vynecha_neplatne(self):
        h = nacti_hook()
        out, chyby = h.akce([
            {'nazev': 'bez posunu', 'od': '2026-12-05T16:00:00', 'lat': 1, 'lon': 2},
            {'nazev': 'bez polohy', 'od': '2026-12-05'},
            {'od': '2026-12-05', 'lat': 1, 'lon': 2},
            {'nazev': 'spatny odkaz', 'od': '2026-12-05', 'lat': 1, 'lon': 2, 'url': 'javascript:alert(1)'},
        ], PXY)
        self.assertEqual([a['n'] for a in out], ['spatny odkaz'])
        self.assertNotIn('url', out[0])
        self.assertEqual(len(chyby), 3)


@unittest.skipUnless(DATA.exists(), 'jen s assets/doplnky/dubnany_akce.json')
class DataTest(unittest.TestCase):
    def test_data_projdou_hookem(self):
        d = json.loads(DATA.read_text(encoding='utf-8'))
        out, chyby = nacti_hook().akce(d.get('akce') or [], PXY)
        self.assertEqual(chyby, [])
        for a in d.get('akce') or []:
            self.assertTrue(48.85 < a['lat'] < 49.0 and 17.0 < a['lon'] < 17.2, a)
            self.assertTrue(a.get('zdroj') or a.get('url'), f'{a["nazev"]}: chybí zdroj')


if __name__ == '__main__':
    unittest.main()
