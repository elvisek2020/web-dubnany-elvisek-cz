  // ---------- pravý pás: rychlé vrstvy ----------
  // Dlaždice s ikonou a popiskem nad mapou vpravo (vzor: Izometrický Liberec). Počasí ukáže skutečnou teplotu a klepnutím
  // přepne „Podle skutečného počasí“, Místa skryjí a ukážou špendlíky míst. Doplňky přidají vlastní přes Izomapa.addRailTile.
  const RAIL_ICO = {
    sun: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="8" height="8" fill="#f2c66d"/><path d="M11 2h2v4h-2zM11 18h2v4h-2zM2 11h4v2H2zM18 11h4v2h-4zM5 4h2v2H5zM17 4h2v2h-2zM5 18h2v2H5zM17 18h2v2h-2z" fill="#f2c66d"/></svg>',
    moon: '<svg viewBox="0 0 24 24"><path d="M10 3h6v2h-4v2h-2v10h2v2h4v2h-6v-2H8v-2H6V7h2V5h2z" fill="#e8edf5"/></svg>',
    cloud: '<svg viewBox="0 0 24 24"><path d="M7 9h2V7h6v2h2v2h3v2h1v4h-1v1H4v-1H3v-4h1v-2h3z" fill="#c9d1dc"/></svg>',
    part: '<svg viewBox="0 0 24 24"><rect x="11" y="3" width="8" height="8" fill="#f2c66d"/><path d="M5 11h2V9h6v2h2v2h3v2h1v3h-1v1H2v-1H1v-3h1v-2h3z" fill="#c9d1dc"/></svg>',
    rain: '<svg viewBox="0 0 24 24"><path d="M7 5h2V3h6v2h2v2h3v2h1v4h-1v1H4v-1H3V9h1V7h3z" fill="#aab4c2"/><path d="M6 16h2v3H6zM11 17h2v3h-2zM16 16h2v3h-2z" fill="#6fb2e8"/></svg>',
    snow: '<svg viewBox="0 0 24 24"><path d="M7 5h2V3h6v2h2v2h3v2h1v4h-1v1H4v-1H3V9h1V7h3z" fill="#aab4c2"/><path d="M6 16h2v2H6zM11 18h2v2h-2zM16 16h2v2h-2zM8 20h2v2H8zM14 20h2v2h-2z" fill="#f3f6fb"/></svg>',
    fog: '<svg viewBox="0 0 24 24"><path d="M3 7h14v2H3zM6 11h15v2H6zM3 15h14v2H3zM7 19h12v2H7z" fill="#c9d1dc"/></svg>',
    storm: '<svg viewBox="0 0 24 24"><path d="M7 4h2V2h6v2h2v2h3v2h1v4h-1v1H4v-1H3V8h1V6h3z" fill="#8f99a8"/><path d="M12 14h4l-3 4h3l-6 5 2-5H9z" fill="#f2c66d"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M8 2h8v2h2v2h2v8h-2v2h-2v2h-2v2h-4v-2H8v-2H6v-2H4V6h2V4h2z" fill="#e27a5c"/><rect x="10" y="7" width="4" height="4" fill="#16191f"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><path d="M3 5h18v16H3z" fill="#e8edf5"/><path d="M3 5h18v4H3z" fill="#e27a5c"/><path d="M7 2h2v5H7zM15 2h2v5h-2z" fill="#16191f"/><path d="M6 12h3v3H6zM11 12h3v3h-3zM16 12h2v3h-2zM6 17h3v2H6zM11 17h3v2h-3z" fill="#16191f"/></svg>',
  };
  function railTile({ id, label, icon, title, pressed, badge, onClick, order = 50 }) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'px-btn tile'; b.dataset.id = id || ''; b.dataset.order = order; b.title = title || label;
    const ico = document.createElement('span'), lab = document.createElement('span'), bd = document.createElement('span');
    ico.className = 'ico'; ico.innerHTML = RAIL_ICO[icon] || icon || '';   // jen ikony z RAIL_ICO nebo SVG doplňku, ne cizí text
    lab.textContent = label; bd.className = 'badge'; bd.textContent = badge ?? '';
    b.append(ico, lab, bd);
    const t = { el: b, setPressed: (v) => b.setAttribute('aria-pressed', String(!!v)), setBadge: (v) => { bd.textContent = v ?? ''; },
      setLabel: (v) => { lab.textContent = v; }, setIcon: (v) => { ico.innerHTML = RAIL_ICO[v] || v || ''; }, labelEl: lab };
    if (pressed !== undefined) t.setPressed(pressed);
    if (onClick) b.addEventListener('click', () => onClick(t));
    const rail = $('rail'), po = [...rail.children].find((c) => +c.dataset.order > order);
    rail.insertBefore(b, po || null); rail.hidden = false;
    return t;
  }
  function railToast(text) {
    $('toast').textContent = text; $('toast').hidden = false;
    clearTimeout(railToast.t); railToast.t = setTimeout(() => { $('toast').hidden = true; }, 3200);
  }
  // skupina vrstev v panelu (Vrstvy): sbalitelná, s počtem zapnutých; doplňky přes Izomapa.addLayerGroup
  function layerGroup({ id, title, open = false }) {   // skupiny jsou ve výchozím stavu sbalené
    const d = document.createElement('details'), sm = document.createElement('summary'), cnt = document.createElement('span'), box = document.createElement('div');
    d.className = 'lgroup'; d.id = 'lg-' + id; d.open = open; cnt.className = 'lcnt'; box.className = 'layers1';
    sm.append(title, ' ', cnt); d.append(sm, box); $('lgroups').append(d);
    return { el: d, box, setCount: (n) => { cnt.textContent = n ? String(n) : ''; } };
  }
  const WMO = (c) => c >= 95 ? 'Bouřka' : c === 85 || c === 86 ? 'Sněhové přeháňky' : c >= 80 ? 'Přeháňky' : c >= 71 ? 'Sněžení' : c >= 61 ? 'Déšť'
    : c >= 51 ? 'Mrholení' : c === 45 || c === 48 ? 'Mlha' : c === 3 ? 'Zataženo' : c === 2 ? 'Polojasno' : c === 1 ? 'Skoro jasno' : 'Jasno';
  const wIco = (c, den = 1, mm = 1) => c >= 95 ? 'storm' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? (mm === 0 ? 'cloud' : 'snow')
    : (c >= 51 && c <= 67) || (c >= 80 && c <= 82) ? (mm === 0 ? 'cloud' : 'rain') : c === 45 || c === 48 ? 'fog' : c === 3 ? 'cloud' : c === 2 ? 'part' : den ? 'sun' : 'moon';
  const stupne = (t) => `${Math.round(t).toString().replace('-', '−')} °C`;
  if ({{POCASI}}) {                                         // Počasí: skutečná teplota v dlaždici, klepnutí otevře předpověď
    let fc = null, fcT = 0;
    async function predpoved() {
      showCard({ title: 'Předpověď počasí', text: 'Načítám předpověď…', rows: [] });
      try {
        if (!fc || Date.now() - fcT > 15 * 60 * 1000) {
          fc = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${OV.cam.lat0}&longitude=${OV.cam.lon0}&current=temperature_2m,weather_code,is_day,precipitation,wind_speed_10m`
            + '&hourly=temperature_2m,weather_code,precipitation_probability,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max'
            + '&timezone=Europe%2FPrague&forecast_days=6&wind_speed_unit=ms').then((r) => r.json());
          fcT = Date.now();
        }
      } catch { $('cardText').textContent = 'Předpověď se nepodařilo načíst.'; return; }
      if ($('card').hidden || $('cardTitle').textContent !== 'Předpověď počasí') return;
      const c = fc.current, ex = $('cardExtra'); ex.replaceChildren(); ex.hidden = false;
      $('cardText').textContent = `Teď ${stupne(c.temperature_2m)}, ${WMO(c.weather_code).toLowerCase()}, vítr ${Math.round(c.wind_speed_10m)} m/s.`;
      const cell = (ico, a, b, cls) => { const d = document.createElement('div'); d.className = cls; const i = document.createElement('span'); i.className = 'wi'; i.innerHTML = RAIL_ICO[ico]; const x = document.createElement('span'); x.textContent = a; const y = document.createElement('b'); y.textContent = b; d.append(x, i, y); return d; };
      const h = document.createElement('div'); h.className = 'trip-h'; h.textContent = 'Příštích 12 hodin';
      const row = document.createElement('div'); row.className = 'wx-hours';
      const now = c.time.slice(0, 13), i0 = Math.max(0, fc.hourly.time.findIndex((t) => t.slice(0, 13) === now));
      for (let k = i0 + 1; k <= i0 + 12 && k < fc.hourly.time.length; k += 2) {
        const pp = fc.hourly.precipitation_probability[k];
        row.append(cell(wIco(fc.hourly.weather_code[k], fc.hourly.is_day[k]), fc.hourly.time[k].slice(11, 16), stupne(fc.hourly.temperature_2m[k]) + (pp >= 30 ? ` · ${pp} %` : ''), 'wx-h'));
      }
      const h2 = document.createElement('div'); h2.className = 'trip-h'; h2.textContent = 'Další dny';
      const ol = document.createElement('ol'); ol.className = 'wx-days';
      const DNY = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
      fc.daily.time.forEach((t, k) => {
        const li = document.createElement('li'), d = new Date(t + 'T12:00:00'), i = document.createElement('span'), n = document.createElement('span'), w = document.createElement('span'), tt = document.createElement('b'), mm = document.createElement('span');
        n.textContent = k === 0 ? 'dnes' : k === 1 ? 'zítra' : `${DNY[d.getDay()]} ${d.getDate()}. ${d.getMonth() + 1}.`;
        i.className = 'wi'; i.innerHTML = RAIL_ICO[wIco(fc.daily.weather_code[k])]; w.textContent = WMO(fc.daily.weather_code[k]);
        tt.textContent = `${stupne(fc.daily.temperature_2m_max[k])} / ${stupne(fc.daily.temperature_2m_min[k])}`;
        const sr = fc.daily.precipitation_sum[k]; mm.className = 'mm'; mm.textContent = sr >= 0.1 ? `${sr.toFixed(1).replace('.', ',')} mm` : '';
        li.append(n, i, w, tt, mm); ol.append(li);
      });
      ex.append(h, row, h2, ol);                           // zdroj (Open-Meteo, CC BY 4.0) je v patičce nápovědy
    }
    const wxOtevreno = () => !$('card').hidden && $('cardTitle').textContent === 'Předpověď počasí';
    const wx = railTile({ id: 'pocasi', label: 'Počasí', icon: 'sun', order: 10, title: 'Předpověď počasí', pressed: false,
      onClick: () => { if (wxOtevreno()) closeCard(); else predpoved(); } });   // druhé klepnutí předpověď zavře
    new MutationObserver(() => wx.setPressed(wxOtevreno())).observe($('card'), { attributes: true, attributeFilter: ['hidden'], subtree: true, childList: true, characterData: true });
    onRealData = () => {
      if (realCode) wx.setIcon(wIco(...realCode));
      if (Number.isFinite(realTemp)) { const b = document.createElement('b'); b.textContent = stupne(realTemp); wx.labelEl.replaceChildren(b, document.createElement('br'), 'Počasí'); }
    };
    onRealData();
  }
  // Místa a památky: kategorie míst (mesto.json "kategorie_mist", mista.json "kategorie") jako přepínače ve Vrstvách. Kategorie s "vychozi": true
  // jsou zapnuté po načtení a dlaždice Místa zapne právě je (bez "vychozi" u žádné: všechny); když je zapnutá aspoň jedna, dlaždice vypne všechny
  const KATS = OV.kategorie_mist || {}, katBoxes = [];
  const pinsOn = () => !document.body.classList.contains('plugins-hide-pins');
  let mistaTile = null;
  const anyCat = () => (katBoxes.length ? katBoxes.some((b) => b.checked) : true) && pinsOn();
  const mistaSync = () => { if (mistaTile) mistaTile.setPressed(anyCat()); $('lgMistaCnt').textContent = katBoxes.length ? String(katBoxes.filter((b) => b.checked).length || '') : ''; };
  if (OV.places && OV.places.length) {
    const pocty = {};
    for (const p of OV.places) if (p.kat) pocty[p.kat] = (pocty[p.kat] || 0) + 1;
    const vychozi = Object.entries(KATS).filter(([k, v]) => v.vychozi && pocty[k]).map(([k]) => k);
    const jeVychozi = (k) => !vychozi.length || vychozi.includes(k);
    for (const [k, v] of Object.entries(KATS)) {
      if (!pocty[k]) continue;
      const lab = document.createElement('label'), cb = document.createElement('input'), ic = document.createElement('span'), nm = document.createElement('span'), n = document.createElement('span');
      cb.type = 'checkbox'; cb.checked = jeVychozi(k); PCAT[k] = cb.checked; cb.dataset.kat = k; ic.className = 'lico'; ic.textContent = v.ikona || '•'; nm.textContent = v.nazev || k; n.className = 'ln'; n.textContent = pocty[k];
      cb.addEventListener('change', () => { PCAT[k] = cb.checked; if (cb.checked) document.body.classList.remove('plugins-hide-pins'); applyVisibility(); mistaSync(); });
      lab.append(cb, ic, nm, n); $('placeCats').append(lab); katBoxes.push(cb);
    }
    $('lgMista').hidden = !katBoxes.length;
    applyVisibility();
    mistaTile = railTile({ id: 'mista', label: 'Místa', icon: 'pin', order: 20, title: 'Místa a památky', pressed: true, onClick: () => {
      const on = !anyCat();
      for (const cb of katBoxes) { cb.checked = on && jeVychozi(cb.dataset.kat); PCAT[cb.dataset.kat] = cb.checked; }
      document.body.classList.toggle('plugins-hide-pins', !on); applyVisibility(); mistaSync();
      railToast(on ? `Místa zapnuto (${OV.places.filter((p) => !p.kat || PCAT[p.kat] !== false).length}). Klepnutím na špendlík se ukáže příběh, další druhy míst jsou ve Vrstvách.` : 'Místa vypnuto.');
    } });
    new MutationObserver(mistaSync).observe(document.body, { attributes: true, attributeFilter: ['class'] });   // špendlíky skrývá i doplněk
    mistaSync();
  }
  const placeCatOn = (kat) => pinsOn() && (!kat || PCAT[kat] !== false);
