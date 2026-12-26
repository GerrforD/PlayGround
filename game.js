// Core rules: classes, automatic combat, spawning, XP and slowed simulation.
const SIM_SCALE = 0.25;       // the game world moves at one quarter speed
const SURVIVE_TIME = 300;     // 5 real minutes to win
const SPAWN_INTERVAL = 1;     // one enemy every real second
const ENDLESS_SPAWN_MULT = 2; // endless: twice the spawn speed and twice the pack size
const ENDLESS_SCALE_TICK = 2;      // endless: +1% HP / damage / XP every 2 real seconds
const ENDLESS_SCALE_RATE = 0.01;
const ENDLESS_PACK_TICK = 20;      // endless: +1 enemy per wave every 20 real seconds
const SPLASH_RATIO = 0.6;
const ENEMY_ATTACK_INTERVAL = 0.75; // real seconds between each enemy's attacks
const ENEMY_DAMAGE_MULT = 2;        // enemy damage doubled
const ENEMY_ATTACK_CD = ENEMY_ATTACK_INTERVAL * SIM_SCALE; // 0.1875 sim seconds
const KNIGHT_LIFESTEAL_PER_LEVEL = 0.05;        // Bloodthirst: +5% heal per skill level
const KNIGHT_BLADE_FURY_CHANCE_PER_LEVEL = 0.03; // +3% chance per level to unleash Blade Fury when struck
const KNIGHT_SKILL_MAX_LEVEL = 35;               // Bloodthirst caps at Lv 35, then becomes Battle Trance
const BATTLE_TRANCE_BONUS_PER_LEVEL = 0.05;      // Battle Trance: +5% damage and attack speed per level
const BATTLE_TRANCE_RANGE_PER_LEVEL = 0.01;     // Battle Trance: +1% attack range per level
const BLADE_FURY_SPIN_PERIOD = 0.3;              // one full sword orbit around the Knight, in sim seconds
const BLADE_FURY_LIFESTEAL = 0.30;               // Blade Fury heals for 30% of damage dealt

const ICONS = {
  knight: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M53 7l4 4-27 27-8-8z" fill="currentColor" fill-opacity=".22"/><path d="M21 31l12 12"/><path d="M24 40L12 52"/><path d="M9 48l7 7"/><circle cx="10" cy="54" r="3" fill="currentColor"/></svg>',
  archer: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 9c23 11 23 35 0 46"/><path d="M20 9v46" opacity=".55"/><path d="M12 32h38"/><path d="M43 23l9 9-9 9"/><path d="M12 32l6-4m-6 4l6 4"/></svg>',
  mage: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M17 55L40 21"/><circle cx="44" cy="16" r="8" fill="currentColor" fill-opacity=".22"/><path d="M44 3v6M44 23v6M31 16h6M51 16h6M35 7l4 4M49 21l4 4"/></svg>',
  damage: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M32 6l6 16 17 1-13 11 4 17-14-9-14 9 4-17L9 23l17-1z" fill="currentColor" fill-opacity=".2"/></svg>',
  speed: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M37 5L14 35h15l-3 24 24-34H35z" fill="currentColor" fill-opacity=".2"/></svg>'
};

const CLASSES = {
  knight: {
    name: 'Knight', role: 'Melee Vanguard', icon: ICONS.knight,
    color: '#e7aa62', glow: 'rgba(231,170,98,.30)', soft: 'rgba(231,170,98,.14)',
    hp: 185, hpPerLevel: 15, regenPerLevel: 2 / 3,
    speed: 250, dashSpeed: 900,
    attack: 'melee', damage: 26, interval: 0.40, range: 88,
    skill: { name: 'Bloodthirst', short: 'Attacks heal for 5% of damage dealt per skill level. When hit, 3% per level chance to unleash Blade Fury, striking every foe within attack range and healing 30% of damage dealt. Max Lv 35 — Bloodthirst stays active; further upgrades go to Battle Trance: +5% damage, +5% attack speed and +1% attack range per level.' }
  },
  archer: {
    name: 'Archer', role: 'Ranged Hunter', icon: ICONS.archer,
    color: '#6fd1c8', glow: 'rgba(111,209,200,.28)', soft: 'rgba(111,209,200,.13)',
    hp: 185, hpPerLevel: 10, regenPerLevel: 1 / 3,
    speed: 265, dashSpeed: 940,
    attack: 'bow', damage: 19, interval: 0.34, range: 520, projSpeed: 620,
    skill: { name: 'Far Sight', short: 'Increases auto-attack range by 10% per skill level.' }
  },
  mage: {
    name: 'Mage', role: 'Ranged Arcanist', icon: ICONS.mage,
    color: '#b291f2', glow: 'rgba(178,145,242,.28)', soft: 'rgba(178,145,242,.13)',
    hp: 185, hpPerLevel: 5, regenPerLevel: 0.5 / 3,
    speed: 238, dashSpeed: 900,
    attack: 'orb', damage: 24, interval: 0.66, range: 440, projSpeed: 430,
    splashBase: 56, splashPerLevel: 24,
    skill: { name: 'Arcane Splash', short: 'Attacks explode on impact. Every skill level grows the blast radius.' }
  }
};

const ENEMY_DEFS = {
  shade:  { name: 'Shade',  hp: 38, speed: 70, r: 15, damage: 9,  xp: 18, color: '#d15c4b' },
  brute:  { name: 'Brute',  hp: 88, speed: 44, r: 24, damage: 13, xp: 32, color: '#e07a4a' },
  warden: { name: 'Warden', hp: 170, speed: 38, r: 30, damage: 17, xp: 58, color: '#f0b063' }
};

let state = null;

const keys = {};
const stick = { x: 0, y: 0, active: false, id: null };

function fmtNum(n) {
  if (Number.isInteger(n)) return String(n);
  return (Math.round(n * 100) / 100).toFixed(2).replace(/0$/, '');
}
function fmtTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60), r = s % 60;
  return m + ':' + (r < 10 ? '0' : '') + r;
}
function xpForLevel(level) { return 30 + (level - 1) * 22; }

function attackRange() {
  if (!state) return 0;
  const c = CLASSES[state.cls];
  let range = c.range;
  if (c.attack === 'bow') range *= 1 + 0.10 * state.upgrades.skill;
  else if (state.cls === 'knight' && isKnightAscended()) {
    range *= 1 + BATTLE_TRANCE_RANGE_PER_LEVEL * state.upgrades.trance;
  }
  return range;
}

// Endless scaling clock: real seconds spent past the five-minute victory mark.
function endlessSeconds() {
  return state && state.endless ? Math.max(0, state.elapsed - SURVIVE_TIME) : 0;
}
// +1% HP, damage and XP for newly spawned foes every 2 endless seconds.
function endlessEnemyScale() {
  return 1 + Math.floor(endlessSeconds() / ENDLESS_SCALE_TICK) * ENDLESS_SCALE_RATE;
}
// One extra foe per wave every 20 endless seconds, on top of the 2x base pack.
function endlessSpawnPack() {
  if (!state || !state.endless) return 1;
  return ENDLESS_SPAWN_MULT + Math.floor(endlessSeconds() / ENDLESS_PACK_TICK);
}

// Knight's Bloodthirst caps at Lv 35 and stays fully active on the hero.
// From then on the upgrade slot is taken by Battle Trance, whose levels each
// grant +5% damage and attack speed; Bloodthirst just leaves the upgrade menu.
function isKnightAscended() {
  return !!state && state.cls === 'knight' && state.upgrades.skill >= KNIGHT_SKILL_MAX_LEVEL;
}
function activeSkill() {
  const c = CLASSES[state.cls];
  if (isKnightAscended()) {
    return {
      name: 'Battle Trance',
      level: state.upgrades.trance,
      desc: 'Battle Trance: each level grants +5% damage, +5% attack speed and +1% attack range. Bloodthirst stays active at max level.'
    };
  }
  return { name: c.skill.name, level: state.upgrades.skill, desc: c.skill.short };
}
function grantBattleTranceLevels(count) {
  if (!state || state.cls !== 'knight' || count <= 0) return;
  state.upgrades.trance += count;
  const mult = Math.pow(1 + BATTLE_TRANCE_BONUS_PER_LEVEL, count);
  state.damageScale *= mult;
  state.attackSpeed *= mult;
}

function skillInfo() {
  const c = CLASSES[state.cls];
  const sk = state.upgrades.skill;
  if (state.cls === 'knight') {
    if (isKnightAscended()) {
      const tr = state.upgrades.trance;
      const heal = KNIGHT_SKILL_MAX_LEVEL * 5, chance = KNIGHT_SKILL_MAX_LEVEL * 3;
      return {
        short: 'Bloodthirst Lv ' + KNIGHT_SKILL_MAX_LEVEL + ' active (+' + heal + '% attack lifesteal · ' + chance + '% Blade Fury) · Battle Trance: +' + (tr * 5) + '% damage, +' + (tr * 5) + '% attack speed, +' + tr + '% range',
        cur: 'Battle Trance: damage & attack speed +' + (tr * 5) + '%, range +' + tr + '%',
        next: 'Battle Trance: damage & attack speed +' + ((tr + 1) * 5) + '%, range +' + (tr + 1) + '%'
      };
    }
    const heal = sk * 5, chance = sk * 3;
    if (sk >= KNIGHT_SKILL_MAX_LEVEL - 1) {
      return {
        short: 'Heal ' + heal + '% of damage dealt · Blade Fury ' + chance + '% on hit, 30% lifesteal',
        cur: 'Heal ' + heal + '% · Blade Fury ' + chance + '% on hit taken',
        next: 'Bloodthirst Lv 35 (stays active) · unlocks Battle Trance Lv 1: +5% damage, +5% attack speed, +1% range'
      };
    }
    return {
      short: 'Heal ' + heal + '% of damage dealt · Blade Fury ' + chance + '% on hit, 30% lifesteal',
      cur: 'Heal ' + heal + '% · Blade Fury ' + chance + '% on hit taken (30% lifesteal)',
      next: 'Heal ' + (sk + 1) * 5 + '% · Blade Fury ' + (sk + 1) * 3 + '% on hit taken (30% lifesteal)'
    };
  }
  if (state.cls === 'archer') {
    const cur = Math.round(c.range * (1 + 0.10 * sk));
    const nxt = Math.round(c.range * (1 + 0.10 * (sk + 1)));
    return {
      short: 'Attack range ' + cur + ' px (+' + sk * 10 + '%)',
      cur: 'Range ' + cur + ' px (' + (100 + sk * 10) + '%)',
      next: 'Range ' + nxt + ' px (' + (100 + (sk + 1) * 10) + '%)'
    };
  }
  const cur = c.splashBase + c.splashPerLevel * sk;
  const nxt = c.splashBase + c.splashPerLevel * (sk + 1);
  return {
    short: 'Splash radius ' + cur + ' px',
    cur: 'Blast radius ' + cur + ' px',
    next: 'Blast radius ' + nxt + ' px'
  };
}

function startRun(clsKey) {
  const c = CLASSES[clsKey];
  clearInput();
  const p = {
    x: arena.cx, y: arena.cy, r: 16, hp: c.hp, maxHp: c.hp, aim: Math.PI / 2,
    atkCd: 0.35, dashCd: 0, dashT: 0, dashVx: 0, dashVy: 0, inv: 0.55, hurtT: 0,
    swingT: 0, shootT: 0, castT: 0, lastDirX: 1, lastDirY: 0, moving: false, walkT: 0, afterT: 0
  };
  state = {
    cls: clsKey, mode: 'playing', elapsed: 0, spawnTimer: 0, spawnCount: 0,
    endless: false,
    level: 1, xp: 0, xpNeed: xpForLevel(1), pendingLevelUps: 0,
    autoUpgrade: null,
    damageScale: 1, attackSpeed: 1, upgrades: { damage: 0, speed: 0, skill: 0, trance: 0 },
    kills: 0, enemies: [], projectiles: [], slashes: [], explosions: [], particles: [],
    afterimages: [], nextId: 1, targetId: null, shake: 0, player: p
  };
  // First enemy appears immediately; the one-per-second cadence starts from there.
  spawnEnemy(0.55, true);
  if (typeof onRunStarted === 'function') onRunStarted();
}

function onArenaResize() {
  if (!state) return;
  clampToArena(state.player, 22);
  for (const e of state.enemies) clampToArena(e, e.r + 6);
}

function clearInput() {
  for (const k in keys) keys[k] = false;
  stick.x = 0; stick.y = 0; stick.active = false; stick.id = null;
  if (typeof resetStickVisual === 'function') resetStickVisual();
}

function chooseEnemyType(elapsed) {
  const r = Math.random();
  if (elapsed < 20) return 'shade';
  if (elapsed < 70) return r < 0.72 ? 'shade' : 'brute';
  if (elapsed < 150) return r < 0.62 ? 'shade' : r < 0.95 ? 'brute' : 'warden';
  return r < 0.56 ? 'shade' : r < 0.90 ? 'brute' : 'warden';
}

function spawnEnemy(spawnT, initial) {
  if (!state) return;
  const type = chooseEnemyType(state.elapsed);
  const def = ENEMY_DEFS[type];
  const p = state.player, idx = state.spawnCount++;
  let x = 0, y = 0;
  const baseDist = type === 'warden' ? 250 : type === 'brute' ? 225 : 195;
  for (let tries = 0; tries < 14; tries++) {
    const a = idx * 2.39996 + (Math.random() - 0.5) * 1.25;
    const d = baseDist + Math.random() * 85;
    x = p.x + Math.cos(a) * d;
    y = p.y + Math.sin(a) * d;
    const tmp = { x, y };
    clampToArena(tmp, 34);
    x = tmp.x; y = tmp.y;
    if (Math.hypot(x - p.x, y - p.y) >= 125) break;
  }
  const tier = Math.floor(state.elapsed / 60);
  const scale = endlessEnemyScale();
  const hp = Math.round(def.hp * (1 + tier * 0.10) * scale);
  state.enemies.push({
    id: state.nextId++, type, x, y, r: def.r, hp, maxHp: hp,
    speed: def.speed, damage: Math.round((def.damage + Math.floor(tier * 0.5)) * ENEMY_DAMAGE_MULT * scale),
    xp: Math.round(def.xp * (1 + tier * 0.08) * scale),
    spawnT: spawnT != null ? spawnT : 0.6,
    atkCd: (0.25 + Math.random() * 0.5) * SIM_SCALE,
    hitFlash: 0, face: 0, bob: idx * 1.71 + Math.random() * 0.4, dead: false
  });
}

// ---------- Particles ----------
function addParticle(pt) {
  if (!state) return;
  const cap = state.enemies.length > 130 ? 220 : 480;
  if (state.particles.length >= cap) return;
  state.particles.push(Object.assign({ maxLife: pt.life }, pt));
}

function burst(x, y, count, color, speed, size, life, opts) {
  opts = opts || {};
  for (let i = 0; i < count; i++) {
    const a = Math.random() * TAU;
    const sp = speed * (0.25 + Math.random() * 0.85);
    const l = life * (0.6 + Math.random() * 0.6);
    addParticle({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.up ? speed * 0.25 : 0),
      life: l, size: size * (0.6 + Math.random() * 0.8), color,
      glow: opts.glow !== false, drag: opts.drag == null ? 0.93 : opts.drag, gravity: opts.gravity || 0
    });
  }
}

function updateEffects(sdt) {
  const p = state.player;
  p.swingT = Math.max(0, p.swingT - sdt);
  p.shootT = Math.max(0, p.shootT - sdt);
  p.castT = Math.max(0, p.castT - sdt);
  for (const s of state.slashes) s.life -= sdt;
  state.slashes = state.slashes.filter(s => s.life > 0);
  for (const b of state.explosions) b.life -= sdt;
  state.explosions = state.explosions.filter(b => b.life > 0);
  for (const a of state.afterimages) a.life -= sdt;
  state.afterimages = state.afterimages.filter(a => a.life > 0);
  for (const pt of state.particles) {
    pt.x += pt.vx * sdt; pt.y += pt.vy * sdt;
    const damp = Math.pow(pt.drag, sdt * 60);
    pt.vx *= damp; pt.vy *= damp;
    pt.vy += pt.gravity * sdt;
    pt.life -= sdt;
  }
  state.particles = state.particles.filter(pt => pt.life > 0);
}

// ---------- Damage, XP, kills ----------
// Apply one level of a chosen upgrade. Returns { maxed: true } when that pick
// reaches the upgrade's level cap (Knight's Bloodthirst at Lv 35).
function applyUpgrade(type) {
  if (!state) return { maxed: false };
  if (type === 'damage') {
    state.upgrades.damage++;
    state.damageScale *= 1.1;
  } else if (type === 'speed') {
    state.upgrades.speed++;
    state.attackSpeed *= 1.1;
  } else if (type === 'skill') {
    if (state.cls === 'knight') {
      if (state.upgrades.skill < KNIGHT_SKILL_MAX_LEVEL) {
        state.upgrades.skill++;
        if (state.upgrades.skill === KNIGHT_SKILL_MAX_LEVEL) {
          grantBattleTranceLevels(1);
          return { maxed: true };
        }
      } else {
        grantBattleTranceLevels(1);
      }
    } else {
      state.upgrades.skill++;
    }
  }
  return { maxed: false };
}

function gainXp(amount) {
  if (!state) return;
  state.xp += amount;
  const c = CLASSES[state.cls];
  const p = state.player;
  let gained = false;
  // One marked upgrade (chosen by the card checkbox in the level-up menu)
  // receives every new level automatically without pausing the fight.
  let autoApplied = 0, autoType = null;
  while (state.xp >= state.xpNeed) {
    state.xp -= state.xpNeed;
    state.level++;
    if (state.autoUpgrade) {
      const type = state.autoUpgrade;
      const res = applyUpgrade(type);
      autoType = type;
      autoApplied++;
      // Marked upgrade reached its max level: clear the auto mark.
      if (res.maxed) state.autoUpgrade = null;
    } else {
      state.pendingLevelUps++;
    }
    state.xpNeed = xpForLevel(state.level);
    p.maxHp += c.hpPerLevel;
    p.hp = Math.min(p.maxHp, p.hp + c.hpPerLevel);
    gained = true;
  }
  if (gained) {
    burst(p.x, p.y - 8, 26, c.color, 180, 3.2, 0.8, { up: true, glow: true });
    state.explosions.push({ x: p.x, y: p.y - 4, maxR: 92, life: 0.45, maxLife: 0.45, color: c.color });
    if (autoApplied > 0) {
      let label;
      if (autoType === 'damage') label = 'MIGHT Lv ' + state.upgrades.damage;
      else if (autoType === 'speed') label = 'ALACRITY Lv ' + state.upgrades.speed;
      else {
        const sk = activeSkill();
        label = sk.name.toUpperCase() + ' Lv ' + sk.level;
      }
      spawnFloater(p.x, p.y - 48, label, '#ffd88f', 'blade');
      sfx('pick');
    }
    if (state.pendingLevelUps > 0) {
      if (state.mode === 'playing') openLevelUp();
      else if (state.mode === 'levelup') refreshLevelUp();
    }
  }
}

function dealDamage(e, amount, source) {
  if (!e || e.dead || !state) return;
  const dmg = amount;
  e.hp -= dmg;
  e.hitFlash = 0.14;
  state.shake = Math.max(state.shake, source === 'splash' ? 2.5 : 3.5);
  spawnFloater(
    e.x + (Math.random() - 0.5) * 16,
    e.y - (e.type === 'warden' ? 58 : e.type === 'brute' ? 44 : 26),
    String(Math.max(1, Math.round(dmg))),
    source === 'splash' ? '#d9b4ff' : source === 'bladeFury' ? '#ffd27a' : '#fff0d2',
    source === 'splash' ? 'small' : ''
  );
  burst(e.x, e.y - (e.type === 'shade' ? 8 : 14), source === 'splash' ? 5 : 4,
    source === 'splash' ? '#b791f4' : source === 'bladeFury' ? '#f0b063' : '#ffd08a', 95, 2.4, 0.35);

  if (state.cls === 'knight' && source === 'attack' && state.upgrades.skill > 0) {
    const heal = dmg * KNIGHT_LIFESTEAL_PER_LEVEL * state.upgrades.skill;
    const p = state.player;
    if (heal > 0) {
      p.hp = Math.min(p.maxHp, p.hp + heal);
      if (heal >= 0.5) {
        spawnFloater(p.x + (Math.random() - 0.5) * 20, p.y - 38, '+' + Math.round(heal), '#8fe3a4', 'heal');
        burst(p.x, p.y - 8, 3, '#8fe3a4', 50, 2, 0.4, { up: true });
      }
    }
  }
  if (e.hp <= 0) killEnemy(e);
}

function killEnemy(e) {
  if (e.dead) return;
  e.dead = true;
  state.kills++;
  const def = ENEMY_DEFS[e.type];
  const big = e.type === 'warden' ? 1.7 : e.type === 'brute' ? 1.25 : 1;
  burst(e.x, e.y - 8, Math.round(18 * big), def.color, 170 * big, 3 * big, 0.65, { up: true, glow: true });
  burst(e.x, e.y - 8, 8, '#ffd495', 120, 2.2, 0.5, { up: true });
  state.explosions.push({ x: e.x, y: e.y - 4, maxR: e.r * 2.5, life: 0.3, maxLife: 0.3, color: def.color });
  state.shake = Math.max(state.shake, e.type === 'shade' ? 3.5 : 7);
  spawnFloater(e.x, e.y - e.r - 30, '+' + e.xp + ' XP', '#c9a7ff', 'xp');
  sfx(e.type === 'warden' ? 'killBig' : 'kill');
  gainXp(e.xp);
}

// Blade Fury: when the Knight is struck, a skill-level chance to slash every
// enemy within his attack range as a sword sweeps once around him (0.3 s/turn).
function bladeFury() {
  const p = state.player;
  const cls = CLASSES.knight;
  const reach = attackRange();
  const dmg = cls.damage * state.damageScale;
  state.slashes.push({
    x: p.x, y: p.y, a: Math.random() * TAU,
    life: BLADE_FURY_SPIN_PERIOD, maxLife: BLADE_FURY_SPIN_PERIOD,
    kind: 'bladeFury', radius: 56, range: reach + 12, color: cls.color
  });
  state.shake = Math.max(state.shake, 6);
  burst(p.x, p.y - 6, 16, cls.color, 190, 3, 0.5, { up: true });
  spawnFloater(p.x, p.y - 48, 'BLADE FURY', '#ffd88f', 'blade');
  sfx('boom');
  const targets = state.enemies.filter(e =>
    !e.dead && e.spawnT <= 0 && Math.hypot(e.x - p.x, e.y - p.y) <= reach + e.r);
  let dealt = 0;
  for (const e of targets) {
    const before = Math.max(0, e.hp);
    dealDamage(e, dmg, 'bladeFury');
    dealt += Math.min(before, dmg);
  }
  // Blade Fury siphons 30% of the damage it deals back to the Knight.
  if (dealt > 0) {
    const heal = dealt * BLADE_FURY_LIFESTEAL;
    p.hp = Math.min(p.maxHp, p.hp + heal);
    if (heal >= 0.5) {
      spawnFloater(p.x + (Math.random() - 0.5) * 20, p.y - 38, '+' + Math.round(heal), '#8fe3a4', 'heal');
      burst(p.x, p.y - 8, 4, '#8fe3a4', 60, 2, 0.4, { up: true });
    }
  }
}

function damagePlayer(amount) {
  const p = state.player;
  if (!state || state.mode !== 'playing' || p.inv > 0 || p.hp <= 0) return;
  p.hp -= amount;
  // No shared post-hit invulnerability: every foe in reach strikes on its own
  // cooldown, so a surrounded hero takes a hit from each attacker. `p.inv` is
  // reserved for dash / spawn / level-up protection.
  p.hurtT = 0.3;
  state.shake = Math.max(state.shake, 9);
  spawnFloater(p.x + (Math.random() - 0.5) * 16, p.y - 36, '-' + amount, '#ff8a76', '');
  burst(p.x, p.y - 10, 10, '#ff7b62', 130, 2.6, 0.5, { up: false });
  sfx('hurt');
  if (p.hp <= 0) {
    p.hp = 0;
    burst(p.x, p.y - 10, 34, CLASSES[state.cls].color, 200, 3.4, 0.8, { up: true });
    sfx('death');
    finishRun('dead');
  } else if (state.cls === 'knight' && state.upgrades.skill > 0 &&
             Math.random() < KNIGHT_BLADE_FURY_CHANCE_PER_LEVEL * state.upgrades.skill) {
    bladeFury();
  }
}

// ---------- Auto-attack ----------
function getNearestEnemy() {
  if (!state) return null;
  const p = state.player;
  let best = null, bd = Infinity;
  for (const e of state.enemies) {
    if (e.dead || e.spawnT > 0) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function tryAutoAttack(target) {
  const p = state.player, cls = CLASSES[state.cls];
  const dx = target.x - p.x, dy = target.y - p.y;
  const d = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);

  if (cls.attack === 'melee') {
    const range = attackRange();
    if (d > range + target.r) return;
    p.atkCd = cls.interval / state.attackSpeed;
    p.swingT = 0.18;
    state.slashes.push({ x: p.x, y: p.y, a: ang, life: 0.18, maxLife: 0.18, kind: 'knight', range, color: cls.color });
    dealDamage(target, cls.damage * state.damageScale, 'attack');
    sfx('slash');
  } else if (cls.attack === 'bow') {
    const range = attackRange();
    if (d > range) return;
    p.atkCd = cls.interval / state.attackSpeed;
    p.shootT = 0.16;
    const a = ang + (Math.random() - 0.5) * 0.03;
    state.projectiles.push({
      kind: 'arrow', x: p.x + Math.cos(ang) * 26, y: p.y - 4 + Math.sin(ang) * 26,
      vx: Math.cos(a) * cls.projSpeed, vy: Math.sin(a) * cls.projSpeed, speed: cls.projSpeed,
      life: range / cls.projSpeed + 0.12, damage: cls.damage * state.damageScale,
      targetId: target.id, radius: 5, hit: false, color: cls.color
    });
    burst(p.x + Math.cos(ang) * 30, p.y - 4 + Math.sin(ang) * 30, 3, cls.color, 70, 1.8, 0.28);
    sfx('bow');
  } else {
    const range = attackRange();
    if (d > range) return;
    p.atkCd = cls.interval / state.attackSpeed;
    p.castT = 0.20;
    state.slashes.push({ x: p.x, y: p.y, a: 0, life: 0.2, maxLife: 0.2, kind: 'cast', range: 32, color: cls.color });
    state.projectiles.push({
      kind: 'orb', x: p.x + Math.cos(ang) * 28, y: p.y - 4 + Math.sin(ang) * 28,
      vx: Math.cos(ang) * cls.projSpeed, vy: Math.sin(ang) * cls.projSpeed, speed: cls.projSpeed,
      life: range / cls.projSpeed + 0.18, damage: cls.damage * state.damageScale,
      targetId: target.id, radius: 9, hit: false, color: cls.color,
      splash: cls.splashBase + cls.splashPerLevel * state.upgrades.skill, trailT: 0
    });
    sfx('mage');
  }
}

function normAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

function impactProjectile(pr, e) {
  pr.hit = true;
  const p = state.player;
  if (pr.kind === 'arrow') {
    dealDamage(e, pr.damage, 'attack');
    burst(pr.x, pr.y, 6, '#bff3ea', 100, 2.2, 0.3);
    sfx('hit');
    return;
  }
  // Mage orb: direct hit plus area splash
  const x = e.x, y = e.y;
  state.explosions.push({ x, y, maxR: pr.splash, life: 0.34, maxLife: 0.34, color: CLASSES.mage.color });
  state.shake = Math.max(state.shake, 5);
  burst(x, y, 16, '#b291f2', 180, 3, 0.55, { up: true });
  sfx('boom');
  dealDamage(e, pr.damage, 'attack');
  for (const o of state.enemies) {
    if (o === e || o.dead || o.spawnT > 0) continue;
    if (Math.hypot(o.x - x, o.y - y) <= pr.splash + o.r * 0.4) {
      dealDamage(o, pr.damage * SPLASH_RATIO, 'splash');
    }
  }
}

function updateProjectiles(sdt) {
  for (const pr of state.projectiles) {
    if (pr.hit) continue;
    pr.px = pr.x; pr.py = pr.y;
    pr.life -= sdt;

    if (pr.targetId) {
      const target = state.enemies.find(e => e.id === pr.targetId && !e.dead && e.spawnT <= 0);
      if (target) {
        const desired = Math.atan2(target.y - pr.y, target.x - pr.x);
        let cur = Math.atan2(pr.vy, pr.vx);
        const diff = normAngle(desired - cur);
        const turn = (pr.kind === 'arrow' ? 8.5 : 5.0) * sdt;
        cur += clamp(diff, -turn, turn);
        pr.vx = Math.cos(cur) * pr.speed;
        pr.vy = Math.sin(cur) * pr.speed;
      }
    }
    pr.x += pr.vx * sdt;
    pr.y += pr.vy * sdt;

    if (pr.kind === 'orb') {
      pr.trailT -= sdt;
      if (pr.trailT <= 0) {
        pr.trailT = 0.03;
        addParticle({ x: pr.x + (Math.random() - 0.5) * 8, y: pr.y + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 26, vy: -12 - Math.random() * 20, life: 0.45, size: 4.5,
          color: CLASSES.mage.color, glow: true, drag: 0.95, gravity: 0 });
      }
    }
    for (const e of state.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      if (Math.hypot(e.x - pr.x, e.y - pr.y) <= e.r + pr.radius) {
        impactProjectile(pr, e);
        break;
      }
    }
  }
  state.projectiles = state.projectiles.filter(pr => !pr.hit && pr.life > 0);
}

// ---------- Enemy movement ----------
function separateEnemies() {
  const list = state.enemies.filter(e => !e.dead && e.spawnT <= 0);
  if (list.length < 2) return;
  const cell = 72;
  const grid = new Map();
  for (const e of list) {
    const k = Math.floor(e.x / cell) + ',' + Math.floor(e.y / cell);
    let bucket = grid.get(k);
    if (!bucket) { bucket = []; grid.set(k, bucket); }
    bucket.push(e);
  }
  for (const e of list) {
    const cx = Math.floor(e.x / cell), cy = Math.floor(e.y / cell);
    for (let ix = -1; ix <= 1; ix++) {
      for (let iy = -1; iy <= 1; iy++) {
        const bucket = grid.get((cx + ix) + ',' + (cy + iy));
        if (!bucket) continue;
        for (const o of bucket) {
          if (o.id <= e.id) continue;
          const dx = o.x - e.x, dy = o.y - e.y;
          const minD = (e.r + o.r) * 0.92;
          const d2 = dx * dx + dy * dy;
          if (d2 > 0.001 && d2 < minD * minD) {
            const d = Math.sqrt(d2), push = (minD - d) * 0.5;
            const nx = dx / d, ny = dy / d;
            e.x -= nx * push; e.y -= ny * push;
            o.x += nx * push; o.y += ny * push;
          }
        }
      }
    }
  }
}

function updateEnemies(sdt, dt) {
  const p = state.player;
  for (const e of state.enemies) {
    if (e.dead) continue;
    if (e.spawnT > 0) { e.spawnT -= dt; continue; }
    e.hitFlash = Math.max(0, e.hitFlash - sdt);
    e.atkCd = Math.max(0, e.atkCd - sdt);
    const dx = p.x - e.x, dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 0.001;
    e.face = Math.atan2(dy, dx);
    const contact = e.r + p.r + 2;
    if (d > contact - 1) {
      const step = Math.min(e.speed * sdt, d - contact + 1);
      if (step > 0) { e.x += dx / d * step; e.y += dy / d * step; }
    }
    if (d <= contact + 5 && e.atkCd <= 0 && state.mode === 'playing') {
      e.atkCd = ENEMY_ATTACK_CD;
      damagePlayer(e.damage);
      if (state.mode !== 'playing') return;
    }
  }
  separateEnemies();
  for (const e of state.enemies) if (!e.dead && e.spawnT <= 0) clampToArena(e, e.r + 6);
}

// ---------- Movement and dash ----------
function updatePlayerMovement(sdt) {
  const p = state.player;
  p.moving = false;
  if (p.dashT > 0) {
    p.dashT -= sdt;
    p.x += p.dashVx * sdt;
    p.y += p.dashVy * sdt;
    p.afterT -= sdt;
    if (p.afterT <= 0) {
      p.afterT = 0.025;
      state.afterimages.push({ x: p.x, y: p.y, cls: state.cls, aim: p.aim, life: 0.26, maxLife: 0.26 });
      addParticle({
        x: p.x + (Math.random() - 0.5) * 14, y: p.y + 8 + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 35, vy: -12 - Math.random() * 20, life: 0.45,
        size: 3, color: CLASSES[state.cls].color, glow: true, drag: 0.94, gravity: 0
      });
    }
    clampToArena(p, 22);
    return;
  }
  let mx = ((keys.KeyD || keys.ArrowRight) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft) ? 1 : 0) + stick.x;
  let my = ((keys.KeyS || keys.ArrowDown) ? 1 : 0) - ((keys.KeyW || keys.ArrowUp) ? 1 : 0) + stick.y;
  const m = Math.hypot(mx, my);
  if (m > 0.1) {
    if (m > 1) { mx /= m; my /= m; }
    const sp = CLASSES[state.cls].speed;
    p.x += mx * sp * sdt;
    p.y += my * sp * sdt;
    const l = Math.hypot(mx, my) || 1;
    p.lastDirX = mx / l; p.lastDirY = my / l;
    p.moving = true;
    p.walkT += sdt * 13;
  } else {
    p.walkT += sdt * 2;
  }
  clampToArena(p, 22);
}

function dash() {
  if (!state || state.mode !== 'playing') return;
  const p = state.player;
  if (p.dashCd > 0 || p.dashT > 0) return;
  let dx = ((keys.KeyD || keys.ArrowRight) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft) ? 1 : 0) + stick.x;
  let dy = ((keys.KeyS || keys.ArrowDown) ? 1 : 0) - ((keys.KeyW || keys.ArrowUp) ? 1 : 0) + stick.y;
  if (Math.hypot(dx, dy) < 0.18) { dx = p.lastDirX; dy = p.lastDirY; }
  const l = Math.hypot(dx, dy) || 1;
  dx /= l; dy /= l;
  p.lastDirX = dx; p.lastDirY = dy;
  const cls = CLASSES[state.cls];
  p.dashT = 0.16;
  p.dashVx = dx * cls.dashSpeed;
  p.dashVy = dy * cls.dashSpeed;
  p.inv = Math.max(p.inv, 0.34);
  p.dashCd = 0.95;
  p.afterT = 0;
  state.shake = Math.max(state.shake, 3);
  burst(p.x, p.y + 8, 10, cls.color, 120, 2.6, 0.45, { up: true });
  sfx('dash');
}

// ---------- Main update ----------
function update(dt) {
  if (!state || state.mode !== 'playing') return;
  const p = state.player;
  const cls = CLASSES[state.cls];
  const sdt = dt * SIM_SCALE;

  // Survival clock and spawning stay in real time.
  state.elapsed += dt;
  if (!state.endless && state.elapsed >= SURVIVE_TIME) {
    state.elapsed = SURVIVE_TIME;
    finishRun('victory');
    return;
  }
  // Endless mode doubles the spawn cadence, doubles the base pack and adds
  // one more foe per wave every 20 endless seconds.
  const spawnRate = state.endless ? ENDLESS_SPAWN_MULT : 1;
  const spawnPack = state.endless ? endlessSpawnPack() : 1;
  state.spawnTimer += dt * spawnRate;
  if (state.spawnTimer >= SPAWN_INTERVAL) {
    state.spawnTimer -= SPAWN_INTERVAL;
    for (let i = 0; i < spawnPack; i++) spawnEnemy();
  }

  // Simulation cooldowns run at quarter speed.
  p.atkCd = Math.max(0, p.atkCd - sdt);
  p.dashCd = Math.max(0, p.dashCd - sdt);
  p.inv = Math.max(0, p.inv - sdt);
  p.hurtT = Math.max(0, p.hurtT - sdt);

  // Regeneration and the survival timer are real-time seconds.
  p.hp = Math.min(p.maxHp, p.hp + cls.regenPerLevel * state.level * dt);

  updatePlayerMovement(sdt);

  const target = getNearestEnemy();
  state.targetId = target ? target.id : null;
  if (target) {
    p.aim = Math.atan2(target.y - p.y, target.x - p.x);
    if (p.atkCd <= 0) tryAutoAttack(target);
  } else if (p.moving) {
    p.aim = Math.atan2(p.lastDirY, p.lastDirX);
  }

  updateProjectiles(sdt);
  if (state.mode === 'playing') updateEnemies(sdt, dt);
  else if (state.mode !== 'levelup') return;

  updateEffects(sdt);
  state.shake = Math.max(0, state.shake - dt * 30);
}

function getElapsedRemaining() { return state ? Math.max(0, SURVIVE_TIME - state.elapsed) : SURVIVE_TIME; }
