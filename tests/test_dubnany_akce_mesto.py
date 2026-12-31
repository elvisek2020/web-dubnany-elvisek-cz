"""dubnany/akce_mesto.py: převod kalendáře města na akce mapy (bez sítě)."""
import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location('akce_mesto', Path(__file__).resolve().parents[1] / 'dubnany' / 'akce_mesto.py')
am = importlib.util.module_from_spec(spec); spec.loader.exec_module(am)


def ev(i, jmeno, **k):
    return {'name': jmeno, 'v-id': i, 'v-versionId': 1, 'v-viewUrl': f'/akce-{i}', 'IsCanceled': False, 'isMultiDay': False, **k}


def den(d, *e):
    return {'date': f'{d}T00:00:00+01:00', 'events': [{**x, 'date': f'{d}T00:00:00+01:00'} for x in e]}


class TestAkceMesto(unittest.TestCase):
    def test_vety(self):
        self.assertEqual(am.vety('KONCERTNÍ SÁL ZUŠ DUBŇANY'), 'Koncertní sál ZUŠ Dubňany')
        self.assertEqual(am.vety('Už správně KIC'), 'Už správně KIC')

    def test_terminy(self):
        t = am.rozbal([den('2027-01-09', ev(2, 'SBÍRKA', isMultiDay=True)),
                       den('2027-01-08', ev(1, 'KONCERT', fromTime='18:00', toTime='1:00'), ev(3, 'ZRUŠENO', IsCanceled=True),
                           ev(2, 'SBÍRKA', isMultiDay=True, isStartDay=True, fromTime='17:45')),
                       den('2027-01-10', ev(2, 'SBÍRKA', isMultiDay=True, isEndDay=True, toTime='20:00')),
                       den('2027-07-01', ev(4, 'LÉTO', fromTime='9:00'))])
        self.assertEqual([(q['e']['v-id'], q['od'], q['do']) for q in t], [
            (1, '2027-01-08T18:00:00+01:00', '2027-01-09T01:00:00+01:00'),
            (2, '2027-01-08T17:45:00+01:00', '2027-01-10T20:00:00+01:00'),
            (4, '2027-07-01T09:00:00+02:00', None)])

    def test_mista_a_duplicity(self):
        t = am.rozbal([den('2027-01-30', ev(1, 'HASIČSKÝ DISCOPLES 2027', fromTime='20:00'), ev(2, 'PLES'), ev(3, 'VÝLET'))])
        out = am.sestav(t, {'2': 'Kulturní dům Dubňany', '3': 'Brno'}, [{'nazev': 'Hasičský discoples', 'od': '2027-01-30T20:00:00+01:00'}])
        self.assertEqual([a['n'] for a in out], ['Ples', 'Výlet'])
        self.assertEqual((out[0]['lat'], out[0]['cz']), (48.9179, 0))
        self.assertNotIn('lat', out[1])
        self.assertTrue(out[0]['url'].startswith('https://www.dubnany.eu/'))

    def test_misto_z_detailu(self):
        s = ('<div class="article-event__places"><h3 class="org-adress__title -size-h2">KULTURN&#xCD; D&#x16E;M</h3>'
             '\n<address>N&#xC1;M. 15. DUBNA 1149, DUB&#x147;ANY</address></div>')
        self.assertEqual(am.misto_z_detailu(s), 'Kulturní dům, Nám. 15. Dubna 1149')
        self.assertEqual(am.misto_z_detailu('nic'), '')


if __name__ == '__main__':
    unittest.main()
