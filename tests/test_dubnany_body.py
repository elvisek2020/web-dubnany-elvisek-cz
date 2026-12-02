"""Dubňany: doplněk dubnany_body (hook) a data assets/doplnky/dubnany_body.json."""
import importlib.util
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HOOK = ROOT / 'doplnky' / 'dubnany_body' / 'overlay_hook.py'
DATA = ROOT / 'assets' / 'doplnky' / 'dubnany_body.json'
PXY = lambda lat, lon: (lon * 10, lat * 10, 0)  # noqa: E731


def nacti_hook():
    spec = importlib.util.spec_from_file_location('dubnany_body_hook', HOOK)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class HookTest(unittest.TestCase):
    def test_vynecha_neuplne_a_spatne_odkazy(self):
        kat = {'jidlo': {}}
        out = nacti_hook().body([
            {'id': 'b1', 'n': 'A', 'k': 'jidlo', 'lat': 48.9, 'lon': 17.1, 'w': 'https://a.cz'},
            {'id': 'b2', 'n': 'B', 'k': 'jidlo', 'lat': 48.9, 'lon': 17.1, 'w': 'javascript:alert(1)'},
            {'id': 'b3', 'n': 'C', 'k': 'neznamy', 'lat': 48.9, 'lon': 17.1},
            {'id': 'b4', 'k': 'jidlo', 'lat': 48.9, 'lon': 17.1},
        ], kat, PXY)
        self.assertEqual([b['id'] for b in out], ['b1', 'b2'])
        self.assertEqual(out[0]['w'], 'https://a.cz')
        self.assertNotIn('w', out[1])


@unittest.skipUnless(DATA.exists(), 'jen s assets/doplnky/dubnany_body.json')
class DataTest(unittest.TestCase):
    def test_body_v_obci_a_bez_osob(self):
        d = json.loads(DATA.read_text(encoding='utf-8'))
        navrh = {b['id']: b for b in json.loads((ROOT / 'dubnany' / 'body_navrh.json').read_text(encoding='utf-8'))['body']}
        roz = json.loads((ROOT / 'dubnany' / 'body_rozhodnuti.json').read_text(encoding='utf-8'))['rozhodnuti']
        for b in d['body']:
            self.assertTrue(48.85 < b['lat'] < 49.0 and 17.0 < b['lon'] < 17.2, b)
            self.assertIn(b['k'], d['kategorie'])
            n = navrh.get(b['id'], {})
            if n.get('osoba'): self.assertEqual(roz.get(b['id'], {}).get('stav'), 'mapa', f'{b["id"]}: jméno osoby bez výslovného souhlasu')


if __name__ == '__main__':
    unittest.main()
