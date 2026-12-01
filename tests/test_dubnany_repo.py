"""Fork Dubňany: konfigurace města se verzuje, lokální a soukromé soubory ne (blok „Dubňany (fork)“ v .gitignore)."""
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

VERZOVAT = [
    'mesto.json', 'mista.json', 'assets/upresneni.json', 'assets/dominanty.json', 'assets/vanoce.json',
    'assets/oblasti.json', 'assets/custom_prep.py', 'assets/custom_models.js',
    'assets/doplnky/dubnany_body.json', 'assets/doplnky/dubnany_akce.json', '.env.example',
]
IGNOROVAT = [
    '.env', '_docs/plan.md', 'CLAUDE.local.md', '.claude/launch.json', '.claude/settings.local.json',
    'mesto.json.bak', 'assets/zabaged.json', 'assets/dmp_vysky.json', 'assets/doplnky/kempy.json',
    'site/index.html', 'build/x', 'data_all/x.parquet', 'fotky/kostel/1.jpg', 'podklady/x.json',
    'podklady-soukrome/x', 'pamatky/kostel.js',
    # pracovní složky jako symlinky mimo iCloud (deploy/prace_odkazy.sh) a kopie vydaného webu
    'build', 'site', 'data', 'data_all', 'data_c0_1', 'vydano/index.html',
]


def ignorovany(cesta):
    # Za symlinkem git cestu odmítne („beyond a symbolic link“), ověří se tedy samotný odkaz.
    prvni = cesta.split('/')[0]
    if (ROOT / prvni).is_symlink():
        cesta = prvni
    r = subprocess.run(['git', 'check-ignore', '-q', '--no-index', cesta], cwd=ROOT,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return r.returncode == 0


@unittest.skipUnless(shutil.which('git') and (ROOT / '.git').exists(), 'jen v git repozitáři')
class GitignoreTest(unittest.TestCase):
    def test_konfigurace_mesta_se_verzuje(self):
        self.assertEqual([c for c in VERZOVAT if ignorovany(c)], [])

    def test_lokalni_a_odvozene_soubory_se_ignoruji(self):
        self.assertEqual([c for c in IGNOROVAT if not ignorovany(c)], [])


if __name__ == '__main__':
    unittest.main()
