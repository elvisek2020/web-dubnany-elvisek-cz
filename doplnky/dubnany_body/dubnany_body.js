// Místa a podniky: dlaždice „Podniky“ v pravém pásu zapne nebo vypne všechny druhy, jednotlivé druhy jsou ve Vrstvách.
// Značka = kolečko v barvě druhu s ikonou; najetí ukáže název, klepnutí kartu s adresou, otevírací dobou a webem.
(() => {
  const ID = 'dubnany_body';
  const Izomapa = window.Izomapa;
  if (!Izomapa) return;
  const ZASAH = 13;
  const DNY = { Mo: 'po', Tu: 'út', We: 'st', Th: 'čt', Fr: 'pá', Sa: 'so', Su: 'ne' };
  const oteviraci = (s) => s.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su)\b/g, (m) => DNY[m]).replace(/;\s*/g, ', ').replace(/,(?=\S)/g, ', ');
  const IKONA = '<svg viewBox="0 0 24 24"><path d="M3 9h18l-2-5H5z" fill="#e27a5c"/><path d="M4 9h16v11H4z" fill="#e8edf5"/><path d="M9 13h6v7H9z" fill="#4a9be0"/><path d="M3 9h3v2H3zM9 9h3v2H9zM15 9h3v2h-3z" fill="#16191f"/></svg>';

  Izomapa.registerPlugin(ID, {
    onInit(api) {
      const d = api.getPluginData(ID); if (!d || !d.body || !d.body.length) return;
      const K = d.kat, B = d.body, zap = {};
      let posledni = [], mys = null, nad = null;
      const pocty = {}; for (const b of B) pocty[b.k] = (pocty[b.k] || 0) + 1;
      const skup = api.addLayerGroup({ id: ID, title: 'Místa a podniky' }), boxy = [];
      for (const [k, v] of Object.entries(K)) {
        if (!pocty[k]) continue;
        const lab = document.createElement('label'), cb = document.createElement('input'), ic = document.createElement('span'), nm = document.createElement('span'), n = document.createElement('span');
        cb.type = 'checkbox'; cb.dataset.k = k; ic.className = 'lico'; ic.textContent = v.i; nm.textContent = v.n; n.className = 'ln'; n.textContent = pocty[k];
        cb.addEventListener('change', () => { zap[k] = cb.checked; sync(); });
        lab.append(cb, ic, nm, n); skup.box.append(lab); boxy.push(cb);
      }
      const tile = api.addRailTile({ id: ID, label: 'Podniky', icon: IKONA, order: 25, title: 'Místa a podniky', pressed: false, onClick: () => {
        const on = !boxy.some((c) => c.checked);
        for (const c of boxy) { c.checked = on; zap[c.dataset.k] = on; }
        sync(); api.toast(on ? `Místa a podniky zapnuto (${B.length}). Klepnutím na značku se ukáže adresa, otevírací doba a web.` : 'Místa a podniky vypnuto.');
      } });
      function sync() { const n = boxy.filter((c) => c.checked).length; tile.setPressed(n > 0); skup.setCount(n); }

      const osd = document.getElementById('osd');
      osd.addEventListener('pointermove', (e) => { const r = osd.getBoundingClientRect(); mys = [e.clientX - r.left, e.clientY - r.top]; });
      osd.addEventListener('pointerleave', () => { mys = null; });
      const nejblizsi = (x, y) => { let best = null, bd = ZASAH; for (const [sx, sy, b] of posledni) { const q = Math.hypot(sx - x, sy - y); if (q < bd) { best = b; bd = q; } } return best; };

      api.onFrame((ctx, view) => {
        posledni = [];
        if (!boxy.some((c) => c.checked)) { if (nad) { nad = null; api.setCursor(''); } return; }
        const velke = view.sx > 0.18, r = velke ? 9 : 4;
        for (const b of B) {
          if (!zap[b.k] || !view.vis(b.xy[0], b.xy[1], 20)) continue;
          const [x, y] = view.toScreen(b.xy[0], b.xy[1]), X = Math.round(x), Y = Math.round(y) - (velke ? 12 : 0);
          posledni.push([X, Y, b]);
          if (velke) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(X - 1, Y + r - 1, 2, 12 - r + 2); }
          ctx.beginPath(); ctx.arc(X, Y, r + 1.5, 0, 2 * Math.PI); ctx.fillStyle = '#16191f'; ctx.fill();
          ctx.beginPath(); ctx.arc(X, Y, r, 0, 2 * Math.PI); ctx.fillStyle = K[b.k].c; ctx.fill();
          if (velke) { ctx.font = '11px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(K[b.k].i, X, Y + 1); ctx.textAlign = 'start'; }
        }
        const h = mys ? nejblizsi(mys[0], mys[1]) : null;
        if (h !== nad) { nad = h; api.setCursor(h ? 'pointer' : ''); }
        if (nad) {
          const [X, Y] = posledni.find((q) => q[2] === nad);
          ctx.font = '13px system-ui, sans-serif';
          const w = Math.ceil(ctx.measureText(nad.n).width) + 14, L = Math.round(X - w / 2), T = Y - 36;
          ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(L + 2, T + 2, w, 22);
          ctx.fillStyle = '#1b2333'; ctx.fillRect(L, T, w, 22); ctx.strokeStyle = K[nad.k].c; ctx.lineWidth = 2; ctx.strokeRect(L + 1, T + 1, w - 2, 20);
          ctx.fillStyle = '#e8edf5'; ctx.textBaseline = 'middle'; ctx.fillText(nad.n, L + 7, T + 11.5);
        }
      }, { layer: 'top' });

      api.onMapClick((evt) => {
        if (!boxy.some((c) => c.checked)) return false;
        const b = nejblizsi(evt.screenX, evt.screenY); if (!b) return false;
        const rows = [['Druh', K[b.k].n], ['Adresa', b.a], ['Otevřeno', b.o ? oteviraci(b.o) : null]].filter((q) => q[1]);
        api.showCard({ title: b.n, text: b.p ? `Příběh místa najdeš u špendlíku „${b.p}“.` : '', rows, lat: b.lat, lon: b.lon,
          ...(b.w ? { link: b.w, linkText: 'Web podniku ↗', target: '_blank' } : {}) });
        return true;
      }, { priority: 4 });
    },
  });
})();
