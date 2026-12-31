// Akce v Dubňanech: dlaždice Akce v pravém pásu, značky akcí v mapě (dnešní a probíhající pulzují) a karta s datem, časem,
// místem a odkazem. Proběhlé akce zmizí samy (český čas), budoucí jsou v seznamu „Co se chystá“.
(() => {
  const ID = 'dubnany_akce';
  const Izomapa = window.Izomapa;
  if (!Izomapa) return;
  const ZASAH = 16, PRIBLIZENI_KM = 0.6;
  const DNY = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];

  // čas v Česku: akce s datem bez času trvá do konce dne
  const konec = (a) => { const s = a.do || a.od.slice(0, 10); return s.length === 10 ? new Date(`${s}T23:59:59+01:00`) : new Date(s); };   // bez konce: do konce dne začátku
  const zacatek = (a) => new Date(a.od.length === 10 ? `${a.od}T00:00:00+01:00` : a.od);
  const fmt = new Intl.DateTimeFormat('cs-CZ', { timeZone: 'Europe/Prague', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', weekday: 'short' });
  const dily = (d) => Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]));
  const den = (s) => { const p = dily(new Date(s.length === 10 ? `${s}T12:00:00+01:00` : s)); return `${p.weekday} ${p.day}. ${p.month}. ${p.year}`; };
  const hod = (s) => { const p = dily(new Date(s)); return `${p.hour}:${p.minute}`; };
  function kdy(a) {
    const cz = a.cz !== 0 && a.od.length > 10;
    if (!a.do) return cz ? `${den(a.od)}, ${hod(a.od)}` : den(a.od);
    const d1 = den(a.od), d2 = den(a.do);
    if (d1 === d2) return cz ? `${d1}, ${hod(a.od)}–${hod(a.do)}` : d1;
    return cz ? `${d1} ${hod(a.od)} – ${d2} ${hod(a.do)}` : `${d1} – ${d2}`;
  }
  const dnes = (d) => dily(d).day + dily(d).month + dily(d).year;

  Izomapa.registerPlugin(ID, {
    onInit(api) {
      let vse = (api.getPluginData(ID)?.akce) || [];
      const rucni = vse;
      let zapnuto = false, posledni = [], mys = null, nad = null, mojeKarta = false, zpet = null, typ = null;   // typ: 'seznam' nebo 'detail' (moje otevřená karta)   // zpet: seznam, ze kterého se otevřel detail
      const aktualni = () => { const t = new Date(); return vse.filter((a) => konec(a) >= t); };
      const probiha = (a, t = new Date()) => zacatek(a) <= t && konec(a) >= t;

      function karta(a, odkud) {
        api.showCard({ title: a.n, text: a.p || '', rows: [['Kdy', kdy(a)], ['Kde', a.m]], stack: false,
          ...(a.url ? { link: a.url, linkText: 'Více o akci ↗', target: '_blank' } : {}) });
        mojeKarta = true; typ = 'detail'; zpet = odkud || null;   // zavření detailu vrátí seznam (bez tlačítka zpět)
      }
      function seznam(jen, nadpis) {
        zpet = null;
        const list = jen || aktualni();
        if (!list.length) { api.showCard({ title: 'Co se chystá', text: 'Teď v mapě žádné akce nejsou. Seznam se doplňuje z kalendáře města a KIC.', rows: [] }); mojeKarta = true; typ = 'seznam'; return; }
        api.showCard({ title: nadpis || 'Co se chystá', text: jen ? list[0].m : 'Klepnutím na akci se mapa přesune na místo konání. Zdroj: kalendář města Dubňany a KIC, smsticket a pořadatelé.', rows: [] });
        const ex = document.getElementById('cardExtra'); ex.hidden = false; ex.replaceChildren();
        const ol = document.createElement('ol'); ol.className = 'akce-seznam';
        for (const a of list) {
          const li = document.createElement('li'), b = document.createElement('button'), t = document.createElement('span'), n = document.createElement('b'), m = document.createElement('span');
          b.type = 'button'; t.className = 'kdy'; t.textContent = (probiha(a) ? 'Právě probíhá · ' : '') + kdy(a); n.textContent = a.n; m.className = 'kde'; m.textContent = a.m;
          b.append(t, n, m); b.addEventListener('click', () => { if (a.xy) { const c = api.getCam(); api.panTo(a.xy[0], a.xy[1], c.w * c.mpp / (PRIBLIZENI_KM * 1000)); } karta(a, [jen, nadpis]); });
          li.append(b); ol.append(li);
        }
        ex.append(ol); mojeKarta = true; typ = 'seznam';
      }
      function prepni(on) {
        if (on === zapnuto) return;
        zapnuto = on; tile.setPressed(on); cb.checked = on; skup.setCount(on ? aktualni().length : 0);
        if (on) {                                            // vrstvy Místa a Podniky nechává, jak jsou (každá dlaždice ovládá jen svou vrstvu)
          seznam(); api.toast(`Akce zapnuto (${aktualni().length}). Klepnutím na značku v mapě se ukáže datum, místo a odkaz.`);
        } else {
          const c = document.getElementById('card');
          if (mojeKarta && !c.hidden) api.closeCard();
          mojeKarta = false; api.toast('Akce vypnuto.');
        }
      }
      // zavření detailu akce vrátí seznam, zavření seznamu vypne vrstvu Akce (i dlaždici)
      document.getElementById('cardClose').addEventListener('click', () => {
        if (!zapnuto || !mojeKarta) return;
        if (typ === 'detail') { const z = zpet || []; zpet = null; setTimeout(() => seznam(...z), 0); }
        else { mojeKarta = false; prepni(false); }
      });
      const tile = api.addRailTile({ id: ID, label: 'Akce', icon: 'cal', order: 30, title: 'Akce v Dubňanech', pressed: false,
        onClick: () => { if (zapnuto && !(mojeKarta && !document.getElementById('card').hidden)) seznam(); else prepni(!zapnuto); } });   // zapnuté, ale seznam zavřený: znovu ukázat seznam
      const skup = api.addLayerGroup({ id: ID, title: 'Akce' }), lab = document.createElement('label'), cb = document.createElement('input'), ic = document.createElement('span'), nm = document.createElement('span');
      cb.type = 'checkbox'; ic.className = 'lico'; ic.textContent = '📅'; nm.textContent = 'Akce v Dubňanech';
      cb.addEventListener('change', () => prepni(cb.checked)); lab.append(cb, ic, nm); skup.box.append(lab);
      // karta se mohla mezitím přepnout na budovu nebo zastávku: pak už není „moje“
      // Počasí a Akce se střídají: otevřená předpověď počasí vypne Akce (a zapnutí Akcí nahradí předpověď seznamem, dlaždice Počasí zhasne sama)
      new MutationObserver(() => {
        const t = document.getElementById('cardTitle').textContent;
        if (!/^(Co se chystá|Akce na tomto místě)$/.test(t) && !aktualni().some((a) => a.n === t)) { mojeKarta = false; zpet = null; }
        if (t === 'Předpověď počasí' && zapnuto) prepni(false);
      })
        .observe(document.getElementById('cardTitle'), { childList: true, characterData: true, subtree: true });
      // vrstva Akce zůstává zapnutá, i když kartu nahradí jiná (podnik, místo, budova) nebo se zavře klikem do mapy;
      // vypne ji jen dlaždice Akce, přepínač ve Vrstvách nebo křížek seznamu akcí
      const pocet = () => tile.setBadge(aktualni().length || '');
      pocet(); setInterval(pocet, 60 * 1000);

      // akce z kalendáře města a KIC (dubnany/akce_mesto.py, denně): akce.json vedle mapy; bez něj zůstávají jen ručně doplněné
      const text = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
      const nacti = () => fetch('akce.json').then((r) => (r.ok ? r.json() : null)).then((d) => {
        if (!Array.isArray(d?.akce)) return;
        const zive = [];
        for (const a of d.akce) {
          if (!a || !text(a.n, 1) || isNaN(zacatek({ od: text(a.od, 40) })) || (a.do && isNaN(new Date(a.do)))) continue;
          if (rucni.some((r) => r.od.slice(0, 10) === a.od.slice(0, 10) && r.n === a.n)) continue;
          const q = { n: text(a.n, 160), od: text(a.od, 40), m: text(a.m, 160), p: text(a.p, 300), cz: a.cz };
          if (a.do) q.do = text(a.do, 40);
          if (/^https?:\/\//.test(a.url || '')) q.url = a.url;
          if (Number.isFinite(a.lat) && Number.isFinite(a.lon)) q.xy = api.latLonToImg(a.lat, a.lon).slice(0, 2);
          zive.push(q);
        }
        vse = [...rucni, ...zive].sort((x, y) => zacatek(x) - zacatek(y)); pocet();
        if (zapnuto) { skup.setCount(aktualni().length); if (mojeKarta && typ === 'seznam' && !zpet) seznam(); }
      }).catch(() => {});
      nacti(); setInterval(nacti, 6 * 3600 * 1000);

      const osd = document.getElementById('osd');
      osd.addEventListener('pointermove', (e) => { const r = osd.getBoundingClientRect(); mys = [e.clientX - r.left, e.clientY - r.top]; });
      osd.addEventListener('pointerleave', () => { mys = null; });
      const nejblizsi = (x, y) => { let best = null, bd = ZASAH; for (const [sx, sy, a] of posledni) { const d = Math.hypot(sx - x, sy - y); if (d < bd) { best = a; bd = d; } } return best; };

      api.onFrame((ctx, view) => {
        posledni = [];
        if (!zapnuto) { if (nad) { nad = null; api.setCursor(''); } return; }
        const t = new Date(), puls = 0.5 + 0.5 * Math.sin(performance.now() / 260);
        const mista = new Map();                           // víc akcí na jednom místě: jedna značka s nejbližší akcí
        for (const a of aktualni()) { if (!a.xy) continue; const k = a.xy.map(Math.round).join(); if (!mista.has(k)) mista.set(k, []); mista.get(k).push(a); }
        for (const skup of mista.values()) {
          const a = skup[0];
          if (!view.vis(a.xy[0], a.xy[1], 30)) continue;
          const [x, y] = view.toScreen(a.xy[0], a.xy[1]), X = Math.round(x), Y = Math.round(y) - 14;
          posledni.push([X, Y, a, skup]);
          const zive = skup.some((q) => probiha(q, t) || dnes(zacatek(q)) === dnes(t));
          if (zive) { ctx.fillStyle = `rgba(226,122,92,${(0.25 + 0.35 * puls).toFixed(2)})`; ctx.beginPath(); ctx.arc(X, Y, 14 + 4 * puls, 0, 2 * Math.PI); ctx.fill(); }
          ctx.fillStyle = '#16191f'; ctx.fillRect(X - 10, Y - 10, 20, 20); ctx.fillRect(X - 2, Y + 10, 4, 6);
          ctx.fillStyle = '#e8edf5'; ctx.fillRect(X - 8, Y - 8, 16, 16);
          ctx.fillStyle = '#e27a5c'; ctx.fillRect(X - 8, Y - 8, 16, 5);
          ctx.fillStyle = '#16191f'; ctx.font = '700 9px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(String(+dily(probiha(a, t) ? t : zacatek(a)).day), X, Y + 3); ctx.textAlign = 'start';
          if (skup.length > 1) { ctx.fillStyle = '#e27a5c'; ctx.fillRect(X + 6, Y - 14, 10, 10); ctx.fillStyle = '#fff'; ctx.font = '700 8px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(String(skup.length), X + 11, Y - 9); ctx.textAlign = 'start'; }
        }
        const h = mys ? nejblizsi(mys[0], mys[1]) : null;
        if (h !== nad) { nad = h; api.setCursor(h ? 'pointer' : ''); }
        if (nad) {
          const [X, Y, , sk] = posledni.find((q) => q[2] === nad), txt = sk.length > 1 ? `${nad.m} · ${sk.length} akce` : `${nad.n} · ${kdy(nad)}`;
          ctx.font = '13px system-ui, sans-serif';
          const w = Math.ceil(ctx.measureText(txt).width) + 14, L = Math.round(X - w / 2), T = Y - 42;
          ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(L + 2, T + 2, w, 22);
          ctx.fillStyle = '#1b2333'; ctx.fillRect(L, T, w, 22); ctx.strokeStyle = '#e27a5c'; ctx.lineWidth = 2; ctx.strokeRect(L + 1, T + 1, w - 2, 20);
          ctx.fillStyle = '#e8edf5'; ctx.textBaseline = 'middle'; ctx.fillText(txt, L + 7, T + 11.5);
        }
      }, { layer: 'top' });

      api.onMapClick((evt) => {
        if (!zapnuto) return false;
        const a = nejblizsi(evt.screenX, evt.screenY);
        if (!a) return false;
        const sk = posledni.find((q) => q[2] === a)[3];
        if (sk.length > 1) seznam(sk, 'Akce na tomto místě'); else karta(a);
        return true;
      }, { priority: 6 });
    },
  });
})();
