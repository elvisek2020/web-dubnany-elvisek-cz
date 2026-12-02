// Vlastní 3D modely Dubňan (dominanty.json "spec": {"lm": "…"}). Načítá je render.html, obecný kód zůstává čistý.

export const landmarks = {
  // Hlediště Přírodního areálu: 18 řad lavic na nízkých betonových stupních, které kopírují svah (k severu klesá asi o 2,5 m).
  // Rohy hlediště z ortofota ČÚZK v metrech od středu (A, B jižní okraj, D, C severní okraj).
  hlediste(b, { X, frameAt, pushBox }) {
    const cx = b.p.reduce((s, q) => s + q[0], 0) / b.p.length, cy = b.p.reduce((s, q) => s + q[1], 0) / b.p.length, g = b.g;
    const A = [-8.69, -15.78], B = [10.77, -14.02], C = [10.19, 16.06], D = [-12.27, 13.74], N = 18, SPAD = 2.5;
    const beton = [0.66, 0.65, 0.62], lavice = [0.84, 0.77, 0.66], aw = [0, 1, 1, 0];
    const lerp = (P, Q, t) => [P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t];
    const hl = Math.hypot(D[0] - A[0], D[1] - A[1]) / N;
    for (let i = 0; i < N; i++) {
      const tm = (i + 0.5) / N, L = lerp(A, D, tm), R = lerp(B, C, tm);
      const ang = Math.atan2(R[1] - L[1], R[0] - L[0]), len = Math.hypot(R[0] - L[0], R[1] - L[1]);
      const z = g + (0.5 - tm) * SPAD, f = frameAt(cx + L[0], cy + L[1], z, ang);
      pushBox(X, f, 0, len, -hl / 2, hl / 2, -0.8, 0.4, beton, aw);                       // stupeň
      pushBox(X, f, 0.4, len - 0.4, hl / 2 - 0.75, hl / 2 - 0.2, 0.4, 0.5, lavice, aw);   // dřevěná lavice
    }
    return true;
  },
  // Tobogán na koupališti: ocelová věž s plošinou, spirálový tobogán a rovná skluzavka (tvar ilustrační,
  // poloha z ortofota ČÚZK a dronových fotek uživatele)
  tobogan(b, { X, frameAt, pushBox }) {
    const cx = b.p.reduce((s, q) => s + q[0], 0) / b.p.length, cy = b.p.reduce((s, q) => s + q[1], 0) / b.p.length, g = b.g;
    const ocel = [0.16, 0.34, 0.72], trubka = [0.34, 0.62, 0.88], plosina = [0.82, 0.84, 0.88], aw = [0, 1, 1, 0];
    const H = 9;                                             // výška plošiny nad terénem
    const f0 = frameAt(cx, cy, g, 0);
    for (const [s, t] of [[-1.2, -1.2], [1.2, -1.2], [1.2, 1.2], [-1.2, 1.2]]) pushBox(X, f0, s - 0.14, s + 0.14, t - 0.14, t + 0.14, 0, H, ocel, aw);
    for (const h of [3, 6]) {                                // příčky věže
      pushBox(X, f0, -1.3, 1.3, -1.3, -1.1, h, h + 0.15, ocel, aw); pushBox(X, f0, -1.3, 1.3, 1.1, 1.3, h, h + 0.15, ocel, aw);
      pushBox(X, f0, -1.3, -1.1, -1.3, 1.3, h, h + 0.15, ocel, aw); pushBox(X, f0, 1.1, 1.3, -1.3, 1.3, h, h + 0.15, ocel, aw);
    }
    pushBox(X, f0, -1.6, 1.6, -1.6, 1.6, H, H + 0.25, plosina, aw);
    for (const [s0, s1, t0, t1] of [[-1.6, 1.6, -1.6, -1.5], [-1.6, 1.6, 1.5, 1.6], [-1.6, -1.5, -1.6, 1.6]]) pushBox(X, f0, s0, s1, t0, t1, H + 0.25, H + 1.2, ocel, aw);   // zábradlí
    // spirála: západně od věže, 2,25 otáčky z plošiny k zemi, každý šestý díl na sloupku
    const sx = cx - 4.2, R = 3, n = Math.round(2.25 * 2 * Math.PI * R / 0.9);
    for (let i = 0; i < n; i++) {
      const u = i / n, th = u * 2.25 * 2 * Math.PI, z = g + H - 0.2 - u * (H - 1.4);
      const x = sx + Math.cos(th) * R, y = cy + Math.sin(th) * R, f = frameAt(x, y, z, th + Math.PI / 2);
      pushBox(X, f, -0.55, 0.55, -0.55, 0.55, 0, 0.9, trubka, aw);
      if (i % 6 === 0) pushBox(X, frameAt(x, y, g, 0), -0.1, 0.1, -0.1, 0.1, 0, z - g, ocel, aw);
    }
    // rovná skluzavka k bazénu (na východ), každý třetí díl na sloupku
    const L = 11, m = Math.round(L / 0.9);
    for (let i = 0; i < m; i++) {
      const u = i / m, x = cx + 1.6 + u * L, z = g + H - 0.1 - u * (H - 0.8), f = frameAt(x, cy, z, 0);
      pushBox(X, f, 0, 0.95, -0.5, 0.5, 0, 0.18, trubka, aw);
      pushBox(X, f, 0, 0.95, -0.55, -0.45, 0.18, 0.5, trubka, aw); pushBox(X, f, 0, 0.95, 0.45, 0.55, 0.18, 0.5, trubka, aw);
      if (i % 3 === 0) pushBox(X, frameAt(x, cy, g, 0), -0.08, 0.08, -0.08, 0.08, 0, z - g, ocel, aw);
    }
    return true;
  },
};
