// © 2026 Aryan Patel. All rights reserved. No copying, reuse or adaptation without written permission. See LICENSE.
// Aryan Patel — simple version of the site (no flying).
// Live figures: Kuramoto-style formation in the hero, an aircraft on a curved path, and potential flow past a Joukowski airfoil.
// Naming: values with physical units carry a unit suffix (pitch_rad, period_s).

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

class SimpleSite {
  constructor() {
    this.props = {};
    // Gallery layout. The photographs themselves come from js/siteContent.js.
    this.photos = [
      { src: '', species: '[Species]', place: '[Place · year]', alt: '', span: 12, ratio: '21 / 9', radius: '28px 28px 50% 50% / 28px 28px 16% 16%', offset: '0px' },
      { src: '', species: '[Species]', place: '[Place · year]', alt: '', span: 5, ratio: '4 / 5', radius: '200px 28px 200px 28px', offset: '0px' },
      { src: '', species: '[Species]', place: '[Place · year]', alt: '', span: 7, ratio: '28 / 25', radius: '28px 180px 28px 28px', offset: '0px' },
      { src: '', species: '[Species]', place: '[Place · year]', alt: '', span: 4, ratio: '1 / 1', radius: '28px', offset: '0px' },
      { src: '', species: '[Species]', place: '[Place · year]', alt: '', span: 4, ratio: '1 / 1', radius: '50%', offset: '56px' },
      { src: '', species: '[Species]', place: '[Place · year]', alt: '', span: 4, ratio: '1 / 1', radius: '28px 28px 120px 28px', offset: '0px' },
      { src: '', species: '[Species]', place: '[Place · year]', alt: '', span: 7, ratio: '3 / 2', radius: '160px 28px 28px 28px', offset: '0px' },
      { src: '', species: '[Species]', place: '[Place · year]', alt: '', span: 5, ratio: '15 / 14', radius: '28px 28px 28px 160px', offset: '0px' }
    ];
    this.state = { openIndex: -1 };
    this.cv = {};
    this.heroRef = (el) => { this.cv.hero = el; };
    this.flightRef = (el) => { this.cv.flight = el; };
    this.flowRef = (el) => { this.cv.flow = el; };
    this.lightboxRef = (el) => { if (el) el.focus(); };
    this.hero = {};
    this.flight = { t: 0 };
    this.flow = {};
    this.figs = this.buildFigures();
    this.closeLightbox = () => this.setState({ openIndex: -1 });
    this.prevPhoto = () => this.setState((st) => ({ openIndex: (st.openIndex - 1 + this.photos.length) % this.photos.length }));
    this.nextPhoto = () => this.setState((st) => ({ openIndex: (st.openIndex + 1) % this.photos.length }));
    this.onLightboxKey = (e) => {
      if (e.key === 'Escape') this.closeLightbox();
      else if (e.key === 'ArrowLeft') this.prevPhoto();
      else if (e.key === 'ArrowRight') this.nextPhoto();
    };
  }

  componentDidMount() { this.startLoop(); }
  componentWillUnmount() { cancelAnimationFrame(this.raf); clearTimeout(this.wait); }
  componentDidUpdate(prev) {
    if (prev.animate !== this.props.animate) { cancelAnimationFrame(this.raf); this.startLoop(); }
  }

  startLoop() {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.still = reduce || this.props.animate === false;
    this.last = performance.now();
    if (this.still) {
      this.wait = setTimeout(() => {
        for (let i = 0; i < 600; i++) { this.drawHero(1 / 60); this.drawFlow(1 / 60); }
        this.flight.t = 9; this.drawFlight(0);
      }, 120);
      return;
    }
    const tick = (now) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.drawHero(dt); this.drawFlight(dt); this.drawFlow(dt);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  fit(el) {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return null;
    const d = window.devicePixelRatio || 1;
    const pw = Math.round(r.width * d), ph = Math.round(r.height * d);
    let fresh = false;
    if (el.width !== pw || el.height !== ph) { el.width = pw; el.height = ph; fresh = true; }
    const ctx = el.getContext('2d');
    ctx.setTransform(d, 0, 0, d, 0, 0);
    return { ctx: ctx, w: r.width, h: r.height, fresh: fresh };
  }

  drawTriangle(ctx, x, y, heading, size, color) {
    const c = Math.cos(heading), s = Math.sin(heading);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + c * size, y + s * size);
    ctx.lineTo(x - c * size * 0.6 - s * size * 0.55, y - s * size * 0.6 + c * size * 0.55);
    ctx.lineTo(x - c * size * 0.6 + s * size * 0.55, y - s * size * 0.6 - c * size * 0.55);
    ctx.closePath();
    ctx.fill();
  }

  drawHero(dt) {
    const f = this.fit(this.cv.hero);
    if (!f) return;
    const ctx = f.ctx, w = f.w, h = f.h, s = this.hero;
    const agentCount = 13;
    if (f.fresh || !s.x) {
      s.x = []; s.y = []; s.heading = []; s.omega = []; s.t = 0;
      for (let i = 0; i < agentCount; i++) {
        s.x.push(Math.random() * w); s.y.push(Math.random() * h);
        s.heading.push(Math.random() * 6.2832); s.omega.push((Math.random() - 0.5) * 1.4);
      }
      ctx.fillStyle = '#161A33'; ctx.fillRect(0, 0, w, h);
    }
    s.t += dt;
    const coupling = Math.min(3, s.t * 0.2);
    ctx.fillStyle = 'rgba(22,26,51,0.10)';
    ctx.fillRect(0, 0, w, h);
    const narrow = w < 760;
    const cx = narrow ? w * 0.5 : w * 0.7, cy = narrow ? h * 0.78 : h * 0.52;
    const ampX = Math.min(w * (narrow ? 0.35 : 0.2), 300), ampY = h * (narrow ? 0.1 : 0.22);
    const leaderAt = (t) => [cx + ampX * Math.sin(0.28 * t), cy + ampY * Math.sin(0.56 * t)];
    const p0 = leaderAt(s.t), p1 = leaderAt(s.t + 0.01);
    const lh = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), c = Math.cos(lh), sn = Math.sin(lh);
    const spacing = Math.max(18, Math.min(28, w * 0.018));
    for (let i = 0; i < agentCount; i++) {
      let slotX = p0[0], slotY = p0[1];
      if (i > 0) {
        const rank = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
        slotX = p0[0] - c * rank * spacing * 1.15 - sn * side * rank * spacing;
        slotY = p0[1] - sn * rank * spacing * 1.15 + c * side * rank * spacing;
      }
      const dx = slotX - s.x[i], dy = slotY - s.y[i], dist = Math.hypot(dx, dy);
      s.heading[i] += dt * (s.omega[i] + 0.6 * Math.sin(s.t * 1.3 + i) + coupling * 1.6 * Math.sin(Math.atan2(dy, dx) - s.heading[i]));
      const speed = 50 + coupling * Math.min(dist, 140) * 0.6;
      s.x[i] = (s.x[i] + speed * Math.cos(s.heading[i]) * dt + w) % w;
      s.y[i] = (s.y[i] + speed * Math.sin(s.heading[i]) * dt + h) % h;
      this.drawTriangle(ctx, s.x[i], s.y[i], s.heading[i], 7, i ? '#E8E4D8' : (this.props.accent ?? '#F2B179'));
    }
    ctx.fillStyle = '#161A33';
    ctx.fillRect(w - 214, h - 56, 190, 26);
    ctx.fillStyle = '#C9C4B6';
    ctx.font = '12px "IBM Plex Mono", monospace';
    ctx.fillText('coupling K = ' + coupling.toFixed(2), w - 204, h - 38);
    if (s.t > 34) {
      s.t = 0;
      for (let i = 0; i < agentCount; i++) { s.x[i] = Math.random() * w; s.y[i] = Math.random() * h; }
    }
  }

  // Flight path: altitude as a sum of two sines across the page width.
  flightPathY(x, w, h) {
    const phase = x / w * 2 * Math.PI;
    return h * 0.5 + h * 0.2 * Math.sin(1.15 * phase + 0.6) + h * 0.07 * Math.sin(2.7 * phase);
  }

  drawAircraft(ctx, x, y, pitch_rad, bank_rad, scale) {
    const ink = '#1B1B1B', shade = '#5A5650';
    const wingBehind = bank_rad < 0;
    const wingHalfSpan = 1.4 + 15 * Math.abs(Math.sin(bank_rad));
    ctx.save();
    ctx.translate(x, y); ctx.rotate(pitch_rad); ctx.scale(scale, scale);
    const drawWing = () => {
      ctx.fillStyle = wingBehind ? shade : ink;
      ctx.beginPath(); ctx.ellipse(1, 1.2, 8, wingHalfSpan, 0, 0, 6.2832); ctx.fill();
    };
    if (wingBehind) drawWing();
    ctx.fillStyle = shade;
    ctx.beginPath(); ctx.ellipse(-21, -0.6, 4.5, 1 + 5 * Math.abs(Math.sin(bank_rad)), 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(24, 0.5); ctx.bezierCurveTo(19, -4.5, 4, -5, -18, -2.5);
    ctx.lineTo(-25, -1.5); ctx.lineTo(-25, 1.2); ctx.bezierCurveTo(-8, 3.6, 14, 4, 24, 0.5);
    ctx.fill();
    ctx.beginPath(); ctx.moveTo(-15, -2.6); ctx.lineTo(-23, -12); ctx.lineTo(-27, -12); ctx.lineTo(-25, -1.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8C8878';
    ctx.beginPath(); ctx.ellipse(13, -3.1, 4, 1.5, -0.12, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = 'rgba(27,27,27,0.35)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(25.5, -6); ctx.lineTo(25.5, 7); ctx.stroke();
    if (!wingBehind) drawWing();
    ctx.restore();
  }

  drawFlight(dt) {
    const f = this.fit(this.cv.flight);
    if (!f) return;
    const ctx = f.ctx, w = f.w, h = f.h, s = this.flight;
    s.t += dt;
    const period_s = 24, margin = 90;
    const progress = (s.t % period_s) / period_s;
    const x = -margin + progress * (w + 2 * margin);
    const y = this.flightPathY(x, w, h);
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(27,27,27,0.14)'; ctx.lineWidth = 1; ctx.setLineDash([2, 7]);
    ctx.beginPath();
    for (let px = 0; px <= w; px += 6) {
      const py = this.flightPathY(px, w, h);
      if (px === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke(); ctx.setLineDash([]);
    const trailLength = Math.min(460, w * 0.42), segments = 48;
    ctx.lineWidth = 1.6;
    for (let k = 0; k < segments; k++) {
      const xa = x - trailLength * (1 - k / segments), xb = x - trailLength * (1 - (k + 1) / segments);
      ctx.strokeStyle = 'rgba(181,64,31,' + (0.75 * (k + 1) / segments).toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(xa, this.flightPathY(xa, w, h)); ctx.lineTo(xb, this.flightPathY(xb, w, h)); ctx.stroke();
    }
    const pitch_rad = Math.atan2(this.flightPathY(x + 1, w, h) - y, 1);
    const bank_rad = 0.5 * Math.sin(0.6 * s.t);
    const scale = Math.max(0.8, Math.min(1.25, w / 1100));
    this.drawAircraft(ctx, x, y, pitch_rad, bank_rad, scale);
  }

  zetaVelocity(x, y, z) {
    const sx = x - z.cx, sy = y - z.cy;
    const s2r = sx * sx - sy * sy, s2i = 2 * sx * sy, m = s2r * s2r + s2i * s2i;
    const qr = z.r * z.r * s2r / m, qi = -z.r * z.r * s2i / m;
    const k = z.circulation / (2 * Math.PI * (sx * sx + sy * sy));
    return [1 - qr + sy * k, qi - sx * k];
  }

  spawnParticle(s, i, anywhere) {
    const z = s.z;
    for (let tries = 0; tries < 20; tries++) {
      s.px[i] = anywhere ? -3.6 + Math.random() * 7.2 : -3.6;
      s.py[i] = (Math.random() - 0.5) * 4.2;
      const dx = s.px[i] - z.cx, dy = s.py[i] - z.cy;
      if (dx * dx + dy * dy > z.r * z.r * 1.05) return;
    }
  }

  drawFlow(dt) {
    const f = this.fit(this.cv.flow);
    if (!f) return;
    const ctx = f.ctx, w = f.w, h = f.h, s = this.flow;
    const particleCount = 340;
    if (f.fresh || !s.px) {
      const cx = -0.09, cy = 0.09, r = Math.hypot(1 - cx, cy), beta = Math.atan2(cy, 1 - cx);
      s.z = { cx: cx, cy: cy, r: r, circulation: 4 * Math.PI * r * Math.sin(beta) };
      s.px = []; s.py = [];
      for (let i = 0; i < particleCount; i++) this.spawnParticle(s, i, true);
      ctx.fillStyle = '#0E2A47'; ctx.fillRect(0, 0, w, h);
    }
    const scale = Math.min(w / 8.5, h / 4.2);
    const ox = w < 760 ? w * 0.5 : w * 0.66, oy = h * 0.55;
    const mapZ = (x, y) => { const r2 = x * x + y * y; return [ox + scale * (x + x / r2), oy - scale * (y - y / r2)]; };
    ctx.fillStyle = 'rgba(14,42,71,0.08)'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(205,225,250,0.5)'; ctx.lineWidth = 0.8;
    ctx.beginPath();
    const z = s.z, steps = dt > 0 ? 2 : 0;
    for (let i = 0; i < particleCount; i++) {
      const a = mapZ(s.px[i], s.py[i]);
      for (let k = 0; k < steps; k++) {
        const v = this.zetaVelocity(s.px[i], s.py[i], z);
        s.px[i] += v[0] * 0.012; s.py[i] += v[1] * 0.012;
      }
      const b = mapZ(s.px[i], s.py[i]);
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
      const dx = s.px[i] - z.cx, dy = s.py[i] - z.cy;
      if (s.px[i] > 3.6 || dx * dx + dy * dy < z.r * z.r * 1.001) this.spawnParticle(s, i, false);
    }
    ctx.stroke();
    ctx.fillStyle = '#E8F0FA';
    ctx.beginPath();
    for (let k = 0; k <= 160; k++) {
      const phi = k / 160 * 6.2832, p = mapZ(z.cx + z.r * Math.cos(phi), z.cy + z.r * Math.sin(phi));
      if (k === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
    }
    ctx.fill();
  }

  hash(i) { const v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); }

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
      syncPaths.push({ d: d, stroke: i === 2 ? '#B5401F' : '#1B1B1B', op: i === 2 ? 1 : 0.4 });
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
        const p = leaderAt(s), th = headingAt(s), c = Math.cos(th), sn = Math.sin(th);
        const x = p[0] + c * back - sn * lat, y = p[1] + sn * back + c * lat;
        d += (k ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1) + ' ';
        end = [x, y]; endHeading = th;
      }
      formPaths.push({ d: d, stroke: i ? '#1B1B1B' : '#B5401F', op: i ? 0.35 : 1 });
      const c = Math.cos(endHeading), sn = Math.sin(endHeading), sz = 6;
      const pts = [
        [end[0] + c * sz, end[1] + sn * sz],
        [end[0] - c * sz * 0.6 - sn * sz * 0.55, end[1] - sn * sz * 0.6 + c * sz * 0.55],
        [end[0] - c * sz * 0.6 + sn * sz * 0.55, end[1] - sn * sz * 0.6 - c * sz * 0.55]
      ].map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ');
      formTris.push({ pts: pts, fill: i ? '#1B1B1B' : '#B5401F' });
    }
    const vdpPaths = [];
    const starts = [[0.1, 0], [2.4, 2.9]];
    for (let j = 0; j < starts.length; j++) {
      let x = starts[j][0], y = starts[j][1], d = '';
      for (let k = 0; k < 2400; k++) {
        if (k % 4 === 0) {
          const X = 140 + x * 46, Y = 80 - y * 22;
          d += (k ? 'L' : 'M') + X.toFixed(1) + ' ' + Y.toFixed(1) + ' ';
        }
        const dx = y, dy = (1 - x * x) * y - x;
        x += dx * 0.01; y += dy * 0.01;
      }
      vdpPaths.push({ d: d, stroke: j ? '#1B1B1B' : '#B5401F', op: j ? 0.45 : 1 });
    }
    const planning = this.buildPlanningFigure();
    return { syncPaths: syncPaths, formPaths: formPaths, formTris: formTris, vdpPaths: vdpPaths, phugoidPaths: this.buildPhugoidFigure(), planPaths: planning.paths, planShapes: planning.tris };
  }

  contourTexture(i) {
    const cx = Math.round(20 + 60 * this.hash(i + 3)), cy = Math.round(20 + 60 * this.hash(i + 5));
    return 'repeating-radial-gradient(circle at ' + cx + '% ' + cy + '%, transparent 0 22px, rgba(232,228,216,0.07) 22px 23px)';
  }

  renderVals() {
    const total = this.photos.length;
    const photos = this.photos.map((p, i) => ({
      src: p.src, alt: p.alt || p.species, species: p.species,
      hasSrc: !!p.src, noSrc: !p.src,
      span: p.span, ratio: p.ratio, radius: p.radius, offset: p.offset,
      number: String(i + 1).padStart(2, '0'),
      label: 'Open photo ' + (i + 1) + ': ' + p.species,
      texture: this.contourTexture(i),
      open: () => this.setState({ openIndex: i })
    }));
    const open = this.state.openIndex;
    const cur = open >= 0 ? this.photos[open] : this.photos[0];
    return {
      accent: this.props.accent ?? '#F2B179',
      heroRef: this.heroRef, flightRef: this.flightRef, flowRef: this.flowRef, lightboxRef: this.lightboxRef,
      syncPaths: this.figs.syncPaths, formPaths: this.figs.formPaths, formTris: this.figs.formTris, vdpPaths: this.figs.vdpPaths,
      photos: photos,
      lightboxOpen: open >= 0,
      lbHasSrc: !!cur.src, lbNoSrc: !cur.src, lbSrc: cur.src, lbAlt: cur.alt || cur.species,
      lbSpecies: cur.species, lbPlace: cur.place,
      lbCounter: String(Math.max(open, 0) + 1).padStart(2, '0') + ' / ' + String(total).padStart(2, '0'),
      lbTexture: this.contourTexture(Math.max(open, 0)),
      closeLightbox: this.closeLightbox, prevPhoto: this.prevPhoto, nextPhoto: this.nextPhoto, onLightboxKey: this.onLightboxKey
    };
  }

  // ---------- page interface (plain DOM) ----------
  setState(update) {
    const patch = typeof update === 'function' ? update(this.state) : update;
    if (!patch) return;
    Object.assign(this.state, patch);
    this.renderLightbox();
  }


  // Publication list from siteContent, with my own name in bold.
  fillPublications() {
    const list = siteContent.publications || [];
    if (!list.length) return;
    const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const me = esc(siteContent.me || '');
    document.getElementById('publicationList').innerHTML = list.map((p) => {
      const authors = me ? esc(p.authors).split(me).join(`<b style="font-weight: 600; color: #1B1B1B">${me}</b>`) : esc(p.authors);
      const link = p.link ? `<a href="${esc(p.link)}" target="_blank" rel="noopener" style="display: inline-flex; align-items: center; min-height: 40px; margin-top: 4px; font-family: 'IBM Plex Mono', monospace; font-size: 13px; color: #B5401F">Read the paper ↗</a>` : '';
      return `<article style="padding: 18px 22px 12px; border-left: 3px solid #B5401F; border-radius: 0 8px 8px 0; background: rgba(181,64,31,0.07)">
        <div style="font-family: 'IBM Plex Mono', monospace; font-size: 13px; font-weight: 600; color: #B5401F">${esc(p.venue)} · ${esc(p.year)}</div>
        <div style="margin-top: 8px; font-family: 'Fraunces', Georgia, serif; font-size: 23px; line-height: 1.3">${esc(p.title)}</div>
        <div style="margin-top: 6px; font-size: 16px; line-height: 1.5; color: #5A564E">${authors}</div>${link}</article>`;
    }).join('');
    document.getElementById('publications').hidden = false;
    if (siteContent.links.papers) { const a = document.getElementById('scholarLink'); a.href = siteContent.links.papers; a.hidden = false; }
  }

  attachDom() {
    const byId = (id) => document.getElementById(id);
    this.heroRef(byId('heroCanvas')); this.flightRef(byId('flightCanvas')); this.flowRef(byId('flowCanvas'));
    const pathsSvg = (paths) => paths.map((q) => `<path d="${q.d}" stroke="${q.stroke}" opacity="${q.op}" fill="none" stroke-width="1.3"></path>`).join('');
    byId('figSync').innerHTML = pathsSvg(this.figs.syncPaths);
    byId('figFormation').innerHTML = pathsSvg(this.figs.formPaths) + this.figs.formTris.map((t) => `<polygon points="${t.pts}" fill="${t.fill}"></polygon>`).join('');
    byId('figLimitCycle').innerHTML = pathsSvg(this.figs.vdpPaths);
    byId('figPhugoid').innerHTML = pathsSvg(this.figs.phugoidPaths);
    byId('figPlanning').innerHTML = this.figs.planShapes.map((t) => `<polygon points="${t.pts}" fill="${t.fill}"></polygon>`).join('') + pathsSvg(this.figs.planPaths);
    if (siteContent.hobbiesNote) byId('hobbiesNote').textContent = siteContent.hobbiesNote;
    const v = this.renderVals();
    byId('photoGrid').innerHTML = v.photos.map((p, i) => {
      const inner = p.hasSrc
        ? `<img class="photoInner" src="${escapeHtml(p.src)}" alt="${escapeHtml(p.alt)}" loading="lazy" style="display:block;width:100%;height:100%;object-fit:cover">`
        : `<span class="photoInner" style="display:flex;flex-direction:column;justify-content:flex-end;width:100%;height:100%;box-sizing:border-box;padding:22px 26px;background-image:${p.texture}"><span style="font-family:'IBM Plex Mono',monospace;font-size:12px;letter-spacing:0.08em;color:#B9C4B0">PHOTO ${p.number}</span><span style="margin-top:4px;font-family:'Fraunces',Georgia,serif;font-style:italic;font-size:22px;color:#E8E4D8">${escapeHtml(p.species)}</span></span>`;
      return `<button type="button" class="photoBtn" data-photo="${i}" aria-label="${escapeHtml(p.label)}" style="grid-column:span ${p.span};aspect-ratio:${p.ratio};border-radius:${p.radius};margin-top:${p.offset}">${inner}</button>`;
    }).join('');
    byId('photoGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-photo]'); if (b) this.setState({ openIndex: Number(b.dataset.photo) }); });
    const links = siteContent.links;
    this.fillPublications();
    const esc = escapeHtml;
    byId('noteList').innerHTML = (siteContent.posts || []).map((n) => `<a href="../${esc(n.href)}" data-goatcounter-click="note-${esc(n.id)}-simple" style="display: block; padding: 18px 22px 16px; border-left: 3px solid #B5401F; border-radius: 0 8px 8px 0; background: rgba(181,64,31,0.07); color: #1B1B1B; text-decoration: none">
        <div style="font-family: 'IBM Plex Mono', monospace; font-size: 13px; font-weight: 600; color: #B5401F">${esc(n.date)}</div>
        <div style="margin-top: 8px; font-family: 'Fraunces', Georgia, serif; font-size: 26px; line-height: 1.25">${esc(n.title)}</div>
        <div style="margin-top: 6px; font-size: 17px; line-height: 1.5; color: #5A564E">${esc(n.summary)}</div>
        <div style="margin-top: 10px; font-family: 'IBM Plex Mono', monospace; font-size: 13px; color: #B5401F">Read →</div></a>`).join('');
    const rows = [['GitHub ↗', links.github, true], ['LinkedIn ↗', links.linkedin, true], ['ORCID ↗', links.orcid, true], ['CV (PDF) ↓', links.cvPdf, false]].filter((r) => r[1]);
    byId('contactLinks').innerHTML = rows.map((r) => `<a href="${escapeHtml(r[1])}" style="color: #E8E4D8"${r[2] ? ' target="_blank" rel="noopener"' : ''}>${r[0]}</a>`).join('');
    if (links.cvPdf) byId('heroCv').href = links.cvPdf; else byId('heroCv').hidden = true;
    this.lightboxEl = byId('lightbox');
    this.lightboxEl.addEventListener('keydown', this.onLightboxKey);
    this.lightboxEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-action]');
      if (b && typeof this[b.dataset.action] === 'function') this[b.dataset.action]();
    });
  }

  renderLightbox() {
    const v = this.renderVals(), el = this.lightboxEl;
    if (!v.lightboxOpen) { el.hidden = true; el.innerHTML = ''; return; }
    const frame = v.lbHasSrc
      ? `<img src="${escapeHtml(v.lbSrc)}" alt="${escapeHtml(v.lbAlt)}" style="display:block;max-width:min(1200px,100%);max-height:72vh;object-fit:contain;border-radius:6px">`
      : `<div style="width:min(1200px,100%);height:64vh;border-radius:6px;background-color:#1E2A24;background-image:${v.lbTexture};display:flex;align-items:center;justify-content:center;font-family:'IBM Plex Mono',monospace;font-size:13px;color:#B9C4B0">[Your photograph appears here]</div>`;
    el.innerHTML = `<div style="width:100%;max-width:1200px;display:flex;justify-content:space-between;align-items:center;font-family:'IBM Plex Mono',monospace;font-size:13px;color:#B9C4B0"><span>${v.lbCounter}</span><button type="button" class="lbBtn" data-action="closeLightbox" aria-label="Close photo viewer">close ×</button></div>
      ${frame}
      <div style="width:100%;max-width:1200px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:16px"><div><div style="font-family:'Fraunces',Georgia,serif;font-style:italic;font-size:26px">${escapeHtml(v.lbSpecies)}</div><div style="margin-top:4px;font-family:'IBM Plex Mono',monospace;font-size:13px;color:#B9C4B0">${escapeHtml(v.lbPlace)}</div></div>
      <div style="display:flex;gap:10px"><button type="button" class="lbBtn" data-action="prevPhoto" aria-label="Previous photo">←</button><button type="button" class="lbBtn" data-action="nextPhoto" aria-label="Next photo">→</button></div></div>`;
    const wasHidden = el.hidden;
    el.hidden = false;
    if (wasHidden) el.focus();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const site = new SimpleSite();
  site.photos = site.photos.map((slot, i) => {
    const p = siteContent.photos[i] || {};
    return Object.assign({}, slot, { src: p.src || '', species: p.species || '[Species]', place: p.place || '[Place · year]', alt: p.alt || p.species || 'Wildlife photograph' });
  });
  site.attachDom();
  site.componentDidMount();
});
