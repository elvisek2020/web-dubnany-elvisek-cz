// Místa a příběhy z dálky: izomapa skrývá špendlíky s názvy při oddálení (třída .far, sx < 0,3), aby se nepřekrývaly.
// Tady se místo nich kreslí malé značky; najetí myší ukáže název, klik otevře kartu místa a posune k němu mapu.
(() => {
  const ID = 'dubnany_mista';
  const Izomapa = window.Izomapa;
  if (!Izomapa) return;

  const DALKA = 0.3;          // stejná hranice jako .far v jádru (89-kresleni.js)
  const PRIBLIZENI_KM = 0.7;  // šířka pohledu po kliknutí na značku
  const ZASAH = 20;           // poloměr zásahu značky v px obrazovky (malá značka, ať se netrefuje na pixel)

  Izomapa.registerPlugin(ID, {
    onInit(api) {
      const data = api.getPluginData(ID);
      const body = data?.mista || [];
      if (!body.length) return;

      const osd = document.getElementById('osd');
      const popisky = document.getElementById('l-labels');
      const css = getComputedStyle(document.documentElement);
      const barva = (n, z) => (css.getPropertyValue(n) || '').trim() || z;
      const LAMP = barva('--lamp', '#f2c66d'), NOC = barva('--night', '#1b2333'), PANEL = barva('--panel', '#1b2333'), INK = barva('--ink', '#e8edf5');
      const FONT = barva('--display', 'monospace');

      let mys = null, nad = null, posledni = [], daleko = false;

      const zapnuto = () => !popisky || popisky.checked;
      osd.addEventListener('pointermove', (e) => { const r = osd.getBoundingClientRect(); mys = [e.clientX - r.left, e.clientY - r.top]; });
      osd.addEventListener('pointerleave', () => { mys = null; });

      const nejblizsi = (x, y) => {
        let best = null, bd = ZASAH;
        for (const [sx, sy, m] of posledni) { const d = Math.hypot(sx - x, sy - y); if (d < bd) { best = m; bd = d; } }
        return best;
      };

      api.onFrame((ctx, view) => {
        daleko = view.sx < DALKA && zapnuto();
        posledni = [];
        if (!daleko) { if (nad) { nad = null; api.setCursor(''); } return; }
        const r = Math.round(view.sx < 0.08 ? 4 : 5);
        for (const m of body) {
          if (!view.vis(m.xy[0], m.xy[1], 20) || (api.placeCatOn && !api.placeCatOn(m.kat))) continue;
          const [x, y] = view.toScreen(m.xy[0], m.xy[1]);
          const X = Math.round(x), Y = Math.round(y);
          posledni.push([X, Y, m]);
          // pixelový kosočtverec: tmavý obrys, výplň v barvě lampy (jako špendlíky a cedule sousedů)
          ctx.fillStyle = NOC;
          ctx.beginPath(); ctx.moveTo(X, Y - r - 2); ctx.lineTo(X + r + 2, Y); ctx.lineTo(X, Y + r + 2); ctx.lineTo(X - r - 2, Y); ctx.closePath(); ctx.fill();
          ctx.fillStyle = LAMP;
          ctx.beginPath(); ctx.moveTo(X, Y - r); ctx.lineTo(X + r, Y); ctx.lineTo(X, Y + r); ctx.lineTo(X - r, Y); ctx.closePath(); ctx.fill();
        }
        const h = mys ? nejblizsi(mys[0], mys[1]) : null;
        if (h !== nad) { nad = h; api.setCursor(h ? 'pointer' : ''); }
        if (nad) {
          const [x, y] = view.toScreen(nad.xy[0], nad.xy[1]);
          ctx.font = `13px ${FONT}`;
          const w = Math.ceil(ctx.measureText(nad.n).width) + 14, X = Math.round(x - w / 2), Y = Math.round(y - r - 30);
          ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(X + 2, Y + 2, w, 22);
          ctx.fillStyle = PANEL; ctx.fillRect(X, Y, w, 22);
          ctx.strokeStyle = LAMP; ctx.lineWidth = 2; ctx.strokeRect(X + 1, Y + 1, w - 2, 20);
          ctx.fillStyle = INK; ctx.textBaseline = 'middle'; ctx.fillText(nad.n, X + 7, Y + 11.5);
        }
      }, { layer: 'top' });

      api.onMapClick((evt) => {
        if (!daleko) return false;
        const m = nejblizsi(evt.screenX, evt.screenY);
        if (!m) return false;
        // karta místa hned (dřív jen přiblížení, které při pohledu kolem 0,7 km nebylo skoro vidět); mapa se k místu jen posune
        if (api.showPlace && api.showPlace(m.n)) { api.panTo(m.xy[0], m.xy[1]); return true; }
        const cam = api.getCam();
        api.panTo(m.xy[0], m.xy[1], cam.w * cam.mpp / (PRIBLIZENI_KM * 1000));
        return true;
      }, { priority: 5 });
    },
  });
})();
