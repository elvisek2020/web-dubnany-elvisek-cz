"""dubnany/vendor.py: šablona izomapy po přepsání nenačítá písma ani knihovny z cizích serverů."""
import importlib.util
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('dubnany_vendor', ROOT / 'dubnany' / 'vendor.py')
vendor = importlib.util.module_from_spec(spec); spec.loader.exec_module(vendor)


class TestVendor(unittest.TestCase):
    def test_sablona(self):
        html = vendor.prepis((ROOT / 'web' / 'app.html').read_text(encoding='utf-8'))
        self.assertIsNone(vendor.CIZI.search(html))
        self.assertIn('vendor/pisma.css', html)
        self.assertIn('vendor/openseadragon.min.js', html)
        self.assertEqual(vendor.prepis(html), html)

    def test_soubory(self):
        css = (vendor.ZDROJ / 'pisma.css').read_text(encoding='utf-8')
        soubory = re.findall(r'url\(([^)]+)\)', css)
        self.assertTrue(soubory)
        for s in soubory: self.assertTrue((vendor.ZDROJ / s).is_file(), s)


if __name__ == '__main__':
    unittest.main()
