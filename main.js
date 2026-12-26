// UI, audio, input bindings and the main loop.
const $ = id => document.getElementById(id);
let audioCtx = null;

// ---------- Audio ----------
function ensureAudio() {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  } catch (e) { audioCtx = null; }
}
function tone(freq, dur, type, vol, slideTo, delay) {
  if (!audioCtx) return;
  try {
    const t0 = audioCtx.currentTime + (delay || 0);
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.02, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(t0); o.stop(t0 + dur + 0.03);
  } catch (e) { /* audio is optional */ }
}
function sfx(name) {
  if (!audioCtx) return;
  switch (name) {
    case 'slash': tone(300, 0.12, 'triangle', 0.026, 150); break;
    case 'bow': tone(640, 0.16, 'sine', 0.02, 240); break;
    case 'mage': tone(280, 0.2, 'triangle', 0.022, 560); break;
    case 'hit': tone(180, 0.06, 'square', 0.012, 120); break;
    case 'kill': tone(230, 0.2, 'triangle', 0.026, 80); break;
    case 'killBig': tone(180, 0.32, 'sawtooth', 0.022, 55); tone(90, 0.4, 'sine', 0.035, 40); break;
    case 'boom': tone(120, 0.32, 'sine', 0.045, 45); tone(420, 0.12, 'triangle', 0.016, 160); break;
    case 'dash': tone(220, 0.16, 'sawtooth', 0.016, 480); break;
    case 'hurt': tone(170, 0.22, 'sawtooth', 0.032, 70); break;
    case 'levelup': [392, 494, 587, 784].forEach((f, i) => tone(f, 0.24, 'sine', 0.028, null, i * 0.075)); break;
    case 'pick': tone(600, 0.14, 'sine', 0.024, 900); break;
    case 'start': tone(220, 0.3, 'triangle', 0.024, 330); break;
    case 'victory': [330, 440, 554, 659, 880].forEach((f, i) => tone(f, 0.38, 'triangle', 0.028, null, i * 0.13)); break;
    case 'death': tone(190, 0.6, 'sawtooth', 0.032, 50); break;
  }
}

// ---------- HUD ----------
const el = {
  hud: $('hud'), sigil: $('sigil'), className: $('className'), levelText: $('levelText'),
  roleLabel: $('roleLabel'), hpFill: $('hpFill'), hpText: $('hpText'), xpFill: $('xpFill'),
  xpText: $('xpText'), regenText: $('regenText'), statusSkill: $('statusSkill'),
  timerText: $('timerText'), survivalFill: $('survivalFill'), enemyCount: $('enemyCount'),
  buildClass: $('buildClass'), mightStat: $('mightStat'), hasteStat: $('hasteStat'),
  skillLvStat: $('skillLvStat'), skillStat: $('skillStat'), floaters: $('floaters'),
  startOverlay: $('startOverlay'), classChoices: $('classChoices'),
  levelOverlay: $('levelOverlay'), levelBig: $('levelBig'), levelSub: $('levelSub'), upgradeChoices: $('upgradeChoices'),
  resultOverlay: $('resultOverlay'), resultKicker: $('resultKicker'), resultTitle: $('resultTitle'),
  resultSub: $('resultSub'), resultStats: $('resultStats'), resultPrimary: $('resultPrimary'),
  resultSecondary: $('resultSecondary'), resultEndless: $('resultEndless'),
  chamberKicker: $('chamberKicker'), finishBtn: $('finishBtn'),
  autoLevelWrap: $('autoLevelWrap'), autoLevel: $('autoLevel'),
  stick: $('stick'), knob: $('knob'), dashBtn: $('dashBtn'), touch: $('touch')
};

function applyTheme() {
  const c = CLASSES[state.cls];
  const root = document.documentElement.style;
  root.setProperty('--accent', c.color);
  root.setProperty('--accent-soft', c.soft);
  root.setProperty('--accent-glow', c.glow);
  el.sigil.innerHTML = c.icon;
  el.className.textContent = c.name;
  el.roleLabel.textContent = c.role;
}

function renderClassCards() {
  el.classChoices.innerHTML = Object.keys(CLASSES).map(key => {
    const c = CLASSES[key];
    return `<button class="classCard" type="button" data-class="${key}" style="--card-accent:${c.color};--card-glow:${c.glow}">
      <div class="cardTop">
        <div class="emblem">${c.icon}</div>
        <div><div class="cardRole">${c.role}</div><h3>${c.name}</h3></div>
      </div>
      <ul class="statList">
        <li><span>Starting HP</span><b>${c.hp}</b></li>
        <li><span>HP per level</span><b>+${c.hpPerLevel} max HP</b></li>
        <li><span>HP regen per level</span><b>+${fmtNum(c.regenPerLevel)} HP/s</b></li>
      </ul>
      <div class="classSkill">
        <span class="skillBadge">Class skill</span>
        <b>${c.skill.name}</b>
        <p>${c.skill.short}</p>
      </div>
      <span class="chooseCue">Enter the trial →</span>
    </button>`;
  }).join('');
  el.classChoices.querySelectorAll('.classCard').forEach(btn => {
    btn.addEventListener('click', () => {
      ensureAudio();
      startRun(btn.dataset.class);
    });
  });
}

function onRunStarted() {
  el.startOverlay.classList.add('hidden');
  el.levelOverlay.classList.add('hidden');
  el.resultOverlay.classList.add('hidden');
  el.resultEndless.classList.add('hidden');
  el.finishBtn.classList.add('hidden');
  el.hud.classList.remove('hidden');
  el.floaters.innerHTML = '';
  resetCamera();
  applyTheme();
  updateHud();
  sfx('start');
}

function updateHud() {
  if (!state) return;
  const c = CLASSES[state.cls], p = state.player;
  const active = activeSkill();
  const ascended = isKnightAscended();
  const skillLabel = ascended
    ? 'Bloodthirst Lv ' + KNIGHT_SKILL_MAX_LEVEL + ' · Trance Lv ' + state.upgrades.trance
    : active.name + ' Lv ' + active.level;
  const statusSkillLabel = ascended
    ? 'BT Lv ' + KNIGHT_SKILL_MAX_LEVEL + ' · Trance Lv ' + state.upgrades.trance
    : skillLabel;
  const endless = !!state.endless;
  el.hpFill.style.width = clamp(p.hp / p.maxHp * 100, 0, 100) + '%';
  el.hpText.textContent = Math.ceil(p.hp) + ' / ' + p.maxHp;
  el.xpFill.style.width = clamp(state.xp / state.xpNeed * 100, 0, 100) + '%';
  el.xpText.textContent = Math.floor(state.xp) + ' / ' + state.xpNeed + ' XP';
  el.levelText.textContent = state.level;
  el.regenText.textContent = '+' + fmtNum(c.regenPerLevel * state.level) + ' HP/s';
  el.statusSkill.textContent = statusSkillLabel;
  const autoAvailable = state.cls === 'knight' && ascended;
  el.hud.classList.toggle('auto-on', autoAvailable);
  el.autoLevelWrap.classList.toggle('hidden', !autoAvailable);
  el.autoLevel.checked = state.autoUpgrade === 'skill';
  el.chamberKicker.textContent = endless ? 'Endless trial · no dawn' : 'Survive until dawn';
  el.timerText.textContent = endless ? fmtTime(state.elapsed) : fmtTime(getElapsedRemaining());
  el.survivalFill.style.width = endless ? '100%' : clamp(state.elapsed / SURVIVE_TIME * 100, 0, 100) + '%';
  el.hud.classList.toggle('endless', endless);
  el.finishBtn.classList.toggle('hidden', !(endless && state.mode === 'playing'));
  const alive = state.enemies.reduce((n, e) => n + (e.dead ? 0 : 1), 0);
  el.enemyCount.textContent = alive + (alive === 1 ? ' enemy in the arena' : ' enemies in the arena');
  el.buildClass.textContent = c.name + ' · ' + c.role;
  el.mightStat.textContent = 'Damage +' + Math.round((state.damageScale - 1) * 100) + '%';
  el.hasteStat.textContent = 'Atk speed +' + Math.round((state.attackSpeed - 1) * 100) + '%';
  el.skillLvStat.textContent = skillLabel;
  el.skillStat.innerHTML = '<b>' + active.name + '</b> — ' + skillInfo().short;
  el.dashBtn.classList.toggle('cooling', p.dashCd > 0);
}

function spawnFloater(x, y, text, color, kind) {
  const d = document.createElement('div');
  d.className = 'floater ' + (kind || '');
  d.textContent = text;
  const sx = x - cam.x + W / 2, sy = y - cam.y + H / 2;
  d.style.left = clamp(sx, 34, W - 34) + 'px';
  d.style.top = clamp(sy, 30, H - 30) + 'px';
  d.style.setProperty('--fc', color || '#fff');
  d.style.setProperty('--dx', Math.round(Math.random() * 26 - 13));
  if (el.floaters.childElementCount > 55) el.floaters.firstElementChild.remove();
  el.floaters.appendChild(d);
  setTimeout(() => d.remove(), 920);
}

// ---------- Level up ----------
function openLevelUp() {
  if (!state) return;
  state.mode = 'levelup';
  clearInput();
  if (state.pendingLevelUps < 1) state.pendingLevelUps = 1;
  renderLevelUp();
  el.hud.classList.add('hidden');
  el.levelOverlay.classList.remove('hidden');
  sfx('levelup');
}

function refreshLevelUp() {
  if (state && state.mode === 'levelup') renderLevelUp();
}

function renderLevelUp() {
  const c = CLASSES[state.cls], info = skillInfo(), active = activeSkill();
  el.levelBig.textContent = state.level;
  el.levelSub.textContent = state.pendingLevelUps > 1
    ? 'Choose a blessing — ' + state.pendingLevelUps + ' awakenings await.'
    : 'Choose one blessing for the road ahead.';
  const cards = [
    {
      type: 'damage', icon: ICONS.damage, tag: 'Blessing of Might', title: 'Damage +10%',
      desc: 'Every strike and spell hits ten percent harder.',
      diff: '<span>Damage multiplier</span> <b>×' + state.damageScale.toFixed(2) + ' → ×' + (state.damageScale * 1.1).toFixed(2) + '</b>'
    },
    {
      type: 'speed', icon: ICONS.speed, tag: 'Blessing of Alacrity', title: 'Attack speed +10%',
      desc: 'Your automatic attacks come ten percent faster.',
      diff: '<span>Attack speed multiplier</span> <b>×' + state.attackSpeed.toFixed(2) + ' → ×' + (state.attackSpeed * 1.1).toFixed(2) + '</b>'
    },
    {
      type: 'skill', icon: c.icon, tag: 'Class skill · Lv ' + active.level + ' → ' + (active.level + 1), title: active.name,
      desc: active.desc,
      diff: '<span>' + info.cur + '</span><br><b>' + info.next + '</b>'
    }
  ];
  el.upgradeChoices.innerHTML = cards.map((card, i) => `
    <div class="upgradeCard ${card.type === 'skill' ? 'skillCard' : ''}" role="button" tabindex="0" data-upgrade="${card.type}">
      <span class="upgradeKey">${i + 1}</span>
      <label class="autoMarkWrap" title="Auto-level ${card.title} at every new level">
        <span>Auto</span>
        <input class="autoMarkInput" type="checkbox" data-auto="${card.type}" ${state.autoUpgrade === card.type ? 'checked' : ''} aria-label="Auto-level ${card.title}">
      </label>
      <div class="upgradeIcon">${card.icon}</div>
      <span class="upgradeTag">${card.tag}</span>
      <h3>${card.title}</h3>
      <p>${card.desc}</p>
      <div class="upgradeDiff">${card.diff}</div>
    </div>`).join('');
  el.upgradeChoices.querySelectorAll('.upgradeCard').forEach(card => {
    const type = card.dataset.upgrade;
    card.addEventListener('click', e => {
      if (e.target.closest && e.target.closest('.autoMarkWrap')) return;
      ensureAudio(); pickUpgrade(type);
    });
    card.addEventListener('keydown', e => {
      if (e.target !== card) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        ensureAudio(); pickUpgrade(type);
      }
    });
    const mark = card.querySelector('.autoMarkInput');
    mark.addEventListener('change', () => {
      if (!state) return;
      ensureAudio();
      state.autoUpgrade = mark.checked ? type : null;
      syncAutoMarks();
      updateHud();
    });
  });
}

function syncAutoMarks() {
  if (!state) return;
  el.upgradeChoices.querySelectorAll('.autoMarkInput').forEach(cb => {
    cb.checked = state.autoUpgrade === cb.dataset.auto;
  });
  if (el.autoLevel) el.autoLevel.checked = state.autoUpgrade === 'skill';
}

function pickUpgrade(type) {
  if (!state || state.mode !== 'levelup') return;
  if (type === 'damage' || type === 'speed' || type === 'skill') {
    const res = applyUpgrade(type);
    // Reaching the skill's max level clears its auto-level mark.
    if (res.maxed && state.autoUpgrade === type) state.autoUpgrade = null;
  } else return;
  state.pendingLevelUps = Math.max(0, state.pendingLevelUps - 1);
  sfx('pick');
  if (state.pendingLevelUps > 0) {
    renderLevelUp();
    updateHud();
    return;
  }
  el.levelOverlay.classList.add('hidden');
  el.hud.classList.remove('hidden');
  state.mode = 'playing';
  state.player.inv = Math.max(state.player.inv, 0.45);
  state.player.atkCd = Math.max(state.player.atkCd, 0.12);
  updateHud();
}

// ---------- Results ----------
function finishRun(kind) {
  if (!state) return;
  const victory = kind === 'victory';
  const endless = kind === 'endless';
  const inEndless = !!state.endless;
  state.mode = victory ? 'victory' : endless ? 'finished' : 'dead';
  state.resultKind = victory ? 'victory' : endless ? 'endless' : 'dead';
  clearInput();
  el.levelOverlay.classList.add('hidden');
  el.hud.classList.add('hidden');
  el.finishBtn.classList.add('hidden');
  const c = CLASSES[state.cls];
  if (victory) {
    el.resultKicker.textContent = 'Five minutes endured';
    el.resultTitle.innerHTML = 'DAWN <span>BREAKS</span>';
    el.resultSub.textContent = c.name + ' held the arena for five full minutes. The dead fall back into the dark — or press on into the endless night.';
  } else if (endless) {
    el.resultKicker.textContent = 'Endless trial ended';
    el.resultTitle.innerHTML = 'THE TRIAL <span>ENDS</span>';
    el.resultSub.textContent = c.name + ' called time on the endless dark after ' + fmtTime(state.elapsed) + ' of battle.';
  } else if (inEndless) {
    el.resultKicker.textContent = 'The endless dark claims another';
    el.resultTitle.innerHTML = 'YOU HAVE <span>FALLEN</span>';
    el.resultSub.textContent = c.name + ' fell in the endless trial after ' + fmtTime(state.elapsed) + ' of battle.';
  } else {
    el.resultKicker.textContent = 'The arena claims another';
    el.resultTitle.innerHTML = 'YOU HAVE <span>FALLEN</span>';
    el.resultSub.textContent = c.name + ' survived ' + fmtTime(state.elapsed) + ' of the five minutes. Rise again and hold the line.';
  }
  const skillStats = state.cls === 'knight' && isKnightAscended()
    ? [['Bloodthirst', 'Lv ' + KNIGHT_SKILL_MAX_LEVEL], ['Battle Trance', 'Lv ' + state.upgrades.trance]]
    : [['Skill level', 'Lv ' + state.upgrades.skill]];
  const stats = [
    ['Foes felled', state.kills],
    ['Final level', state.level],
    [inEndless && !victory ? 'Total time' : 'Time survived', fmtTime(victory ? SURVIVE_TIME : state.elapsed)]
  ].concat(skillStats);
  el.resultStats.innerHTML = stats.map(s => '<div class="resultStat"><span>' + s[0] + '</span><b>' + s[1] + '</b></div>').join('');
  el.resultEndless.classList.toggle('hidden', !victory);
  el.resultPrimary.textContent = victory ? 'Play Again' : 'Rise Again';
  el.resultPrimary.classList.toggle('btnGhost', victory);
  el.resultPrimary.classList.toggle('btnPrimary', !victory);
  el.resultSecondary.textContent = 'Choose Another Class';
  el.resultOverlay.classList.remove('hidden');
  sfx(victory || endless ? 'victory' : 'death');
  updateHud();
}

function startEndless() {
  if (!state || state.mode !== 'victory') return;
  ensureAudio();
  clearInput();
  state.endless = true;
  state.mode = 'playing';
  state.spawnTimer = 0;
  state.player.inv = Math.max(state.player.inv, 0.65);
  state.player.atkCd = Math.max(state.player.atkCd, 0.12);
  el.resultOverlay.classList.add('hidden');
  el.resultEndless.classList.add('hidden');
  el.hud.classList.remove('hidden');
  updateHud();
  sfx('start');
}

function showStartScreen() {
  state = null;
  levelOpen = false;
  clearInput();
  el.floaters.innerHTML = '';
  el.hud.classList.add('hidden');
  el.levelOverlay.classList.add('hidden');
  el.resultOverlay.classList.add('hidden');
  el.startOverlay.classList.remove('hidden');
  const root = document.documentElement.style;
  root.setProperty('--accent', '#e6a65f');
  root.setProperty('--accent-soft', 'rgba(230,166,95,.15)');
  root.setProperty('--accent-glow', 'rgba(230,166,95,.3)');
}
let levelOpen = false;

el.resultPrimary.addEventListener('click', () => {
  if (!state) return;
  ensureAudio();
  startRun(state.cls);
});
el.resultSecondary.addEventListener('click', () => showStartScreen());
el.resultEndless.addEventListener('click', () => startEndless());
el.finishBtn.addEventListener('click', () => {
  if (!state || state.mode !== 'playing' || !state.endless) return;
  ensureAudio();
  finishRun('endless');
});
el.autoLevel.addEventListener('change', () => {
  if (!state) return;
  ensureAudio();
  if (el.autoLevel.checked) state.autoUpgrade = 'skill';
  else if (state.autoUpgrade === 'skill') state.autoUpgrade = null;
  syncAutoMarks();
  updateHud();
});

// ---------- Keyboard ----------
addEventListener('keydown', e => {
  const code = e.code;
  const inPlaying = state && state.mode === 'playing';
  if (inPlaying && (code === 'Space' || code.indexOf('Arrow') === 0)) e.preventDefault();
  ensureAudio();

  if (state && state.mode === 'levelup') {
    let idx = -1;
    if (code === 'Digit1' || code === 'Numpad1' || e.key === '1') idx = 0;
    else if (code === 'Digit2' || code === 'Numpad2' || e.key === '2') idx = 1;
    else if (code === 'Digit3' || code === 'Numpad3' || e.key === '3') idx = 2;
    if (idx >= 0) {
      e.preventDefault();
      pickUpgrade(['damage', 'speed', 'skill'][idx]);
    }
    return;
  }
  if (state && (state.mode === 'victory' || state.mode === 'dead' || state.mode === 'finished')) {
    if (code === 'Enter' && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) {
      e.preventDefault();
      el.resultPrimary.click();
    }
    return;
  }

  keys[code] = true;
  if (inPlaying && (code === 'Space' || code === 'KeyK') && !e.repeat) {
    e.preventDefault();
    dash();
  }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { clearInput(); });

// ---------- Touch controls ----------
// The stick is a floating joystick: hidden until a touch starts on open play
// space, then it appears centred under the finger and vanishes on release.
function resetStickVisual() {
  if (el.knob) el.knob.style.transform = 'translate(0px,0px)';
  if (el.stick) el.stick.classList.remove('active');
}
let stickPointer = null;
let stickAnchorX = 0, stickAnchorY = 0;
const STICK_REACH = 39; // knob travel in px (33% of the 118px base radius)
function setStickFromPointer(e) {
  let dx = e.clientX - stickAnchorX, dy = e.clientY - stickAnchorY;
  const l = Math.hypot(dx, dy);
  if (l > STICK_REACH) { dx *= STICK_REACH / l; dy *= STICK_REACH / l; }
  el.knob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
  stick.x = dx / STICK_REACH;
  stick.y = dy / STICK_REACH;
}
// HUD panels ignore pointer events so touches pass through to the canvas;
// hit-test the visible interface boxes so a touch there never spawns the stick.
function pointOverUi(x, y) {
  const sels = ['.statusPanel', '.buildPanel', '.controlsHint', '#finishBtn', '#dashBtn', '.autoToggle', '.chamberTag > *', 'button'];
  for (const sel of sels) {
    for (const node of document.querySelectorAll(sel)) {
      const cs = getComputedStyle(node);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = node.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return true;
    }
  }
  return false;
}
addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') return;
  if (!state || state.mode !== 'playing' || el.hud.classList.contains('hidden')) return;
  if (el.touch.getClientRects().length === 0) return;
  if (stick.active) return;
  if (e.target && e.target.closest && e.target.closest('button, a, input, select, textarea, .overlay, .modal')) return;
  if (pointOverUi(e.clientX, e.clientY)) return;
  ensureAudio();
  e.preventDefault();
  stick.active = true;
  stick.id = e.pointerId;
  stickPointer = e.pointerId;
  stickAnchorX = e.clientX;
  stickAnchorY = e.clientY;
  stick.x = 0; stick.y = 0;
  el.knob.style.transform = 'translate(0px,0px)';
  el.stick.style.left = e.clientX + 'px';
  el.stick.style.top = e.clientY + 'px';
  el.stick.classList.add('active');
  try { if (e.target && e.target.setPointerCapture) e.target.setPointerCapture(e.pointerId); } catch (_) {}
}, { passive: false });
addEventListener('pointermove', e => {
  if (stick.active && e.pointerId === stickPointer) setStickFromPointer(e);
});
function endStick(e) {
  if (!stick.active) return;
  if (e && e.pointerId !== undefined && e.pointerId !== stickPointer) return;
  stick.active = false;
  stick.x = 0; stick.y = 0;
  stick.id = null;
  stickPointer = null;
  resetStickVisual();
}
addEventListener('pointerup', endStick);
addEventListener('pointercancel', endStick);
addEventListener('lostpointercapture', endStick, true);
function touchDash(e) {
  e.preventDefault();
  ensureAudio();
  if (state && state.mode === 'playing') dash();
}
el.dashBtn.addEventListener('pointerdown', touchDash);

// ---------- Loop and init ----------
let lastTs = performance.now();
function frame(now) {
  let dt = (now - lastTs) / 1000;
  lastTs = now;
  if (!(dt > 0)) dt = 0;
  if (dt > 0.05) dt = 0.05;
  time += dt;
  if (state) {
    const key = state.mode;
    const entering = lastPaintKey !== key;
    if (key === 'playing') {
      update(dt);
      updateCamera(dt);
      updateHud();
      render();
      lastPaintKey = key;
    } else {
      state.shake = Math.max(0, state.shake - dt * 30);
      // While an overlay is open the scene is frozen: repaint once on entry and
      // leave the DOM alone so the blurred backdrop is not recomposited each frame.
      if (entering) {
        render();
        updateHud();
        lastPaintKey = key;
      }
    }
  } else {
    if (lastPaintKey !== 'menu') {
      render();
      lastPaintKey = 'menu';
    }
  }
  requestAnimationFrame(frame);
}

resizeCanvas();
renderClassCards();
requestAnimationFrame(frame);
