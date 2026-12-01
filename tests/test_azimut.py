"""Volba "azimut" v mesto.json (směr kamery): výchozí 225 beze změny, 180 = pohled od jihu, jiné hodnoty odmítnout."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MESTO = {'stred': [15.0, 50.0], 'href': 300.0, 'dno': -20, 'ctverce': [[0, 0], [1, 0], [0, 1]]}
KOD = """import json, geo
print(json.dumps({'az': geo.AZ_DEG, 'kamera': list(geo.KAMERA), 'X': [float(v) for v in geo.CAM_X], 'Y': [float(v) for v in geo.CAM_Y]}))"""


def geo_s(**extra):
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, 'mesto.json')
        with open(p, 'w', encoding='utf-8') as f:
            json.dump({**MESTO, **extra}, f)
        r = subprocess.run([sys.executable, '-c', KOD], cwd=d, env={**os.environ, 'IZO_MESTO': p, 'PYTHONPATH': str(ROOT)},
                           capture_output=True, text=True)
    return r


class AzimutTest(unittest.TestCase):
    def test_vychozi_225_je_pohled_od_jihozapadu(self):
        r = geo_s()
        self.assertEqual(r.returncode, 0, r.stderr)
        g = json.loads(r.stdout)
        self.assertEqual(g['az'], 225)
        for v in g['kamera']:
            self.assertAlmostEqual(v, -2 ** -0.5, 15)
        # východ i sever jdou na obrazovce šikmo (dimetrie 2:1): X = (0,7071; 0; 0,7071)
        self.assertAlmostEqual(g['X'][0], 2 ** -0.5, 12)
        self.assertAlmostEqual(g['X'][2], 2 ** -0.5, 12)

    def test_180_je_pohled_od_jihu(self):
        r = geo_s(azimut=180)
        self.assertEqual(r.returncode, 0, r.stderr)
        g = json.loads(r.stdout)
        self.assertEqual(g['kamera'], [0.0, -1.0])
        # východ vodorovně doprava, sever svisle nahoru (zkrácený na polovinu), takže spodní hrana mapy je vodorovná
        self.assertAlmostEqual(g['X'][0], 1.0, 12)
        self.assertAlmostEqual(g['X'][2], 0.0, 12)
        self.assertAlmostEqual(g['Y'][2], -0.5, 12)

    def test_jiny_azimut_odmitne(self):
        r = geo_s(azimut=200)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('azimut', r.stderr + r.stdout)


if __name__ == '__main__':
    unittest.main()
