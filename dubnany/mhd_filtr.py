"""Jen linky, které jedou přes Dubňany: site/mhd.json z mhd.py -> totéž bez linek, které mapou jen projíždí okrajem.

  .venv/bin/python dubnany/mhd_filtr.py [předpona zastávky]   # výchozí „Dubňany,“ (i Dubňany, Jarohněvice)

mhd.py bere každou linku, jejíž trasa protne mapu, takže v mapě jezdily i hodonínské a kyjovské linky po okraji.
Linka zůstane, když aspoň jedna zastávka některého jejího spoje začíná předponou. Spoje, trasy, zastávky a odstavy
se přečíslují. Opakované spuštění nic nemění. Pouští ho deploy/publikuj.sh a deploy/mhd_obnova.sh po mhd.py.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
F = ROOT / 'site' / 'mhd.json'


def filtruj(m: dict, predpona: str) -> dict:
    jmena = m['names']
    pres = {i for i, n in enumerate(jmena) if n.startswith(predpona)}
    linky = sorted({t[0] for t in m['trips'] if any(t[6][k] in pres for k in range(0, len(t[6]), 2))})
    R = {r: i for i, r in enumerate(linky)}
    trips = [t for t in m['trips'] if t[0] in R]
    tvary = sorted({t[1] for t in trips})
    S = {s: i for i, s in enumerate(tvary)}
    out_trips = [[R[t[0]], S[t[1]], *t[2:]] for t in trips]
    pouzite = {t[6][k] for t in trips for k in range(0, len(t[6]), 2)} | {t[5] for t in trips}
    return {**m,
            'routes': [m['routes'][r] for r in linky],
            'shapes': [m['shapes'][s] for s in tvary],
            'trips': out_trips,
            'stops': [z for z in m['stops'] if z[0] in pouzite],
            'odstav': {str(S[int(k)]): v for k, v in (m.get('odstav') or {}).items() if int(k) in S}}


def main(predpona: str = 'Dubňany,') -> None:
    if not F.exists():
        print('site/mhd.json není, nic k filtrování'); return
    m = json.loads(F.read_text(encoding='utf-8'))
    n = filtruj(m, predpona)
    if not n['routes']:
        sys.exit(f'žádná linka nemá zastávku „{predpona}…“, site/mhd.json nechávám beze změny')
    F.write_text(json.dumps(n, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
    print(f'MHD přes „{predpona}“: linky {", ".join(r[0] for r in n["routes"])} '
          f'(z {len(m["routes"])}), spojů {len(n["trips"])} z {len(m["trips"])}, zastávek {len(n["stops"])} z {len(m["stops"])}')


if __name__ == '__main__':
    main(*sys.argv[1:2])
