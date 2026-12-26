// Procedural characters and enemies. All original vector art drawn on canvas.
function drawEnemies() {
  if (!state || !state.enemies) return;
  const list = state.enemies;
  for (const e of list) {
    if (e.dead) continue;
    if (e.spawnT > 0) drawPortal(e);
  }
  const visible = list.filter(e => !e.dead).sort((a, b) => a.y - b.y);
  for (const e of visible) {
    const alpha = e.spawnT > 0 ? clamp(1 - e.spawnT / 0.38, 0, 1) : 1;
    if (alpha <= 0.01) continue;
    ctx.save();
    ctx.globalAlpha = alpha;
    drawEnemy(e);
    ctx.restore();
  }
}

function drawPortal(e) {
  const k = clamp(1 - e.spawnT / 0.7, 0.12, 1);
  const t = time;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, 0, 1, 0, 0, e.r * 2.4);
  g.addColorStop(0, `rgba(255,112,78,${0.28 * k})`);
  g.addColorStop(0.5, `rgba(214,64,58,${0.13 * k})`);
  g.addColorStop(1, 'rgba(160,36,50,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, e.r * 2.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = `rgba(242,126,88,${0.52 * k})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.ellipse(0, 4, e.r * 1.7, e.r * 0.72, 0, 0, TAU); ctx.stroke();
  ctx.rotate(t * 1.6 + e.bob);
  ctx.setLineDash([4, 6]);
  ctx.strokeStyle = `rgba(255,170,118,${0.42 * k})`;
  ctx.beginPath(); ctx.ellipse(0, 4, e.r * 1.25, e.r * 0.55, 0, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  ctx.rotate(-(t * 1.6 + e.bob));
  // rising sparks
  for (let i = 0; i < 4; i++) {
    const ph = (t * 0.9 + i * 0.27 + e.bob) % 1;
    const a = i * 1.7 + e.bob;
    const sx = Math.cos(a) * e.r * (0.6 + ph * 0.7);
    const sy = -ph * e.r * 2.2 + 4;
    ctx.fillStyle = `rgba(255,170,108,${(1 - ph) * 0.7 * k})`;
    ctx.beginPath(); ctx.arc(sx, sy, 1.8, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawEnemy(e) {
  const bob = Math.sin(time * 3.2 + e.bob) * 1.8;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.fillStyle = 'rgba(0,0,0,.46)';
  ctx.beginPath(); ctx.ellipse(0, 17, e.r * 1.12, e.r * 0.44, 0, 0, TAU); ctx.fill();
  ctx.translate(0, bob);

  if (e.type === 'shade') drawShade(e);
  else drawBrute(e);

  if (e.hitFlash > 0) {
    const k = clamp(e.hitFlash / 0.14, 0, 1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, e.type === 'shade' ? -6 : -12, 2, 0, e.type === 'shade' ? -6 : -12, e.r * 2.1);
    g.addColorStop(0, `rgba(255,246,222,${0.62 * k})`);
    g.addColorStop(0.55, `rgba(255,204,140,${0.22 * k})`);
    g.addColorStop(1, 'rgba(255,170,100,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, e.type === 'shade' ? -6 : -12, e.r * 2.1, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  if (e.spawnT <= 0) {
    const showBar = e.hp < e.maxHp || e.type !== 'shade' || state.targetId === e.id;
    if (showBar) {
      const w = e.type === 'warden' ? 56 : e.type === 'brute' ? 42 : 28;
      const y = e.y - (e.type === 'warden' ? 70 : e.type === 'brute' ? 56 : 36);
      ctx.fillStyle = 'rgba(8,5,11,.8)';
      rrect(ctx, e.x - w / 2 - 1, y - 1, w + 2, 5, 2.5); ctx.fill();
      const pct = clamp(e.hp / e.maxHp, 0, 1);
      const g = ctx.createLinearGradient(e.x - w / 2, 0, e.x + w / 2, 0);
      g.addColorStop(0, '#b3363e'); g.addColorStop(1, '#f0774e');
      ctx.fillStyle = g;
      rrect(ctx, e.x - w / 2, y, Math.max(0.1, w * pct), 3, 1.5); ctx.fill();
    }
  }
}

function drawShade(e) {
  const t = time;
  const sway = Math.sin(t * 3.8 + e.bob) * 2;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const aura = ctx.createRadialGradient(0, -2, 2, 0, -2, e.r * 2.2);
  aura.addColorStop(0, 'rgba(255,100,72,.15)');
  aura.addColorStop(1, 'rgba(190,50,60,0)');
  ctx.fillStyle = aura;
  ctx.beginPath(); ctx.arc(0, -2, e.r * 2.2, 0, TAU); ctx.fill();
  ctx.restore();

  const body = ctx.createLinearGradient(0, -22, 0, 22);
  body.addColorStop(0, '#a84347');
  body.addColorStop(0.55, '#5a2131');
  body.addColorStop(1, '#220f1b');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-11, -14);
  ctx.quadraticCurveTo(0, -25, 11, -14);
  ctx.quadraticCurveTo(18, -2, 14, 10);
  ctx.lineTo(11 + sway, 20);
  ctx.lineTo(5 + sway * 0.5, 14);
  ctx.lineTo(1 + sway, 22);
  ctx.lineTo(-4 + sway * 0.4, 15);
  ctx.lineTo(-9 + sway, 20);
  ctx.lineTo(-15, -2);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(238,136,106,.48)'; ctx.lineWidth = 1.2; ctx.stroke();

  // Hood
  ctx.fillStyle = '#2b111d';
  ctx.beginPath(); ctx.ellipse(0, -15, 11.5, 12, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(224,112,90,.35)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#0b0710';
  ctx.beginPath(); ctx.ellipse(0, -13, 7.6, 8, 0, 0, TAU); ctx.fill();
  // Eyes
  const gl = 0.82 + Math.sin(t * 5 + e.bob) * 0.16;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = `rgba(255,176,98,${gl})`;
  ctx.beginPath();
  ctx.ellipse(-3.2, -14, 2.1, 1.1, -0.22, 0, TAU);
  ctx.ellipse(3.2, -14, 2.1, 1.1, 0.22, 0, TAU);
  ctx.fill();
  ctx.restore();
  // Claws
  const reach = Math.sin(t * 3.6 + e.bob) * 1.6;
  ctx.strokeStyle = '#c96c5a'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-11, -4); ctx.lineTo(-18 + reach, 2);
  ctx.moveTo(11, -4); ctx.lineTo(18 - reach, 2);
  ctx.stroke();
}

function drawBrute(e) {
  const t = time;
  const s = e.type === 'warden' ? 1.28 : 1;
  const breathe = Math.sin(t * 2.1 + e.bob) * 1.2;
  ctx.save();
  ctx.scale(s, s);

  if (e.type === 'warden') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.rotate(t * 0.35);
    ctx.strokeStyle = 'rgba(240,174,96,.32)'; ctx.lineWidth = 1.5; ctx.setLineDash([7, 8]);
    ctx.beginPath(); ctx.ellipse(0, 4, 38, 22, 0, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
    g.addColorStop(0, 'rgba(255,144,74,.15)');
    g.addColorStop(1, 'rgba(255,100,50,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 52, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // Legs
  ctx.fillStyle = '#24141b';
  rrect(ctx, -17, 8, 13, 16, 5); ctx.fill();
  rrect(ctx, 4, 8, 13, 16, 5); ctx.fill();
  // Torso
  const tg = ctx.createLinearGradient(0, -26, 0, 20);
  tg.addColorStop(0, e.type === 'warden' ? '#7d3f39' : '#6d3335');
  tg.addColorStop(1, '#24121b');
  ctx.fillStyle = tg;
  ctx.beginPath(); ctx.ellipse(0, -2 + breathe * 0.2, 22, 24, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = e.type === 'warden' ? 'rgba(238,183,104,.55)' : 'rgba(210,120,95,.35)';
  ctx.lineWidth = 1.5; ctx.stroke();
  // Lava cracks
  ctx.strokeStyle = 'rgba(255,138,82,.62)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, -10); ctx.lineTo(-2, 0); ctx.lineTo(-8, 8);
  ctx.moveTo(8, -8); ctx.lineTo(4, 2); ctx.lineTo(11, 10);
  ctx.stroke();
  // Shoulders & spikes
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#301922';
    ctx.beginPath(); ctx.arc(side * 21, -14 + breathe * 0.2, 10, 0, TAU); ctx.fill();
    ctx.strokeStyle = e.type === 'warden' ? '#d8a05f' : '#8d4b45'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = e.type === 'warden' ? '#e0b06e' : '#8a4e45';
    ctx.beginPath(); ctx.moveTo(side * 23, -21); ctx.lineTo(side * 32, -30); ctx.lineTo(side * 27, -15); ctx.closePath(); ctx.fill();
  }
  // Arms & fists
  const swing = Math.sin(t * 2.8 + e.bob) * 2;
  ctx.strokeStyle = '#3a1c24'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-20, -10); ctx.lineTo(-26 + swing, 8);
  ctx.moveTo(20, -10); ctx.lineTo(26 - swing, 8);
  ctx.stroke();
  ctx.fillStyle = '#5a2b2e';
  ctx.beginPath(); ctx.arc(-27 + swing, 11, 6, 0, TAU); ctx.arc(27 - swing, 11, 6, 0, TAU); ctx.fill();
  // Head
  ctx.fillStyle = '#1c1018';
  ctx.beginPath(); ctx.ellipse(0, -23 + breathe, 13, 12, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = e.type === 'warden' ? 'rgba(224,176,110,.55)' : 'rgba(160,90,80,.4)'; ctx.lineWidth = 1.4; ctx.stroke();
  // Horns
  ctx.strokeStyle = '#c8a077'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-9, -30); ctx.quadraticCurveTo(-22, -36, -19, -47);
  ctx.moveTo(9, -30); ctx.quadraticCurveTo(22, -36, 19, -47);
  ctx.stroke();
  if (e.type === 'warden') {
    ctx.fillStyle = '#e5b46f';
    ctx.beginPath();
    ctx.moveTo(-9, -34); ctx.lineTo(-7, -44); ctx.lineTo(-3, -37); ctx.lineTo(0, -47);
    ctx.lineTo(3, -37); ctx.lineTo(7, -44); ctx.lineTo(9, -34); ctx.closePath(); ctx.fill();
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(255,179,96,.95)';
  ctx.beginPath();
  ctx.ellipse(-5, -24 + breathe, 2.6, 1.5, -0.18, 0, TAU);
  ctx.ellipse(5, -24 + breathe, 2.6, 1.5, 0.18, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawPlayer(p) {
  if (!p) return;
  const cls = CLASSES[state.cls];
  const bob = p.moving && p.dashT <= 0 ? Math.sin(p.walkT) * 1.4 : 0;
  const dead = p.hp <= 0;
  ctx.save();
  ctx.globalAlpha = dead ? 0.4 : (p.hurtT > 0 ? 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(time * 38)) : 1);
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 23, 22, 8.5, 0, 0, TAU); ctx.fill();
  // Player ground light
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const lg = ctx.createRadialGradient(p.x, p.y + 10, 2, p.x, p.y + 10, 42);
  lg.addColorStop(0, rgba(cls.color, 0.15));
  lg.addColorStop(1, rgba(cls.color, 0));
  ctx.fillStyle = lg;
  ctx.beginPath(); ctx.arc(p.x, p.y + 10, 42, 0, TAU); ctx.fill();
  ctx.restore();

  ctx.translate(p.x, p.y + bob);
  if (state.cls === 'knight') drawKnight(p, cls);
  else if (state.cls === 'archer') drawArcher(p, cls);
  else drawMage(p, cls);
  ctx.restore();
}

function drawKnight(p, cls) {
  const stride = Math.sin(p.walkT) * (p.moving ? 4 : 0);
  // Legs
  ctx.fillStyle = '#221722';
  rrect(ctx, -11, 11 + stride, 9, 10, 3); ctx.fill();
  rrect(ctx, 2, 11 - stride, 9, 10, 3); ctx.fill();
  // Cape
  const sway = Math.sin(time * 2.4) * 2;
  ctx.fillStyle = '#4a1f27';
  ctx.beginPath();
  ctx.moveTo(-13, -10); ctx.quadraticCurveTo(-22, 4, -13 + sway, 18);
  ctx.lineTo(0, 12); ctx.lineTo(13 + sway, 18); ctx.quadraticCurveTo(22, 4, 13, -10);
  ctx.closePath(); ctx.fill();
  // Torso armor
  const g = ctx.createLinearGradient(-14, -16, 14, 16);
  g.addColorStop(0, '#625c69'); g.addColorStop(0.55, '#393541'); g.addColorStop(1, '#211d28');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-13, -12); ctx.quadraticCurveTo(0, -18, 13, -12);
  ctx.lineTo(10, 12); ctx.quadraticCurveTo(0, 17, -10, 12); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(228,179,112,.5)'; ctx.lineWidth = 1.5; ctx.stroke();
  // Chest sigil
  ctx.fillStyle = '#e0a55e';
  ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(4, 0); ctx.lineTo(0, 7); ctx.lineTo(-4, 0); ctx.closePath(); ctx.fill();
  // Pauldrons
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#9b7b58';
    ctx.beginPath(); ctx.ellipse(s * 14, -10, 8, 7, s * 0.3, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#f0c88f'; ctx.lineWidth = 1; ctx.stroke();
  }
  // Helm
  ctx.fillStyle = '#a8a2ac';
  ctx.beginPath(); ctx.arc(0, -24, 10.5, Math.PI, TAU); ctx.lineTo(9, -16); ctx.lineTo(-9, -16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#302c36'; rrect(ctx, -8, -25, 16, 4, 2); ctx.fill();
  ctx.fillStyle = '#ffc36f'; ctx.fillRect(-6, -24, 4, 1.7); ctx.fillRect(2, -24, 4, 1.7);
  // Plume
  ctx.fillStyle = '#c8563f';
  ctx.beginPath(); ctx.moveTo(0, -34); ctx.quadraticCurveTo(-12, -37, -14, -25); ctx.quadraticCurveTo(-5, -29, 2, -29); ctx.closePath(); ctx.fill();

  // Sword arm
  const swing = p.swingT > 0 ? (1 - p.swingT / 0.18) : null;
  const ang = p.aim + (swing !== null ? lerp(-0.95, 0.95, swing) : Math.sin(time * 2.2) * 0.04);
  ctx.save();
  ctx.rotate(ang);
  ctx.translate(8, -4);
  ctx.strokeStyle = '#7e746f'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(8, 0); ctx.stroke();
  ctx.fillStyle = '#e0b077'; ctx.beginPath(); ctx.arc(10, 0, 4, 0, TAU); ctx.fill();
  ctx.fillStyle = '#d9d3c8';
  ctx.beginPath(); ctx.moveTo(13, -4); ctx.lineTo(48, -2); ctx.lineTo(57, 0); ctx.lineTo(48, 2); ctx.lineTo(13, 4); ctx.lineTo(10, 0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,236,200,.9)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(53, 0); ctx.stroke();
  ctx.fillStyle = '#d7a35f'; rrect(ctx, 11, -8, 5, 16, 2); ctx.fill();
  ctx.fillStyle = '#6f4c3a'; rrect(ctx, 3, -2.5, 8, 5, 2); ctx.fill();
  ctx.fillStyle = '#f0c587'; ctx.beginPath(); ctx.arc(2, 0, 3.2, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawArcher(p, cls) {
  const stride = Math.sin(p.walkT) * (p.moving ? 4 : 0);
  ctx.fillStyle = '#201820';
  rrect(ctx, -10, 12 + stride, 8, 9, 3); ctx.fill();
  rrect(ctx, 2, 12 - stride, 8, 9, 3); ctx.fill();
  // Quiver
  ctx.save();
  ctx.rotate(-0.35);
  ctx.fillStyle = '#5a3a2b'; rrect(ctx, -17, -18, 6, 18, 2); ctx.fill();
  ctx.strokeStyle = '#d7a55e'; ctx.lineWidth = 1.5;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-15 + i * 2, -18); ctx.lineTo(-16 + i * 2, -25); ctx.stroke(); }
  ctx.restore();
  // Cloak
  const sway = Math.sin(time * 2.2 + 1) * 2;
  const cg = ctx.createLinearGradient(0, -24, 0, 20);
  cg.addColorStop(0, '#2f7070'); cg.addColorStop(1, '#123238');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.moveTo(-13, -15); ctx.quadraticCurveTo(-19, 2, -14 + sway, 18);
  ctx.lineTo(0, 13); ctx.lineTo(14 + sway, 18); ctx.quadraticCurveTo(19, 2, 13, -15);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(129,221,208,.45)'; ctx.lineWidth = 1.2; ctx.stroke();
  // Leather torso
  ctx.fillStyle = '#3a2c33';
  ctx.beginPath(); ctx.moveTo(-9, -10); ctx.lineTo(9, -10); ctx.lineTo(8, 11); ctx.lineTo(-8, 11); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#d4a25f'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-9, -5); ctx.lineTo(9, 7); ctx.stroke();
  // Hood
  ctx.fillStyle = '#1d4a4c';
  ctx.beginPath();
  ctx.moveTo(-11, -20); ctx.quadraticCurveTo(-14, -36, 0, -36); ctx.quadraticCurveTo(14, -36, 11, -20);
  ctx.quadraticCurveTo(0, -15, -11, -20); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#0b1417'; ctx.beginPath(); ctx.ellipse(0, -25, 7, 8, 0, 0, TAU); ctx.fill();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(123,231,217,.95)';
  ctx.beginPath();
  ctx.ellipse(-3, -25, 2, 1.1, -0.15, 0, TAU);
  ctx.ellipse(3, -25, 2, 1.1, 0.15, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#d7a55e'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-11, -20); ctx.quadraticCurveTo(0, -15, 11, -20); ctx.stroke();

  // Bow arm
  const pull = p.shootT > 0 ? p.shootT / 0.16 : 0;
  ctx.save();
  ctx.rotate(p.aim);
  ctx.translate(10, -3);
  // arm
  ctx.strokeStyle = '#3a2c33'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(12, 0); ctx.stroke();
  ctx.strokeStyle = '#d9aa68'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(8, 0, 20, -1.12, 1.12); ctx.stroke();
  const tx = 8 + Math.cos(1.12) * 20, ty = Math.sin(1.12) * 20;
  ctx.fillStyle = '#f3cd92';
  ctx.beginPath(); ctx.arc(tx, -ty, 2.5, 0, TAU); ctx.arc(tx, ty, 2.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(230,230,225,.65)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(tx, -ty); ctx.lineTo(8 - pull * 6, 0); ctx.lineTo(tx, ty); ctx.stroke();
  ctx.strokeStyle = '#e8d9b8'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(8 - pull * 6, 0); ctx.lineTo(35, 0); ctx.stroke();
  ctx.fillStyle = '#9fe9dd';
  ctx.beginPath(); ctx.moveTo(40, 0); ctx.lineTo(32, -4); ctx.lineTo(32, 4); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawMage(p, cls) {
  const sway = Math.sin(time * 2.1 + 2) * 2.2;
  // Robe
  const rg = ctx.createLinearGradient(0, -20, 0, 22);
  rg.addColorStop(0, '#6d47a4'); rg.addColorStop(1, '#2b1a4c');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(-11, -14); ctx.quadraticCurveTo(-18, 6, -17 + sway, 20);
  ctx.lineTo(17 + sway, 20); ctx.quadraticCurveTo(18, 6, 11, -14); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(214,171,244,.45)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.strokeStyle = '#e6b26c'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-16 + sway, 18); ctx.quadraticCurveTo(0, 22, 16 + sway, 18); ctx.stroke();
  // Belt
  ctx.strokeStyle = '#e6b26c'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-10, 2); ctx.lineTo(10, 2); ctx.stroke();
  ctx.fillStyle = '#8ce0db'; ctx.beginPath(); ctx.arc(0, 2, 2.5, 0, TAU); ctx.fill();
  // Mantle
  ctx.fillStyle = '#251640'; ctx.beginPath(); ctx.ellipse(0, -10, 13, 6, 0, 0, TAU); ctx.fill();
  // Hood
  const hg = ctx.createLinearGradient(0, -39, 0, -12);
  hg.addColorStop(0, '#7d54b8'); hg.addColorStop(1, '#38225e');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.moveTo(-11, -17); ctx.quadraticCurveTo(-14, -35, 0, -39); ctx.quadraticCurveTo(14, -35, 11, -17);
  ctx.quadraticCurveTo(0, -12, -11, -17); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(231,190,126,.55)'; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.fillStyle = '#0c0814'; ctx.beginPath(); ctx.ellipse(0, -23, 7, 7.5, 0, 0, TAU); ctx.fill();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(126,233,228,.95)';
  ctx.beginPath();
  ctx.ellipse(-3, -23, 2.1, 1.1, -0.15, 0, TAU);
  ctx.ellipse(3, -23, 2.1, 1.1, 0.15, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Staff arm
  ctx.save();
  ctx.rotate(p.aim);
  ctx.translate(8, -3);
  ctx.strokeStyle = '#3a2457'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-3, 2); ctx.lineTo(9, 0); ctx.stroke();
  ctx.strokeStyle = '#6e4a38'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(2, 5); ctx.lineTo(38, -2); ctx.stroke();
  ctx.strokeStyle = '#d9a761'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(40, -3, 7.5, 0, TAU); ctx.stroke();
  const castBoost = p.castT > 0 ? Math.sin((p.castT / 0.2) * Math.PI) * 3 : 0;
  const orbR = 5.6 + castBoost + Math.sin(time * 3) * 0.5;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const og = ctx.createRadialGradient(40, -3, 0, 40, -3, orbR * 2.7);
  og.addColorStop(0, 'rgba(240,255,255,1)');
  og.addColorStop(0.35, 'rgba(127,231,230,.85)');
  og.addColorStop(1, 'rgba(144,112,241,0)');
  ctx.fillStyle = og;
  ctx.beginPath(); ctx.arc(40, -3, orbR * 2.7, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#dcfbff';
  ctx.beginPath(); ctx.arc(40, -3, orbR, 0, TAU); ctx.fill();
  ctx.restore();
}
