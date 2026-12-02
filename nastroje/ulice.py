"""Osy ulic pro popisky (overlay.py): kusy se stejným názvem spojené přes křižovatky do rovných tahů."""
import math


def _smer(c, od_konce, d=10.0):
    """jednotkový směr od koncového bodu dovnitř čáry (bod ~d m od konce)"""
    pts = c[::-1] if od_konce else c
    x0, y0 = pts[0]; s = 0.0
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        s += math.hypot(bx - ax, by - ay)
        if s >= d: break
    n = math.hypot(bx - x0, by - y0) or 1.0
    return (bx - x0) / n, (by - y0) / n


def tahy(cary, max_uhel=35.0, tol=0.5):
    """[[(x, y), …], …] -> tahy: dva kusy, které se potkávají koncem a pokračují skoro rovně (odchylka do max_uhel °),
    se spojí do jednoho; v křižovatce se spojí vždy nejrovnější dvojice. Odbočky zůstanou samostatné."""
    cary = [list(c) for c in cary if len(c) > 1]
    lim = math.cos(math.radians(max_uhel))
    while True:
        best = None
        ends = {}
        for i, c in enumerate(cary):
            for k, p in ((0, c[0]), (1, c[-1])):
                ends.setdefault((round(p[0] / tol), round(p[1] / tol)), []).append((i, k))
        for lst in ends.values():
            for a in range(len(lst)):
                for b in range(a + 1, len(lst)):
                    (i, ki), (j, kj) = lst[a], lst[b]
                    if i == j: continue
                    da, db = _smer(cary[i], ki == 1), _smer(cary[j], kj == 1)
                    rovne = -(da[0] * db[0] + da[1] * db[1])       # 1 = pokračují přímo
                    if rovne >= lim and (best is None or rovne > best[0]): best = (rovne, i, ki, j, kj)
        if best is None: return cary
        _, i, ki, j, kj = best
        a = cary[i] if ki == 1 else cary[i][::-1]                  # a končí v uzlu
        b = cary[j] if kj == 0 else cary[j][::-1]                  # b z uzlu začíná
        cary[i] = a + b[1:]; del cary[j]
