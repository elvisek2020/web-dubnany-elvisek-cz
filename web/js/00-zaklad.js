(async () => {
  // zelený rámeček fokusu jen při ovládání klávesnicí (iPhone ho jinak ukazuje na × každého otevřeného okna)
  document.documentElement.classList.add('ukazatel');
  addEventListener('pointerdown', () => document.documentElement.classList.add('ukazatel'), { capture: true, passive: true });
  addEventListener('keydown', (e) => { if (e.key === 'Tab') document.documentElement.classList.remove('ukazatel'); }, { capture: true });

  const getJson = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(`${u}: HTTP ${r.status}`); return r.json(); });
  const [TILES, OV] = await Promise.all([getJson('tiles.json'), getJson('overlay.json')]).catch((e) => {
    console.error(e);                                      // výpadek sítě nebo serveru: místo věčného „Načítám mapu…“ říct, co dělat
    const l = document.getElementById('loading'), b = document.createElement('button');
    b.className = 'px-btn'; b.type = 'button'; b.textContent = 'Zkusit znovu'; b.addEventListener('click', () => location.reload());
    const t = document.createElement('p'); t.textContent = 'Mapu se nepodařilo načíst. Zkontrolujte připojení k internetu a zkuste to znovu.';
    t.style.cssText = 'max-width: 32ch; margin: 0; text-align: center';
    l.replaceChildren(t, b); l.style.cssText = 'pointer-events: auto; align-content: center; gap: 16px; padding: 16px';
    return [];
  });
  if (!TILES) return;
  // směr kamery: "azimut" z mesto.json (overlay.json cam.az; chybí = 225 = pohled od JZ, 180 = od jihu).
  // CAMV = vodorovný směr ke kameře ve světě (východ, sever). U 225 se počítá doslova jako dřív (x + y).
  const AZD = OV.cam.az ?? 225, AZR = AZD * Math.PI / 180, r12 = (v) => Math.round(v * 1e12) / 1e12 + 0;
  const CAMV = AZD === 225 ? [-Math.SQRT1_2, -Math.SQRT1_2] : [r12(Math.sin(AZR)), r12(Math.cos(AZR))];
  const camVis = (nx, ny) => (AZD === 225 ? nx + ny < 0 : nx * CAMV[0] + ny * CAMV[1] > 0);             // stěna s normálou (nx, ny) míří ke kameře
  const camFacing = (nx, ny, p) => (AZD === 225 ? nx + ny < p : -(nx * CAMV[0] + ny * CAMV[1]) * Math.SQRT2 < p);   // jako nx + ny < p u 225
  const camFar = (x, y) => (AZD === 225 ? x + y : -(x * CAMV[0] + y * CAMV[1]) * Math.SQRT2);           // větší = dál od kamery (pořadí kreslení)
  // real wind for chimney smoke: wind (east, north) projected by the map camera (from the south-west: east is right and up)
  let realWind = null, realWeather = null, applyRealWeather = () => {}, realTemp = null, realCode = null, onRealData = () => {};   // teplota a kód počasí pro dlaždici Počasí (62-pas.js)
  // model hlásí kód srážek i při 0 mm: padat smí jen to, co opravdu padá
  const wmoWeather = (c, mm) => mm === 0 && ((c >= 51 && c <= 67) || (c >= 71 && c <= 77) || (c >= 80 && c <= 86) || c >= 95) ? 'clear' : (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95 ? 'rain' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : c === 45 || c === 48 ? 'fog' : 'clear';
  const loadWind = () => fetch(`https://api.open-meteo.com/v1/forecast?latitude=${OV.cam.lat0}&longitude=${OV.cam.lon0}&current=precipitation,wind_speed_10m,wind_direction_10m,weather_code,temperature_2m,is_day&wind_speed_unit=ms`)
    .then((r) => r.json()).then(({ current: c }) => {
      if ({{POCASI}}) { realWeather = wmoWeather(c.weather_code, c.precipitation); applyRealWeather(); realTemp = c.temperature_2m; realCode = [c.weather_code, c.is_day, c.precipitation]; onRealData(); }
      if (!{{VITR}}) return;
      const from = c.wind_direction_10m * Math.PI / 180, e = -Math.sin(from), n = -Math.cos(from);
      const C = OV.cam;
      realWind = { dx: AZD === 225 ? 0.7071 * (e - n) : e * C.X[0] - n * C.X[2], dy: AZD === 225 ? -0.3536 * (e + n) : -(e * C.Y[0] - n * C.Y[2]), strength: Math.min(2.2, Math.max(0.15, c.wind_speed_10m / 3)) };
    }).catch(() => {});
  if ({{VITR}} || {{POCASI}}) { loadWind(); setInterval(loadWind, 30 * 60 * 1000); }
  const W = OV.w, Hh = OV.h;
  const $ = (id) => document.getElementById(id);
  const isMobile = () => matchMedia('(max-width: 640px)').matches;
  let uiDepth = 0, uiPop = false, uiBackAt = 0, uiSelf = 0;
  const state = { season: 'summer', night: 0, weather: 'clear', sel: null, hover: null, selStop: null, hoverStop: null, wip: false };
  const hashTokens = (location.hash || '').slice(1).split('@')[0].split('-');
  const SEASON_TOKEN = { jaro: 'spring', leto: 'summer', podzim: 'autumn', zima: 'winter' };
  for (const t of hashTokens) { if (SEASON_TOKEN[t]) state.season = SEASON_TOKEN[t]; if (t === 'noc') state.night = 1; if (t === 'soumrak') state.night = 0.42; if (t === 'vse') state.wip = true; }
  if (state.season === 'winter') state.weather = 'snow';
  const WIP = Object.values(TILES.chunks || {}).some((c) => c.status !== 'hotovo');


