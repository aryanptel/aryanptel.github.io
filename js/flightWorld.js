// © 2026 Aryan Patel. All rights reserved. No copying, reuse or adaptation without written permission. See LICENSE.
// Aryan Patel — flight world.
// A tilted-view map you explore by flying a small fixed-wing aircraft; each airport is a section of the site.
// Structure: one class. State updates (step*) run first each frame, drawing (draw*) after, then the page interface (renderUi).
// Naming: values with physical units carry a unit suffix (x_m, speed_mps, heading_rad, time_s).

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

class FlightWorld {
  constructor() {
    this.props = {};
    this.worldWidth_m = 3200;
    this.worldHeight_m = 2200;
    // Map image resolution, pixels per metre. Higher is sharper but uses more memory:
    // 1.25 gives a 4000 × 2750 px map (about 44 MB while painting). Devices reporting under 4 GB of memory get 1.0.
    const lowMemory = typeof navigator !== 'undefined' && navigator.deviceMemory && navigator.deviceMemory < 4;
    // Phones and small tablets: a touch screen whose short side is under 820 CSS px.
    this.isPhone = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches &&
      Math.min(window.screen.width, window.screen.height) < 820;
    // Phones get a 3200 × 2200 px map (1.0 px/m); desktops keep 4000 × 2750 (1.25 px/m).
    this.mapScale = lowMemory || this.isPhone ? 1.0 : 1.25;
    // Drawing resolution of the main canvas (device pixels per CSS pixel). Desktop: the screen's own.
    // Phones: capped at 1.75, then adjusted to the measured frame time (see adaptRenderScale).
    this.renderScaleSteps = [1.75, 1.5, 1.25, 1.0];
    this.renderScaleIndex = 0;
    this.frameTimeAvg_ms = 16.7; this.frameCount = 0; this.minimapTimer_s = 0;
    // Size of every airfield (pad, runway, buildings, landing zone, clear zones) relative to the original design.
    this.airportScale = 1.5;
    // Map palette: muted sage, forest, olive, parchment, ivory, slate blue, burnt orange.
    this.ink = '#2A2A26';
    // Map style. 'full' (default) is the detailed map; 'calm' quietens the terrain so airports and keywords stand out.
    // Add ?style=calm to the address to see the calm map.
    //   relief: strength of hill shading; wash: blend of land colour toward plain paper;
    //   forestTint: green tint under forests; treeDensity / treeAlpha: how many trees, how strong;
    //   overlay: strength of grid lines and the compass and airspace rings; contour: strength of contour lines.
    const mapStyles = {
      full: { relief: 0.4, wash: 0, forestTint: 1, treeDensity: 1, treeAlpha: 1, overlay: 1, contour: 1 },
      calm: { relief: 0.42, wash: 0.24, forestTint: 0.6, treeDensity: 0.55, treeAlpha: 0.8, overlay: 0.4, contour: 0.7 }
    };
    const styleParam = (typeof location !== 'undefined' && new URLSearchParams(location.search).get('style')) || 'full';
    this.mapStyle = mapStyles[styleParam] || mapStyles.full;
    // Research keywords are lettered on open ground all over the map; their boxes (world metres) are kept here.
    this.keywordBoxes = [];
    this.sepia = 'rgba(122,98,72,';
    this.slate = 'rgba(84,104,120,';
    this.accent = '#A8501F';
    // Scaled gravity for the coordinated-turn bank angle: tan(bank) = speed * turnRate / g.
    this.gravity_mps2 = 520;
    this.cruiseAltitude_m = 140;
    // Height units to metres for contour labels and spot heights.
    this.elevationScale_m = 1600;
    // Camera: fixed north-up, tilted down by cameraTilt_rad, at cameraDistance_m from the point it looks at.
    this.cameraTilt_rad = 0.84;
    this.cameraDistance_m = 1400;
    this.airports = [
      { id: 'home', key: '1', name: 'About Me', blurb: 'Who I am, and a quick guide to the rest of the map.', x_m: 1650, y_m: 1150, runwayHeading_rad: 0, labelHeight_m: 70, panelBg: '#2F3B35', panelInk: '#F3EEE1' },
      { id: 'research', key: '2', name: 'Research', blurb: 'Synchronization, drone swarms, learning dynamics, and publications.', x_m: 1050, y_m: 640, runwayHeading_rad: 0.25, labelHeight_m: 70, panelBg: '#E5DCC6', panelInk: '#2A2A26' },
      { id: 'hangar', key: '3', name: 'Engineering & Projects', blurb: 'My work on aircraft flight control, and the projects I have built.', x_m: 2400, y_m: 1500, runwayHeading_rad: -0.2, labelHeight_m: 70, panelBg: '#34495A', panelInk: '#F3EEE1' },
      { id: 'nature', key: '4', name: 'Wildlife Photography', blurb: 'My photographs of animals and birds.', x_m: 1000, y_m: 1560, runwayHeading_rad: -0.4, labelHeight_m: 60, panelBg: '#3E4F3A', panelInk: '#F3EEE1' },
      { id: 'summit', key: '5', name: 'Hobbies', blurb: 'Football, badminton, chess, trekking, cooking and more.', x_m: 2250, y_m: 820, runwayHeading_rad: -0.5, labelHeight_m: 60, panelBg: '#5F6040', panelInk: '#F3EEE1' },
      { id: 'signal', key: '6', name: 'Contact', blurb: 'Email, links, and my CV.', x_m: 1550, y_m: 1800, runwayHeading_rad: 0.35, labelHeight_m: 130, panelBg: '#2A2F33', panelInk: '#F3EEE1' },
      { id: 'notes', key: '7', name: 'Notes', blurb: 'Write-ups on how things work, starting with this map.', x_m: 290, y_m: 1990, runwayHeading_rad: 0, scale: 1.0, labelHeight_m: 50, panelBg: '#D9E3E6', panelInk: '#22343C' }
    ];
    this.shortLabels = { home: 'ABOUT', research: 'RESEARCH', hangar: 'PROJECTS', nature: 'PHOTOGRAPHY', summit: 'HOBBIES', signal: 'CONTACT', notes: 'NOTES' };
    this.fieldNotes = [
      { id: 'kuramoto', title: 'Why fireflies flash together', text: 'In parts of Southeast Asia, whole trees of fireflies flash in unison with no leader. Each one adjusts its rhythm toward its neighbours. The Kuramoto model, central to my research, describes exactly this.', x_m: 1380, y_m: 860, hidden: false },
      { id: 'lorenz', title: 'The Lorenz attractor', text: 'In 1963 Edward Lorenz reduced air convection to three equations and found that tiny differences grow without bound. This is chaos. The butterfly shape etched below is his attractor.', x_m: 1300, y_m: 330, hidden: false },
      { id: 'phugoid', title: 'The phugoid', text: 'Disturb a trimmed aircraft and it slowly swaps height for speed and back, like a pendulum. Pilots call this the phugoid. The track below follows one as it dies away.', x_m: 2000, y_m: 1330, hidden: false },
      { id: 'murmuration', title: 'How starlings flock', text: 'In a starling flock, each bird watches only about seven neighbours. There is no leader, yet thousands turn as one.', x_m: 560, y_m: 1000, hidden: false },
      { id: 'lostFrame', title: 'Hidden photo', text: '[Your favourite photograph, and the story behind it.]', x_m: 100, y_m: 1680, hidden: true }
    ];
    this.photoSlots = [
      { species: '[Species]', place: '[Place · year]', span: 6, ratio: '16 / 9', radius: '8px 8px 50% 50% / 8px 8px 12% 12%' },
      { species: '[Species]', place: '[Place · year]', span: 3, ratio: '4 / 5', radius: '60px 6px 60px 6px' },
      { species: '[Species]', place: '[Place · year]', span: 3, ratio: '4 / 5', radius: '6px 60px 6px 60px' },
      { species: '[Species]', place: '[Place · year]', span: 2, ratio: '1 / 1', radius: '6px' },
      { species: '[Species]', place: '[Place · year]', span: 2, ratio: '1 / 1', radius: '50%' },
      { species: '[Species]', place: '[Place · year]', span: 2, ratio: '1 / 1', radius: '6px 6px 40px 6px' }
    ];
    this.terrainBumps = [
      [2650, 480, 1.0, 380], [2300, 300, 0.65, 280], [2950, 850, 0.55, 260], [1000, 400, 0.45, 330],
      [1950, 600, 0.3, 250], [300, 500, 0.35, 280], [1450, 1950, 0.4, 240], [2950, 2000, 0.3, 300],
      [900, 2050, 0.25, 250], [480, 1250, -0.75, 220], [2000, 1800, -0.4, 170]
    ];
    this.airports.forEach((a) => { a.fieldHeight = this.smoothHeight(a.x_m, a.y_m); a.runways = this.runwayDesignators(a.runwayHeading_rad); });

    const home = this.airports[0];
    this.plane = { x_m: home.x_m - 95 * this.airportScale, y_m: home.y_m, heading_rad: 0, speed_mps: 0, turnRate_radps: 0, bank_rad: 0, pitch_rad: 0, altitudeFraction: 0, mode: 'parked', airportId: 'home', trail: [], trailTimer_s: 0 };
    this.input = { left: false, right: false, joyActive: false, joyX: 0, joyY: 0, joyPointer: null, dragPointer: null };
    // One fixed flight speed; ↑ only takes off and ↓ only lands.
    this.cruiseSpeed_mps = 250;
    this.maxTurnRate_radps = 1.6;
    // Click-to-fly target and the circle the plane orbits around it.
    this.targetX_m = null;
    this.targetY_m = null;
    this.loiterActive = false;
    this.loiterDirection = 1;
    this.loiterRadius_m = 220;
    this.noRunwayToastTime_s = -10;
    // Screen layout of airport labels and edge tags, smoothed between frames (filled by stepLabels).
    this.labelLayout = {};
    this.autopilotId = null;
    this.autopilotPhase = 'approach';
    this.suppressLandingId = 'home';
    this.camera = { x_m: home.x_m, y_m: home.y_m };
    this.time_s = 0;
    this.labelRects = {};
    this.edgeRects = {};
    this.viewWidth_px = 1440;
    this.viewHeight_px = 900;
    this.state = {
      selectedId: null, panelId: null, panelShown: false, promptId: null, mode: 'parked',
      toast: null, noteId: null, discovered: [], visited: ['home'],
      guideOpen: true, menuOpen: false, narrow: false, dualWidth: false, researchTab: 'pubs', simpleBig: true, photoIndex: -1
    };

    this.cv = {};
    this.stageRef = (el) => { this.stageEl = el; };
    this.canvasRef = (el) => { this.cv.main = el; };
    this.miniRef = (el) => { this.cv.mini = el; };
    this.panelRef = (el) => { this.uiEls.panel = el; if (el) el.focus({ preventScroll: true }); };
    // UI boxes measured each frame so edge tags can sit on the screen border without hiding under them.
    this.uiEls = {};
    this.topBarRef = (el) => { this.uiEls.topBar = el; };
    this.miniBoxRef = (el) => { this.uiEls.mini = el; };
    this.cardRef = (el) => { this.uiEls.card = el; };
    this.promptRef = (el) => { this.uiEls.prompt = el; };
    this.hintRef = (el) => { this.uiEls.hint = el; };
    this.noteRef = (el) => { this.uiEls.note = el; };
    this.guideRef = (el) => { this.uiEls.guide = el; };
    this.topBarBottom_px = 92;
    this.uiObstacles = [];
    this.figs = this.buildFigures();

    this.onKeyDown = (e) => this.handleKey(e, true);
    this.onKeyUp = (e) => this.handleKey(e, false);
    this.onBlur = () => { this.input.left = this.input.right = false; };
    this.onPointerDown = (e) => this.handlePointerDown(e);
    this.onPointerMove = (e) => this.handlePointerMove(e);
    this.onPointerUp = (e) => this.handlePointerUp(e);
    this.toggleMenu = () => this.setState((st) => ({ menuOpen: !st.menuOpen }));
    this.showPubs = () => this.setState({ researchTab: 'pubs' });
    this.showTopics = () => this.setState({ researchTab: 'topics' });
    this.clearSelection = () => { this.setState({ selectedId: null }); this.focusStage(); };
    this.enterSelected = () => { const id = this.state.selectedId; if (id) this.openPanel(id); };
    this.flySelected = () => { const id = this.state.selectedId; if (id) this.flyTo(id); };
    this.landNow = () => this.tryLand();
    this.closePanel = () => this.backToPlane();
    this.closeNote = () => { this.setState({ noteId: null }); this.focusStage(); };
    this.closeGuide = () => { this.setState({ guideOpen: false }); this.focusStage(); };
    // Aircraft picker: 'prop' (light aircraft) or 'jet' (swept-wing jet). Only the drawing changes, not the flight.
    this.aircraft = 'prop';
    this.pickProp = () => this.setAircraft('prop');
    this.pickJet = () => this.setAircraft('jet');
    this.prevPhoto = () => this.setState((st) => ({ photoIndex: (st.photoIndex - 1 + this.photoSlots.length) % this.photoSlots.length }));
    this.nextPhoto = () => this.setState((st) => ({ photoIndex: (st.photoIndex + 1) % this.photoSlots.length }));
    this.closePhoto = () => this.setState({ photoIndex: -1 });
  }

  componentDidMount() {
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.buildWorld();
    this.last = performance.now();
    const tick = (now) => {
      const dt_s = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      // State updates first, drawing after.
      this.measureView();
      this.stepWorld(dt_s);
      this.stepCamera(dt_s);
      this.stepLabels(dt_s);
      this.drawWorld();
      // The minimap changes slowly: redraw it 10 times a second.
      this.minimapTimer_s += dt_s;
      if (this.minimapTimer_s >= 0.1) { this.minimapTimer_s = 0; this.drawMinimap(); }
      this.syncUi();
      this.adaptRenderScale(now - this.frameStart_ms);
      this.frameStart_ms = now;
      this.raf = requestAnimationFrame(tick);
    };
    this.frameStart_ms = performance.now();
    this.raf = requestAnimationFrame(tick);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.checkMapStillPainted(); });
    this.focusStage();
  }

  // Phones only. Keeps a running average of the time between frames.
  // Above 20 ms (under 50 fps) for about a second: draw at the next lower resolution.
  // Below 14 ms for about 3 s: step back up (never above 1.75×).
  adaptRenderScale(frame_ms) {
    if (!this.isPhone || !(frame_ms > 0) || frame_ms > 200) return;
    this.frameTimeAvg_ms += (frame_ms - this.frameTimeAvg_ms) * 0.05;
    this.frameCount++;
    const steps = this.renderScaleSteps;
    if (this.frameCount > 60 && this.frameTimeAvg_ms > 20 && this.renderScaleIndex < steps.length - 1) {
      this.renderScaleIndex++; this.frameCount = 0; this.frameTimeAvg_ms = 16.7;
    } else if (this.frameCount > 180 && this.frameTimeAvg_ms < 14 && this.renderScaleIndex > 0) {
      this.renderScaleIndex--; this.frameCount = 0; this.frameTimeAvg_ms = 16.7;
    }
  }

  componentWillUnmount() {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.toastTimer); clearTimeout(this.noteTimer); clearTimeout(this.panelTimer);
  }

  focusStage() { if (this.stageEl) this.stageEl.focus({ preventScroll: true }); }

  // ---------- small maths helpers ----------
  makeRandom(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  hash(i) { const v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); }
  wrapAngle(a_rad) { while (a_rad > Math.PI) a_rad -= 2 * Math.PI; while (a_rad < -Math.PI) a_rad += 2 * Math.PI; return a_rad; }
  clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  // Size factor of one airfield. Notes is smaller than the others (scale 1.0 against 1.5).
  sizeOf(a) { return a.scale || this.airportScale; }

  smooth(u) { u = this.clamp(u, 0, 1); return u * u * (3 - 2 * u); }

  // Runway numbers: compass bearing of each direction, in tens of degrees.
  runwayDesignators(heading_rad) {
    const bearing_deg = ((90 + heading_rad * 180 / Math.PI) % 360 + 360) % 360;
    const num = (b) => { let n = Math.round(b / 10) % 36; if (n === 0) n = 36; return String(n).padStart(2, '0'); };
    return [num(bearing_deg), num((bearing_deg + 180) % 360)];
  }

  // ---------- terrain ----------
  latticeValue(i, j) { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); }
  valueNoise(x, y) {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = this.latticeValue(i, j), b = this.latticeValue(i + 1, j), c = this.latticeValue(i, j + 1), d = this.latticeValue(i + 1, j + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  fbm(x, y, octaves) {
    let sum = 0, amp = 0.5, freq = 1, norm = 0;
    for (let o = 0; o < octaves; o++) { sum += amp * this.valueNoise(x * freq + o * 17.3, y * freq + o * 9.1); norm += amp; amp *= 0.5; freq *= 2.03; }
    return sum / norm;
  }
  ridged(x, y, octaves) {
    let sum = 0, amp = 0.5, freq = 1, norm = 0;
    for (let o = 0; o < octaves; o++) { let n = 1 - Math.abs(2 * this.valueNoise(x * freq + o * 5.7, y * freq + o * 3.3) - 1); n *= n; sum += amp * n; norm += amp; amp *= 0.5; freq *= 2.1; }
    return sum / norm;
  }

  smoothHeight(x_m, y_m) {
    let h = 0.25 + 0.06 * Math.sin(x_m / 310) * Math.cos(y_m / 270) + 0.04 * Math.sin((x_m + y_m) / 180);
    const bumps = this.terrainBumps;
    for (let i = 0; i < bumps.length; i++) {
      const b = bumps[i], dx = x_m - b[0], dy = y_m - b[1];
      h += b[2] * Math.exp(-(dx * dx + dy * dy) / (2 * b[3] * b[3]));
    }
    return h;
  }

  // Smooth large-scale relief, plus fractal detail; ridged detail only on the high ground. Airfields are levelled.
  terrainHeight(x_m, y_m) {
    let h = this.smoothHeight(x_m, y_m);
    const mountain = this.clamp((h - 0.45) / 0.6, 0, 1);
    h += 0.07 * (this.fbm(x_m / 380, y_m / 380, 5) - 0.5) + mountain * 0.34 * (this.ridged(x_m / 300, y_m / 300, 4) - 0.35);
    for (let i = 0; i < this.airports.length; i++) {
      const a = this.airports[i], d = Math.hypot(x_m - a.x_m, y_m - a.y_m);
      // Flattened ground under each airfield. Kept at its original radius so nearby lakes are unchanged.
      if (d < 320) { const w = this.smooth((320 - d) / 170); h = h * (1 - w) + a.fieldHeight * w; }
    }
    return h;
  }

  // Research keywords lettered flat on the open ground of the whole map, like region names on a survey map.
  // Open ground: dry land outside forests, away from airfields, villages, discoveries, the title block and scale bar.
  // Layout (largest words first): for each word, find up to 30 spots where it fits, then keep the one
  // farthest from every word already placed. This spreads the words evenly instead of clumping them.
  // If not every word fits, all sizes shrink by 8 % and the layout is redone.
  // About a third of the smaller words run vertically. Fixed random seed, so the layout never changes.
  drawResearchKeywords(ctx) {
    const kw = siteContent.researchKeywords;
    if (!kw) return;
    const W = this.worldWidth_m, H = this.worldHeight_m, margin_m = 70;
    const tiers = [
      { words: kw.large || [], size_m: 70, weight: 400, colors: ['rgba(104,40,28,0.86)', 'rgba(72,68,62,0.82)'], verticalChance: 0.15 },
      { words: kw.medium || [], size_m: 42, weight: 400, colors: ['rgba(104,40,28,0.84)', 'rgba(72,68,62,0.82)', 'rgba(128,82,70,0.82)'], verticalChance: 0.3 },
      { words: kw.small || [], size_m: 28, weight: 500, colors: ['rgba(72,68,62,0.82)', 'rgba(128,82,70,0.82)', 'rgba(90,96,102,0.8)', 'rgba(104,40,28,0.8)'], verticalChance: 0.35 }
    ];
    const total = tiers.reduce((n, t) => n + t.words.length, 0);

    // Places to keep clear: discs (x, y, radius) and the phugoid track.
    const discs = this.airports.map((a) => [a.x_m, a.y_m, (a.id === 'nature' ? 270 : 215) * this.sizeOf(a)])
      .concat((this.villages || []).map((v) => [v[0], v[1], 70]))
      .concat(this.fieldNotes.map((n) => [n.x_m, n.y_m, n.id === 'kuramoto' ? 110 : 40]))
      .concat([[1300, 330, 210], [2260, 2110, 330]])
      .concat(this.spotHeights.map((pk) => [pk[0] + 40, pk[1], 75]));
    const track = [[1778, 1306], [2238, 1486]], trackClear_m = 80;
    const distToSegment = (px, py, ax, ay, bx, by) => {
      const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
      const t = len2 ? this.clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1) : 0;
      return Math.hypot(px - ax - t * dx, py - ay - t * dy);
    };

    // Blocked-ground grid on the terrain grid (8 m cells), with a summed-area table for constant-time box checks.
    const G = this.heightGrid, forest = this.forestGrid, nx = G.cols, ny = G.rows, cell_m = G.step_m;
    const sat = new Float32Array((nx + 1) * (ny + 1));
    for (let j = 0; j < ny; j++) {
      let rowSum = 0;
      for (let i = 0; i < nx; i++) {
        const px = i * cell_m, py = j * cell_m, h = G.grid[j * nx + i];
        let blocked = h < 0.13 || (forest[j * nx + i] > 0.55 && h < 0.68);
        if (!blocked) blocked = discs.some((d) => Math.hypot(px - d[0], py - d[1]) < d[2]);
        if (!blocked) blocked = distToSegment(px, py, track[0][0], track[0][1], track[1][0], track[1][1]) < trackClear_m;
        rowSum += blocked ? 1 : 0;
        sat[(j + 1) * (nx + 1) + i + 1] = sat[j * (nx + 1) + i + 1] + rowSum;
      }
    }
    const blockedIn = (b) => {
      const i0 = this.clamp(Math.floor(b.x / cell_m), 0, nx), i1 = this.clamp(Math.ceil((b.x + b.w) / cell_m) + 1, 0, nx);
      const j0 = this.clamp(Math.floor(b.y / cell_m), 0, ny), j1 = this.clamp(Math.ceil((b.y + b.h) / cell_m) + 1, 0, ny);
      return sat[j1 * (nx + 1) + i1] - sat[j0 * (nx + 1) + i1] - sat[j1 * (nx + 1) + i0] + sat[j0 * (nx + 1) + i0];
    };

    const layout = (scale) => {
      const rand = this.makeRandom(11), placed = [], gap_m = 14 * scale;
      const fits = (b) => b.x >= margin_m && b.y >= margin_m && b.x + b.w <= W - margin_m && b.y + b.h <= H - margin_m &&
        !placed.some((p) => b.x < p.x + p.w + gap_m && p.x < b.x + b.w + gap_m && b.y < p.y + p.h + gap_m && p.y < b.y + b.h + gap_m) &&
        blockedIn(b) === 0;
      tiers.forEach((tier) => {
        tier.words.forEach((word, k) => {
          const size_m = tier.size_m * scale;
          ctx.font = `${tier.weight} ${size_m}px Fraunces, Georgia, serif`;
          const width_m = ctx.measureText(word).width, height_m = size_m * 0.82;
          const vertical = rand() < tier.verticalChance;
          const w = vertical ? height_m : width_m, h = vertical ? width_m : height_m;
          let best = null, bestDist_m = -1, found = 0;
          for (let attempt = 0; attempt < 4000 && found < 30; attempt++) {
            const box = { x: margin_m + rand() * (W - 2 * margin_m - w), y: margin_m + rand() * (H - 2 * margin_m - h), w: w, h: h };
            if (!fits(box)) continue;
            found++;
            // Distance from this box's centre to the nearest placed box (edge to centre), so big words keep big gaps.
            const cx = box.x + w / 2, cy = box.y + h / 2;
            let d_m = 1e9;
            for (let q = 0; q < placed.length; q++) {
              const p = placed[q], ex = Math.max(p.x - cx, 0, cx - p.x - p.w), ey = Math.max(p.y - cy, 0, cy - p.y - p.h);
              d_m = Math.min(d_m, Math.hypot(ex, ey));
            }
            if (d_m > bestDist_m) { bestDist_m = d_m; best = box; }
          }
          if (best) placed.push({ x: best.x, y: best.y, w: w, h: h, word: word, vertical: vertical, font: ctx.font, color: tier.colors[k % tier.colors.length] });
        });
      });
      return placed;
    };
    let scale = 1, placed = layout(scale);
    while (placed.length < total && scale > 0.5) { scale *= 0.92; placed = layout(scale); }

    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    placed.forEach((p) => {
      ctx.save(); ctx.translate(p.x + p.w / 2, p.y + p.h / 2); if (p.vertical) ctx.rotate(-Math.PI / 2);
      ctx.font = p.font; ctx.fillStyle = p.color; ctx.fillText(p.word, 0, 1);
      ctx.restore();
    });
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    this.keywordBoxes = placed.map((p) => ({ x: p.x, y: p.y, w: p.w, h: p.h }));
    this.keywordsPlaced = placed.length; this.keywordScale = scale;
  }

  forestDensity(x_m, y_m) { return this.fbm(x_m / 330 + 40, y_m / 330 + 40, 4); }

  heightColor(h) {
    if (h < 0.12) {
      const depth = this.clamp((0.12 - h) / 0.55, 0, 1);
      return [170 - 42 * depth, 190 - 36 * depth, 196 - 30 * depth];
    }
    const stops = [[0.12, [196, 204, 176]], [0.28, [184, 194, 160]], [0.45, [200, 199, 166]], [0.65, [219, 211, 186]], [0.9, [233, 226, 208]], [1.25, [244, 240, 230]]];
    for (let i = 0; i < stops.length - 1; i++) {
      if (h <= stops[i + 1][0]) {
        const u = (h - stops[i][0]) / (stops[i + 1][0] - stops[i][0]), a = stops[i][1], b = stops[i + 1][1];
        return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
      }
    }
    return stops[stops.length - 1][1];
  }

  sampleSpline(points, samplesPerSegment) {
    const out = [], n = points.length;
    for (let i = 0; i < n - 1; i++) {
      const p0 = points[Math.max(i - 1, 0)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(i + 2, n - 1)];
      for (let s = 0; s < samplesPerSegment; s++) {
        const t = s / samplesPerSegment, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    out.push(points[n - 1]);
    return out;
  }

  // ---------- camera: tilted pinhole view of the ground plane ----------
  setupView(w, h) {
    const narrow = w < 720;
    const zoom = narrow ? 0.55 : 0.82;
    const c = Math.cos(this.cameraTilt_rad), s = Math.sin(this.cameraTilt_rad);
    this.view = {
      w: w, h: h, cos: c, sin: s, focal_px: zoom * this.cameraDistance_m,
      groundBack_m: this.cameraDistance_m * c, height_m: this.cameraDistance_m * s,
      camX_m: this.camera.x_m, camY_m: this.camera.y_m, zoom: zoom
    };
  }

  project(x_m, y_m, z_m) {
    const v = this.view;
    const rx = x_m - v.camX_m, rf = v.camY_m + v.groundBack_m - y_m, rz = z_m - v.height_m;
    const depth_m = rf * v.cos - rz * v.sin;
    if (depth_m < 20) return null;
    const up_m = rf * v.sin + rz * v.cos;
    const k = v.focal_px / depth_m;
    return { x: v.w / 2 + rx * k, y: v.h / 2 - up_m * k, k: k, depth: depth_m };
  }

  groundForwardAtRow(sy) {
    const v = this.view, s = (v.h / 2 - sy) / v.focal_px, den = v.sin - s * v.cos;
    if (den < 0.02) return null;
    return v.height_m * (v.cos + s * v.sin) / den;
  }

  screenToWorld(sx, sy) {
    const v = this.view;
    if (!v) return [this.camera.x_m, this.camera.y_m];
    const rf = this.groundForwardAtRow(sy);
    if (rf === null) return [this.camera.x_m, this.camera.y_m - 1500];
    const depth_m = rf * v.cos + v.height_m * v.sin;
    return [v.camX_m + (sx - v.w / 2) * depth_m / v.focal_px, v.camY_m + v.groundBack_m - rf];
  }

  // ---------- world building (runs once) ----------
  buildWorld() {
    const W = this.worldWidth_m, H = this.worldHeight_m, s = this.mapScale;
    const layer = document.createElement('canvas');
    layer.width = Math.round(W * s); layer.height = Math.round(H * s);
    const ctx = layer.getContext('2d');
    ctx.setTransform(s, 0, 0, s, 0, 0);

    const step_m = 8, cols = Math.floor(W / step_m) + 1, rows = Math.floor(H / step_m) + 1;
    const grid = new Float32Array(cols * rows), forest = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      grid[j * cols + i] = this.terrainHeight(i * step_m, j * step_m);
      forest[j * cols + i] = this.forestDensity(i * step_m, j * step_m);
    }
    this.heightGrid = { grid: grid, cols: cols, rows: rows, step_m: step_m };
    this.forestGrid = forest;

    // Relief shading: light from the north-west at 45 degrees; lit slopes warm, shaded slopes cool.
    const L = [-0.5, -0.5, 0.707], flatLight = L[2], exaggeration = this.elevationScale_m * 1.3;
    const tint = document.createElement('canvas');
    tint.width = cols; tint.height = rows;
    const tctx = tint.getContext('2d'), img = tctx.createImageData(cols, rows);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const h = grid[j * cols + i];
        const gx = (grid[j * cols + Math.min(i + 1, cols - 1)] - grid[j * cols + Math.max(i - 1, 0)]) / (2 * step_m) * exaggeration;
        const gy = (grid[Math.min(j + 1, rows - 1) * cols + i] - grid[Math.max(j - 1, 0) * cols + i]) / (2 * step_m) * exaggeration;
        const nlen = Math.hypot(gx, gy, 1);
        let light = ((-gx) * L[0] + (-gy) * L[1] + L[2]) / nlen / flatLight;
        let c = this.heightColor(h);
        if (h >= 0.12) {
          const st = this.mapStyle, tintK = 0.55 * st.forestTint;
          const fw = this.clamp((forest[j * cols + i] - 0.53) / 0.07, 0, 1) * (h < 0.58 ? 1 : this.clamp((0.7 - h) / 0.12, 0, 1));
          if (fw > 0) c = [c[0] + (112 - c[0]) * tintK * fw, c[1] + (132 - c[1]) * tintK * fw, c[2] + (100 - c[2]) * tintK * fw];
          if (st.wash > 0) c = [c[0] + (236 - c[0]) * st.wash, c[1] + (231 - c[1]) * st.wash, c[2] + (217 - c[2]) * st.wash];
          light = 1 + (this.clamp(light, 0.5, 1.25) - 1) * st.relief;
          if (light < 1) { const k = (1 - light) * 0.9; c = [c[0] * (1 - k) + 96 * k * 0.9, c[1] * (1 - k) + 110 * k * 0.9, c[2] * (1 - k) + 124 * k * 0.9]; }
          else { const k = (light - 1) * 0.8; c = [c[0] + (250 - c[0]) * k, c[1] + (244 - c[1]) * k, c[2] + (228 - c[2]) * k]; }
        }
        const kk = 4 * (j * cols + i);
        img.data[kk] = this.clamp(c[0], 0, 255); img.data[kk + 1] = this.clamp(c[1], 0, 255); img.data[kk + 2] = this.clamp(c[2], 0, 255); img.data[kk + 3] = 255;
      }
    }
    tctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(tint, 0, 0, W, H);

    // Fine paper grain.
    const grain = document.createElement('canvas'); grain.width = 96; grain.height = 96;
    const gctx = grain.getContext('2d'), gimg = gctx.createImageData(96, 96), grand = this.makeRandom(3);
    for (let k = 0; k < 96 * 96; k++) { const v = grand() < 0.5 ? 0 : 255; gimg.data[4 * k] = v; gimg.data[4 * k + 1] = v; gimg.data[4 * k + 2] = v; gimg.data[4 * k + 3] = Math.floor(grand() * 14); }
    gctx.putImageData(gimg, 0, 0);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = ctx.createPattern(grain, 'repeat'); ctx.fillRect(0, 0, layer.width, layer.height); ctx.restore();

    // Graticule.
    ctx.strokeStyle = this.slate + (0.10 * this.mapStyle.overlay).toFixed(3) + ')'; ctx.lineWidth = 1;
    for (let x = 400; x < W; x += 400) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 400; y < H; y += 400) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    // Contours: every 80 m, index contour every 400 m, bathymetry in slate.
    const levels = [], interval = 0.05;
    for (let k = 1; 0.12 + k * interval < 1.9; k++) {
      const isIndex = k % 5 === 0;
      levels.push({ value: 0.12 + k * interval, style: this.sepia + ((isIndex ? 0.55 : 0.24) * this.mapStyle.contour).toFixed(3) + ')', width: isIndex ? 1.5 : 0.8 });
    }
    levels.push({ value: 0.12, style: this.slate + '0.75)', width: 1.6 });
    [0.09, 0.05, -0.02, -0.12, -0.25].forEach((v, k) => levels.push({ value: v, style: this.slate + (0.32 - k * 0.04).toFixed(2) + ')', width: 0.8 }));
    this.drawContours(ctx, grid, cols, rows, step_m, levels);

    this.drawRivers(ctx);
    this.drawForestStipple(ctx);
    this.drawRoadsAndVillages(ctx);
    this.spotHeights = this.computeSpotHeights();
    this.drawResearchKeywords(ctx);
    this.drawPhugoidTrack(ctx);
    this.drawLorenzField(ctx, 1300, 330);
    this.drawAviationOverlay(ctx);
    for (let i = 0; i < this.airports.length; i++) this.drawAirportGround(ctx, this.airports[i]);
    this.drawContourLabels(ctx, grid, cols, rows, step_m);
    this.drawSpotHeights(ctx);
    this.fieldNotes.forEach((n) => { if (!n.hidden) this.drawFactSymbol(ctx, n.x_m, n.y_m); });
    this.drawNeatline(ctx);

    this.mapLayer = layer;
    this.measureCtx = document.createElement('canvas').getContext('2d');
    const thumb = document.createElement('canvas');
    thumb.width = 320; thumb.height = Math.round(320 * H / W);
    thumb.getContext('2d').drawImage(layer, 0, 0, thumb.width, thumb.height);
    this.mapThumb = thumb;

    const rand = this.makeRandom(7);
    this.birds = [];
    for (let b = 0; b < 22; b++) {
      const a = rand() * 6.2832;
      this.birds.push({ x_m: 520 + (rand() - 0.5) * 300, y_m: 1150 + (rand() - 0.5) * 200, vx_mps: Math.cos(a) * 70, vy_mps: Math.sin(a) * 70 });
    }
    // A swarm of 7 quadcopters over the east lake: one leader on an elliptical orbit, six followers holding a V.
    // Lake centre (2050, 1830) m, found from where the terrain dips below water level.
    this.droneLake = { x_m: 2050, y_m: 1820, radiusX_m: 150, radiusY_m: 110 };
    this.droneOrbitAngle_rad = 0;
    this.drones = [];
    for (let i = 0; i < 7; i++) {
      const rank = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
      this.drones.push({
        x_m: this.droneLake.x_m + (rand() - 0.5) * 200, y_m: this.droneLake.y_m + (rand() - 0.5) * 160,
        vx_mps: 0, vy_mps: 0, heading_rad: 0,
        offsetBack_m: i ? rank * 26 : 0, offsetSide_m: i ? side * rank * 20 : 0
      });
    }
    const n = this.airportById('nature'), trees = [];
    for (let k = 0; k < 18; k++) {
      const a = rand() * 6.2832, r = (150 + rand() * 90) * this.airportScale;
      trees.push({ x_m: n.x_m + Math.cos(a) * r, y_m: n.y_m + Math.sin(a) * r * 0.8, height_m: 26 + rand() * 22, radius_m: 8 + rand() * 5 });
    }
    this.natureTrees = trees;
    this.freezeMapImages();
  }

  // Mobile browsers can silently wipe large off-screen canvases (GPU memory eviction, e.g. after switching apps),
  // and this map is painted only once. So the finished map and minimap are converted into ordinary images,
  // which the browser can always reload. Until the images are ready the canvases are used directly.
  freezeMapImages() {
    const toImage = (canvas, onReady) => {
      if (!canvas.toBlob) return;
      canvas.toBlob((blob) => {
        if (!blob) return;
        const img = new Image();
        img.onload = () => onReady(img);
        img.src = URL.createObjectURL(blob);
      }, 'image/jpeg', 0.95);
    };
    toImage(this.mapLayer, (img) => {
      this.mapLayer = img;
      // Phones: keep the map as an ImageBitmap, which Chrome holds ready on the graphics chip. The image stays as fallback.
      if (this.isPhone && typeof createImageBitmap === 'function') {
        createImageBitmap(img).then((bmp) => { if (this.mapLayer === img) this.mapLayer = bmp; }).catch(() => {});
      }
    });
    toImage(this.mapThumb, (img) => { this.mapThumb = img; });
  }

  // Safety net: if the map is still a canvas when the page comes back into view and it has been wiped, paint it again.
  checkMapStillPainted() {
    if (!(this.mapLayer instanceof HTMLCanvasElement)) return;
    let wiped = false;
    try { wiped = this.mapLayer.getContext('2d').getImageData(this.mapLayer.width >> 1, this.mapLayer.height >> 1, 1, 1).data[3] === 0; } catch (e) { wiped = true; }
    if (wiped) this.buildWorld();
  }

  drawContours(ctx, grid, cols, rows, step_m, levels) {
    const table = { 1: [[3, 2]], 2: [[2, 1]], 3: [[3, 1]], 4: [[0, 1]], 5: [[0, 1], [3, 2]], 6: [[0, 2]], 7: [[3, 0]], 8: [[3, 0]], 9: [[0, 2]], 10: [[3, 0], [2, 1]], 11: [[0, 1]], 12: [[3, 1]], 13: [[2, 1]], 14: [[3, 2]] };
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (let li = 0; li < levels.length; li++) {
      const L = levels[li].value;
      ctx.strokeStyle = levels[li].style; ctx.lineWidth = levels[li].width;
      ctx.beginPath();
      for (let j = 0; j < rows - 1; j++) {
        for (let i = 0; i < cols - 1; i++) {
          const a = grid[j * cols + i], b = grid[j * cols + i + 1], c = grid[(j + 1) * cols + i + 1], d = grid[(j + 1) * cols + i];
          const idx = (a > L ? 8 : 0) | (b > L ? 4 : 0) | (c > L ? 2 : 0) | (d > L ? 1 : 0);
          if (idx === 0 || idx === 15) continue;
          const edgePoint = (e) => {
            if (e === 0) return [(i + (L - a) / (b - a)) * step_m, j * step_m];
            if (e === 1) return [(i + 1) * step_m, (j + (L - b) / (c - b)) * step_m];
            if (e === 2) return [(i + (L - d) / (c - d)) * step_m, (j + 1) * step_m];
            return [i * step_m, (j + (L - a) / (d - a)) * step_m];
          };
          const segs = table[idx];
          for (let k = 0; k < segs.length; k++) {
            const p = edgePoint(segs[k][0]), q = edgePoint(segs[k][1]);
            ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
          }
        }
      }
      ctx.stroke();
    }
  }

  // Elevation numbers written along index contours, upright, with a paper halo.
  drawContourLabels(ctx, grid, cols, rows, step_m) {
    const placed = [], interval = 0.05;
    ctx.font = '500 15px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let j = 6; j < rows - 6; j += 5) {
      for (let i = 6; i < cols - 6; i += 5) {
        const h = grid[j * cols + i];
        const k = Math.round((h - 0.12) / interval);
        if (k <= 0 || k % 5 !== 0 || Math.abs(h - (0.12 + k * interval)) > 0.006) continue;
        const x = i * step_m, y = j * step_m;
        if (placed.some((p) => Math.hypot(p[0] - x, p[1] - y) < 380)) continue;
        if (this.airports.some((a) => Math.hypot(a.x_m - x, a.y_m - y) < 340 * this.sizeOf(a))) continue;
        if (this.keywordBoxes.some((b) => x > b.x - 40 && x < b.x + b.w + 40 && y > b.y - 20 && y < b.y + b.h + 20)) continue;
        const gx = grid[j * cols + i + 1] - grid[j * cols + i - 1], gy = grid[(j + 1) * cols + i] - grid[(j - 1) * cols + i];
        if (Math.hypot(gx, gy) < 0.012) continue;
        let ang = Math.atan2(gy, gx) + Math.PI / 2;
        if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
        const text = String(Math.round(k * interval * this.elevationScale_m));
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
        ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(232,226,210,0.95)'; ctx.strokeText(text, 0, 0);
        ctx.fillStyle = this.sepia + '0.9)'; ctx.fillText(text, 0, 0);
        ctx.restore();
        placed.push([x, y]);
        if (placed.length > 40) break;
      }
    }
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }

  // Peaks for the spot-height markers: the highest point within 200 m of each seed, skipping any near an airfield.
  computeSpotHeights() {
    const peaks = [];
    [[2650, 480], [2300, 300], [2950, 850], [1000, 400], [300, 500]].forEach((c) => {
      let best = [c[0], c[1]], bestH = -1;
      for (let dy = -200; dy <= 200; dy += 16) for (let dx = -200; dx <= 200; dx += 16) {
        const h = this.terrainHeight(c[0] + dx, c[1] + dy);
        if (h > bestH) { bestH = h; best = [c[0] + dx, c[1] + dy]; }
      }
      if (this.airports.some((a) => Math.hypot(a.x_m - best[0], a.y_m - best[1]) < 260 * this.sizeOf(a))) return;
      peaks.push([best[0], best[1], bestH]);
    });
    return peaks;
  }

  drawSpotHeights(ctx) {
    (this.spotHeights || this.computeSpotHeights()).forEach((pk) => {
      const best = [pk[0], pk[1]], bestH = pk[2];
      ctx.fillStyle = this.ink;
      ctx.beginPath(); ctx.moveTo(best[0], best[1] - 9); ctx.lineTo(best[0] - 8, best[1] + 6); ctx.lineTo(best[0] + 8, best[1] + 6); ctx.closePath(); ctx.fill();
      ctx.font = 'italic 17px Newsreader, Georgia, serif';
      const text = String(Math.round((bestH - 0.12) * this.elevationScale_m));
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(240,235,222,0.9)'; ctx.strokeText(text, best[0] + 12, best[1] + 6);
      ctx.fillStyle = this.ink; ctx.fillText(text, best[0] + 12, best[1] + 6);
    });
  }

  drawRivers(ctx) {
    const rivers = [
      { pts: [[2720, 620], [2520, 860], [2290, 990], [2050, 1010], [1820, 930], [1580, 980], [1340, 1110], [1080, 1230], [760, 1260]], w0: 5, w1: 17 },
      { pts: [[1200, 820], [1020, 940], [840, 1030], [720, 1080]], w0: 3, w1: 9 },
      { pts: [[2900, 1120], [2700, 1080], [2520, 1000], [2400, 960]], w0: 2.5, w1: 7 },
      { pts: [[1560, 1650], [1720, 1700], [1820, 1760]], w0: 2.5, w1: 6 }
    ];
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    this.riverLines = rivers.map((r) => this.sampleSpline(r.pts, 16));
    rivers.forEach((r) => {
      const p = this.sampleSpline(r.pts, 16);
      for (let pass = 0; pass < 2; pass++) {
        for (let k = 1; k < p.length; k++) {
          const u = k / (p.length - 1), width_m = r.w0 + (r.w1 - r.w0) * u;
          ctx.strokeStyle = pass === 0 ? this.slate + '0.75)' : '#AEC0C6';
          ctx.lineWidth = pass === 0 ? width_m + 2.4 : width_m;
          ctx.beginPath(); ctx.moveTo(p[k - 1][0], p[k - 1][1]); ctx.lineTo(p[k][0], p[k][1]); ctx.stroke();
        }
      }
    });
    this.riverMain = this.sampleSpline(rivers[0].pts, 16);
  }

  drawForestStipple(ctx) {
    const rand = this.makeRandom(42), W = this.worldWidth_m, H = this.worldHeight_m;
    const avoid = this.airports.map((a) => [a.x_m, a.y_m, 300 * this.sizeOf(a)]).concat(this.fieldNotes.map((n) => [n.x_m, n.y_m, 140])).concat([[1300, 330, 200], [2260, 2120, 300]]);
    for (let k = 0; k < 60000; k++) {
      const x = 40 + rand() * (W - 80), y = 40 + rand() * (H - 80);
      const f = this.forestDensity(x, y);
      if (f < 0.56 + rand() * 0.05) continue;
      const h = this.terrainHeight(x, y);
      if (h < 0.13 || h > 0.66) continue;
      let blocked = false;
      for (let q = 0; q < avoid.length; q++) { if (Math.hypot(x - avoid[q][0], y - avoid[q][1]) < avoid[q][2]) { blocked = true; break; } }
      if (blocked) continue;
      const r_m = 3.5 + rand() * 3.5;
      if (this.mapStyle.treeDensity < 1 && rand() > this.mapStyle.treeDensity) continue;
      const ta = this.mapStyle.treeAlpha;
      ctx.fillStyle = 'rgba(46,60,42,' + (0.28 * ta).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(x + r_m * 0.5, y + r_m * 0.5, r_m, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(86,108,78,' + (0.62 * ta).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(x, y, r_m, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(168,182,146,' + (0.4 * ta).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(x - r_m * 0.3, y - r_m * 0.3, r_m * 0.4, 0, 6.2832); ctx.fill();
    }
  }

  drawRoadsAndVillages(ctx) {
    const roads = [
      [[1650, 1240], [1500, 1050], [1280, 860], [1100, 740]],
      [[1760, 1230], [1950, 1320], [2200, 1460], [2330, 1580]],
      [[1600, 1240], [1580, 1450], [1560, 1700]],
      [[1540, 1230], [1300, 1400], [1100, 1520]],
      [[1780, 1080], [1960, 960], [2150, 880], [2220, 860]],
      [[2330, 1580], [2700, 1700], [3150, 1760]],
      [[1100, 740], [700, 700], [200, 760]]
    ];
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    this.roadLines = roads.map((r) => this.sampleSpline(r, 14));
    roads.forEach((r) => {
      const p = this.sampleSpline(r, 14);
      ctx.beginPath(); p.forEach((q, k) => (k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
      ctx.strokeStyle = this.sepia + '0.75)'; ctx.lineWidth = 7.5; ctx.stroke();
      ctx.strokeStyle = '#F1EBDD'; ctx.lineWidth = 4.5; ctx.stroke();
    });
    const rand = this.makeRandom(11);
    this.villages = [[1400, 960, 14], [2080, 1400, 12], [1580, 1560, 10], [700, 720, 12], [2780, 1720, 12], [1990, 940, 8]];
    this.villages.forEach((v) => {
      for (let k = 0; k < v[2]; k++) {
        const x = v[0] + (rand() - 0.5) * 120, y = v[1] + (rand() - 0.5) * 80, w = 9 + rand() * 9, d = 7 + rand() * 6, a = (rand() - 0.5) * 0.8;
        ctx.save(); ctx.translate(x, y); ctx.rotate(a);
        ctx.fillStyle = 'rgba(70,62,52,0.25)'; ctx.fillRect(-w / 2 + 2, -d / 2 + 2, w, d);
        ctx.fillStyle = '#B9A88E'; ctx.fillRect(-w / 2, -d / 2, w, d);
        ctx.strokeStyle = 'rgba(42,42,38,0.6)'; ctx.lineWidth = 0.8; ctx.strokeRect(-w / 2, -d / 2, w, d);
        ctx.restore();
      }
    });
    if (this.riverMain) {
      [[1500, 1050], [1950, 1320]].forEach(() => {});
    }
  }

  drawPhugoidTrack(ctx) {
    const start = [1800, 1250], end = [2260, 1430];
    const len_m = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const ux = (end[0] - start[0]) / len_m, uy = (end[1] - start[1]) / len_m, nx = -uy, ny = ux;
    ctx.beginPath();
    for (let s = 0; s <= len_m; s += 5) {
      const off_m = 70 * Math.exp(-s / 220) * Math.sin(2 * Math.PI * s / 180);
      const x = start[0] + ux * s + nx * off_m + 60 * nx, y = start[1] + uy * s + ny * off_m + 60 * ny;
      if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.setLineDash([9, 6]); ctx.strokeStyle = this.sepia + '0.8)'; ctx.lineWidth = 2.2; ctx.stroke(); ctx.setLineDash([]);
  }

  drawLorenzField(ctx, cx_m, cy_m) {
    let x = 1, y = 1, z = 1;
    const sigma = 10, rho = 28, beta = 8 / 3, dt = 0.005;
    ctx.beginPath();
    for (let k = 0; k < 7000; k++) {
      const dx = sigma * (y - x), dy = x * (rho - z) - y, dz = x * y - beta * z;
      x += dx * dt; y += dy * dt; z += dz * dt;
      const px = cx_m + x * 7, py = cy_m + (25 - z) * 5;
      if (k === 200) ctx.moveTo(px, py); else if (k > 200) ctx.lineTo(px, py);
    }
    ctx.strokeStyle = this.sepia + '0.55)'; ctx.lineWidth = 1.1; ctx.stroke();
  }

  // Aviation-chart elements: a compass rose around the home airfield and a controlled-airspace ring.
  drawAviationOverlay(ctx) {
    const a = this.airportById('home'), r = 360 * this.airportScale, ov = this.mapStyle.overlay;
    ctx.strokeStyle = this.slate + (0.55 * ov).toFixed(3) + ')'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(a.x_m, a.y_m, r, 0, 6.2832); ctx.stroke();
    ctx.font = '500 14px "IBM Plex Mono", monospace'; ctx.fillStyle = this.slate + (0.85 * ov).toFixed(3) + ')'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let deg = 0; deg < 360; deg += 5) {
      const ang = (deg - 90) * Math.PI / 180, len = deg % 30 === 0 ? 22 : (deg % 10 === 0 ? 13 : 7);
      ctx.beginPath(); ctx.moveTo(a.x_m + Math.cos(ang) * r, a.y_m + Math.sin(ang) * r); ctx.lineTo(a.x_m + Math.cos(ang) * (r - len), a.y_m + Math.sin(ang) * (r - len)); ctx.stroke();
      if (deg % 30 === 0) {
        ctx.save(); ctx.translate(a.x_m + Math.cos(ang) * (r - 38), a.y_m + Math.sin(ang) * (r - 38)); ctx.rotate(ang + Math.PI / 2);
        ctx.fillText(deg === 0 ? 'N' : String(deg / 10).padStart(2, '0'), 0, 0); ctx.restore();
      }
    }
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.setLineDash([16, 6, 3, 6]); ctx.strokeStyle = 'rgba(168,80,31,' + (0.45 * ov).toFixed(3) + ')'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(a.x_m, a.y_m, 620 * this.airportScale, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]);
    const sig = this.airportById('signal');
    ctx.strokeStyle = this.slate + (0.4 * ov).toFixed(3) + ')'; ctx.lineWidth = 1; ctx.setLineDash([4, 6]);
    [160 * this.airportScale, 260 * this.airportScale].forEach((rr) => { ctx.beginPath(); ctx.arc(sig.x_m, sig.y_m, rr, 0, 6.2832); ctx.stroke(); });
    ctx.setLineDash([]);
  }

  drawFactSymbol(ctx, x, y) {
    ctx.fillStyle = 'rgba(246,242,232,0.95)'; ctx.strokeStyle = this.accent; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(x, y - 13); ctx.lineTo(x + 13, y); ctx.lineTo(x, y + 13); ctx.lineTo(x - 13, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = this.accent; ctx.font = 'italic 600 15px Newsreader, Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('i', x, y + 1); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }

  drawNeatline(ctx) {
    const W = this.worldWidth_m, H = this.worldHeight_m;
    ctx.fillStyle = 'rgba(42,42,38,0.72)'; ctx.textAlign = 'center';
    ctx.font = 'italic 300 44px Fraunces, Georgia, serif';
    ctx.fillText('A map of my work and interests', 2260, 2105);
    ctx.textAlign = 'left';
    ctx.strokeStyle = this.ink; ctx.lineWidth = 4; ctx.strokeRect(2, 2, W - 4, H - 4);
    ctx.lineWidth = 1; ctx.strokeRect(18, 18, W - 36, H - 36);
    for (let x = 18; x < W - 18; x += 100) { ctx.fillStyle = Math.floor((x - 18) / 100) % 2 ? '#F3EEE1' : this.ink; ctx.fillRect(x, 4, Math.min(100, W - 18 - x), 12); ctx.fillRect(x, H - 16, Math.min(100, W - 18 - x), 12); }
    for (let y = 18; y < H - 18; y += 100) { ctx.fillStyle = Math.floor((y - 18) / 100) % 2 ? '#F3EEE1' : this.ink; ctx.fillRect(4, y, 12, Math.min(100, H - 18 - y)); ctx.fillRect(W - 16, y, 12, Math.min(100, H - 18 - y)); }
    ctx.font = '13px "IBM Plex Mono", monospace'; ctx.fillStyle = this.slate + '0.9)';
  }

  // Flat parts of each airfield, painted into the ground texture.
  drawAirportGround(ctx, a) {
    const grass = a.id === 'nature', lake = a.id === 'notes';
    ctx.save(); ctx.translate(a.x_m, a.y_m); ctx.rotate(a.runwayHeading_rad); ctx.scale(this.sizeOf(a), this.sizeOf(a));
    if (lake) {
      // Notes: a pale lake-blue pad with a solid teal border, instead of the sand pad.
      ctx.fillStyle = 'rgba(202,215,220,0.95)';
      ctx.beginPath(); ctx.roundRect(-180, -62, 360, 182, 6); ctx.fill();
      ctx.strokeStyle = 'rgba(94,127,142,0.85)'; ctx.lineWidth = 1.2; ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(236,214,186,0.92)';
      ctx.beginPath(); ctx.roundRect(-180, -62, 360, 182, 26); ctx.fill();
      ctx.setLineDash([10, 6]); ctx.strokeStyle = 'rgba(168,80,31,0.55)'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
    }
    if (!grass) {
      const asphalt = lake ? '#3F5A66' : '#5E625D', taxi = lake ? '#5E7F8E' : '#777B74';
      ctx.fillStyle = taxi;
      ctx.fillRect(-132, 40, 264, 9);
      [-128, 0, 128].forEach((x) => ctx.fillRect(x - 4.5, 13, 9, 30));
      ctx.fillStyle = lake ? '#B5C6CD' : '#C7C1B1'; ctx.fillRect(-72, 56, 144, 40);
      ctx.strokeStyle = 'rgba(42,42,38,0.55)'; ctx.lineWidth = 0.8; ctx.strokeRect(-72, 56, 144, 40);
      ctx.fillRect(-4, 49, 8, 7);
      ctx.strokeStyle = lake ? 'rgba(243,238,225,0.8)' : 'rgba(201,162,74,0.9)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(-132, 44.5); ctx.lineTo(132, 44.5); ctx.stroke();
      for (let x = -60; x <= 60; x += 30) { ctx.beginPath(); ctx.moveTo(x, 58); ctx.lineTo(x, 74); ctx.stroke(); }
      ctx.fillStyle = asphalt; ctx.fillRect(-142, -13, 284, 26);
      ctx.strokeStyle = '#F3EEE1'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(-140, -11.5); ctx.lineTo(140, -11.5); ctx.moveTo(-140, 11.5); ctx.lineTo(140, 11.5); ctx.stroke();
      ctx.fillStyle = '#F3EEE1';
      for (let x = -92; x < 92; x += 18) ctx.fillRect(x, -0.7, 10, 1.4);
      for (let k = -4; k <= 4; k++) { if (k === 0) continue; ctx.fillRect(-139, k * 2.4 - 0.7, 12, 1.4); ctx.fillRect(127, k * 2.4 - 0.7, 12, 1.4); }
      [-78, 72].forEach((x) => { ctx.fillRect(x, -7, 8, 2.4); ctx.fillRect(x, 4.6, 8, 2.4); });
      [-56, 52].forEach((x) => { ctx.fillRect(x, -6, 4, 1.4); ctx.fillRect(x, 4.6, 4, 1.4); });
      ctx.font = '600 11px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      // The airport's number (1–7) painted at both ends of the runway.
      ctx.save(); ctx.translate(-115, 0); ctx.rotate(Math.PI / 2); ctx.fillText(a.key, 0, 0); ctx.restore();
      ctx.save(); ctx.translate(115, 0); ctx.rotate(-Math.PI / 2); ctx.fillText(a.key, 0, 0); ctx.restore();
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    } else {
      ctx.fillStyle = '#A9B48E'; ctx.fillRect(-135, -14, 270, 28);
      ctx.fillStyle = 'rgba(243,238,225,0.25)';
      for (let x = -135; x < 135; x += 30) ctx.fillRect(x, -14, 15, 28);
      ctx.fillStyle = '#F3EEE1';
      for (let x = -130; x <= 130; x += 26) { ctx.fillRect(x - 2, -15, 4, 2); ctx.fillRect(x - 2, 13, 4, 2); }
      ctx.fillStyle = '#C7C1B1'; ctx.fillRect(-40, 40, 80, 24);
    }
    ctx.restore();
  }

  // ---------- input ----------
  handleKey(e, isDown) {
    const k = e.key;
    // Space = "Back to the plane", from anywhere (also stops Space from clicking a focused button).
    if (k === ' ') {
      e.preventDefault();
      if (isDown && !e.repeat) this.backToPlane();
      return;
    }
    if (this.state.panelId) {
      if (isDown && k === 'Escape') this.hidePanel();
      return;
    }
    const onStage = e.target === this.stageEl;
    if (isDown && k === 'Escape') { this.setState({ selectedId: null, noteId: null, menuOpen: false }); return; }
    if (isDown && /^[1-9]$/.test(k) && Number(k) <= this.airports.length) { this.openPanel(this.airports[Number(k) - 1].id); return; }
    if (isDown && k === 'Enter' && onStage && this.state.selectedId) { this.openPanel(this.state.selectedId); e.preventDefault(); return; }
    const isUp = k === 'ArrowUp' || k === 'w' || k === 'W';
    const isDown_ = k === 'ArrowDown' || k === 's' || k === 'S';
    const isLeft = k === 'ArrowLeft' || k === 'a' || k === 'A';
    const isRight = k === 'ArrowRight' || k === 'd' || k === 'D';
    if (!(isUp || isDown_ || isLeft || isRight)) return;
    e.preventDefault();
    if (isLeft) this.input.left = isDown;
    if (isRight) this.input.right = isDown;
    if (!isDown || e.repeat) return;
    this.closeGuideIfOpen();
    const p = this.plane;
    if (isLeft || isRight) { this.autopilotId = null; this.clearTarget(); return; }
    if (isUp) {
      if (p.mode === 'parked' || p.mode === 'landed') this.startTakeoff();
      return;
    }
    if (p.mode === 'flying') {
      if (this.nearestLandable()) this.tryLand();
      else if (this.time_s - this.noRunwayToastTime_s > 2.5) { this.noRunwayToastTime_s = this.time_s; this.showToast('NO RUNWAY BELOW · FLY OVER AN AIRPORT, THEN PRESS ↓'); }
    }
  }

  // Close whatever is open (section panel, airport card, fact card) and hand control back to the aircraft.
  backToPlane() {
    if (this.state.panelId) this.hidePanel();
    if (this.state.selectedId || this.state.noteId || this.state.menuOpen) this.setState({ selectedId: null, noteId: null, menuOpen: false });
    this.focusStage();
  }

  setTarget(x_m, y_m) {
    const margin_m = this.loiterRadius_m + 160;
    this.targetX_m = this.clamp(x_m, margin_m, this.worldWidth_m - margin_m);
    this.targetY_m = this.clamp(y_m, margin_m, this.worldHeight_m - margin_m);
    this.loiterActive = false;
    this.autopilotId = null;
  }

  clearTarget() { this.targetX_m = null; this.targetY_m = null; this.loiterActive = false; }

  setAircraft(kind) {
    if (kind !== 'prop' && kind !== 'jet') return;
    const changed = kind !== this.aircraft;
    this.aircraft = kind;
    try { localStorage.setItem('aryanSiteAircraft', kind); } catch (e) { /* storage blocked: keep the choice for this visit only */ }
    document.querySelectorAll('.planePick button').forEach((b) => {
      const on = b.dataset.kind === kind;
      b.classList.toggle('isActive', on); b.setAttribute('aria-pressed', String(on));
    });
    if (changed && typeof visitorCounter !== 'undefined') visitorCounter.countEvent('aircraft-' + kind, 'Aircraft: ' + kind);
    this.focusStage();
  }

  closeGuideIfOpen() { if (this.state.guideOpen) this.setState({ guideOpen: false }); }

  joystickCenter() { return [86, this.viewHeight_px - 96]; }
  usesJoystick() { return this.state.narrow; }

  hitAirport(sx, sy) {
    for (const id in this.edgeRects) {
      const r = this.edgeRects[id];
      if (sx >= r.x && sx <= r.x + r.w && sy >= r.y && sy <= r.y + r.h) return id;
    }
    for (let i = 0; i < this.airports.length; i++) {
      const a = this.airports[i], r = this.labelRects[a.id];
      if (r && sx >= r.x && sx <= r.x + r.w && sy >= r.y && sy <= r.y + r.h) return a.id;
    }
    const w = this.screenToWorld(sx, sy);
    for (let i = 0; i < this.airports.length; i++) {
      const a = this.airports[i];
      if (Math.hypot(w[0] - a.x_m, w[1] - a.y_m) < 170 * this.sizeOf(a)) return a.id;
    }
    return null;
  }

  handlePointerDown(e) {
    const rect = e.currentTarget.getBoundingClientRect(), sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    this.focusStage();
    if (this.state.menuOpen) this.setState({ menuOpen: false });
    if (this.state.panelId) return;
    if (this.usesJoystick()) {
      const c = this.joystickCenter();
      if (Math.hypot(sx - c[0], sy - c[1]) < 80) {
        this.input.joyActive = true; this.input.joyPointer = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        this.updateJoystick(sx, sy);
        if (this.plane.mode === 'parked' || this.plane.mode === 'landed') this.startTakeoff();
        this.autopilotId = null; this.clearTarget();
        this.closeGuideIfOpen();
        return;
      }
    }
    const hit = this.hitAirport(sx, sy);
    if (hit) { this.clearTarget(); this.setState({ selectedId: hit, menuOpen: false }); return; }
    const w = this.screenToWorld(sx, sy);
    this.setTarget(w[0], w[1]);
    this.input.dragPointer = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (this.state.selectedId) this.setState({ selectedId: null });
    this.closeGuideIfOpen();
    if (this.plane.mode === 'parked' || this.plane.mode === 'landed') this.startTakeoff();
  }

  handlePointerMove(e) {
    const rect = e.currentTarget.getBoundingClientRect(), sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    if (this.input.joyActive && e.pointerId === this.input.joyPointer) { this.updateJoystick(sx, sy); return; }
    if (this.input.dragPointer === e.pointerId) { const w = this.screenToWorld(sx, sy); this.setTarget(w[0], w[1]); return; }
    if (e.pointerType === 'mouse') e.currentTarget.style.cursor = this.hitAirport(sx, sy) ? 'pointer' : 'crosshair';
  }

  handlePointerUp(e) {
    if (this.input.joyActive && e.pointerId === this.input.joyPointer) { this.input.joyActive = false; this.input.joyX = 0; this.input.joyY = 0; }
    if (this.input.dragPointer === e.pointerId) this.input.dragPointer = null;
  }

  updateJoystick(sx, sy) {
    const c = this.joystickCenter();
    let dx = (sx - c[0]) / 48, dy = (sy - c[1]) / 48;
    const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    this.input.joyX = dx; this.input.joyY = dy;
  }

  // ---------- sections ----------
  airportById(id) { for (let i = 0; i < this.airports.length; i++) if (this.airports[i].id === id) return this.airports[i]; return null; }

  markVisited(id) { this.setState((st) => (st.visited.indexOf(id) >= 0 ? null : { visited: st.visited.concat([id]) })); }

  openPanel(id) {
    clearTimeout(this.panelTimer);
    this.markVisited(id);
    const a = this.airportById(id);
    if (typeof visitorCounter !== 'undefined') visitorCounter.countEvent('section-' + id, 'Opened: ' + (a ? a.name : id));
    this.setState({ panelId: id, panelShown: this.reduceMotion, selectedId: null, menuOpen: false, photoIndex: -1, guideOpen: false });
    if (!this.reduceMotion) requestAnimationFrame(() => requestAnimationFrame(() => this.setState({ panelShown: true })));
  }

  hidePanel() {
    if (!this.state.panelId) return;
    if (this.reduceMotion) { this.setState({ panelId: null, panelShown: false }); this.focusStage(); return; }
    this.setState({ panelShown: false });
    clearTimeout(this.panelTimer);
    this.panelTimer = setTimeout(() => { this.setState({ panelId: null }); this.focusStage(); }, 380);
  }

  hidePanelImmediately() { clearTimeout(this.panelTimer); if (this.state.panelId) this.setState({ panelId: null, panelShown: false }); }

  showToast(text) {
    clearTimeout(this.toastTimer);
    this.setState({ toast: text });
    this.toastTimer = setTimeout(() => this.setState({ toast: null }), 2600);
  }

  flyTo(id) {
    const a = this.airportById(id);
    if (!a) return;
    this.hidePanelImmediately();
    this.setState({ selectedId: null, menuOpen: false, guideOpen: false });
    this.clearTarget();
    const p = this.plane;
    if (this.reduceMotion) {
      p.x_m = a.x_m; p.y_m = a.y_m; p.heading_rad = a.runwayHeading_rad; p.speed_mps = 0; p.altitudeFraction = 0;
      p.mode = 'landed'; p.airportId = id; p.trail = [];
      this.suppressLandingId = id;
      this.openPanel(id);
      return;
    }
    if (p.mode === 'landed' && p.airportId === id) { this.openPanel(id); return; }
    this.autopilotId = id; this.autopilotPhase = 'approach';
    if (p.mode === 'parked' || p.mode === 'landed') this.startTakeoff();
    this.showToast('FLYING TO ' + a.name.toUpperCase() + ' · TURN TO TAKE CONTROL');
  }

  // ---------- flight ----------
  startTakeoff() {
    const p = this.plane;
    if (p.mode !== 'parked' && p.mode !== 'landed') return;
    this.suppressLandingId = p.airportId;
    p.mode = 'takeoff';
    this.takeoff = { t_s: 0, duration_s: 2.0 };
  }

  nearestLandable() {
    const p = this.plane;
    let best = null, bestDist_m = 1e9;
    for (let i = 0; i < this.airports.length; i++) {
      const a = this.airports[i], d_m = Math.hypot(p.x_m - a.x_m, p.y_m - a.y_m);
      if (d_m < 320 * this.sizeOf(a) && d_m < bestDist_m && a.id !== this.suppressLandingId) { best = a; bestDist_m = d_m; }
    }
    return best;
  }

  tryLand() {
    const a = this.nearestLandable();
    if (this.plane.mode === 'flying' && a) this.beginLanding(a);
  }

  beginLanding(a) {
    const p = this.plane;
    let landHeading_rad = a.runwayHeading_rad;
    if (Math.cos(p.heading_rad - landHeading_rad) < 0) landHeading_rad += Math.PI;
    const dx = Math.cos(landHeading_rad), dy = Math.sin(landHeading_rad);
    const S = this.sizeOf(a), touchdown = [a.x_m - dx * 70 * S, a.y_m - dy * 70 * S], stop = [a.x_m + dx * 60 * S, a.y_m + dy * 60 * S];
    const dist_m = Math.hypot(touchdown[0] - p.x_m, touchdown[1] - p.y_m);
    const k_m = Math.max(60, Math.min(260, dist_m * 0.6));
    this.landing = {
      airport: a, t_s: 0, duration_s: 3.0,
      p0: [p.x_m, p.y_m], c1: [p.x_m + Math.cos(p.heading_rad) * k_m, p.y_m + Math.sin(p.heading_rad) * k_m],
      c2: [touchdown[0] - dx * k_m, touchdown[1] - dy * k_m], p3: touchdown, stop: stop,
      landHeading_rad: landHeading_rad, altitude0: p.altitudeFraction, speed0_mps: p.speed_mps
    };
    p.mode = 'landing';
    this.autopilotId = null; this.clearTarget();
  }

  stepPlane(dt_s) {
    const p = this.plane, inp = this.input;
    if (this.state.panelId) return;
    const altitudeBefore = p.altitudeFraction;
    if (p.mode === 'takeoff') {
      const t = this.takeoff;
      t.t_s += dt_s;
      const u = t.t_s / t.duration_s;
      p.speed_mps = this.cruiseSpeed_mps * this.smooth(u);
      p.altitudeFraction = this.smooth((u - 0.4) / 0.6);
      p.bank_rad *= 0.9;
      p.x_m += Math.cos(p.heading_rad) * p.speed_mps * dt_s;
      p.y_m += Math.sin(p.heading_rad) * p.speed_mps * dt_s;
      if (u >= 1) { p.mode = 'flying'; p.altitudeFraction = 1; }
    } else if (p.mode === 'landing') {
      const L = this.landing;
      L.t_s += dt_s;
      const u = L.t_s / L.duration_s;
      if (u < 0.78) {
        const v = this.smooth(u / 0.78) * 0.85 + (u / 0.78) * 0.15, w = 1 - v;
        const bx = w * w * w * L.p0[0] + 3 * w * w * v * L.c1[0] + 3 * w * v * v * L.c2[0] + v * v * v * L.p3[0];
        const by = w * w * w * L.p0[1] + 3 * w * w * v * L.c1[1] + 3 * w * v * v * L.c2[1] + v * v * v * L.p3[1];
        const tx = 3 * w * w * (L.c1[0] - L.p0[0]) + 6 * w * v * (L.c2[0] - L.c1[0]) + 3 * v * v * (L.p3[0] - L.c2[0]);
        const ty = 3 * w * w * (L.c1[1] - L.p0[1]) + 6 * w * v * (L.c2[1] - L.c1[1]) + 3 * v * v * (L.p3[1] - L.c2[1]);
        const pathHeading_rad = Math.atan2(ty, tx);
        p.turnRate_radps = this.wrapAngle(pathHeading_rad - p.heading_rad) / Math.max(dt_s, 1e-3);
        p.heading_rad = pathHeading_rad;
        p.x_m = bx; p.y_m = by;
        p.altitudeFraction = L.altitude0 * (1 - this.smooth(u / 0.78));
        p.speed_mps = L.speed0_mps * (1 - 0.45 * u / 0.78);
      } else {
        const r = this.smooth((u - 0.78) / 0.22);
        p.x_m = L.p3[0] + (L.stop[0] - L.p3[0]) * r;
        p.y_m = L.p3[1] + (L.stop[1] - L.p3[1]) * r;
        p.heading_rad = L.landHeading_rad; p.altitudeFraction = 0; p.turnRate_radps = 0;
        p.speed_mps = L.speed0_mps * 0.55 * (1 - r);
      }
      const bankTarget_rad = this.clamp(Math.atan(p.speed_mps * this.clamp(p.turnRate_radps, -1.5, 1.5) / this.gravity_mps2), -0.6, 0.6);
      p.bank_rad += (bankTarget_rad - p.bank_rad) * Math.min(1, dt_s * 4);
      if (u >= 1) {
        p.mode = 'landed'; p.speed_mps = 0; p.bank_rad = 0; p.pitch_rad = 0; p.airportId = L.airport.id;
        this.suppressLandingId = L.airport.id;
        this.showToast('LANDED · ' + L.airport.name.toUpperCase());
        const id = L.airport.id;
        clearTimeout(this.panelTimer);
        this.panelTimer = setTimeout(() => this.openPanel(id), this.reduceMotion ? 0 : 600);
      }
    } else if (p.mode === 'flying') {
      let turnInput = (inp.left ? -1 : 0) + (inp.right ? 1 : 0);
      // When set, overrides turnInput with a direct turn-rate command (used by the loiter orbit).
      let turnRateCommand_radps = null;
      const steerToward = (tx_m, ty_m) => {
        const want_rad = Math.atan2(ty_m - p.y_m, tx_m - p.x_m);
        return this.clamp(this.wrapAngle(want_rad - p.heading_rad) * 1.8, -1, 1);
      };
      if (inp.joyActive && Math.hypot(inp.joyX, inp.joyY) > 0.15) {
        turnInput = this.clamp(this.wrapAngle(Math.atan2(inp.joyY, inp.joyX) - p.heading_rad) * 1.8, -1, 1);
      } else if (turnInput === 0 && this.targetX_m !== null) {
        const rx_m = p.x_m - this.targetX_m, ry_m = p.y_m - this.targetY_m, dist_m = Math.hypot(rx_m, ry_m);
        if (!this.loiterActive && dist_m < this.loiterRadius_m * 1.25 && this.input.dragPointer === null) {
          // Enter the orbit turning toward the side the point is on.
          this.loiterActive = true;
          this.loiterDirection = this.wrapAngle(Math.atan2(-ry_m, -rx_m) - p.heading_rad) >= 0 ? 1 : -1;
        }
        if (this.loiterActive) {
          // Loiter: fly the tangent of the circle, leaning inward when outside it and outward when inside.
          // Feed-forward turn rate V/R gives the steady coordinated bank tan(bank) = V^2 / (g R).
          const R_m = this.loiterRadius_m, dir = this.loiterDirection;
          const radial_rad = Math.atan2(ry_m, rx_m);
          const correction_rad = Math.atan(1.5 * (dist_m - R_m) / R_m);
          const desired_rad = radial_rad + dir * (Math.PI / 2 + correction_rad);
          const feedForward_radps = dir * this.cruiseSpeed_mps / R_m;
          turnRateCommand_radps = this.clamp(feedForward_radps + 2.0 * this.wrapAngle(desired_rad - p.heading_rad), -this.maxTurnRate_radps, this.maxTurnRate_radps);
        } else {
          turnInput = steerToward(this.targetX_m, this.targetY_m);
        }
      } else if (turnInput === 0 && this.autopilotId) {
        const a = this.airportById(this.autopilotId);
        const dx = Math.cos(a.runwayHeading_rad), dy = Math.sin(a.runwayHeading_rad);
        const sign = Math.cos(Math.atan2(a.y_m - p.y_m, a.x_m - p.x_m) - a.runwayHeading_rad) >= 0 ? 1 : -1;
        const approach = [a.x_m - sign * dx * 420, a.y_m - sign * dy * 420];
        if (this.autopilotPhase === 'approach') {
          turnInput = steerToward(approach[0], approach[1]);
          if (Math.hypot(approach[0] - p.x_m, approach[1] - p.y_m) < 120) this.autopilotPhase = 'final';
        } else {
          turnInput = steerToward(a.x_m, a.y_m);
        }
        if (Math.hypot(a.x_m - p.x_m, a.y_m - p.y_m) < 220 * this.sizeOf(a)) { this.suppressLandingId = null; this.beginLanding(a); return; }
      }
      const margin_m = 140;
      if (p.x_m < margin_m || p.x_m > this.worldWidth_m - margin_m || p.y_m < margin_m || p.y_m > this.worldHeight_m - margin_m) {
        turnInput = steerToward(this.worldWidth_m / 2, this.worldHeight_m / 2);
        turnRateCommand_radps = null;
      }
      p.speed_mps += (this.cruiseSpeed_mps - p.speed_mps) * Math.min(1, dt_s * 1.4);
      const turnRateTarget_radps = turnRateCommand_radps !== null ? turnRateCommand_radps : turnInput * this.maxTurnRate_radps;
      p.turnRate_radps += (turnRateTarget_radps - p.turnRate_radps) * Math.min(1, dt_s * 5);
      p.heading_rad = this.wrapAngle(p.heading_rad + p.turnRate_radps * dt_s);
      const bankTarget_rad = Math.atan(p.speed_mps * p.turnRate_radps / this.gravity_mps2);
      p.bank_rad += (bankTarget_rad - p.bank_rad) * Math.min(1, dt_s * 4);
      p.x_m += Math.cos(p.heading_rad) * p.speed_mps * dt_s;
      p.y_m += Math.sin(p.heading_rad) * p.speed_mps * dt_s;
      if (this.suppressLandingId) {
        const s = this.airportById(this.suppressLandingId);
        if (Math.hypot(p.x_m - s.x_m, p.y_m - s.y_m) > 360 * this.sizeOf(s)) this.suppressLandingId = null;
      }
    }
    const climbRate_mps = (p.altitudeFraction - altitudeBefore) * this.cruiseAltitude_m / Math.max(dt_s, 1e-3);
    const pitchTarget_rad = Math.atan2(climbRate_mps, Math.max(p.speed_mps, 40));
    p.pitch_rad += (pitchTarget_rad - p.pitch_rad) * Math.min(1, dt_s * 6);
    if (p.mode !== 'parked' && p.mode !== 'landed') {
      p.trailTimer_s += dt_s;
      if (p.trailTimer_s > 0.05) { p.trailTimer_s = 0; p.trail.push([p.x_m, p.y_m, p.altitudeFraction * this.cruiseAltitude_m]); if (p.trail.length > 70) p.trail.shift(); }
    } else if (p.trail.length) {
      p.trail.shift();
    }
  }

  stepBirds(dt_s) {
    const birds = this.birds, p = this.plane, home = [520, 1150];
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      let ax = (home[0] - b.x_m) * 0.15, ay = (home[1] - b.y_m) * 0.15, avx = 0, avy = 0, n = 0;
      for (let j = 0; j < birds.length; j++) {
        if (i === j) continue;
        const o = birds[j], dx = o.x_m - b.x_m, dy = o.y_m - b.y_m, d2 = dx * dx + dy * dy;
        if (d2 < 3600) { avx += o.vx_mps; avy += o.vy_mps; n++; if (d2 < 400) { ax -= dx * 2; ay -= dy * 2; } }
      }
      if (n) { ax += (avx / n - b.vx_mps) * 0.8; ay += (avy / n - b.vy_mps) * 0.8; }
      const pdx = b.x_m - p.x_m, pdy = b.y_m - p.y_m, pd = Math.hypot(pdx, pdy);
      if (pd < 240 && p.altitudeFraction > 0.2) { ax += pdx / pd * 400; ay += pdy / pd * 400; }
      b.vx_mps += ax * dt_s; b.vy_mps += ay * dt_s;
      const sp = Math.hypot(b.vx_mps, b.vy_mps), target = this.clamp(sp, 60, 130);
      b.vx_mps *= target / sp; b.vy_mps *= target / sp;
      b.x_m += b.vx_mps * dt_s; b.y_m += b.vy_mps * dt_s;
    }
  }

  // Leader–follower swarm. The leader flies a fixed ellipse over the lake.
  // Each follower's velocity is its slot's velocity plus a correction toward the slot:
  //   v_i = v_leader + ω × (slot_i − x_leader) + gain · (slot_i − x_i),
  // where ω is the turn rate of the formation (the V rotates as the leader curves).
  // The error to the slot then decays as exp(−gain·t): the followers synchronize with the leader.
  // A low pass of the plane pushes them apart; afterwards they fall back into formation.
  stepDrones(dt_s) {
    const L = this.droneLake, drones = this.drones, p = this.plane;
    const leaderSpeed_mps = 45, syncGain_ps = 1.1, scatterSpeed_mps = 140, scatterRange_m = 200;
    const meanRadius_m = 0.5 * (L.radiusX_m + L.radiusY_m);
    this.droneOrbitAngle_rad += leaderSpeed_mps / meanRadius_m * dt_s;
    const th = this.droneOrbitAngle_rad, omega_radps = leaderSpeed_mps / meanRadius_m;
    const lead = drones[0];
    const leadX_m = L.x_m + L.radiusX_m * Math.cos(th), leadY_m = L.y_m + L.radiusY_m * Math.sin(th);
    const leadVx_mps = -L.radiusX_m * omega_radps * Math.sin(th), leadVy_mps = L.radiusY_m * omega_radps * Math.cos(th);
    // The leader is steered onto its orbit the same way, so it too recovers after scattering.
    const leaderSlots = [[leadX_m, leadY_m]];
    const heading_rad = Math.atan2(leadVy_mps, leadVx_mps), c = Math.cos(heading_rad), sn = Math.sin(heading_rad);
    // Turn rate of the leader's path on the ellipse: (v × a) / |v|², with a = −ω² (x − centre).
    const leadAx_mps2 = -omega_radps * omega_radps * (leadX_m - L.x_m), leadAy_mps2 = -omega_radps * omega_radps * (leadY_m - L.y_m);
    const turnRate_radps = (leadVx_mps * leadAy_mps2 - leadVy_mps * leadAx_mps2) / (leadVx_mps * leadVx_mps + leadVy_mps * leadVy_mps);
    for (let i = 0; i < drones.length; i++) {
      const d = drones[i];
      // Slot: behind the leader by offsetBack_m and to the side by offsetSide_m, in the leader's heading frame.
      const slotX_m = i ? lead.x_m - c * d.offsetBack_m - sn * d.offsetSide_m : leaderSlots[0][0];
      const slotY_m = i ? lead.y_m - sn * d.offsetBack_m + c * d.offsetSide_m : leaderSlots[0][1];
      const relX_m = slotX_m - lead.x_m, relY_m = slotY_m - lead.y_m;
      let vx_mps = leadVx_mps - turnRate_radps * relY_m + syncGain_ps * (slotX_m - d.x_m);
      let vy_mps = leadVy_mps + turnRate_radps * relX_m + syncGain_ps * (slotY_m - d.y_m);
      const pdx = d.x_m - p.x_m, pdy = d.y_m - p.y_m, pd_m = Math.hypot(pdx, pdy);
      if (pd_m < scatterRange_m && pd_m > 1 && p.altitudeFraction > 0.2) {
        const push = scatterSpeed_mps * (1 - pd_m / scatterRange_m);
        vx_mps += pdx / pd_m * push; vy_mps += pdy / pd_m * push;
      }
      d.vx_mps = vx_mps; d.vy_mps = vy_mps;
      d.x_m += vx_mps * dt_s; d.y_m += vy_mps * dt_s;
      d.heading_rad = heading_rad;
    }
  }

  stepWorld(dt_s) {
    this.time_s += dt_s;
    if (!this.mapLayer) return;
    this.stepPlane(dt_s);
    if (!this.reduceMotion) {
      this.stepBirds(dt_s);
      this.stepDrones(dt_s);
    }
    const p = this.plane;
    if (p.altitudeFraction > 0.3) {
      for (let i = 0; i < this.fieldNotes.length; i++) {
        const n = this.fieldNotes[i];
        if (this.state.discovered.indexOf(n.id) >= 0) continue;
        if (Math.hypot(p.x_m - n.x_m, p.y_m - n.y_m) < 150) this.discover(n.id);
      }
    }
  }

  discover(id) {
    if (this.pendingDiscover === id) return;
    this.pendingDiscover = id;
    this.setState((st) => ({ discovered: st.discovered.indexOf(id) >= 0 ? st.discovered : st.discovered.concat([id]), noteId: id }));
    clearTimeout(this.noteTimer);
    this.noteTimer = setTimeout(() => this.setState({ noteId: null }), 9000);
  }

  // The large "simple version" button steps aside once the visitor starts flying, or after 15 s.
  // It shrinks and slides toward the small simple-version link (top menu on desktop, chip on phones), then hides.
  updateSimpleBig() {
    const el = this.simpleBigEl;
    if (!el) return;
    if (!this.state.simpleBig) { this.uiEls.simpleBig = null; return; }
    el.hidden = false;
    el.style.top = Math.round(this.topBarBottom_px + 10) + 'px';
    this.uiEls.simpleBig = el;
    const p = this.plane, inp = this.input;
    const startedFlying = p.mode !== 'parked' || inp.left || inp.right || inp.joyActive || this.targetX_m !== null || !!this.autopilotId || !!this.state.panelId;
    if (!startedFlying && this.time_s < 15) return;
    this.setState({ simpleBig: false });
    this.uiEls.simpleBig = null;
    const target = this.stageEl.querySelector('.navSimpleChip, .navSimple');
    if (this.reduceMotion || !target) { el.hidden = true; return; }
    const a = el.getBoundingClientRect(), b = target.getBoundingClientRect();
    const scale = Math.max(0.2, b.width / a.width);
    el.style.pointerEvents = 'none';
    el.style.transform = `translate(${Math.round(b.left - a.left)}px, ${Math.round(b.top - a.top)}px) scale(${scale.toFixed(3)})`;
    el.style.opacity = '0';
    setTimeout(() => { el.hidden = true; }, 420);
  }

  syncUi() {
    this.updateSimpleBig();
    const p = this.plane;
    const landable = p.mode === 'flying' && !this.autopilotId ? this.nearestLandable() : null;
    const promptId = landable ? landable.id : null;
    const narrow = this.viewWidth_px < 720;
    // Wide enough for the Research section's two side panels (publications left, topics right) with map between them.
    const dualWidth = this.viewWidth_px >= 1150;
    if (promptId !== this.state.promptId || p.mode !== this.state.mode || narrow !== this.state.narrow || dualWidth !== this.state.dualWidth) {
      this.setState({ promptId: promptId, mode: p.mode, narrow: narrow, dualWidth: dualWidth });
    }
  }

  // ---------- drawing ----------
  fit(el, dprCap, opaque) {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return null;
    const d = Math.min(window.devicePixelRatio || 1, dprCap || Infinity);
    const pw = Math.round(r.width * d), ph = Math.round(r.height * d);
    if (el.width !== pw || el.height !== ph) { el.width = pw; el.height = ph; }
    // An opaque canvas lets Chrome skip blending it with the page behind (the first getContext call decides).
    const ctx = el.getContext('2d', opaque ? { alpha: false } : undefined);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    return { ctx: ctx, w: r.width, h: r.height, dpr: d };
  }

  // The ground texture drawn in thin horizontal strips; each strip is one depth, so the map recedes in perspective.
  drawGround(ctx) {
    const v = this.view, layer = this.mapLayer, s = this.mapScale;
    const stripHeight_px = 2;
    // Phones: plain bilinear filtering. Chrome's 'high' quality resamples each of the ~450 strips with an
    // expensive filter every frame, which is slow on Android (Firefox ignores the setting).
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = this.isPhone ? 'low' : 'high';
    for (let sy = 0; sy < v.h; sy += stripHeight_px) {
      const rfTop = this.groundForwardAtRow(sy), rfBottom = this.groundForwardAtRow(sy + stripHeight_px);
      if (rfTop === null || rfBottom === null) continue;
      const rfMid = 0.5 * (rfTop + rfBottom), depth_m = rfMid * v.cos + v.height_m * v.sin;
      const k = v.focal_px / depth_m;
      const yTop_m = v.camY_m + v.groundBack_m - rfTop, yBottom_m = v.camY_m + v.groundBack_m - rfBottom;
      const xLeft_m = v.camX_m - (v.w / 2) / k, width_m = v.w / k;
      let srcX = xLeft_m * s, srcY = yTop_m * s, srcW = width_m * s, srcH = (yBottom_m - yTop_m) * s;
      if (srcH <= 0) continue;
      let dx = 0, dw = v.w, dyy = sy, dh = stripHeight_px;
      if (srcY + srcH <= 0 || srcY >= layer.height) continue;
      if (srcY < 0) { const cut = -srcY / srcH; dyy += cut * dh; dh -= cut * dh; srcH += srcY; srcY = 0; }
      if (srcY + srcH > layer.height) { const keep = (layer.height - srcY) / srcH; dh *= keep; srcH = layer.height - srcY; }
      if (srcX + srcW <= 0 || srcX >= layer.width) continue;
      if (srcX < 0) { const cut = -srcX / srcW; dx += cut * dw; dw -= cut * dw; srcW += srcX; srcX = 0; }
      if (srcX + srcW > layer.width) { const keep = (layer.width - srcX) / srcW; dw *= keep; srcW = layer.width - srcX; }
      if (srcW < 0.5 || srcH < 0.01 || dw < 0.5) continue;
      ctx.drawImage(layer, srcX, srcY, srcW, srcH, dx, dyy, dw, dh + 0.6);
    }
  }

  pathOnGround(ctx, pts, z_m) {
    let started = false;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const q = this.project(pts[i][0], pts[i][1], z_m);
      if (!q) { started = false; continue; }
      if (!started) { ctx.moveTo(q.x, q.y); started = true; } else ctx.lineTo(q.x, q.y);
    }
  }

  polygon3(ctx, pts, fill, stroke) {
    const q = pts.map((p) => this.project(p[0], p[1], p[2]));
    if (q.some((r) => !r)) return;
    ctx.beginPath(); ctx.moveTo(q[0].x, q[0].y);
    for (let i = 1; i < q.length; i++) ctx.lineTo(q[i].x, q[i].y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 0.8; ctx.stroke(); }
  }

  rotatedRect(cx, cy, w, d, ang) {
    const c = Math.cos(ang), s = Math.sin(ang);
    return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map((p) => [cx + p[0] * c - p[1] * s, cy + p[0] * s + p[1] * c]);
  }

  // Ground shadow of a prism, cast toward the south-east (light from the north-west).
  drawPrismShadow(ctx, footprint, z1) {
    const dx = 0.55 * z1, dy = 0.45 * z1;
    const pts = footprint.concat(footprint.map((p) => [p[0] + dx, p[1] + dy]));
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower = [], upper = [];
    pts.forEach((p) => { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); });
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
    const hull = lower.slice(0, -1).concat(upper.slice(0, -1));
    this.polygon3(ctx, hull.map((p) => [p[0], p[1], 0]), 'rgba(38,44,36,0.2)', null);
  }

  // Vertical prism over a convex footprint. Only faces turned toward the camera are drawn; lit faces are lighter.
  drawPrism(ctx, footprint, z0, z1, colors) {
    const v = this.view, camY = v.camY_m + v.groundBack_m, ink = 'rgba(42,42,38,0.7)';
    let cx = 0, cy = 0; footprint.forEach((p) => { cx += p[0]; cy += p[1]; }); cx /= footprint.length; cy /= footprint.length;
    for (let i = 0; i < footprint.length; i++) {
      const a = footprint[i], b = footprint[(i + 1) % footprint.length];
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      let nx = b[1] - a[1], ny = -(b[0] - a[0]);
      if (nx * (mx - cx) + ny * (my - cy) < 0) { nx = -nx; ny = -ny; }
      if (nx * (v.camX_m - mx) + ny * (camY - my) <= 0) continue;
      const lit = nx * -1 + ny * -1 > 0;
      this.polygon3(ctx, [[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], lit ? colors[1] : colors[2], ink);
    }
    this.polygon3(ctx, footprint.map((p) => [p[0], p[1], z1]), colors[0], ink);
  }

  drawCone(ctx, x, y, radius_m, height_m) {
    const l = this.project(x - radius_m, y, 0), r = this.project(x + radius_m, y, 0), top = this.project(x, y, height_m), b = this.project(x, y, 0);
    if (!l || !r || !top || !b) return;
    ctx.fillStyle = 'rgba(38,44,36,0.18)';
    const sh = this.project(x + 0.55 * height_m, y + 0.45 * height_m, 0);
    if (sh) { ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(sh.x, sh.y); ctx.lineTo(r.x, r.y); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = '#5E7356';
    ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.quadraticCurveTo(b.x, b.y + radius_m * 0.4 * b.k, r.x, r.y); ctx.lineTo(top.x, top.y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7D9171';
    ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.quadraticCurveTo((l.x + b.x) / 2, b.y + radius_m * 0.3 * b.k, b.x, b.y + radius_m * 0.4 * b.k); ctx.lineTo(top.x, top.y); ctx.closePath(); ctx.fill();
  }

  // Standing objects: one consistent set of airfield buildings, plus one landmark per section. All static.
  collectObjects() {
    const items = [];
    const stone = ['#EFE9DB', '#DED6C3', '#C4BBA5'], glass = ['#4E6070', '#6E8597', '#53687A'];
    const add = (y_m, footprint, z1, shadow, draw) => items.push({ y_m: y_m, footprint: footprint, z1: z1, shadow: shadow, draw: draw });
    this.airports.forEach((a) => {
      // Every airfield building is scaled by S: positions, footprints and heights.
      const S = this.sizeOf(a);
      const h = a.runwayHeading_rad, c = Math.cos(h), s = Math.sin(h);
      const local = (lx, ly) => [a.x_m + (lx * c - ly * s) * S, a.y_m + (lx * s + ly * c) * S];
      const rect = (x, y, w, d, hd) => this.rotatedRect(x, y, w * S, d * S, hd);
      const prism = (ctx, fp, z0, z1, colors) => this.drawPrism(ctx, fp, z0 * S, z1 * S, colors);
      const addS = (y_m, footprint, z1, shadow, draw) => add(y_m, footprint, z1 * S, shadow, draw);
      if (a.id !== 'nature') {
        const t = local(0, 114), term = rect(t[0], t[1], 80, 26, h);
        addS(t[1], term, 12, true, (ctx) => prism(ctx, term, 0, 12, stone));
        const tw = local(58, 92), tower = rect(tw[0], tw[1], 7, 7, h), cab = rect(tw[0], tw[1], 14, 14, h), roof = rect(tw[0], tw[1], 16, 16, h);
        addS(tw[1], tower, 44, true, (ctx) => { prism(ctx, tower, 0, 34, stone); prism(ctx, cab, 34, 42, glass); prism(ctx, roof, 42, 44, stone); });
      }
      if (a.id === 'home') {
        const p = local(-120, 34);
        addS(p[1], [], 0, false, (ctx) => {
          const b = this.project(p[0], p[1], 0), t = this.project(p[0], p[1], 26 * S);
          if (!b || !t) return;
          ctx.strokeStyle = this.ink; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(t.x, t.y); ctx.stroke();
          this.polygon3(ctx, [[p[0], p[1], 26 * S], [p[0] + 18 * S, p[1], 24 * S], [p[0] + 18 * S, p[1], 21 * S], [p[0], p[1], 20 * S]], this.accent, null);
        });
      } else if (a.id === 'research') {
        const d = local(-62, 112);
        addS(d[1], rect(d[0], d[1], 30, 30, 0), 22, true, (ctx) => {
          prism(ctx, rect(d[0], d[1], 30, 30, h), 0, 10, stone);
          for (let k = 0; k < 5; k++) {
            const phi0 = k / 5 * Math.PI / 2, phi1 = (k + 1) / 5 * Math.PI / 2, r = 14 * S * Math.cos(phi1 * 0.98);
            const ring = []; for (let q = 0; q < 10; q++) { const ang = q / 10 * 6.2832; ring.push([d[0] + r * Math.cos(ang), d[1] + r * Math.sin(ang)]); }
            prism(ctx, ring, 10 + 14 * Math.sin(phi0), 10 + 14 * Math.sin(phi1), ['#F6F2E8', '#E9E3D4', '#CFC7B5']);
          }
        });
      } else if (a.id === 'hangar') {
        const g = local(-58, 118), base = rect(g[0], g[1], 72, 44, h);
        addS(g[1], base, 30, true, (ctx) => {
          prism(ctx, base, 0, 18, ['#5B7184', '#6E8597', '#4A5E70']);
          for (let k = 0; k < 4; k++) {
            const f = Math.cos((k + 1) / 4 * Math.PI / 2 * 0.95), z0 = 18 + 12 * Math.sin(k / 4 * Math.PI / 2), z1 = 18 + 12 * Math.sin((k + 1) / 4 * Math.PI / 2);
            prism(ctx, rect(g[0], g[1], 72, 44 * f, h), z0, z1, ['#7D93A5', '#6E8597', '#4A5E70']);
          }
        });
      } else if (a.id === 'nature') {
        const cbn = local(0, 52), cabin = rect(cbn[0], cbn[1], 22, 16, h), roof = rect(cbn[0], cbn[1], 24, 9, h);
        addS(cbn[1], cabin, 16, true, (ctx) => { prism(ctx, cabin, 0, 10, ['#8B7358', '#7A6248', '#5E4C38']); prism(ctx, roof, 10, 16, ['#5E4C38', '#7A6248', '#4A3C2C']); });
      } else if (a.id === 'summit') {
        const hu = local(-60, 112), hut = rect(hu[0], hu[1], 26, 18, h);
        addS(hu[1], hut, 12, true, (ctx) => prism(ctx, hut, 0, 12, stone));
      } else if (a.id === 'notes') {
        // Reading hut (teal roof, matching the lake-blue pad): walls, a pitched roof built from narrowing steps, and a mast with a flag.
        const hu = local(-62, 112), wall = rect(hu[0], hu[1], 30, 20, h);
        addS(hu[1], wall, 19, true, (ctx) => {
          prism(ctx, wall, 0, 11, stone);
          for (let k = 0; k < 4; k++) prism(ctx, rect(hu[0], hu[1], 32, 22 * (1 - k / 4), h), 11 + 2 * k, 13 + 2 * k, ['#4E6E7C', '#3F5A66', '#30474F']);
        });
        const p = local(-30, 100);
        addS(p[1], [], 0, false, (ctx) => {
          const b = this.project(p[0], p[1], 0), t = this.project(p[0], p[1], 30 * S);
          if (!b || !t) return;
          ctx.strokeStyle = this.ink; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(t.x, t.y); ctx.stroke();
          this.polygon3(ctx, [[p[0], p[1], 30 * S], [p[0] + 16 * S, p[1], 28 * S], [p[0] + 16 * S, p[1], 25 * S], [p[0], p[1], 24 * S]], '#F3EEE1', '#3F5A66');
        });
      } else if (a.id === 'signal') {
        const m = local(-70, 112), top_m = 110 * S;
        addS(m[1], rect(m[0], m[1], 10, 10, 0), top_m, false, (ctx) => {
          const legs = [[-8 * S, -8 * S], [8 * S, -8 * S], [8 * S, 8 * S], [-8 * S, 8 * S]];
          ctx.strokeStyle = this.ink; ctx.lineWidth = 1;
          legs.forEach((l) => { const b = this.project(m[0] + l[0], m[1] + l[1], 0), tp = this.project(m[0] + l[0] * 0.2, m[1] + l[1] * 0.2, top_m); if (b && tp) { ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(tp.x, tp.y); ctx.stroke(); } });
          for (let z = 15 * S; z < top_m; z += 15 * S) { const f = 1 - 0.8 * z / top_m; this.pathOnGround(ctx, legs.concat([legs[0]]).map((l) => [m[0] + l[0] * f, m[1] + l[1] * f]), z); ctx.stroke(); }
          ctx.strokeStyle = 'rgba(42,42,38,0.35)'; ctx.lineWidth = 0.7;
          [[60 * S, 0], [-30 * S, 52 * S], [-30 * S, -52 * S]].forEach((g) => { const b = this.project(m[0] + g[0], m[1] + g[1], 0), tp = this.project(m[0], m[1], top_m * 0.7); if (b && tp) { ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(tp.x, tp.y); ctx.stroke(); } });
          const light = this.project(m[0], m[1], top_m + 3);
          if (light) { ctx.fillStyle = this.accent; ctx.beginPath(); ctx.arc(light.x, light.y, 3, 0, 6.2832); ctx.fill(); }
        });
      }
    });
    const kuramoto = this.fieldNotes[0];
    for (let i = 0; i < 12; i++) {
      const ang = i / 12 * 6.2832, x = kuramoto.x_m + 70 * Math.cos(ang), y = kuramoto.y_m + 70 * Math.sin(ang);
      const fp = this.rotatedRect(x, y, 8, 5, ang + Math.PI / 2);
      add(y, fp, 12, true, (ctx) => this.drawPrism(ctx, fp, 0, 12, ['#B8B0A0', '#A39B8A', '#857E70']));
    }
    this.natureTrees.forEach((tr) => add(tr.y_m, [], 0, false, (ctx) => this.drawCone(ctx, tr.x_m, tr.y_m, tr.radius_m, tr.height_m)));
    items.sort((a, b) => a.y_m - b.y_m);
    return items;
  }

  // Swept-wing jet, seen from above (x forward, y to the right). Dark body with an orange racing stripe,
  // thin teal pinstripes, orange leading-edge stripes on the wings and orange tips on the tailplane.
  drawJetShape(ctx, bank_rad, isShadow) {
    const ink = isShadow ? 'rgba(38,44,36,0.22)' : '#2A2A26';
    const lowWing = isShadow ? ink : '#4A4944';
    const orange = '#E0712F', teal = '#6FB3C2';
    const poly = (pts, fill) => { ctx.fillStyle = fill; ctx.beginPath(); pts.forEach((q, k) => (k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.fill(); };
    [1, -1].forEach((side) => {
      const low = !isShadow && Math.sign(bank_rad) === side && Math.abs(bank_rad) > 0.05;
      poly([[7, 0], [-8, side * 21], [-12, side * 21], [-6, 0]], low ? lowWing : ink);
      poly([[-17, 0], [-24, side * 9], [-26.5, side * 9], [-24, 0]], ink);
      if (!isShadow) {
        poly([[5.3, side * 2.4], [-8.3, side * 20.4], [-9.7, side * 20.4], [3.9, side * 2.4]], orange);
        poly([[-8, side * 21], [-12, side * 21], [-11.7, side * 19.6], [-8.9, side * 19.6]], orange);
        poly([[-23.1, side * 7.6], [-24, side * 9], [-26.5, side * 9], [-26.3, side * 7.6]], orange);
      }
    });
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(22, 0); ctx.bezierCurveTo(20, -3.4, 10, -3.6, -8, -2.8); ctx.lineTo(-26, -1.2); ctx.lineTo(-26, 1.2); ctx.lineTo(-8, 2.8); ctx.bezierCurveTo(10, 3.6, 20, 3.4, 22, 0);
    ctx.fill();
    [1, -1].forEach((side) => {
      ctx.fillStyle = ink; ctx.beginPath(); ctx.roundRect(-17, side > 0 ? 3 : -6, 7, 3, 1.4); ctx.fill();
      if (!isShadow) { ctx.fillStyle = '#6A6862'; ctx.fillRect(-10.8, side > 0 ? 3.4 : -5.6, 0.8, 2.2); }
    });
    if (!isShadow) {
      poly([[11, -0.85], [-25, -0.55], [-25, 0.55], [11, 0.85]], orange);
      ctx.fillStyle = teal; ctx.fillRect(-22, -1.6, 32, 0.45); ctx.fillRect(-22, 1.15, 32, 0.45);
      ctx.fillStyle = '#8A9AA8'; ctx.beginPath(); ctx.ellipse(14.5, 0, 3, 1.6, 0, 0, 6.2832); ctx.fill();
    }
  }

  drawPlaneShape(ctx, bank_rad, isShadow) {
    if (this.aircraft === 'jet') { this.drawJetShape(ctx, bank_rad, isShadow); return; }
    const ink = isShadow ? 'rgba(38,44,36,0.22)' : '#2A2A26';
    const lowWing = isShadow ? ink : '#55534C';
    const wing = (side) => {
      ctx.fillStyle = (!isShadow && Math.sign(bank_rad) === side && Math.abs(bank_rad) > 0.05) ? lowWing : ink;
      ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(1.5, side * 24); ctx.lineTo(-3.5, side * 24); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fill();
    };
    wing(1); wing(-1);
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.moveTo(-17, 0); ctx.lineTo(-20, 9); ctx.lineTo(-23, 9); ctx.lineTo(-22, -9); ctx.lineTo(-20, -9); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(18, 0); ctx.bezierCurveTo(16, -3.2, 6, -3.4, -10, -2); ctx.lineTo(-23, -0.9); ctx.lineTo(-23, 0.9); ctx.lineTo(-10, 2); ctx.bezierCurveTo(6, 3.4, 16, 3.2, 18, 0);
    ctx.fill();
    if (!isShadow) {
      ctx.fillStyle = '#F3EEE1';
      ctx.fillRect(-1, -23.5, 1.6, 2.5); ctx.fillRect(-1, 21, 1.6, 2.5);
      ctx.fillStyle = '#8A9AA8'; ctx.beginPath(); ctx.ellipse(8, 0, 3.6, 1.6, 0, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(42,42,38,0.35)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(19.5, -6); ctx.lineTo(19.5, 6); ctx.stroke();
    }
  }

  applyFrame(ctx, dpr, origin, axisA, axisB, size) {
    const step_m = 10;
    const o = this.project(origin[0], origin[1], origin[2]);
    const a = this.project(origin[0] + axisA[0] * step_m, origin[1] + axisA[1] * step_m, origin[2] + axisA[2] * step_m);
    const b = this.project(origin[0] + axisB[0] * step_m, origin[1] + axisB[1] * step_m, origin[2] + axisB[2] * step_m);
    if (!o || !a || !b) return false;
    const ax = (a.x - o.x) / step_m * size, ay = (a.y - o.y) / step_m * size, bx = (b.x - o.x) / step_m * size, by = (b.y - o.y) / step_m * size;
    ctx.setTransform(dpr * ax, dpr * ay, dpr * bx, dpr * by, dpr * o.x, dpr * o.y);
    return true;
  }

  drawPlane3D(ctx, dpr) {
    const p = this.plane, size = 1.3, z_m = p.altitudeFraction * this.cruiseAltitude_m;
    const ch = Math.cos(p.heading_rad), sh = Math.sin(p.heading_rad);
    const cp = Math.cos(p.pitch_rad), sp = Math.sin(p.pitch_rad);
    const cb = Math.cos(p.bank_rad), sb = Math.sin(p.bank_rad);
    const forward = [ch * cp, sh * cp, sp];
    const right = [-sh * cb, ch * cb, -sb];
    const up = [-sh * sb, ch * sb, cb];
    if (this.applyFrame(ctx, dpr, [p.x_m + 0.55 * z_m, p.y_m + 0.45 * z_m, 0], [ch, sh, 0], [-sh, ch, 0], size)) this.drawPlaneShape(ctx, 0, true);
    if (this.applyFrame(ctx, dpr, [p.x_m, p.y_m, z_m + 4], forward, right, size)) this.drawPlaneShape(ctx, p.bank_rad, false);
    if (this.applyFrame(ctx, dpr, [p.x_m, p.y_m, z_m + 4], forward, up, size)) {
      ctx.fillStyle = '#2A2A26';
      if (this.aircraft === 'jet') {
        // Swept fin with an orange band below the T-tail.
        ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-24, 10); ctx.lineTo(-27, 10); ctx.lineTo(-25.5, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#E0712F';
        ctx.beginPath(); ctx.moveTo(-20.5, 6.5); ctx.lineTo(-22, 8); ctx.lineTo(-26.7, 8); ctx.lineTo(-26.5, 6.5); ctx.closePath(); ctx.fill();
      } else {
        ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-21, 9); ctx.lineTo(-24, 9); ctx.lineTo(-23, 0); ctx.closePath(); ctx.fill();
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  measureView() {
    const el = this.cv.main;
    if (!el) return;
    const base = el.getBoundingClientRect();
    if (base.width > 10 && base.height > 10) { this.viewWidth_px = base.width; this.viewHeight_px = base.height; }
    const rel = (node) => {
      if (!node) return null;
      const r = node.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return null;
      return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height };
    };
    const bar = rel(this.uiEls.topBar);
    this.topBarBottom_px = bar ? bar.y + bar.h : 92;
    this.uiObstacles = ['mini', 'card', 'prompt', 'hint', 'note', 'guide', 'panel', 'panelLeft', 'simpleBig'].map((k) => rel(this.uiEls[k])).filter((r) => r);
  }

  // Camera follows the plane as a first-order lag with a fixed time constant, so it glides the same way at any frame rate.
  stepCamera(dt_s) {
    const p = this.plane, w = this.viewWidth_px, h = this.viewHeight_px, narrow = w < 720;
    let targetX_m = p.x_m, targetY_m = p.y_m - 60;
    const dual = this.state.panelId === 'research' && w >= 1150;
    if (this.state.panelId && !narrow && !dual) targetX_m += 260;
    if (this.state.panelId && narrow) targetY_m += 420;
    const cameraTimeConstant_s = 0.45, k = 1 - Math.exp(-dt_s / cameraTimeConstant_s);
    this.camera.x_m += (targetX_m - this.camera.x_m) * k;
    this.camera.y_m += (targetY_m - this.camera.y_m) * k;
    this.camera.x_m = this.clamp(this.camera.x_m, 200, this.worldWidth_m - 200);
    this.camera.y_m = this.clamp(this.camera.y_m, 300, this.worldHeight_m - 100);
    this.setupView(w, h);
  }

  // Lays out airport labels for this frame.
  // On-screen: a card pinned exactly to the airport's projected position (whole pixels, no smoothing, so it moves with the ground).
  // Off-screen: a small tag on the screen border itself, on the side the airport lies (screen-space direction),
  // slid along that border to clear the top bar, minimap and other overlays, spread so tags never overlap,
  // gliding into place (time constant 0.3 s) and faded unless relevant.
  // A 30 px hysteresis band stops labels flickering between the two forms.
  stepLabels(dt_s) {
    if (!this.view || !this.measureCtx) return;
    const ctx = this.measureCtx, w = this.viewWidth_px, h = this.viewHeight_px, narrow = w < 720;
    const nameFont = narrow ? '19px Fraunces, Georgia, serif' : '22px Fraunces, Georgia, serif';
    const codeFont = '500 12px "IBM Plex Mono", monospace', tagFont = '500 13px "IBM Plex Mono", monospace';
    const edgeGap_px = 12;
    const border = { top: this.topBarBottom_px + 8, bottom: h - edgeGap_px, left: edgeGap_px, right: w - edgeGap_px };
    let obstacles = this.uiObstacles;
    // On phones the joystick (drawn on the canvas, radius 56 px) is an obstacle for cards and tags.
    let stickBox = null;
    if (narrow && !this.state.panelId) {
      const c = this.joystickCenter(), stickRadius_px = 56;
      stickBox = { x: c[0] - stickRadius_px, y: c[1] - stickRadius_px, w: 2 * stickRadius_px, h: 2 * stickRadius_px };
      obstacles = obstacles.concat([stickBox]);
    }
    const glide = 1 - Math.exp(-dt_s / 0.3), fade = 1 - Math.exp(-dt_s / 0.22);
    this.labelRects = {}; this.edgeRects = {};
    const tags = [];
    for (let i = 0; i < this.airports.length; i++) {
      const a = this.airports[i];
      let L = this.labelLayout[a.id];
      if (!L) L = this.labelLayout[a.id] = { onScreen: true, cardAlpha: 1, tagAlpha: 0, tagX: null, tagY: null, tagAngle_rad: 0, card: null, tag: null };
      const q = this.project(a.x_m, a.y_m, a.labelHeight_m), g = this.project(a.x_m, a.y_m, 0);
      const inside = (m) => !!q && q.x > 20 - m && q.x < w - 20 + m && q.y > border.top + 20 - m && q.y < h - 10 + m;
      L.onScreen = L.onScreen ? inside(30) : inside(-30);
      L.cardAlpha += ((L.onScreen ? 1 : 0) - L.cardAlpha) * fade;
      if (L.onScreen) {
        const code = 'AIRPORT ' + a.key;
        ctx.font = nameFont; const nameW = ctx.measureText(a.name).width;
        ctx.font = codeFont; const codeW = ctx.measureText(code).width;
        const boxW = Math.round(Math.max(nameW, codeW) + 38), boxH = 60;
        let bx = Math.round(q.x - boxW / 2), by = Math.round(q.y - boxH - 18);
        // A card that would sit on the joystick moves the shorter way out: right of it or above it.
        // The shift is zero at the moment of first contact, so the card never jumps.
        if (stickBox) {
          const pad = 8;
          const overlaps = bx < stickBox.x + stickBox.w + pad && stickBox.x - pad < bx + boxW && by < stickBox.y + stickBox.h + pad && stickBox.y - pad < by + boxH;
          if (overlaps) {
            const shiftRight_px = stickBox.x + stickBox.w + pad - bx, shiftUp_px = by + boxH - (stickBox.y - pad);
            if (shiftRight_px <= shiftUp_px) bx += shiftRight_px; else by -= shiftUp_px;
          }
        }
        // The leader line starts from the card edge nearest the airport.
        const anchorX = this.clamp(Math.round(q.x), bx + 10, bx + boxW - 10) + 0.5;
        L.card = { x: bx, y: by, w: boxW, h: boxH, anchorX: anchorX, code: code, groundX: g ? g.x : null, groundY: g ? g.y : null };
        this.labelRects[a.id] = L.card;
      } else {
        L.card = null;
      }
      const relevant = this.state.selectedId === a.id || this.autopilotId === a.id;
      // Tags stay out of the way while a section panel is open.
      const tagGoalAlpha = L.onScreen || this.state.panelId ? 0 : (relevant ? 1 : 0.7);
      L.tagAlpha += (tagGoalAlpha - L.tagAlpha) * fade;
      if (!L.onScreen) {
        const cx = w / 2, cy = (border.top + border.bottom) / 2;
        let dx, dy;
        if (q) { dx = q.x - cx; dy = q.y - cy; } else { dx = a.x_m - this.view.camX_m; dy = a.y_m - this.view.camY_m; }
        const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
        // Phones get the short label only, so tags stay small at the screen edge.
        const text = narrow ? a.key + '  ' + this.shortLabels[a.id] : a.key + '  ' + a.name.toUpperCase();
        ctx.font = tagFont;
        const boxW = Math.round(ctx.measureText(text).width + 42), boxH = 34;
        // Where the ray from the screen centre meets the border (the border shrunk by half a tag, so the tag touches the edge).
        const tx = dx > 0 ? (border.right - boxW / 2 - cx) / dx : (dx < 0 ? (border.left + boxW / 2 - cx) / dx : 1e9);
        const ty = dy > 0 ? (border.bottom - boxH / 2 - cy) / dy : (dy < 0 ? (border.top + boxH / 2 - cy) / dy : 1e9);
        const t = Math.max(0, Math.min(tx, ty));
        const side = tx < ty ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'bottom' : 'top');
        let centerX = cx + dx * t, centerY = cy + dy * t;
        // Snap exactly onto its border line.
        if (side === 'left') centerX = border.left + boxW / 2;
        if (side === 'right') centerX = border.right - boxW / 2;
        if (side === 'top') centerY = border.top + boxH / 2;
        if (side === 'bottom') centerY = border.bottom - boxH / 2;
        tags.push({ id: a.id, L: L, centerX: centerX, centerY: centerY, boxW: boxW, boxH: boxH, side: side, text: text, angle_rad: Math.atan2(dy, dx) });
      }
    }

    // Airport cards on screen are obstacles too, so a tag never covers one.
    obstacles = obstacles.concat(Object.keys(this.labelRects).map((id) => { const c = this.labelRects[id]; return { x: c.x, y: c.y, w: c.w, h: c.h }; }));

    // Slide a tag along its own border until it clears every overlay box.
    const clearObstacles = (t) => {
      const vertical = t.side === 'left' || t.side === 'right';
      for (let pass = 0; pass < 4; pass++) {
        let moved = false;
        for (let k = 0; k < obstacles.length; k++) {
          const o = obstacles[k], pad = 6;
          const x0 = t.centerX - t.boxW / 2, y0 = t.centerY - t.boxH / 2;
          if (!(x0 < o.x + o.w + pad && o.x - pad < x0 + t.boxW && y0 < o.y + o.h + pad && o.y - pad < y0 + t.boxH)) continue;
          if (vertical) {
            const above = o.y - pad - t.boxH / 2, below = o.y + o.h + pad + t.boxH / 2;
            const aboveOk = above - t.boxH / 2 >= border.top, belowOk = below + t.boxH / 2 <= border.bottom;
            t.centerY = aboveOk && (!belowOk || Math.abs(above - t.centerY) <= Math.abs(below - t.centerY)) ? above : (belowOk ? below : above);
          } else {
            const before = o.x - pad - t.boxW / 2, after = o.x + o.w + pad + t.boxW / 2;
            const beforeOk = before - t.boxW / 2 >= border.left, afterOk = after + t.boxW / 2 <= border.right;
            t.centerX = beforeOk && (!afterOk || Math.abs(before - t.centerX) <= Math.abs(after - t.centerX)) ? before : (afterOk ? after : before);
          }
          moved = true;
        }
        if (!moved) break;
      }
    };
    tags.forEach(clearObstacles);

    // Spread tags that share a border so they never overlap, keeping them inside the border.
    ['left', 'right', 'top', 'bottom'].forEach((side) => {
      const group = tags.filter((t) => t.side === side);
      if (group.length < 2) return;
      const vertical = side === 'left' || side === 'right';
      group.sort((a, b) => (vertical ? a.centerY - b.centerY : a.centerX - b.centerX));
      for (let i = 1; i < group.length; i++) {
        const prev = group[i - 1], cur = group[i];
        if (vertical) { const gap = (prev.boxH + cur.boxH) / 2 + 6; if (cur.centerY - prev.centerY < gap) cur.centerY = prev.centerY + gap; }
        else { const gap = (prev.boxW + cur.boxW) / 2 + 8; if (cur.centerX - prev.centerX < gap) cur.centerX = prev.centerX + gap; }
      }
      const last = group[group.length - 1];
      const overshoot = vertical ? last.centerY + last.boxH / 2 - border.bottom : last.centerX + last.boxW / 2 - border.right;
      if (overshoot > 0) group.forEach((t) => { if (vertical) t.centerY -= overshoot; else t.centerX -= overshoot; });
      group.forEach(clearObstacles);
    });

    tags.forEach((t) => {
      const L = t.L;
      const goalX = this.clamp(t.centerX - t.boxW / 2, border.left, border.right - t.boxW), goalY = this.clamp(t.centerY - t.boxH / 2, border.top, border.bottom - t.boxH);
      if (L.tagX === null || L.tagAlpha < 0.05) { L.tagX = goalX; L.tagY = goalY; L.tagAngle_rad = t.angle_rad; }
      else {
        L.tagX += (goalX - L.tagX) * glide; L.tagY += (goalY - L.tagY) * glide;
        L.tagAngle_rad += this.wrapAngle(t.angle_rad - L.tagAngle_rad) * glide;
      }
      // A tag never glides across the joystick: if its path would cross it, it moves straight to its target.
      if (stickBox && L.tagX < stickBox.x + stickBox.w && stickBox.x < L.tagX + t.boxW && L.tagY < stickBox.y + stickBox.h && stickBox.y < L.tagY + t.boxH) { L.tagX = goalX; L.tagY = goalY; }
      L.tag = { x: Math.round(L.tagX), y: Math.round(L.tagY), w: t.boxW, h: t.boxH, text: t.text, angle_rad: L.tagAngle_rad };
      if (L.tagAlpha > 0.3) this.edgeRects[t.id] = L.tag;
    });
  }

  drawWorld() {
    const f = this.fit(this.cv.main, this.isPhone ? this.renderScaleSteps[this.renderScaleIndex] : null, true);
    if (!f || !this.mapLayer || !this.view) return;
    const ctx = f.ctx, w = f.w, h = f.h, p = this.plane, dpr = f.dpr;
    const narrow = w < 720;

    ctx.fillStyle = '#E6DFCF'; ctx.fillRect(0, 0, w, h);
    this.drawGround(ctx);

    const highlightIds = [];
    if (this.state.selectedId) highlightIds.push(this.state.selectedId);
    if (this.state.promptId && highlightIds.indexOf(this.state.promptId) < 0) highlightIds.push(this.state.promptId);
    if (this.autopilotId && highlightIds.indexOf(this.autopilotId) < 0) highlightIds.push(this.autopilotId);
    highlightIds.forEach((id) => {
      const a = this.airportById(id), c = Math.cos(a.runwayHeading_rad), s = Math.sin(a.runwayHeading_rad);
      ctx.strokeStyle = 'rgba(168,80,31,0.85)'; ctx.lineWidth = 1.4; ctx.setLineDash([12, 6]);
      const S = this.sizeOf(a);
      this.pathOnGround(ctx, [[a.x_m - c * 900, a.y_m - s * 900], [a.x_m - c * 150 * S, a.y_m - s * 150 * S]], 0); ctx.stroke();
      this.pathOnGround(ctx, [[a.x_m + c * 150 * S, a.y_m + s * 150 * S], [a.x_m + c * 900, a.y_m + s * 900]], 0); ctx.stroke();
      ctx.setLineDash([]);
      for (let k = 1; k <= 3; k++) {
        const d = 150 * S + k * 200, half = (14 + k * 9) * S;
        [-1, 1].forEach((sg) => {
          const cx = a.x_m + sg * c * d, cy = a.y_m + sg * s * d;
          this.pathOnGround(ctx, [[cx - s * half, cy + c * half], [cx + s * half, cy - c * half]], 0); ctx.stroke();
        });
      }
      const corners = [[-190, -70], [190, -70], [190, 130], [-190, 130]].map((q) => [a.x_m + q[0] * c - q[1] * s, a.y_m + q[0] * s + q[1] * c]);
      ctx.lineWidth = 2;
      corners.forEach((q, k) => {
        const nxt = corners[(k + 1) % 4], prv = corners[(k + 3) % 4], L = 0.12;
        this.pathOnGround(ctx, [[q[0] + (prv[0] - q[0]) * L, q[1] + (prv[1] - q[1]) * L], q, [q[0] + (nxt[0] - q[0]) * L, q[1] + (nxt[1] - q[1]) * L]], 0); ctx.stroke();
      });
    });

    if (this.targetX_m !== null) {
      // Chart-style target: small ring with ticks; the orbit path appears faintly once the plane is circling.
      const wx = this.targetX_m, wy = this.targetY_m, ring = [], orbit = [];
      for (let q = 0; q <= 32; q++) { const ang = q / 32 * 6.2832; ring.push([wx + 14 * Math.cos(ang), wy + 14 * Math.sin(ang)]); }
      for (let q = 0; q <= 72; q++) { const ang = q / 72 * 6.2832; orbit.push([wx + this.loiterRadius_m * Math.cos(ang), wy + this.loiterRadius_m * Math.sin(ang)]); }
      ctx.strokeStyle = 'rgba(168,80,31,0.85)'; ctx.lineWidth = 1.3;
      this.pathOnGround(ctx, ring, 0); ctx.stroke();
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach((d) => { this.pathOnGround(ctx, [[wx + d[0] * 20, wy + d[1] * 20], [wx + d[0] * 32, wy + d[1] * 32]], 0); ctx.stroke(); });
      if (this.loiterActive) {
        ctx.setLineDash([2, 9]); ctx.strokeStyle = 'rgba(168,80,31,0.35)'; ctx.lineWidth = 1;
        this.pathOnGround(ctx, orbit, 0); ctx.stroke(); ctx.setLineDash([]);
      } else {
        ctx.setLineDash([3, 8]); ctx.strokeStyle = 'rgba(168,80,31,0.35)'; ctx.lineWidth = 1;
        this.pathOnGround(ctx, [[p.x_m, p.y_m], [wx, wy]], 0); ctx.stroke(); ctx.setLineDash([]);
      }
    }


    const objects = this.collectObjects();
    objects.forEach((o) => { if (o.shadow && o.footprint.length) this.drawPrismShadow(ctx, o.footprint, o.z1); });
    objects.forEach((o) => o.draw(ctx));

    const still = this.reduceMotion, t = this.time_s;
    ctx.strokeStyle = 'rgba(42,42,38,0.75)'; ctx.lineWidth = 1.1;
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i], q = this.project(b.x_m, b.y_m, 60);
      if (!q) continue;
      const a = Math.atan2(b.vy_mps * 0.7, b.vx_mps), flap = still ? 0.5 : 0.5 + 0.3 * Math.sin(t * 8 + i), sz = 4.5 * q.k / 0.8;
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(-sz, -sz * 1.2 * flap); ctx.quadraticCurveTo(-sz * 0.2, -sz * 0.2, sz * 0.4, 0); ctx.quadraticCurveTo(-sz * 0.2, sz * 0.2, -sz, sz * 1.2 * flap); ctx.stroke();
      ctx.restore();
    }

    this.drawDrones(ctx);

    if (p.trail.length > 1) {
      ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      for (let k = 1; k < p.trail.length; k++) {
        const a = this.project(p.trail[k - 1][0], p.trail[k - 1][1], p.trail[k - 1][2] + 4), b = this.project(p.trail[k][0], p.trail[k][1], p.trail[k][2] + 4);
        if (!a || !b) continue;
        ctx.strokeStyle = 'rgba(168,80,31,' + (0.55 * k / p.trail.length).toFixed(3) + ')';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }

    this.drawPlane3D(ctx, dpr);

    this.drawLabels(ctx, narrow);

    if (narrow && !this.state.panelId) {
      const c = this.joystickCenter();
      ctx.fillStyle = 'rgba(246,242,232,0.75)'; ctx.strokeStyle = 'rgba(42,42,38,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(c[0], c[1], 56, 0, 6.2832); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(c[0] - 56, c[1]); ctx.lineTo(c[0] + 56, c[1]); ctx.moveTo(c[0], c[1] - 56); ctx.lineTo(c[0], c[1] + 56); ctx.strokeStyle = 'rgba(42,42,38,0.12)'; ctx.stroke();
      ctx.fillStyle = '#2A2F33';
      ctx.beginPath(); ctx.arc(c[0] + this.input.joyX * 40, c[1] + this.input.joyY * 40, 20, 0, 6.2832); ctx.fill();
    }
  }

  // Quadcopters seen from above: an X frame with four rotor discs, turned to the swarm heading, flying 40 m up.
  // A faint shadow on the water shows their height. The leader carries the accent colour.
  drawDrones(ctx) {
    for (let i = 0; i < this.drones.length; i++) {
      const d = this.drones[i], q = this.project(d.x_m, d.y_m, 40), g = this.project(d.x_m, d.y_m, 0);
      if (!q) continue;
      const arm_px = 4.2 * q.k / 0.8, rotor_px = 2.1 * q.k / 0.8;
      if (g) { ctx.fillStyle = 'rgba(38,44,36,0.16)'; ctx.beginPath(); ctx.ellipse(g.x, g.y, arm_px * 1.3, arm_px * 0.7, 0, 0, 6.2832); ctx.fill(); }
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(Math.atan2(Math.sin(d.heading_rad) * 0.7, Math.cos(d.heading_rad)));
      ctx.strokeStyle = '#2A2F33'; ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-arm_px * 0.7, -arm_px * 0.7); ctx.lineTo(arm_px * 0.7, arm_px * 0.7);
      ctx.moveTo(-arm_px * 0.7, arm_px * 0.7); ctx.lineTo(arm_px * 0.7, -arm_px * 0.7);
      ctx.stroke();
      ctx.fillStyle = 'rgba(246,242,232,0.85)';
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach((r) => {
        ctx.beginPath(); ctx.arc(r[0] * arm_px * 0.7, r[1] * arm_px * 0.7, rotor_px, 0, 6.2832); ctx.fill(); ctx.stroke();
      });
      ctx.fillStyle = i === 0 ? this.accent : '#2A2F33';
      ctx.fillRect(-1.6, -1.6, 3.2, 3.2);
      ctx.restore();
    }
  }

  // Draws the label layout computed in stepLabels: cards anchored to airfields, and faded edge tags.
  drawLabels(ctx, narrow) {
    const nameFont = narrow ? '19px Fraunces, Georgia, serif' : '22px Fraunces, Georgia, serif';
    const codeFont = '500 12px "IBM Plex Mono", monospace', tagFont = '500 13px "IBM Plex Mono", monospace';
    for (let i = 0; i < this.airports.length; i++) {
      const a = this.airports[i], L = this.labelLayout[a.id];
      if (!L) continue;
      const visited = this.state.visited.indexOf(a.id) >= 0, selected = this.state.selectedId === a.id;
      if (L.card && L.cardAlpha > 0.02) {
        const c = L.card;
        ctx.globalAlpha = L.cardAlpha;
        ctx.strokeStyle = selected ? this.accent : 'rgba(42,42,38,0.55)'; ctx.lineWidth = 1;
        if (c.groundX !== null) {
          ctx.beginPath(); ctx.moveTo(c.anchorX, c.y + c.h); ctx.lineTo(c.groundX, c.groundY); ctx.stroke();
          ctx.fillStyle = selected ? this.accent : this.ink; ctx.beginPath(); ctx.arc(c.groundX, c.groundY, 2.5, 0, 6.2832); ctx.fill();
        }
        ctx.fillStyle = 'rgba(246,242,232,0.97)'; ctx.strokeStyle = selected ? this.accent : 'rgba(42,42,38,0.28)'; ctx.lineWidth = selected ? 1.5 : 1;
        ctx.beginPath(); ctx.roundRect(c.x + 0.5, c.y + 0.5, c.w, c.h, 5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = selected || visited ? this.accent : 'rgba(42,42,38,0.18)';
        ctx.fillRect(c.x, c.y + 6, 3, c.h - 12);
        ctx.fillStyle = this.ink; ctx.font = nameFont; ctx.fillText(a.name, c.x + 15, c.y + 27);
        ctx.fillStyle = visited ? this.accent : '#6A675D'; ctx.font = codeFont; ctx.fillText(c.code, c.x + 15, c.y + 47);
      }
      if (L.tag && L.tagAlpha > 0.02) {
        const t = L.tag;
        ctx.globalAlpha = L.tagAlpha;
        ctx.fillStyle = 'rgba(246,242,232,0.95)'; ctx.strokeStyle = selected ? this.accent : 'rgba(42,42,38,0.24)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect(t.x + 0.5, t.y + 0.5, t.w, t.h, 5); ctx.fill(); ctx.stroke();
        ctx.save(); ctx.translate(t.x + 15, t.y + t.h / 2); ctx.rotate(t.angle_rad);
        ctx.fillStyle = this.accent; ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -4.5); ctx.lineTo(-2, 0); ctx.lineTo(-4, 4.5); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.fillStyle = this.ink; ctx.font = tagFont; ctx.fillText(t.text, t.x + 29, t.y + 22);
      }
      ctx.globalAlpha = 1;
    }
  }

  drawMinimap() {
    const f = this.fit(this.cv.mini);
    if (!f || !this.mapThumb) return;
    const ctx = f.ctx, w = f.w, h = f.h, sx = w / this.worldWidth_m, sy = h / this.worldHeight_m;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.mapThumb, 0, 0, w, h);
    if (this.view) {
      // Outline of the ground that is clearly in view. The tilted camera sees far toward the horizon,
      // so the outline starts 35 % down the screen instead of at the top edge; that keeps it compact.
      const topRow_px = Math.max(84, 0.35 * this.view.h);
      const corners = [[0, topRow_px], [this.view.w, topRow_px], [this.view.w, this.view.h], [0, this.view.h]].map((c) => this.screenToWorld(c[0], c[1]));
      ctx.fillStyle = 'rgba(42,47,51,0.06)'; ctx.strokeStyle = 'rgba(42,47,51,0.55)'; ctx.lineWidth = 1;
      ctx.beginPath(); corners.forEach((c, i) => (i ? ctx.lineTo(c[0] * sx, c[1] * sy) : ctx.moveTo(c[0] * sx, c[1] * sy))); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    for (let i = 0; i < this.airports.length; i++) {
      const a = this.airports[i], visited = this.state.visited.indexOf(a.id) >= 0;
      const x = a.x_m * sx, y = a.y_m * sy;
      ctx.fillStyle = visited ? this.accent : '#F6F2E8'; ctx.strokeStyle = this.accent; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x, y - 4.5); ctx.lineTo(x + 4.5, y); ctx.lineTo(x, y + 4.5); ctx.lineTo(x - 4.5, y); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (w > 150) { ctx.fillStyle = this.ink; ctx.font = '500 9px "IBM Plex Mono", monospace'; ctx.fillText(a.key, x + 7, y + 3); }
    }
    const p = this.plane;
    ctx.save(); ctx.translate(p.x_m * sx, p.y_m * sy); ctx.rotate(p.heading_rad);
    ctx.fillStyle = '#2A2F33'; ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-4, -5); ctx.lineTo(-2, 0); ctx.lineTo(-4, 5); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // ---------- research figures (shared with the simple site) ----------
  // Phugoid: the slow exchange of height and speed after a disturbance, a lightly damped oscillation.
  // Height deviation h(t) = e^(−ζωt) cos(ωt) (orange) and speed deviation v(t) = e^(−ζωt) sin(ωt) (grey), a quarter period apart.
  buildPhugoidFigure() {
    const dampingRatio = 0.12, omega_radps = 1, time_s = 26;
    let heightPath = '', speedPath = '';
    for (let k = 0; k <= 140; k++) {
      const t_s = k / 140 * time_s, envelope = Math.exp(-dampingRatio * omega_radps * t_s);
      const x = 10 + k / 140 * 260;
      const yHeight = 80 - 54 * envelope * Math.cos(omega_radps * t_s), ySpeed = 80 - 54 * envelope * Math.sin(omega_radps * t_s);
      heightPath += (k ? 'L' : 'M') + x.toFixed(1) + ' ' + yHeight.toFixed(1) + ' ';
      speedPath += (k ? 'L' : 'M') + x.toFixed(1) + ' ' + ySpeed.toFixed(1) + ' ';
    }
    return [{ d: speedPath, stroke: '#2A2A26', op: 0.4 }, { d: heightPath, stroke: '#A8501F', op: 1 }];
  }

  // Path planning: a smooth path threading the gaps between obstacles to a goal.
  // Path: y(x) = 80 − 28·sin(2π(x − 14)/100); obstacles sit on the opposite side of each crest and trough.
  buildPlanningFigure() {
    const obstacles = [[39, 108, 14], [89, 52, 14], [139, 108, 14], [189, 52, 14], [239, 108, 14]];
    const goal = [268, 72];
    let d = '';
    for (let x = 14; x <= 264; x += 2) {
      const y = 80 - 28 * Math.sin(2 * Math.PI * (x - 14) / 100) * Math.min(1, (264 - x) / 30);
      d += (x === 14 ? 'M' : 'L') + x + ' ' + y.toFixed(1) + ' ';
    }
    const discs = obstacles.map((o) => {
      const pts = [];
      for (let q = 0; q < 24; q++) { const a = q / 24 * 6.2832; pts.push((o[0] + o[2] * Math.cos(a)).toFixed(1) + ',' + (o[1] + o[2] * Math.sin(a)).toFixed(1)); }
      return { pts: pts.join(' '), fill: 'rgba(42,42,38,0.16)' };
    });
    const flag = { pts: [goal[0], goal[1] - 8, goal[0] + 7, goal[1], goal[0], goal[1] + 8, goal[0] - 7, goal[1]].reduce((s, v, i) => s + (i % 2 ? ',' : (i ? ' ' : '')) + v, ''), fill: '#A8501F' };
    return { paths: [{ d: d, stroke: '#A8501F', op: 1 }], tris: discs.concat([flag]) };
  }

  buildFigures() {
    const syncPaths = [];
    const phases = [-2.4, -1.2, 0.3, 1.5, 2.6];
    for (let i = 0; i < phases.length; i++) {
      let d = '';
      for (let x = 0; x <= 280; x += 4) {
        const y = 80 - 46 * Math.sin(x * 0.065 + phases[i] * Math.exp(-x / 80));
        d += (x ? 'L' : 'M') + x + ' ' + y.toFixed(1) + ' ';
      }
      syncPaths.push({ d: d, stroke: i === 2 ? '#A8501F' : '#2A2A26', op: i === 2 ? 1 : 0.4 });
    }
    const formPaths = [], formTris = [];
    const leaderAt = (s) => [24 + s * 220, 84 + 30 * Math.sin(s * 5.5)];
    const headingAt = (s) => Math.atan2(30 * 5.5 * Math.cos(s * 5.5), 220);
    for (let i = 0; i < 7; i++) {
      const rank = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
      const slotBack = -rank * 16, slotSide = side * rank * 13;
      const scatterBack = (this.hash(i + 1) - 0.5) * 70, scatterSide = (this.hash(i + 9) - 0.5) * 100;
      let d = '', end = null, endHeading = 0;
      for (let k = 0; k <= 50; k++) {
        const s = k / 50, settle = 1 - Math.exp(-5 * s);
        const back = i ? scatterBack * (1 - settle) + slotBack * settle : 0;
        const lat = i ? scatterSide * (1 - settle) + slotSide * settle : 0;
        const q = leaderAt(s), th = headingAt(s), c = Math.cos(th), sn = Math.sin(th);
        const x = q[0] + c * back - sn * lat, y = q[1] + sn * back + c * lat;
        d += (k ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1) + ' ';
        end = [x, y]; endHeading = th;
      }
      formPaths.push({ d: d, stroke: i ? '#2A2A26' : '#A8501F', op: i ? 0.35 : 1 });
      const c = Math.cos(endHeading), sn = Math.sin(endHeading), sz = 6;
      const pts = [
        [end[0] + c * sz, end[1] + sn * sz],
        [end[0] - c * sz * 0.6 - sn * sz * 0.55, end[1] - sn * sz * 0.6 + c * sz * 0.55],
        [end[0] - c * sz * 0.6 + sn * sz * 0.55, end[1] - sn * sz * 0.6 - c * sz * 0.55]
      ].map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ');
      formTris.push({ pts: pts, fill: i ? '#2A2A26' : '#A8501F' });
    }
    const vdpPaths = [];
    const starts = [[0.1, 0], [2.4, 2.9]];
    for (let j = 0; j < starts.length; j++) {
      let x = starts[j][0], y = starts[j][1], d = '';
      for (let k = 0; k < 2400; k++) {
        if (k % 4 === 0) { const X = 140 + x * 46, Y = 80 - y * 22; d += (k ? 'L' : 'M') + X.toFixed(1) + ' ' + Y.toFixed(1) + ' '; }
        const dx = y, dy = (1 - x * x) * y - x;
        x += dx * 0.01; y += dy * 0.01;
      }
      vdpPaths.push({ d: d, stroke: j ? '#2A2A26' : '#A8501F', op: j ? 0.45 : 1 });
    }
    const planning = this.buildPlanningFigure();
    return { syncPaths: syncPaths, formPaths: formPaths, formTris: formTris, vdpPaths: vdpPaths, phugoidPaths: this.buildPhugoidFigure(), planPaths: planning.paths, planShapes: planning.tris };
  }

  contourTexture(i) {
    const cx = Math.round(20 + 60 * this.hash(i + 3)), cy = Math.round(20 + 60 * this.hash(i + 5));
    return 'repeating-radial-gradient(circle at ' + cx + '% ' + cy + '%, transparent 0 14px, rgba(201,207,190,0.12) 14px 15px)';
  }

  renderVals() {
    const st = this.state, narrow = st.narrow;
    const sel = st.selectedId ? this.airportById(st.selectedId) : null;
    const panel = st.panelId ? this.airportById(st.panelId) : null;
    const prompt = st.promptId ? this.airportById(st.promptId) : null;
    const note = st.noteId ? this.fieldNotes.filter((n) => n.id === st.noteId)[0] : null;
    const noteNumber = note ? this.fieldNotes.indexOf(note) + 1 : 0;
    const landedOrParked = st.mode === 'parked' || st.mode === 'landed';
    const photoIdx = st.photoIndex;
    return {
      stageRef: this.stageRef, canvasRef: this.canvasRef, miniRef: this.miniRef, panelRef: this.panelRef,
      topBarRef: this.topBarRef, miniBoxRef: this.miniBoxRef, cardRef: this.cardRef, promptRef: this.promptRef, hintRef: this.hintRef, noteRef: this.noteRef, guideRef: this.guideRef,
      onKeyDown: this.onKeyDown, onKeyUp: this.onKeyUp, onBlur: this.onBlur,
      onPointerDown: this.onPointerDown, onPointerMove: this.onPointerMove, onPointerUp: this.onPointerUp,
      wide: !narrow, narrow: narrow,
      barPad: narrow ? '12px' : '16px 18px',
      navItems: this.airports.map((a) => ({
        key: a.key, label: this.shortLabels[a.id], name: a.name,
        bg: st.panelId === a.id ? 'rgba(168,80,31,0.12)' : 'transparent',
        open: () => this.openPanel(a.id)
      })),
      menuOpen: st.menuOpen, toggleMenu: this.toggleMenu,
      hasSelection: !!sel, selName: sel ? sel.name : '', selKicker: sel ? 'AIRPORT ' + sel.key : '', selBlurb: sel ? sel.blurb : '',
      cardTop: narrow ? '76px' : '96px',
      clearSelection: this.clearSelection, enterSelected: this.enterSelected, flySelected: this.flySelected,
      showLandPrompt: !!prompt && !st.panelId,
      promptText: prompt ? (narrow ? prompt.name.toUpperCase() : 'OVER ' + prompt.name.toUpperCase()) : '',
      landKey: narrow ? 'TAP' : '↓',
      landNow: this.landNow,
      promptBottom: narrow ? '176px' : '28px',
      showTakeoffHint: landedOrParked && !st.panelId && !sel && !st.guideOpen,
      takeoffHint: narrow ? 'Push the stick or tap the map to take off' : 'Press ↑ to take off · or click the map',
      hasToast: !!st.toast, toastText: st.toast || '', toastTop: narrow ? '128px' : '96px',
      hasNote: !!note && !st.panelId, noteKicker: note ? 'FACT ' + noteNumber + ' OF ' + this.fieldNotes.length : '',
      noteTitle: note ? note.title : '', noteText: note ? note.text : '', closeNote: this.closeNote,
      noteLeft: narrow ? '12px' : '18px', noteRight: narrow ? '12px' : 'auto', noteTop: narrow ? '76px' : 'auto', noteBottom: narrow ? 'auto' : '28px', noteWidth: narrow ? 'auto' : '340px',
      guideOpen: st.guideOpen && !st.panelId, closeGuide: this.closeGuide,
      guideLeft: narrow ? '12px' : '18px', guideRight: narrow ? '12px' : 'auto', guideBottom: narrow ? '176px' : '28px', guideWidth: narrow ? 'auto' : '360px',
      miniRight: narrow ? '12px' : '18px', miniTop: narrow ? '72px' : 'auto', miniBottom: narrow ? 'auto' : '22px',
      miniWidth: narrow ? '132px' : '240px', miniHeight: narrow ? '91px' : '165px',
      logbook: narrow ? st.visited.length + '/' + this.airports.length + ' VISITED' : 'VISITED ' + st.visited.length + ' OF ' + this.airports.length + ' · FACTS ' + st.discovered.length + ' OF ' + this.fieldNotes.length,
      panelOpen: !!panel, panelName: panel ? panel.name : '', panelKicker: panel ? 'AIRPORT ' + panel.key : '',
      panelBg: panel ? panel.panelBg : '#2F3B35', panelInk: panel ? panel.panelInk : '#F3EEE1',
      pLeft: narrow ? '0px' : 'auto', pRight: narrow ? '0px' : '16px', pTop: narrow ? '26%' : '16px', pBottom: narrow ? '0px' : '16px',
      pWidth: narrow ? 'auto' : '460px', pRadius: narrow ? '12px 12px 0 0' : '12px',
      pTransform: st.panelShown ? 'translate(0, 0)' : (narrow ? 'translate(0, 105%)' : 'translate(110%, 0)'),
      pLeftTransform: st.panelShown ? 'translate(0, 0)' : 'translate(-110%, 0)',
      dualPanels: !!panel && panel.id === 'research' && !narrow && st.dualWidth,
      pTransition: this.reduceMotion ? 'none' : 'transform 380ms cubic-bezier(.2,.7,.2,1)',
      closePanel: this.closePanel,
      panelHome: st.panelId === 'home', panelResearch: st.panelId === 'research', panelHangar: st.panelId === 'hangar',
      panelNature: st.panelId === 'nature', panelSummit: st.panelId === 'summit', panelSignal: st.panelId === 'signal',
      whereNext: this.airports.filter((a) => a.id !== 'home').map((a) => ({ key: a.key, name: a.name, fly: () => this.flyTo(a.id) })),
      syncPaths: this.figs.syncPaths, formPaths: this.figs.formPaths, formTris: this.figs.formTris, vdpPaths: this.figs.vdpPaths,
      photos: this.photoSlots.map((p, i) => ({
        span: p.span, ratio: p.ratio, radius: p.radius, number: String(i + 1).padStart(2, '0'),
        label: 'Open photo ' + (i + 1), texture: this.contourTexture(i),
        open: () => this.setState({ photoIndex: i })
      })),
      photoOpen: photoIdx >= 0,
      bigTexture: this.contourTexture(Math.max(photoIdx, 0)),
      bigSpecies: photoIdx >= 0 ? this.photoSlots[photoIdx].species : '',
      bigPlace: photoIdx >= 0 ? this.photoSlots[photoIdx].place : '',
      prevPhoto: this.prevPhoto, nextPhoto: this.nextPhoto, closePhoto: this.closePhoto
    };
  }

  // ---------- page interface (plain DOM) ----------
  // The simulation above never touches the DOM directly except through these methods.

  setState(update) {
    const patch = typeof update === 'function' ? update(this.state) : update;
    if (!patch) return;
    Object.assign(this.state, patch);
    if (this.renderQueued) return;
    this.renderQueued = true;
    Promise.resolve().then(() => { this.renderQueued = false; this.renderUi(); });
  }

  attachDom() {
    const byId = (id) => document.getElementById(id);
    this.stageRef(byId('stage'));
    this.canvasRef(byId('mapCanvas'));
    this.miniRef(byId('miniCanvas'));
    this.uiEls.topBar = byId('topBar');
    this.uiEls.mini = byId('miniBox');
    this.regions = { nav: byId('navArea'), card: byId('cardArea'), prompt: byId('promptArea'), toast: byId('toastArea'), note: byId('noteArea'), guide: byId('guideArea') };
    this.panelEl = byId('panel');
    this.panelLeftEl = byId('panelLeft');
    this.simpleBigEl = byId('simpleBig');
    this.logbookEl = byId('logbook');
    let savedAircraft = 'prop';
    try { savedAircraft = localStorage.getItem('aryanSiteAircraft') || 'prop'; } catch (e) { /* storage blocked */ }
    this.aircraft = savedAircraft === 'jet' ? 'jet' : 'prop';
    document.querySelectorAll('.planePick button').forEach((b) => {
      const on = b.dataset.kind === this.aircraft;
      b.classList.toggle('isActive', on); b.setAttribute('aria-pressed', String(on));
    });
    const stage = this.stageEl, canvas = this.cv.main;
    stage.addEventListener('keydown', this.onKeyDown);
    stage.addEventListener('keyup', this.onKeyUp);
    stage.addEventListener('focusout', this.onBlur);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    stage.addEventListener('click', (e) => this.handleAction(e));
  }

  handleAction(e) {
    const el = e.target.closest('[data-action]');
    if (!el || !this.stageEl.contains(el)) return;
    const action = el.dataset.action, arg = el.dataset.arg;
    if (action === 'openSection') this.openPanel(arg);
    else if (action === 'flyTo') this.flyTo(arg);
    else if (action === 'openPhoto') this.setState({ photoIndex: Number(arg) });
    else if (typeof this[action] === 'function') this[action]();
  }

  setRegion(name, html) {
    const el = this.regions[name];
    if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
    el.hidden = html === '';
    return html === '' ? null : el.firstElementChild;
  }

  renderUi() {
    if (!this.regions) return;
    const v = this.renderVals(), st = this.state, esc = escapeHtml;
    this.stageEl.classList.toggle('isNarrow', v.narrow);
    // The minimap steps aside while the menu is open, and on phones also while a fact card is open, so they never overlap.
    this.stageEl.classList.toggle('menuIsOpen', !!this.state.menuOpen || (v.narrow && (!!this.state.noteId || this.state.simpleBig)));

    let nav = '';
    if (v.wide) {
      nav = '<nav class="nav" aria-label="All sections">' +
        this.airports.map((a) => `<button type="button" class="navItem${st.panelId === a.id ? ' isActive' : ''}" data-action="openSection" data-arg="${a.id}"><span class="key">${a.key}</span> ${this.shortLabels[a.id]}</button>`).join('') +
        '<span class="navRule" aria-hidden="true"></span><a class="navSimple" href="simple/" data-goatcounter-click="simple-version-menu">SIMPLE VERSION ↗</a></nav>';
    } else {
      nav = `<div class="navNarrowRow"><a class="navSimpleChip" href="simple/" data-goatcounter-click="simple-version-chip">SIMPLE</a><button type="button" class="menuButton" data-action="toggleMenu" aria-expanded="${st.menuOpen}">MENU</button></div>`;
      if (st.menuOpen) {
        nav += '<nav class="menuList" aria-label="All sections">' +
          this.airports.map((a) => `<button type="button" class="menuItem" data-action="openSection" data-arg="${a.id}"><span class="key">${a.key}</span>  ${esc(a.name)}</button>`).join('') +
          '<a class="menuSimple" href="simple/">SIMPLE VERSION (NO FLYING) ↗</a></nav>';
      }
    }
    this.setRegion('nav', nav);

    let card = '';
    if (v.hasSelection) {
      card = `<div class="selectCard" role="dialog" aria-label="${esc(v.selName)}">
        <div class="cardHead"><span><span class="accent">${esc(v.selKicker)}</span></span><button type="button" class="iconButton" data-action="clearSelection" aria-label="Close">×</button></div>
        <div class="cardBody"><div class="cardTitle">${esc(v.selName)}</div><p>${esc(v.selBlurb)}</p>
        <div class="buttonRow"><button type="button" class="btnDark" data-action="enterSelected">OPEN SECTION</button><button type="button" class="btnLine" data-action="flySelected">FLY THERE</button></div></div></div>`;
    }
    this.uiEls.card = this.setRegion('card', card);

    let prompt = '';
    if (v.showLandPrompt) prompt = `<div class="prompt"><span class="diamond" aria-hidden="true"></span><span class="promptText">${esc(v.promptText)}</span><button type="button" class="btnDark" data-action="landNow">LAND <span class="keycap">${esc(v.landKey)}</span></button></div>`;
    else if (v.showTakeoffHint) prompt = `<div class="hint">${esc(v.takeoffHint)}</div>`;
    const promptEl = this.setRegion('prompt', prompt);
    this.uiEls.prompt = v.showLandPrompt ? promptEl : null;
    this.uiEls.hint = !v.showLandPrompt && v.showTakeoffHint ? promptEl : null;

    this.setRegion('toast', v.hasToast ? `<div class="toast" role="status">${esc(v.toastText)}</div>` : '');

    let note = '';
    if (v.hasNote) {
      note = `<div class="factCard" role="status"><div class="cardHead"><span class="accent">${esc(v.noteKicker)}</span><button type="button" class="iconButton" data-action="closeNote" aria-label="Close fact">×</button></div>
        <div class="cardBody"><div class="factTitle">${esc(v.noteTitle)}</div><p>${esc(v.noteText)}</p></div></div>`;
    }
    this.uiEls.note = this.setRegion('note', note);

    let guide = '';
    if (v.guideOpen) {
      const rows = [['← → / A D', 'turn'], ['↑ / W', 'take off'], ['↓ / S', 'land on the runway below'], ['Space', 'back to the plane'], ['Click map', 'fly there and circle'], ['Click airport', 'open its card'], ['1 – 7', 'open a section directly']];
      const body = v.wide
        ? '<div class="guideGrid">' + rows.map((r) => `<span class="guideKey">${r[0]}</span><span>${r[1]}</span>`).join('') + '</div>'
        : '<p class="guideText">Push the stick to steer. Tap the map to fly there and circle. Tap an airport to open its section.</p>';
      guide = `<div class="guide"><div class="cardHead plain">CONTROLS</div>${body}<p class="guideText guideSimple">Not in the mood to fly? <a href="simple/" data-goatcounter-click="simple-version-guide">Open the simple version →</a></p><div class="guideFoot"><button type="button" class="btnLine small" data-action="closeGuide">GOT IT</button></div></div>`;
    }
    this.uiEls.guide = this.setRegion('guide', guide);

    if (this.logbookEl.textContent !== v.logbook) this.logbookEl.textContent = v.logbook;

    const panelEl = this.panelEl, leftEl = this.panelLeftEl;
    if (v.dualPanels) {
      if (leftEl.dataset.key !== 'research') { leftEl.innerHTML = this.panelLeftHtml(v); leftEl.dataset.key = 'research'; }
      leftEl.hidden = false;
      leftEl.setAttribute('aria-label', 'Publications');
      leftEl.style.top = Math.round(this.topBarBottom_px + 8) + 'px';
      leftEl.style.transform = v.pLeftTransform;
      leftEl.style.transition = v.pTransition;
      this.uiEls.panelLeft = leftEl;
    } else {
      leftEl.hidden = true; leftEl.dataset.key = ''; this.uiEls.panelLeft = null;
    }
    if (!v.panelOpen) {
      panelEl.hidden = true; panelEl.dataset.key = ''; this.uiEls.panel = null; this.panelWasOpen = false;
    } else {
      const key = st.panelId + '|' + st.photoIndex + '|' + v.narrow + '|' + v.dualPanels + '|' + st.researchTab;
      if (panelEl.dataset.key !== key) {
        // Redrawing removes the focused element (e.g. a tab); keep keyboard focus in the panel so Space still works.
        const hadFocus = panelEl.contains(document.activeElement) || document.activeElement === document.body;
        panelEl.innerHTML = this.panelHtml(v); panelEl.dataset.key = key;
        if (hadFocus && this.panelWasOpen) panelEl.focus({ preventScroll: true });
      }
      panelEl.hidden = false;
      panelEl.setAttribute('aria-label', v.panelName);
      panelEl.style.top = v.narrow ? '' : Math.round(this.topBarBottom_px + 8) + 'px';
      panelEl.style.transform = v.pTransform;
      panelEl.style.transition = v.pTransition;
      this.uiEls.panel = panelEl;
      if (!this.panelWasOpen) { this.panelWasOpen = true; panelEl.focus({ preventScroll: true }); }
    }
  }

  figureSvg(paths, tris, label) {
    const p = paths.map((q) => `<path d="${q.d}" stroke="${q.stroke}" opacity="${q.op}" fill="none" stroke-width="1.3"></path>`).join('');
    const t = (tris || []).map((q) => `<polygon points="${q.pts}" fill="${q.fill}"></polygon>`).join('');
    return `<svg class="figure" viewBox="0 0 280 160" role="img" aria-label="${label}">${p}${t}</svg>`;
  }

  // Publication list from siteContent, with my own name in bold.
  publicationsHtml(withLabel) {
    const list = siteContent.publications || [];
    if (!list.length) return '';
    const esc = escapeHtml, me = esc(siteContent.me || '');
    return (withLabel === false ? '' : '<div class="sectionLabel">PUBLICATIONS</div>') + '<div class="pubCards">' + list.map((p) => {
      const authors = me ? esc(p.authors).split(me).join(`<b>${me}</b>`) : esc(p.authors);
      const link = p.link ? `<a class="pubRead" href="${esc(p.link)}" target="_blank" rel="noopener">Read the paper ↗</a>` : '';
      return `<article class="pubCard"><div class="pubJournal">${esc(p.venue)} · ${esc(p.year)}</div><h3 class="pubTitle">${esc(p.title)}</h3><div class="pubAuthors">${authors}</div>${link}</article>`;
    }).join('') + '</div>';
  }

  // Panel header. side is 'single' (one panel), 'left' or 'right' (Research on wide screens).
  // The left panel has no back button; the right one closes both.
  panelHeadHtml(v, title, side, extra) {
    const esc = escapeHtml;
    const back = side === 'left' ? '' : `<button type="button" class="backButton" style="border-color:${v.panelInk};color:${v.panelInk}" data-action="closePanel">BACK TO THE PLANE${v.wide ? `<span class="keycap" style="border-color:${v.panelInk}">SPACE</span>` : ''}</button>`;
    return `<div class="panelHead" style="background:${v.panelBg};color:${v.panelInk}">
      <div class="panelTop"><span class="panelKicker">${esc(v.panelKicker)}</span>${back}</div>
      <h2 class="panelTitle">${esc(title)}</h2>${extra || ''}
      <svg class="panelCurve" viewBox="0 0 440 36" preserveAspectRatio="none" aria-hidden="true"><path d="M0,22 C90,4 180,36 270,18 C340,4 400,10 440,22 L440,36 L0,36 Z"></path></svg></div>`;
  }

  // Research content in two parts: publications, and topics.
  researchPubsHtml() {
    const esc = escapeHtml, links = siteContent.links;
    return this.publicationsHtml(false) +
      (links.papers ? `<a class="textLink" href="${esc(links.papers)}" target="_blank" rel="noopener">ALL PAPERS ON GOOGLE SCHOLAR ↗</a>` : '');
  }

  researchTopicsHtml() {
    const f = this.figs;
    return `<p>My research asks how coupled things fall into step, what keeps them stable, and how to make real aircraft fly the way the equations say.</p>
        <article class="topic">${this.figureSvg(f.phugoidPaths, null, 'A damped phugoid: height and speed oscillations dying away')}<h3>Fixed-wing flight dynamics &amp; control</h3><p>As an industrial researcher at Raphe mPhibr, I model fixed-wing aircraft and design control laws that hold across the whole flight envelope.</p><div class="tag">INDUSTRIAL RESEARCH</div></article>
        <article class="topic">${this.figureSvg(f.planPaths, f.planShapes, 'A path weaving between obstacles to a goal')}<h3>Path planning for UAVs</h3><p>Getting a drone to its goal through partly mapped 3D spaces, with conditions that guarantee collision-free flight.</p><div class="tag">IN PREPARATION</div></article>
        <article class="topic">${this.figureSvg(f.syncPaths, null, 'Five out-of-phase waves converging to one')}<h3>Synchronization</h3><p>Left alone, oscillators drift. Coupled, they share a rhythm. When does that rhythm appear, and when does it last?</p><div class="tag">PHYS. REV. E · 2025</div></article>
        <article class="topic">${this.figureSvg(f.formPaths, f.formTris, 'Seven scattered agents converging into a V formation')}<h3>Drone swarms</h3><p>Followers that simply synchronize with a leader. From equations to seven real quadcopters.</p><div class="tag">EPJ SPECIAL TOPICS · 2025</div></article>
        <article class="topic">${this.figureSvg(f.vdpPaths, null, 'Van der Pol trajectories settling onto a limit cycle')}<h3>Learning dynamics from data</h3><p>Can a neural network learn how a drone moves? Using the drone's symmetry, it needs far less data.</p><div class="tag">IISC BANGALORE · 2025</div></article>`;
  }

  // Left panel on wide screens: Research publications.
  panelLeftHtml(v) {
    return this.panelHeadHtml(v, 'Publications', 'left') + `<div class="panelBody">${this.researchPubsHtml()}</div>`;
  }

  panelHtml(v) {
    const esc = escapeHtml, st = this.state, links = siteContent.links;
    if (st.panelId === 'research') {
      if (v.dualPanels) return this.panelHeadHtml(v, 'Research topics', 'right') + `<div class="panelBody">${this.researchTopicsHtml()}</div>`;
      const pubs = st.researchTab !== 'topics';
      const tabs = `<div class="panelTabs" role="tablist" style="color:${v.panelInk}">
        <button type="button" role="tab" aria-selected="${pubs}" class="panelTab${pubs ? ' isActive' : ''}" data-action="showPubs">PUBLICATIONS</button>
        <button type="button" role="tab" aria-selected="${!pubs}" class="panelTab${pubs ? '' : ' isActive'}" data-action="showTopics">RESEARCH TOPICS</button></div>`;
      return this.panelHeadHtml(v, v.panelName, 'single', tabs) + `<div class="panelBody">${pubs ? this.researchPubsHtml() : this.researchTopicsHtml()}</div>`;
    }
    const head = this.panelHeadHtml(v, v.panelName, 'single');
    let body = '';
    if (st.panelId === 'home') {
      body = `<p class="lead">Hi, I'm Aryan, a physicist and researcher in flight dynamics and control.</p>
        <p>I work on how complex systems move and stay stable, from coupled oscillators and drone swarms to fixed-wing aircraft. As an industrial researcher at Raphe mPhibr, I develop flight dynamics models and control for fixed-wing aircraft.</p>
        <p>As a researcher, I bring nonlinear dynamics, stability theory and data-driven modelling to real flying systems, taking ideas from equations to flight tests. Alongside industry work, I study synchronization in coupled systems and path planning for autonomous drones.</p>
        <p>Outside work, I'm usually outdoors photographing wildlife.</p>
        <div class="facts"><span>EDUCATION</span><span>Physics, IISER Tirupati</span><span>NOW</span><span>Flight control, Raphe mPhibr</span></div>
        <a class="textLink" href="howItFlies/" data-goatcounter-click="how-it-flies-about">HOW THIS MAP FLIES: THE PHYSICS →</a>
        <div class="sectionLabel">OTHER SECTIONS</div><div class="nextList">` +
        this.airports.filter((a) => a.id !== 'home').map((a) => `<button type="button" class="nextItem" data-action="flyTo" data-arg="${a.id}"><span class="nextName"><span class="key">${a.key}</span>  ${esc(a.name)}</span><span class="nextGo">FLY THERE →</span></button>`).join('') + '</div>';
    } else if (st.panelId === 'hangar') {
      const projects = [
        ['Fixed-wing flight simulator', 'The aircraft model and the control laws flown inside it.', 'RAPHE MPHIBR', 'INDUSTRY'],
        ['A swarm of 7 drones', 'My thesis controller, flown on real quadcopters.', 'PROJECT 2', '2024'],
        ['TAGE: drone path planning', 'A planner that gets a drone to its goal through places it has only partly mapped, without crashing.', 'PROJECT 3', 'IN PREPARATION'],
        ['Swarmalators', 'Agents that flock in space while the chaotic dynamics inside them synchronize.', 'PROJECT 4', '2024'],
        ['Dalal AI', 'An open-source tool that splits a task across several AI models, with one model in charge.', 'PROJECT 5', 'OPEN SOURCE']
      ];
      body = '<div class="sheets">' +
        projects.map((p) => `<article class="sheet"><div class="sheetBody"><h3>${p[0]}</h3><p>${p[1]}</p></div><div class="sheetFoot"><span>${p[2]}</span><span>${p[3]}</span></div></article>`).join('') + '</div>';
    } else if (st.panelId === 'nature') {
      let big = '';
      if (st.photoIndex >= 0) {
        const p = this.photoSlots[st.photoIndex];
        const frame = p.src ? `<img class="bigPhoto" src="${esc(p.src)}" alt="${esc(p.alt)}">` : `<div class="bigPhoto placeholder" style="background-image:${this.contourTexture(st.photoIndex)}">[YOUR PHOTOGRAPH]</div>`;
        big = `<div class="bigView">${frame}<div class="bigFoot"><div><div class="species">${esc(p.species)}</div><div class="place">${esc(p.place)}</div></div>
          <div class="buttonRow"><button type="button" class="iconButton boxed" data-action="prevPhoto" aria-label="Previous photo">←</button><button type="button" class="iconButton boxed" data-action="nextPhoto" aria-label="Next photo">→</button><button type="button" class="iconButton boxed" data-action="closePhoto" aria-label="Close large view">×</button></div></div></div>`;
      }
      body = `<p>When I'm not modelling motion, I'm outside photographing it.</p>${big}<div class="photoGrid">` +
        this.photoSlots.map((p, i) => {
          const inner = p.src ? `<img src="${esc(p.src)}" alt="${esc(p.alt)}" loading="lazy">` : `<span class="photoNumber">PHOTO ${String(i + 1).padStart(2, '0')}</span>`;
          return `<button type="button" class="photoTile" data-action="openPhoto" data-arg="${i}" aria-label="Open photo ${i + 1}" style="grid-column:span ${p.span};aspect-ratio:${p.ratio};border-radius:${p.radius};background-image:${p.src ? 'none' : this.contourTexture(i)}">${inner}</button>`;
        }).join('') + '</div>';
    } else if (st.panelId === 'summit') {
      body = `<p>What I do when I'm not working.</p>
        <svg class="wave" viewBox="0 0 440 150" role="img" aria-label="Hobbies: ${esc((siteContent.hobbies || []).join(', '))}"><path id="summitWave" d="M0,110 C80,30 160,30 230,80 S360,140 440,60" fill="none" stroke="#2A2A26" stroke-width="1" opacity="0.25"></path><text><textPath href="#summitWave" startOffset="2%">${esc((siteContent.hobbies || []).join(' · '))}</textPath></text></svg>` +
        `<p>${esc(siteContent.hobbiesNote || '')}</p>`;
    } else if (st.panelId === 'notes') {
      const posts = siteContent.posts || [];
      body = '<p>Write-ups on how things work, starting with this website.</p><div class="noteList">' +
        posts.map((n) => `<a class="noteItem" href="${esc(n.href)}" data-goatcounter-click="note-${esc(n.id)}"><span class="noteDate">${esc(n.date)}</span><span class="noteTitle">${esc(n.title)}</span><span class="noteSummary">${esc(n.summary)}</span><span class="noteRead">READ →</span></a>`).join('') + '</div>';
    } else if (st.panelId === 'signal') {
      const rows = [['GITHUB', links.github, '↗'], ['LINKEDIN', links.linkedin, '↗'], ['ORCID', links.orcid, '↗'], ['CV (PDF)', links.cvPdf, '↓']].filter((r) => r[1]);
      body = `<p class="lead">Get in touch.</p><a class="email" href="mailto:${esc(siteContent.email)}">${esc(siteContent.email)}</a><div class="linkList">` +
        rows.map((r) => `<a href="${esc(r[1])}"${r[2] === '↗' ? ' target="_blank" rel="noopener"' : ''}>${r[0]} <span>${r[2]}</span></a>`).join('') + '</div>';
    }
    return head + `<div class="panelBody">${body}</div>`;
  }
}

// ---------- start ----------
function startFlightWorld() {
  const app = new FlightWorld();
  // Photographs and texts come from siteContent.js.
  app.photoSlots = app.photoSlots.map((slot, i) => {
    const p = siteContent.photos[i] || {};
    return Object.assign({}, slot, { src: p.src || '', species: p.species || '[Species]', place: p.place || '[Place · year]', alt: p.alt || p.species || 'Wildlife photograph' });
  });
  const hidden = app.fieldNotes.filter((n) => n.id === 'lostFrame')[0];
  if (hidden && siteContent.hiddenPhoto.caption) hidden.text = siteContent.hiddenPhoto.caption;
  app.attachDom();
  app.renderUi();
  const begin = () => {
    app.componentDidMount();
    const loading = document.getElementById('loading');
    if (loading) loading.hidden = true;
  };
  // Wait briefly for the web fonts, so the lettering painted into the map uses them.
  const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  Promise.race([fontsReady, new Promise((resolve) => setTimeout(resolve, 1500))]).then(() => setTimeout(begin, 30));
}

document.addEventListener('DOMContentLoaded', startFlightWorld);
