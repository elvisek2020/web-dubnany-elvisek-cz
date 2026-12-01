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
  if ({{POCASI}}) {                                         // Počasí: skutečná teplota a ikona, klepnutí přepne skutečné počasí
    const wx = railTile({ id: 'pocasi', label: 'Počasí', icon: 'sun', order: 10, title: 'Skutečné počasí v mapě',
      pressed: $('realWeather').checked, onClick: (t) => {
        const on = !$('realWeather').checked; $('realWeather').checked = on; $('realWeather').dispatchEvent(new Event('change'));
        t.setPressed(on); railToast(on ? 'Mapa ukazuje skutečné počasí.' : 'Počasí v mapě je teď ruční (panel vlevo).');
      } });
    $('realWeather').addEventListener('change', () => wx.setPressed($('realWeather').checked));
    const ikona = ([c, den, mm]) => c >= 95 ? 'storm' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? (mm === 0 ? 'cloud' : 'snow')
      : (c >= 51 && c <= 67) || (c >= 80 && c <= 82) ? (mm === 0 ? 'cloud' : 'rain') : c === 45 || c === 48 ? 'fog' : c === 3 ? 'cloud' : c === 2 ? 'part' : den ? 'sun' : 'moon';
    onRealData = () => {
      if (realCode) wx.setIcon(ikona(realCode));
      if (Number.isFinite(realTemp)) { const b = document.createElement('b'); b.textContent = `${Math.round(realTemp).toString().replace('-', '−')} °C`; wx.labelEl.replaceChildren(b, document.createElement('br'), 'Počasí'); }
    };
    onRealData();
  }
  if (OV.places && OV.places.length) {                     // Místa: špendlíky míst s příběhy
    const mt = railTile({ id: 'mista', label: 'Místa', icon: 'pin', order: 20, title: 'Místa a příběhy', pressed: true, onClick: (t) => {
      const on = document.body.classList.contains('plugins-hide-pins');
      document.body.classList.toggle('plugins-hide-pins', !on); t.setPressed(on);
      railToast(on ? `Místa a příběhy zapnuto (${OV.places.length}). Klepnutím na špendlík se ukáže příběh.` : 'Místa a příběhy vypnuto.');
    } });
    new MutationObserver(() => mt.setPressed(!document.body.classList.contains('plugins-hide-pins'))).observe(document.body, { attributes: true, attributeFilter: ['class'] });   // špendlíky skrývá i doplněk
  }
