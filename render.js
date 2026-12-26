// Scene rendering: arena, lighting, effects, projectiles.
let W = innerWidth, H = innerHeight, DPR = 1;
let canvas, ctx;
let arena = { cx: 0, cy: 0, rx: 300, ry: 200, portrait: false };
const ARENA_SCALE = 3;          // arena is three times wider than the viewport-fitted base
let cracks = [];
let time = 0;
let arenaLayer = null, bgLayer = null, vignetteLayer = null;
let lastPaintKey = '';
const cam = { x: 0, y: 0 };

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - Math.pow(1 - t, 3);

function seeded(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
function rgba(hex, a) {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

function computeArena() {
  const portrait = W < 620;
  // World space is centred on (0, 0); the camera follows the hero across it.
  arena = {
    portrait,
    cx: 0,
    cy: 0,
    rx: Math.max(130, Math.min(W * (portrait ? 0.445 : 0.455), 700)) * ARENA_SCALE,
    ry: Math.max(140, Math.min(H * (portrait ? 0.355 : 0.43), 405)) * ARENA_SCALE
  };
}

function buildDecor() {
  const rng = seeded(9137 + Math.round(arena.rx));
  cracks = [];
  const count = 26 * ARENA_SCALE * 2;
  for (let i = 0; i < count; i++) {
    const a = rng() * TAU, rad = 0.12 + Math.sqrt(rng()) * 0.8;
    let x = arena.cx + Math.cos(a) * arena.rx * rad;
    let y = arena.cy + Math.sin(a) * arena.ry * rad;
    const pts = [{ x, y }];
    let ang = rng() * TAU;
    const segs = 3 + (rng() * 3 | 0);
    for (let j = 0; j < segs; j++) {
      ang += (rng() - 0.5) * 1.35;
      const len = 8 + rng() * 15;
      x += Math.cos(ang) * len;
      y += Math.sin(ang) * len * 0.62;
      pts.push({ x, y });
    }
    cracks.push({ pts, w: 0.6 + rng() * 0.9 });
  }
}

function makeLayer(w, h, scale) {
  scale = scale || DPR;
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w * scale));
  cv.height = Math.max(1, Math.round(h * scale));
  const c = cv.getContext('2d');
  c.setTransform(scale, 0, 0, scale, 0, 0);
  return { cv, c, scale };
}

function clampCamera() {
  const limX = Math.max(0, arena.rx - W * 0.42);
  const limY = Math.max(0, arena.ry - H * 0.42);
  const tx = state && state.player ? state.player.x : arena.cx;
  const ty = state && state.player ? state.player.y : arena.cy;
  cam.x = clamp(cam.x, arena.cx - limX, arena.cx + limX);
  cam.y = clamp(cam.y, arena.cy - limY, arena.cy + limY);
  if (!isFinite(cam.x)) cam.x = tx;
  if (!isFinite(cam.y)) cam.y = ty;
}

function resetCamera() {
  if (state && state.player) {
    cam.x = state.player.x;
    cam.y = state.player.y;
  } else {
    cam.x = arena.cx;
    cam.y = arena.cy;
  }
  clampCamera();
}

function updateCamera(dt) {
  if (!state || !state.player) return;
  const p = state.player;
  const k = 1 - Math.exp(-dt * 7);
  cam.x += (p.x - cam.x) * k;
  cam.y += (p.y - cam.y) * k;
  clampCamera();
}

function resizeCanvas() {
  W = innerWidth; H = innerHeight;
  DPR = Math.min(devicePixelRatio || 1, 2);
  canvas = canvas || document.getElementById('game');
  ctx = ctx || canvas.getContext('2d');
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  computeArena();
  buildDecor();
  buildLayers();
  lastPaintKey = '';
  if (typeof onArenaResize === 'function') onArenaResize();
  resetCamera();
}
addEventListener('resize', resizeCanvas);

function clampToArena(obj, margin) {
  margin = margin || 0;
  const rx = Math.max(24, arena.rx - margin), ry = Math.max(24, arena.ry - margin);
  const dx = obj.x - arena.cx, dy = obj.y - arena.cy;
  const d = Math.sqrt((dx / rx) * (dx / rx) + (dy / ry) * (dy / ry));
  if (d > 1) {
    obj.x = arena.cx + dx / d;
    obj.y = arena.cy + dy / d;
  }
}

function rrect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

// ---------- Braziers ----------
function brazierBase(c, x, y) {
  c.save();
  c.fillStyle = 'rgba(0,0,0,.45)';
  c.beginPath(); c.ellipse(x, y + 19, 24, 9, 0, 0, TAU); c.fill();
  c.fillStyle = '#17101a';
  c.beginPath(); c.moveTo(x - 16, y + 15); c.lineTo(x - 10, y - 2); c.lineTo(x + 10, y - 2); c.lineTo(x + 16, y + 15); c.closePath(); c.fill();
  c.fillStyle = '#2b1c27';
  c.beginPath(); c.ellipse(x, y - 4, 14, 5.5, 0, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(227,177,108,.5)'; c.lineWidth = 1.5;
  c.beginPath(); c.ellipse(x, y - 4, 14, 5.5, 0, 0, TAU); c.stroke();
  c.restore();
}

function drawBrazierLive(x, y, color, phase) {
  const sx = x - cam.x + W / 2, sy = y - cam.y + H / 2;
  if (sx < -130 || sx > W + 130 || sy < -130 || sy > H + 190) return;
  const t = time * 2.2 + phase;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glowR = 108 + Math.sin(t * 1.7) * 8;
  const g = ctx.createRadialGradient(x, y - 16, 2, x, y - 16, glowR);
  g.addColorStop(0, rgba(color, 0.30));
  g.addColorStop(0.45, rgba(color, 0.10));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y - 16, glowR, 0, TAU);
  ctx.fill();

  for (let i = 0; i < 3; i++) {
    const w = 12 - i * 3.5;
    const h = 42 - i * 10 + Math.sin(t * 1.9 + i) * 5;
    const sway = Math.sin(t * 1.3 + i * 0.9) * 4;
    const grad = ctx.createLinearGradient(x, y - 6, x + sway, y - 6 - h);
    grad.addColorStop(0, i === 0 ? rgba(color, 0.85) : 'rgba(255,238,196,.82)');
    grad.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x - w, y - 5);
    ctx.quadraticCurveTo(x - w * 0.7, y - 5 - h * 0.45, x + sway, y - 5 - h);
    ctx.quadraticCurveTo(x + w * 0.7, y - 5 - h * 0.45, x + w, y - 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

const BRAZIERS = [
  [-0.94, -0.42, '#f0a352', 0.0],
  [0.94, -0.42, '#f0a352', 1.7],
  [-0.94, 0.42, '#63c6c1', 3.1],
  [0.94, 0.42, '#63c6c1', 4.4]
];

function brazierPos(i) {
  const b = BRAZIERS[i];
  return { x: arena.cx + b[0] * arena.rx, y: arena.cy + b[1] * arena.ry, color: b[2], phase: b[3] };
}

// ---------- Screen-space backdrop (painted once per resize) ----------
function paintBackdrop(c) {
  const bg = c.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0d0a14');
  bg.addColorStop(0.55, '#090711');
  bg.addColorStop(1, '#040308');
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);

  const amb = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.08, W / 2, H / 2, Math.max(W, H) * 0.72);
  amb.addColorStop(0, 'rgba(74,38,55,.26)');
  amb.addColorStop(0.5, 'rgba(23,14,30,.12)');
  amb.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = amb;
  c.fillRect(0, 0, W, H);
}

// ---------- Arena base (painted once per resize, in world coordinates) ----------
function paintArenaBase(c) {
  const cx = arena.cx, cy = arena.cy, rx = arena.rx, ry = arena.ry;

  // Distant pillars flanking the arena
  c.save();
  const pTop = cy - ry * 1.34, pBot = cy + ry * 1.34, pH = pBot - pTop;
  for (const side of [-1, 1]) {
    const x = cx + side * rx * 1.12;
    const pg = c.createLinearGradient(x - 26, 0, x + 26, 0);
    pg.addColorStop(0, 'rgba(6,4,10,.92)');
    pg.addColorStop(0.5, 'rgba(35,24,36,.82)');
    pg.addColorStop(1, 'rgba(6,4,10,.92)');
    c.fillStyle = pg;
    c.fillRect(x - 23, pTop, 46, pH);
    c.fillStyle = 'rgba(213,161,101,.09)';
    for (let y = pTop + 30; y < pBot - 8; y += 128) c.fillRect(x - 23, y, 46, 3);
    c.fillStyle = 'rgba(0,0,0,.4)';
    c.fillRect(x - 23, pTop, 4, pH);
    c.fillRect(x + 19, pTop, 4, pH);
  }
  c.restore();

  // Arena slab shadow (soft layered ellipses instead of costly shadowBlur)
  c.save();
  for (let i = 0; i < 4; i++) {
    const grow = 7 + i * 9;
    c.fillStyle = `rgba(0,0,0,${0.26 - i * 0.055})`;
    c.beginPath();
    c.ellipse(cx, cy + 9 + i * 2.5, rx + grow, ry + grow * 0.72, 0, 0, TAU);
    c.fill();
  }
  c.fillStyle = '#17111b';
  c.beginPath(); c.ellipse(cx, cy, rx + 8, ry + 8, 0, 0, TAU); c.fill();
  c.restore();

  // Floor
  c.save();
  c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, TAU); c.clip();
  const fg = c.createRadialGradient(cx - rx * 0.15, cy - ry * 0.25, 20, cx, cy, rx * 1.05);
  fg.addColorStop(0, '#2d2030');
  fg.addColorStop(0.40, '#1e1624');
  fg.addColorStop(0.80, '#130e19');
  fg.addColorStop(1, '#0a0710');
  c.fillStyle = fg;
  c.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);

  c.save();
  c.translate(cx, cy);
  for (let i = 1; i <= 4; i++) {
    const k = i / 4.5;
    c.beginPath(); c.ellipse(0, 0, rx * k, ry * k, 0, 0, TAU);
    c.strokeStyle = i === 2 ? 'rgba(213,163,101,.13)' : 'rgba(206,170,130,.065)';
    c.lineWidth = i === 2 ? 1.8 : 1;
    c.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * TAU;
    c.beginPath();
    c.moveTo(Math.cos(a) * rx * 0.18, Math.sin(a) * ry * 0.18);
    c.lineTo(Math.cos(a) * rx, Math.sin(a) * ry);
    c.strokeStyle = 'rgba(210,175,135,.045)';
    c.lineWidth = 1;
    c.stroke();
  }
  // Central rune ring
  for (let i = 0; i < 3; i++) {
    const k = 0.17 + i * 0.04;
    c.beginPath(); c.ellipse(0, 0, rx * k, ry * k, 0, i * 1.3, i * 1.3 + 2.1);
    c.strokeStyle = 'rgba(221,166,96,.24)'; c.lineWidth = 1.5; c.stroke();
    c.beginPath(); c.ellipse(0, 0, rx * k, ry * k, 0, i * 1.3 + Math.PI, i * 1.3 + Math.PI + 2.1);
    c.strokeStyle = 'rgba(110,200,196,.13)'; c.lineWidth = 1; c.stroke();
  }
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * TAU;
    c.beginPath();
    c.moveTo(Math.cos(a) * rx * 0.155, Math.sin(a) * ry * 0.155);
    c.lineTo(Math.cos(a) * rx * (i % 5 === 0 ? 0.205 : 0.18), Math.sin(a) * ry * (i % 5 === 0 ? 0.205 : 0.18));
    c.strokeStyle = 'rgba(226,178,110,.22)'; c.lineWidth = 1.2; c.stroke();
  }
  c.restore();

  for (const cr of cracks) {
    c.beginPath();
    c.moveTo(cr.pts[0].x - cx, cr.pts[0].y - cy);
    for (let j = 1; j < cr.pts.length; j++) c.lineTo(cr.pts[j].x - cx, cr.pts[j].y - cy);
    c.strokeStyle = 'rgba(0,0,0,.36)'; c.lineWidth = cr.w; c.stroke();
    c.beginPath();
    c.moveTo(cr.pts[0].x - cx + 1, cr.pts[0].y - cy - 1.2);
    for (let j = 1; j < cr.pts.length; j++) c.lineTo(cr.pts[j].x - cx + 1, cr.pts[j].y - cy - 1.2);
    c.strokeStyle = 'rgba(210,168,118,.075)'; c.lineWidth = 1; c.stroke();
  }

  const lg = c.createRadialGradient(cx - rx * 0.1, cy - ry * 0.15, 0, cx, cy, rx);
  lg.addColorStop(0, 'rgba(238,166,96,.075)');
  lg.addColorStop(0.6, 'rgba(130,84,130,.03)');
  lg.addColorStop(1, 'rgba(0,0,0,.28)');
  c.fillStyle = lg;
  c.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
  c.restore();

  // Rim
  c.save();
  c.strokeStyle = 'rgba(224,174,108,.32)'; c.lineWidth = 3;
  c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, TAU); c.stroke();
  c.strokeStyle = 'rgba(224,174,108,.10)'; c.lineWidth = 1;
  c.beginPath(); c.ellipse(cx, cy, rx + 11, ry + 11, 0, 0, TAU); c.stroke();
  c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 1.5;
  c.beginPath(); c.ellipse(cx, cy + 5, rx + 1, ry + 1, 0, 0, TAU); c.stroke();
  c.restore();

  // Brazier bases
  for (let i = 0; i < BRAZIERS.length; i++) {
    const b = brazierPos(i);
    brazierBase(c, b.x, b.y);
  }
}

function drawAmbientEmbers() {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 22; i++) {
    const speed = 6 + (i % 6) * 2.4;
    const x = (i * 173.3 + Math.sin(time * 0.6 + i) * 28 + W + 40) % (W + 80) - 40;
    const y = H - ((time * speed * 0.5 + i * 97.1) % (H + 100)) + 30;
    const a = 0.12 + 0.14 * (0.5 + 0.5 * Math.sin(time * 1.8 + i * 2.1));
    ctx.fillStyle = i % 4 === 0 ? `rgba(240,170,96,${a})` : `rgba(226,96,70,${a * 0.8})`;
    ctx.beginPath(); ctx.arc(x, y, 1 + (i % 3) * 0.45, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// Drawn in world coordinates (the camera transform is already applied).
function drawArena() {
  if (arenaLayer) {
    const L = arenaLayer;
    // Blit only the visible sub-rectangle of the (very large) arena layer.
    const pad = 30;
    const vx0 = cam.x - W / 2 - pad, vy0 = cam.y - H / 2 - pad;
    const vx1 = cam.x + W / 2 + pad, vy1 = cam.y + H / 2 + pad;
    const ix0 = Math.max(L.x, vx0), iy0 = Math.max(L.y, vy0);
    const ix1 = Math.min(L.x + L.w, vx1), iy1 = Math.min(L.y + L.h, vy1);
    if (ix1 > ix0 && iy1 > iy0) {
      const kx = L.cv.width / L.w, ky = L.cv.height / L.h;
      ctx.drawImage(
        L.cv,
        (ix0 - L.x) * kx, (iy0 - L.y) * ky, (ix1 - ix0) * kx, (iy1 - iy0) * ky,
        ix0, iy0, ix1 - ix0, iy1 - iy0
      );
    }
  } else {
    paintArenaBase(ctx);
  }
  for (let i = 0; i < BRAZIERS.length; i++) {
    const b = brazierPos(i);
    drawBrazierLive(b.x, b.y, b.color, b.phase);
  }
}

function paintVignette(c) {
  const v = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.72);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(0.72, 'rgba(2,1,5,.28)');
  v.addColorStop(1, 'rgba(2,1,5,.82)');
  c.fillStyle = v;
  c.fillRect(0, 0, W, H);
}

function buildLayers() {
  const cx = arena.cx, cy = arena.cy, rx = arena.rx, ry = arena.ry;
  // World-space bounds of the cached arena layer (covers the slab, its shadow and pillars).
  const halfW = Math.max(rx + 80, rx * 1.12 + 64);
  const halfH = Math.max(ry + 100, ry * 1.34 + 24);
  const lw = halfW * 2, lh = halfH * 2;
  const bx = cx - halfW, by = cy - halfH;
  // Keep the cached layer within a sane pixel budget on large / high-DPI screens.
  const budget = 20e6;
  const scale = Math.max(0.5, Math.min(DPR, Math.sqrt(budget / (lw * lh))));
  const layer = makeLayer(lw, lh, scale);
  layer.c.setTransform(scale, 0, 0, scale, -bx * scale, -by * scale);
  paintArenaBase(layer.c);
  arenaLayer = { cv: layer.cv, x: bx, y: by, w: lw, h: lh };

  const bg = makeLayer(W, H, DPR);
  paintBackdrop(bg.c);
  bgLayer = bg.cv;

  const vg = makeLayer(W, H, DPR);
  paintVignette(vg.c);
  vignetteLayer = vg.cv;
}

function drawVignette() {
  if (vignetteLayer) ctx.drawImage(vignetteLayer, 0, 0, W, H);
  else paintVignette(ctx);
}

function drawAfterimages() {
  if (!state || !state.afterimages) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const a of state.afterimages) {
    const al = clamp(a.life / a.maxLife, 0, 1);
    const c = CLASSES[a.cls].color;
    ctx.fillStyle = rgba(c, al * 0.22);
    ctx.beginPath(); ctx.ellipse(a.x, a.y - 2, 13, 21, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba(c, al * 0.5);
    ctx.beginPath(); ctx.arc(a.x + Math.cos(a.aim) * 12, a.y - 8 + Math.sin(a.aim) * 6, 3.5, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawReticle() {
  if (!state || state.mode !== 'playing' && state.mode !== 'levelup') return;
  const target = state.enemies.find(e => e.id === state.targetId);
  if (!target || target.dead || target.spawnT > 0) return;
  const p = state.player;
  const cls = CLASSES[state.cls];
  const d = Math.hypot(target.x - p.x, target.y - p.y);
  const range = attackRange();
  const inRange = cls.attack === 'melee' ? d <= cls.range + target.r : d <= range;
  const rr = target.r + (target.type === 'warden' ? 22 : target.type === 'brute' ? 16 : 10);
  ctx.save();
  ctx.translate(target.x, target.y - (target.type === 'warden' ? 8 : target.type === 'brute' ? 5 : 0));
  ctx.rotate(time * 0.55);
  ctx.strokeStyle = rgba(cls.color, inRange ? 0.9 : 0.3);
  ctx.lineWidth = inRange ? 2 : 1.2;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(rr + 9, 0);
    ctx.lineTo(rr + 2, 0);
    ctx.lineTo(rr, -3.5);
    ctx.stroke();
  }
  if (inRange) {
    ctx.fillStyle = rgba(cls.color, 0.95);
    ctx.beginPath();
    ctx.moveTo(0, -rr - 9); ctx.lineTo(4.5, -rr - 3.5); ctx.lineTo(0, -rr + 2); ctx.lineTo(-4.5, -rr - 3.5);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawBladeFuryFx(s, k) {
  const p = state && state.player;
  const cx = p ? p.x : s.x, cy = p ? p.y : s.y;
  const prog = 1 - k;
  const ang = s.a + prog * TAU * (s.maxLife / BLADE_FURY_SPIN_PERIOD);
  const R = s.radius || 56;
  const fade = Math.min(1, k * 2.6);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'lighter';
  // Rotating afterglow behind the blade
  const span = 2.0, segs = 18;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const a0 = ang - span * t1, a1 = ang - span * t0;
    ctx.strokeStyle = rgba(s.color, fade * 0.55 * (1 - t0) * (1 - t0));
    ctx.lineWidth = (1 - t0) * 10 + 2;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, R, a0, a1); ctx.stroke();
  }
  ctx.strokeStyle = rgba(s.color, fade * 0.14);
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
  // The sweeping blade, held tangentially to its orbit
  ctx.save();
  ctx.rotate(ang);
  ctx.translate(R, 0);
  ctx.rotate(Math.PI / 2);
  const halo = ctx.createRadialGradient(16, 0, 2, 16, 0, 46);
  halo.addColorStop(0, rgba(s.color, 0.38 * fade));
  halo.addColorStop(0.55, rgba(s.color, 0.14 * fade));
  halo.addColorStop(1, rgba(s.color, 0));
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(16, 0, 46, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = fade;
  // grip, pommel and crossguard
  ctx.fillStyle = '#6f4c3a';
  rrect(ctx, -18, -2.6, 15, 5.2, 2); ctx.fill();
  ctx.fillStyle = '#f0c587';
  ctx.beginPath(); ctx.arc(-20, 0, 3.6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#d7a35f';
  rrect(ctx, -4, -7.5, 5.5, 15, 2.2); ctx.fill();
  // blade
  const bg = ctx.createLinearGradient(2, 0, 47, 0);
  bg.addColorStop(0, '#cfc9bf');
  bg.addColorStop(0.55, '#f6efdf');
  bg.addColorStop(1, '#ffe2ad');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(2, -4.2);
  ctx.lineTo(36, -3.4);
  ctx.lineTo(47, 0);
  ctx.lineTo(36, 3.4);
  ctx.lineTo(2, 4.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,244,214,.95)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(43, 0); ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function drawSlashes() {
  if (!state || !state.slashes) return;
  ctx.save();
  for (const s of state.slashes) {
    const k = clamp(s.life / s.maxLife, 0, 1);
    if (s.kind === 'bladeFury') {
      drawBladeFuryFx(s, k);
      continue;
    }
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.a);
    ctx.globalCompositeOperation = 'lighter';
    if (s.kind === 'cast') {
      const r = s.range + (1 - k) * 26;
      ctx.strokeStyle = rgba(s.color, k * 0.65);
      ctx.lineWidth = 3 * k + 1;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rgba('#f4ecff', k * 0.35);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0, 0, r + 7, 0, TAU); ctx.stroke();
    } else {
      ctx.strokeStyle = rgba(s.color, k * 0.85);
      ctx.lineWidth = 7 * k + 1.5;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, s.range, -0.95, 0.95); ctx.stroke();
      ctx.strokeStyle = rgba('#fff0d0', k * 0.7);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, s.range * 0.88, -0.78, 0.78); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawExplosions() {
  if (!state || !state.explosions) return;
  ctx.save();
  for (const ex of state.explosions) {
    const prog = 1 - clamp(ex.life / ex.maxLife, 0, 1);
    const k = clamp(ex.life / ex.maxLife, 0, 1);
    const r = ex.maxR * (0.28 + 0.72 * easeOut(prog));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(ex.x, ex.y, 2, ex.x, ex.y, r);
    g.addColorStop(0, rgba(ex.color, k * 0.22));
    g.addColorStop(0.65, rgba(ex.color, k * 0.10));
    g.addColorStop(1, rgba(ex.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(ex.x, ex.y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba(ex.color, k * 0.75);
    ctx.lineWidth = 3 * k + 1;
    ctx.beginPath(); ctx.arc(ex.x, ex.y, r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba('#f2e7ff', k * 0.45);
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(ex.x, ex.y, r * 0.72, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawProjectiles() {
  if (!state || !state.projectiles) return;
  for (const pr of state.projectiles) {
    if (pr.hit) continue;
    const ang = Math.atan2(pr.vy, pr.vx);
    ctx.save();
    if (pr.kind === 'arrow') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(pr.x - Math.cos(ang) * 36, pr.y - Math.sin(ang) * 36, pr.x, pr.y);
      g.addColorStop(0, 'rgba(110,220,210,0)');
      g.addColorStop(1, 'rgba(130,235,224,.55)');
      ctx.strokeStyle = g; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(pr.x - Math.cos(ang) * 36, pr.y - Math.sin(ang) * 36); ctx.lineTo(pr.x, pr.y); ctx.stroke();
      ctx.restore();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(ang);
      ctx.strokeStyle = '#f6ead1'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(9, 0); ctx.stroke();
      ctx.fillStyle = '#a7f3e8';
      ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(6, -4); ctx.lineTo(7.5, 0); ctx.lineTo(6, 4); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(159,240,230,.75)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-18, -4); ctx.moveTo(-13, 0); ctx.lineTo(-18, 4); ctx.stroke();
    } else {
      const r = 8 + Math.sin(time * 9) * 1.2;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(pr.x, pr.y, 1, pr.x, pr.y, r * 3);
      g.addColorStop(0, 'rgba(244,250,255,.96)');
      g.addColorStop(0.3, rgba(pr.color, 0.72));
      g.addColorStop(1, rgba(pr.color, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, r * 3, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#eef8ff';
      ctx.beginPath(); ctx.arc(pr.x, pr.y, r * 0.62, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(pr.color, 0.6); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, r + 2.5, time * 2, time * 2 + 2.2); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawParticles() {
  if (!state || !state.particles) return;
  const limit = state.enemies.length > 140 ? 190 : 460;
  const arr = state.particles;
  ctx.save();
  for (let i = 0; i < arr.length; i++) {
    const pt = arr[i];
    if (i > limit && !pt.glow) continue;
    const k = clamp(pt.life / pt.maxLife, 0, 1);
    ctx.globalCompositeOperation = pt.glow ? 'lighter' : 'source-over';
    ctx.globalAlpha = k * (pt.alpha == null ? 1 : pt.alpha);
    ctx.fillStyle = pt.color;
    if (pt.glow) {
      ctx.beginPath(); ctx.arc(pt.x, pt.y, Math.max(0.2, pt.size * (0.5 + k * 0.5)), 0, TAU); ctx.fill();
    } else {
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
  }
  ctx.restore();
}

function render() {
  if (!ctx) return;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (bgLayer) ctx.drawImage(bgLayer, 0, 0, W, H);
  else paintBackdrop(ctx);

  ctx.save();
  const sh = state ? state.shake : 0;
  if (sh > 0.15) {
    ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
  }
  // Camera: the hero stays near the middle of the viewport on the large arena.
  ctx.translate(W / 2 - cam.x, H / 2 - cam.y);

  drawArena();

  if (state) {
    if (typeof drawEnemies === 'function') drawEnemies();
    drawAfterimages();
    if (state.player && typeof drawPlayer === 'function') drawPlayer(state.player);
    drawReticle();
    drawProjectiles();
    drawExplosions();
    drawSlashes();
    drawParticles();
  }
  ctx.restore();

  drawAmbientEmbers();
  drawVignette();
}
