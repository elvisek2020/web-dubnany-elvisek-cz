// Záložky panelu pod hledáním: Vzhled (roční období, denní doba, počasí, o projektu), Vrstvy, Objevuj (příběhy míst) a MHD.
// Obsah panelu zůstává z jádra izomapy, záložky jen přepínají, co je vidět. Volba záložky si pamatuje prohlížeč.
// MHD: kolik spojů teď podle jízdních řádů jede a seznam linek; klepnutí na linku ztmaví mapu a ukáže trasu linky a její zastávky.
(() => {
  const ID = 'dubnany_panel';
  const Izomapa = window.Izomapa;
  if (!Izomapa) return;

  const IKONY = {
    vzhled: '<svg viewBox="0 0 16 16"><path d="M6 6h4v4H6zM7 1h2v3H7zM7 12h2v3H7zM1 7h3v2H1zM12 7h3v2h-3zM3 3h2v2H3zM11 3h2v2h-2zM3 11h2v2H3zM11 11h2v2h-2z" fill="currentColor"/></svg>',
    vrstvy: '<svg viewBox="0 0 16 16"><path d="M2 4h12v2H2zM4 2h8v2H4zM2 8h12v2H2zM2 12h12v2H2z" fill="currentColor"/></svg>',
    objevuj: '<svg viewBox="0 0 16 16"><path d="M4 1h5v2H4zM2 3h2v6H2zM9 3h2v6H9zM4 9h5v2H4zM10 10h2v2h-2zM12 12h2v2h-2z" fill="currentColor"/></svg>',
    mhd: '<svg viewBox="0 0 16 16"><path d="M3 1h10v11H3zM5 3v4h6V3zM4 12h2v3H4zM10 12h2v3h-2z" fill="currentColor"/><path d="M5 9h2v1H5zM9 9h2v1H9z" fill="#16191f"/></svg>',
  };
  const ZAL = [['vzhled', 'Vzhled'], ['vrstvy', 'Vrstvy'], ['objevuj', 'Objevuj'], ['mhd', 'MHD']];
  const BARVA = { 0: '#e0574b', 2: '#4fae74', 3: '#4a9be0' };
  const DRUH_MN = { 0: ['tramvaj', 'tramvaje', 'tramvají'], 2: ['vlak', 'vlaky', 'vlaků'], 3: ['autobus', 'autobusy', 'autobusů'] };
  const tvar = (n, [a, b, c]) => `${n} ${n === 1 ? a : n >= 2 && n <= 4 ? b : c}`;

  Izomapa.registerPlugin(ID, {
    onInit(api) {
      const $ = (id) => document.getElementById(id);
      const panel = $('panel'), hledat = panel?.querySelector('.search');
      if (!panel || !hledat) return;

      // obsah panelu podle záložek (prvky jádra)
      const rodic = (el) => el && el.closest('#panel > *');
      const casti = {
        vzhled: [rodic($('wipSel')), rodic($('seasons')), panel.querySelector('.daynight'), rodic($('weather')), panel.querySelector('.about')],
        vrstvy: [$('lgroups')],
        objevuj: [$('placesBox')],
        mhd: [],
      };
      const lista = document.createElement('div'); lista.className = 'zalozky'; lista.setAttribute('role', 'tablist');
      const mhdBox = document.createElement('div'); mhdBox.className = 'mhd-zal'; casti.mhd.push(mhdBox);
      hledat.after(lista);
      panel.querySelector('.about')?.after(mhdBox);
      const tlac = {};
      for (const [k, nazev] of ZAL) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'px-btn zal'; b.dataset.zal = k; b.setAttribute('role', 'tab');
        const i = document.createElement('span'); i.className = 'zi'; i.innerHTML = IKONY[k];   // jen vlastní ikony z IKONY
        const t = document.createElement('span'); t.textContent = nazev;
        b.append(i, t); b.addEventListener('click', () => prepni(k)); lista.append(b); tlac[k] = b;
      }
      function prepni(k) {
        if (!tlac[k] || tlac[k].hidden) k = 'vzhled';
        for (const [z, els] of Object.entries(casti)) for (const el of els) el?.classList.toggle('zal-skryt', z !== k);
        for (const [z, b] of Object.entries(tlac)) { b.setAttribute('aria-selected', String(z === k)); b.setAttribute('aria-pressed', String(z === k)); }
        if (k === 'objevuj' && $('placesBox')) $('placesBox').open = true;
        try { localStorage.setItem('dub-zalozka', k); } catch {}
      }
      // v záložce Objevuj je seznam příběhů vždy rozbalený (nadpis jen popisek)
      $('placesBox')?.querySelector('summary')?.addEventListener('click', (e) => e.preventDefault());
      let zac = 'vzhled'; try { zac = localStorage.getItem('dub-zalozka') || 'vzhled'; } catch {}

      // ---------- MHD ----------
      tlac.mhd.hidden = true;
      prepni(zac);
      let M = null, vybrana = null, hlidac = null;
      fetch('mhd.json').then((r) => (r.ok ? r.json() : null)).then((m) => {
        if (!m || !m.routes?.length) return;
        M = m; pripravLinky(); if (!naMape.size) return;
        tlac.mhd.hidden = false; postavMhd(); if (zac === 'mhd') prepni('mhd');
        setInterval(() => { pocet(); vypisPrijezdy(); }, 30e3);
      }).catch(() => {});

      // bod trasy (světové souřadnice m) leží v některém čtverci mapy; linky, které mapou neprojíždí, se v záložce nenabízí
      const CT = new Set((api.getPluginData(ID)?.ctverce || []).map(([i, j]) => `${i},${j}`));
      const H2 = 2 * api.getCam().half;
      const vMape = (x, y) => !CT.size || CT.has(`${Math.round(x / H2)},${Math.round(y / H2)}`);
      let naMape = null;                                     // indexy linek s trasou v mapě
      const pripravLinky = () => {
        const tvar = new Map();
        naMape = new Set();
        for (const t of M.trips) {
          if (naMape.has(t[0])) continue;
          if (!tvar.has(t[1])) tvar.set(t[1], M.shapes[t[1]].some(([x, y]) => vMape(x, y)));
          if (tvar.get(t[1])) naMape.add(t[0]);
        }
      };
      const praha = () => {
        const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', hour12: false })
          .formatToParts(new Date()).map((q) => [q.type, q.value]));
        return { d: +(p.year + p.month + p.day), wd: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday), s: (+p.hour % 24) * 3600 + +p.minute * 60 + +p.second };
      };
      const posun = (d, k) => { const t = new Date(Date.UTC(Math.floor(d / 1e4), Math.floor(d / 100) % 100 - 1, d % 100 + k)); return t.getUTCFullYear() * 1e4 + (t.getUTCMonth() + 1) * 100 + t.getUTCDate(); };
      function sluzby(d, wd) {                               // platné služby jízdního řádu; prošlý jízdní řád aspoň podle dne v týdnu (jako jádro)
        const vyber = (prisne) => { const on = new Set(); for (const [id, [dny, od, doo, plus, minus]] of Object.entries(M.services)) { if (minus.includes(d)) continue; if (plus.includes(d) || (dny[wd] && (!prisne || (d >= od && d <= doo)))) on.add(id); } return on; };
        const s = vyber(true); return M.trips.some((t) => s.has(t[2])) ? s : vyber(false);
      }
      function jedouci() {                                   // [index spoje] právě na trati (dnešní i ty, co vyjely před půlnocí)
        const n = praha(), out = [];
        for (const [sv, t] of [[sluzby(n.d, n.wd), n.s], [sluzby(posun(n.d, -1), (n.wd + 6) % 7), n.s + 86400]])
          M.trips.forEach((q, i) => { const dur = q[4][q[4].length - 2]; if (naMape.has(q[0]) && sv.has(q[2]) && q[3] <= t && t <= q[3] + dur) out.push(i); });
        return out;
      }
      let txt = null;
      function pocet() {
        if (!M || !txt) return;
        const po = {}; for (const i of jedouci()) { const typ = M.routes[M.trips[i][0]][1]; po[typ] = (po[typ] || 0) + 1; }
        const casti_ = Object.entries(po).map(([typ, n]) => tvar(n, DRUH_MN[typ] || ['spoj', 'spoje', 'spojů']));
        txt.textContent = casti_.length ? `Teď podle jízdních řádů jede ${casti_.join(' a ')}.` : 'Teď podle jízdních řádů nejede žádný spoj.';
      }
      function postavMhd() {
        txt = document.createElement('p'); txt.className = 'mhd-txt';
        mhdBox.append(txt); pocet();
        const podle = {};
        M.routes.forEach(([linka, typ], r) => { if (naMape.has(r)) (podle[typ] = podle[typ] || []).push([linka, r]); });
        const NADPIS = { 0: 'Tramvaje', 2: 'Vlaky', 3: 'Autobusy' };
        for (const typ of Object.keys(podle).sort((a, b) => a - b)) {
          const h = document.createElement('p'); h.className = 'label'; h.textContent = NADPIS[typ] || 'Linky';
          const g = document.createElement('div'); g.className = 'mhd-linky';
          for (const [linka, r] of podle[typ].sort((a, b) => a[0].localeCompare(b[0], 'cs', { numeric: true }))) {
            const b = document.createElement('button'); b.type = 'button'; b.className = 'px-btn mhd-linka'; b.textContent = linka;
            b.style.setProperty('--lc', BARVA[typ] || '#4a9be0'); b.dataset.r = r;
            b.addEventListener('click', () => (vybrana && vybrana.r === r ? zrusit() : ukaz(r)));
            g.append(b);
          }
          mhdBox.append(h, g);
        }
        prijH = document.createElement('p'); prijH.className = 'label';
        prijOl = document.createElement('ol'); prijOl.className = 'mhd-prij';
        mhdBox.append(prijH, prijOl); vypisPrijezdy();
        const p = document.createElement('p'); p.className = 'mhd-pozn';
        p.textContent = 'Časy jsou příjezdy do první dubňanské zastávky (z kterékoli strany, i Jarohněvice). Klepnutím na linku se mapa ztmaví, ukáže celou trasu se zastávkami a seznam se omezí na tu linku. Klepnutím na čas se ukáže jízdní řád spoje a mapa se přesune k zastávce. Polohy vozů jsou dopočítané z jízdních řádů IDS JMK, nejde o živé polohy.';
        mhdBox.append(p);
      }

      // příští příjezdy do Dubňan: čas v první zastávce „Dubňany, …“ na trase spoje (spoje, které v Dubňanech začínají, nejsou příjezdy)
      const PRED = 'Dubňany,', POCET_CASU = 10;
      let prijH = null, prijOl = null;
      const hm = (s) => { const v = Math.floor(s / 60) % 1440; return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`; };
      function prijezdy(jenLinka) {
        const n = praha(), out = [];
        for (const off of [-1, 0, 1]) {
          const sv = sluzby(posun(n.d, off), (n.wd + off + 7) % 7), zak = off * 86400;
          for (const t of M.trips) {
            if (!naMape.has(t[0]) || (jenLinka != null && t[0] !== jenLinka) || !sv.has(t[2])) continue;
            const z = t[6]; let k = -1;
            for (let q = 0; q < z.length; q += 2) if (M.names[z[q]].startsWith(PRED)) { k = q; break; }
            if (k <= 0) continue;                              // nejede přes Dubňany, nebo v nich začíná
            const cas = zak + t[3] + z[k + 1] - n.s;           // s od teď
            if (cas >= -30) out.push({ t, k, cas, abs: t[3] + z[k + 1], zak });
          }
        }
        return out.sort((a, b) => a.cas - b.cas).slice(0, POCET_CASU);
      }
      function vypisPrijezdy() {
        if (!prijOl) return;
        const jen = vybrana ? vybrana.r : null;
        prijH.textContent = jen != null ? `Příjezdy do Dubňan – linka ${M.routes[jen][0]}` : 'Příjezdy do Dubňan';
        prijOl.replaceChildren();
        const L = prijezdy(jen);
        if (!L.length) { const li = document.createElement('li'); li.className = 'mhd-prazdne'; li.textContent = 'V nejbližších dnech žádný spoj podle jízdního řádu.'; prijOl.append(li); return; }
        const ted = praha().s;
        for (const { t, k, cas, abs, zak } of L) {
          const zitra = ted + cas >= 86400;
          const li = document.createElement('li'), b = document.createElement('button'), c = document.createElement('b'), l = document.createElement('span'), m = document.createElement('span');
          const [linka, typ] = M.routes[t[0]];
          b.type = 'button'; c.textContent = hm(abs); if (cas < 3600) c.title = cas < 60 ? 'právě teď' : `za ${Math.round(cas / 60)} min`;
          l.className = 'mhd-l'; l.textContent = linka; l.style.setProperty('--lc', BARVA[typ] || '#4a9be0');
          const zast = M.names[t[6][k]].slice(PRED.length).trim();
          m.className = 'mhd-kde'; m.textContent = `${zast} · z ${M.names[t[6][0]].split(',')[0]} → ${M.names[t[5]].split(',')[0]}` + (cas < 3600 ? ` · ${cas < 60 ? 'teď' : `za ${Math.round(cas / 60)} min`}` : zitra ? ' · zítra' : '');
          b.append(c, l, m);
          b.addEventListener('click', () => {                 // karta spoje s jízdním řádem a mapa k dubňanské zastávce
            kartaSpoje(t, k, zak);
            const s = M.stops.find((q) => q[0] === t[6][k]);
            if (!s) return;
            const [ix, iy] = api.toImg(s[1], s[2], api.gz(s[1], s[2])), cam = api.getCam();
            api.panTo(ix, iy, cam.w * cam.mpp / 700);
          });
          li.append(b); prijOl.append(li);
        }
      }
      // karta spoje (jako po klepnutí na vůz v mapě): odkud, kam, příjezd do Dubňan, trasa spoje a jeho jízdní řád
      const DRUH = { 0: 'Tramvaj', 2: 'Vlak', 3: 'Autobus' };
      let spoj = null;                                       // { titul, cary, zast } zobrazená trasa spoje
      function trasaSpoje(t) {
        const img = (x, y) => api.toImg(x, y, api.gz(x, y)), cary = [];
        let c = [];
        for (const q of M.shapes[t[1]]) { if (vMape(q[0], q[1])) c.push(img(q[0], q[1])); else { if (c.length > 1) cary.push(c); c = []; } }
        if (c.length > 1) cary.push(c);
        const zast = [];
        for (let q = 0; q < t[6].length; q += 2) {
          const st = M.stops.find((s) => s[0] === t[6][q]);
          if (st && vMape(st[1], st[2])) zast.push(img(st[1], st[2]));
        }
        return { cary, zast };
      }
      function kartaSpoje(t, k, zak) {
        const [linka, typ] = M.routes[t[0]], z = t[6], titul = `${DRUH[typ] || 'Spoj'} ${linka} → ${M.names[t[5]]}`;
        const odStartu = praha().s - zak - t[3];               // s od výjezdu spoje (záporné = ještě nevyjel)
        const kdy = (s) => hm(t[3] + s) + (zak + t[3] + s >= 86400 ? ' (zítra)' : '');
        const stav = odStartu < 0 ? (odStartu > -3600 ? `vyjíždí za ${Math.max(1, Math.round(-odStartu / 60))} min` : `vyjíždí v ${kdy(0)}`)
          : odStartu <= z[z.length - 1] ? 'právě jede' : 'už dojel';
        api.showCard({ title: titul, text: '', rows: [['Odkud', M.names[z[0]]], ['Kam', M.names[t[5]]],
          ['V Dubňanech', `${M.names[z[k]]} v ${kdy(z[k + 1])}`], ['Spoj', stav]] });
        const b = document.createElement('span'); b.className = `linka linka-${typ}`; b.textContent = linka;
        $('cardTitle').replaceChildren(`${DRUH[typ] || 'Spoj'} `, b, ` → ${M.names[t[5]]}`);
        const ex = $('cardExtra'); ex.replaceChildren(); ex.hidden = false;
        const bar = document.createElement('div'); bar.className = 'trip-btns';
        const bR = document.createElement('button'); bR.type = 'button'; bR.className = 'px-btn';
        const popis = () => { bR.textContent = spoj ? 'Skrýt trasu' : 'Zobrazit trasu'; bR.setAttribute('aria-pressed', String(!!spoj)); };
        bR.addEventListener('click', () => { spoj = spoj ? null : { titul: $('cardTitle').textContent, ...trasaSpoje(t) }; popis(); });
        spoj = null; popis(); bar.append(bR);
        const h = document.createElement('div'); h.className = 'trip-h'; h.textContent = 'Jízdní řád spoje';
        const ol = document.createElement('ol'); ol.className = 'trip-tt';
        for (let q = 0; q < z.length; q += 2) {
          const li = document.createElement('li'), tm = document.createElement('span'), nm = document.createElement('span');
          li.className = q === k ? 'dalsi' : odStartu > z[q + 1] ? 'byla' : '';
          tm.textContent = hm(t[3] + z[q + 1]); nm.textContent = M.names[z[q]]; li.append(tm, nm); ol.append(li);
        }
        const p = document.createElement('p'); p.className = 'trip-note';
        p.textContent = 'Časy jsou z jízdního řádu IDS JMK (otevřená data GTFS), skutečné zpoždění mapa nezná. Zvýrazněná je první zastávka v Dubňanech.';
        ex.append(bar, h, ol, p);
      }

      function zvyrazni() { for (const b of mhdBox.querySelectorAll('.mhd-linka')) b.setAttribute('aria-pressed', String(!!vybrana && +b.dataset.r === vybrana.r)); vypisPrijezdy(); }
      function zrusit() { vybrana = null; zvyrazni(); if ($('cardTitle')?.textContent.startsWith('Linka ')) api.closeCard(); }
      function ukaz(r) {
        const [linka, typ] = M.routes[r], spoje = M.trips.filter((t) => t[0] === r);
        const tvary = [...new Set(spoje.map((t) => t[1]))];
        const img = (x, y) => api.toImg(x, y, api.gz(x, y));
        // trasa jen v mapě: úseky mimo výřez mapy (linky jedou do Hodonína, Brna…) se nekreslí a nepočítají do pohledu
        const cary = [];
        for (const s of tvary) {
          let c = [];
          for (const q of M.shapes[s]) { if (vMape(q[0], q[1])) c.push(img(q[0], q[1])); else { if (c.length > 1) cary.push(c); c = []; } }
          if (c.length > 1) cary.push(c);
        }
        const jmena = new Set(spoje.flatMap((t) => t[6].filter((_, k) => k % 2 === 0)));
        const odTrasy = (p) => { let d = 1e9; for (const c of cary) for (let k = 1; k < c.length; k++) { const [ax, ay] = c[k - 1], [bx, by] = c[k], dx = bx - ax, dy = by - ay, u = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / ((dx * dx + dy * dy) || 1))); d = Math.min(d, Math.hypot(ax + dx * u - p[0], ay + dy * u - p[1])); } return d; };
        const zast = []; for (const [n, x, y] of M.stops) if (jmena.has(n)) { const p = img(x, y); if (odTrasy(p) < 30 && !zast.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 4)) zast.push(p); }   // stejnojmenná zastávka jinde (jiný směr, jiná linka) ne
        if (!cary.length) return;                           // linka mapou neprojíždí (pojistka, v seznamu by neměla být)
        vybrana = { r, typ, cary, zast }; zvyrazni();
        // karta linky: konečné a počet spojů dnes
        const kon = {};                                      // konečné bez ohledu na směr (A – B i B – A jednou)
        for (const t of spoje) { const k = [M.names[t[6][0]], M.names[t[5]]].sort((a, b) => a.localeCompare(b, 'cs')).join(' – '); kon[k] = (kon[k] || 0) + 1; }
        const smery = Object.entries(kon).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
        const n = praha(), dnes = sluzby(n.d, n.wd), pocDnes = spoje.filter((t) => dnes.has(t[2])).length;
        api.showCard({ title: `Linka ${linka}`, text: '', rows: [['Trasa', smery.join('; ')], ['Spojů dnes', String(pocDnes)], ['Zastávek v mapě', String(zast.length)]] });
        // celá trasa do pohledu
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (const c of cary) for (const [x, y] of c) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
        const cam = api.getCam(), osd = $('osd'), asp = osd.clientWidth / Math.max(1, osd.clientHeight);
        const sirka = Math.max(x1 - x0, (y1 - y0) * asp) * 1.25;
        api.panTo((x0 + x1) / 2, (y0 + y1) / 2, cam.w / Math.max(sirka, 400));
      }
      // zavření karty linky zruší zvýraznění
      new MutationObserver(() => { clearTimeout(hlidac); hlidac = setTimeout(() => { if (vybrana && ($('card').hidden || !$('cardTitle').textContent.startsWith('Linka '))) { vybrana = null; zvyrazni(); } if (spoj && ($('card').hidden || $('cardTitle').textContent !== spoj.titul)) spoj = null; }, 100); })
        .observe($('card'), { attributes: true, attributeFilter: ['hidden'], childList: true, subtree: true, characterData: true });

      api.onFrame((ctx, view) => {
        const vyb = vybrana || spoj;
        if (!vyb) return;
        ctx.save(); ctx.fillStyle = 'rgba(12,16,28,.45)'; ctx.fillRect(-1e4, -1e4, 3e4, 3e4); ctx.restore();   // ztmavit mapu
        ctx.save(); ctx.lineJoin = ctx.lineCap = 'round';
        for (const c of vyb.cary) {
          ctx.beginPath();
          c.forEach(([x, y], k) => { const [X, Y] = view.toScreen(x, y); if (k) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
          ctx.strokeStyle = '#16191f'; ctx.lineWidth = 7; ctx.stroke();
          ctx.strokeStyle = BARVA[vyb.typ ?? 3] || '#4a9be0'; ctx.lineWidth = 4; ctx.stroke();
        }
        for (const [x, y] of vyb.zast) {
          const [X, Y] = view.toScreen(x, y);
          ctx.beginPath(); ctx.arc(X, Y, 4.5, 0, 2 * Math.PI); ctx.fillStyle = '#f3efe2'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#16191f'; ctx.stroke();
        }
        ctx.restore();
      });
    },
  });
})();
