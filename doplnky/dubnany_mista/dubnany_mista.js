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
      // Kontakt na autora mapy v „O projektu“ a v okně „O mapě“. Adresa se skládá až v prohlížeči, ať ji nenajdou roboti v HTML.
      const kontakt = (kam) => {
        if (!kam || kam.parentElement?.querySelector(':scope > .autor-mapy')) return;
        const p = document.createElement('p'), a = document.createElement('a');
        const adr = ['elvisek', 'elvisek.cz'].join('@');
        p.className = 'autor-mapy';
        a.href = 'mailto:' + adr; a.textContent = adr;
        p.append('Mapu Dubňan připravil ElvisEK. Připomínky, opravy a tipy na místa: ', a, '.');
        kam.after(p);
      };
      kontakt(document.querySelector('details.about > summary'));
      // V „O mapě“ jako první řádek patičky („Vytvořeno nástrojem izomapa…“), stejným písmem
      const pata = document.querySelector('#helpDlg > p.muted');
      if (pata && !pata.querySelector('.autor-mapy')) {
        const adr = ['elvisek', 'elvisek.cz'].join('@'), s = document.createElement('span'), a = document.createElement('a');
        s.className = 'autor-mapy'; a.href = 'mailto:' + adr; a.textContent = adr;
        s.append('Mapu Dubňan připravil ElvisEK. Připomínky, opravy a tipy na místa: ', a, '.');
        pata.prepend(s, document.createElement('br'));
        // soukromí: co mapa ukládá a kam se ptá (písma a knihovny jsou z vlastního webu, dubnany/vendor.py)
        const so = document.createElement('p');
        so.className = 'muted soukromi';
        so.textContent = 'Soukromí: mapa nepoužívá cookies ani měření návštěvnosti. Vaše nastavení (záložka, panel) zůstává jen v prohlížeči. '
          + 'Počasí si prohlížeč stahuje přímo ze služby Open-Meteo, která při tom vidí vaši IP adresu.';
        pata.after(so);
      }

      // Počítač: panel se zasouvá tlačítkem v hlavičce (Skrýt / Menu) místo ouška; zasunutý je lišta s názvem a tlačítkem Menu
      // (styly v dubnany_mista.css). Jádro dělá zasunutý panel neaktivní (inert), tady ho necháme klikací.
      const panel = document.getElementById('panel'), menu = document.getElementById('menu'), fold = document.getElementById('fold');
      const pocitac = () => matchMedia('(min-width: 641px)').matches;
      const lista = () => {
        if (!pocitac() || !menu) return;
        const f = document.body.classList.contains('folded');
        if (f) panel.inert = false;
        menu.textContent = f ? 'Menu' : 'Skrýt'; menu.setAttribute('aria-expanded', String(!f));
        menu.title = f ? 'Vysunout panel' : 'Zasunout panel';
      };
      new MutationObserver(lista).observe(document.body, { attributes: true, attributeFilter: ['class'] }); lista();
      matchMedia('(min-width: 641px)').addEventListener('change', lista);
      menu?.addEventListener('click', (e) => {
        if (!pocitac()) return;
        e.stopImmediatePropagation(); fold?.click();
      }, true);

      const data = api.getPluginData(ID);
      const body = data?.mista || [];

      // Názvy v panelu bez opakovaného „Místa“: skupiny vrstev se jmenují jako dlaždice v pravém pásu (Místa, Akce, Podniky),
      // seznam dole je „Všechny příběhy“ (dlaždice Podniky si pojmenuje doplněk dubnany_body sám)
      const sm = document.querySelector('#lgMista > summary');
      if (sm && sm.firstChild?.nodeType === 3) sm.firstChild.textContent = 'Místa ';
      const sp = document.querySelector('#placesBox > summary');
      if (sp) sp.textContent = 'Všechny příběhy';

      // Výběr příběhu ze seznamu nebo z hledání zapne jeho druh místa ve Vrstvách, ať je špendlík vidět
      const zapniDruh = (nazev) => {
        const m = body.find((q) => q.n === nazev);
        if (!m) return;
        if (m.kat && api.placeCatOn && !api.placeCatOn(m.kat)) {
          const cb = document.querySelector(`#placeCats input[data-kat="${CSS.escape(m.kat)}"]`);
          if (cb && !cb.checked) { cb.checked = true; cb.dispatchEvent(new Event('change')); }
        }
        if (document.body.classList.contains('plugins-hide-pins')) api.setPinsVisible(true);
      };
      document.getElementById('places')?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) zapniDruh(b.textContent); }, true);
      document.getElementById('results')?.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (b && b.querySelector('small')?.textContent === 'místo') zapniDruh(b.querySelector('span')?.textContent);
      }, true);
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
