"""dubnany/mhd_filtr.py: v mhd.json zůstanou jen linky se zastávkou v Dubňanech, indexy se přečíslují."""
import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location('mhd_filtr', Path(__file__).resolve().parents[1] / 'dubnany' / 'mhd_filtr.py')
mf = importlib.util.module_from_spec(spec); spec.loader.exec_module(mf)


class TestMhdFiltr(unittest.TestCase):
    def test_filtr(self):
        m = {'routes': [['109', 3], ['663', 3]], 'names': ['Hodonín, nádraží', 'Dubňany, kostel', 'Kyjov'],
             'shapes': [[[0, 0], [1, 1]], [[2, 2], [3, 3]]], 'services': {'1': []},
             'trips': [[0, 0, '1', 0, [0, 0], 0, [0, 0, 2, 60], 0], [1, 1, '1', 0, [0, 0], 2, [0, 0, 1, 30, 2, 60], 0]],
             'stops': [[0, 0, 0, 3], [1, 5, 5, 3], [2, 9, 9, 3]], 'odstav': {'1': [[[0, 0]]]}, 'feed': 'x'}
        n = mf.filtruj(m, 'Dubňany,')
        assert n['routes'] == [['663', 3]]
        assert n['trips'] == [[0, 0, '1', 0, [0, 0], 2, [0, 0, 1, 30, 2, 60], 0]]
        assert n['shapes'] == [[[2, 2], [3, 3]]]
        assert n['odstav'] == {'0': [[[0, 0]]]}
        assert [z[0] for z in n['stops']] == [0, 1, 2]
        assert mf.filtruj(n, 'Dubňany,') == n


if __name__ == '__main__':
    unittest.main()
