// Ember Banner Tactics — entry point. Owns the screen/phase state machine,
// mouse and keyboard input, and the animation playback of the events the
// rules in world.js produce (movement paths, lunges, projectiles, damage
// numbers, particles, banners). Rendering is render.js; sounds are audio.js.

import { BOARD, CLASSES, FIELD, SAVE_KEY } from './config.js';
import { MISSIONS } from './maps.js';
import { World, key } from './world.js';
import {
  BUTTONS, SCREEN_CAMPAIGN, SCREEN_LOSE, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN,
  draw, tileCentre,
} from './render.js';
import { isMuted, play, setMuted } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const state = {
  screen: SCREEN_TITLE,
  world: new World(MISSIONS[0]),
  missionIndex: 0,
  carry: {},
  campaignScore: 0,
  best: Number(localStorage.getItem(SAVE_KEY) ?? 0) || 0,
  phase: 'move', // 'move' | 'action' | 'busy'
  cursor: { x: 1, y: 4 },
  moveTiles: null,
  attackTiles: new Set(),
  healTiles: new Set(),
  pathPreview: null,
  forecast: null,
  healForecast: null,
  inspect: null,
  hoverButton: null,
  floaters: [],
  particles: [],
  projectiles: [],
  banner: null,
  help: false,
  muted: false,
  instruction: 'Six heroes. Three missions. One frozen valley.',
  time: 0,
  turnStart: null,
  movedThisTurn: false,
};

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

function announce(message) {
  statusEl.textContent = message;
}

function banner(title, sub = '') {
  state.banner = { title, sub, life: 1.5, maxLife: 1.5 };
}

function floater(x, y, str, colour, size = 22) {
  const [cx, cy] = tileCentre(x, y);
  state.floaters.push({ x: cx, y: cy - 34, str, colour, size, life: 1.25 });
}

function burst(x, y, colours, count = 22) {
  const [cx, cy] = tileCentre(x, y);
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 130;
    state.particles.push({
      x: cx, y: cy - 10,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 60,
      size: 1.8 + Math.random() * 2.6,
      colour: colours[i % colours.length],
      life: 0.55 + Math.random() * 0.4, maxLife: 0.95,
    });
  }
}

// ------------------------------------------------------------ mission flow

function startMission(index) {
  state.missionIndex = index;
  state.world = new World(MISSIONS[index], state.carry);
  state.screen = SCREEN_PLAY;
  state.floaters = [];
  state.particles = [];
  state.projectiles = [];
  banner(MISSIONS[index].title, MISSIONS[index].brief);
  announce(`${MISSIONS[index].title}. ${MISSIONS[index].brief}`);
  beginTurn();
}

function startCampaign() {
  state.carry = {};
  state.campaignScore = 0;
  startMission(0);
}

function missionWon() {
  const { world } = state;
  const score = world.score();
  state.campaignScore += score.total;
  state.carry = world.carryOut();
  play('win');
  if (state.missionIndex >= MISSIONS.length - 1) {
    state.screen = SCREEN_CAMPAIGN;
    if (state.campaignScore > state.best) {
      state.best = state.campaignScore;
      localStorage.setItem(SAVE_KEY, String(state.best));
    }
    state.instruction = 'The Pale Warden is defeated. The banner still burns.';
  } else {
    state.screen = SCREEN_WIN;
    state.instruction = `Mission complete — rank ${score.rank}, ${score.total} points.`;
  }
  announce(state.instruction);
}

function missionLost() {
  state.screen = SCREEN_LOSE;
  play('lose');
  state.instruction = 'The banner falls… this time.';
  announce(state.instruction);
}

// ------------------------------------------------------------ turn flow

function refreshTargets(unit) {
  const { foes, mend } = state.world.targetsFrom(unit, unit.x, unit.y);
  state.attackTiles = new Set(foes.map((t) => key(t.x, t.y)));
  state.healTiles = new Set(mend.map((t) => key(t.x, t.y)));
}

function clearHighlights() {
  state.moveTiles = null;
  state.attackTiles = new Set();
  state.healTiles = new Set();
  state.pathPreview = null;
  state.forecast = null;
  state.healForecast = null;
}

async function beginTurn() {
  const { world } = state;
  clearHighlights();
  if (world.checkOver() === 'win') { missionWon(); return; }
  if (world.checkOver() === 'lose') { missionLost(); return; }
  const unit = world.active();
  if (!unit) return;
  state.turnStart = { x: unit.x, y: unit.y };
  state.movedThisTurn = false;
  state.cursor = { x: unit.x, y: unit.y };
  state.inspect = unit;
  const healEvents = world.beginTurn(unit);
  for (const event of healEvents) {
    floater(event.x, event.y, `+${event.amount} HP`, '#7be495', 18);
    play('heal');
  }
  if (unit.side === 'enemy') {
    state.phase = 'busy';
    state.instruction = `${unit.name} (${CLASSES[unit.cls].label}) is moving…`;
    await sleep(520);
    await runEnemy(unit);
    return;
  }
  state.phase = 'move';
  state.moveTiles = world.moveRange(unit);
  refreshTargets(unit);
  play('turn');
  state.instruction = state.attackTiles.size > 0
    ? `${unit.name}’s turn — blue tiles move, red foes are already in range.`
    : `${unit.name}’s turn — click a blue tile to move (terrain costs apply).`;
  announce(state.instruction);
}

async function finishTurn() {
  clearHighlights();
  state.phase = 'busy';
  const before = state.world.round;
  state.world.endTurn();
  if (state.world.checkOver() === 'win') { missionWon(); return; }
  if (state.world.checkOver() === 'lose') { missionLost(); return; }
  if (state.world.round !== before) {
    banner(`Round ${state.world.round}`, 'Initiative resets — fastest acts first.');
    await sleep(650);
  }
  await beginTurn();
}

async function animateMove(unit, path) {
  for (let i = 1; i < path.length; i += 1) {
    const [fromX, fromY] = path[i - 1];
    const [toX, toY] = path[i];
    const steps = 7;
    for (let s = 1; s <= steps; s += 1) {
      unit.ax = fromX + (toX - fromX) * (s / steps);
      unit.ay = fromY + (toY - fromY) * (s / steps);
      await sleep(16);
    }
    play('step');
  }
  unit.x = path[path.length - 1][0];
  unit.y = path[path.length - 1][1];
  unit.ax = unit.x;
  unit.ay = unit.y;
}

async function animateEvents(attacker, target, events) {
  const ranged = Math.abs(attacker.x - target.x) + Math.abs(attacker.y - target.y) > 1 ||
    ['archer', 'mage', 'hexer'].includes(attacker.cls);
  if (ranged) {
    const [sx, sy] = tileCentre(attacker.x, attacker.y);
    const [tx, ty] = tileCentre(target.x, target.y);
    const colour = attacker.cls === 'mage' ? '#ff8c42'
      : attacker.cls === 'hexer' ? '#9fd8ff' : '#ffe9a8';
    state.projectiles.push({
      x: sx, y: sy - 22, vx: (tx - sx) * 3.2, vy: (ty - 12 - (sy - 22)) * 3.2,
      tx, ty: ty - 12, colour, life: 0.32,
    });
    play(attacker.cls === 'mage' ? 'fire' : 'arrow');
    await sleep(330);
  } else {
    const dx = Math.sign(target.x - attacker.x) * 0.42;
    const dy = Math.sign(target.y - attacker.y) * 0.42;
    attacker.lungeX = dx;
    attacker.lungeY = dy;
    play('sword');
    await sleep(150);
    attacker.lungeX = 0;
    attacker.lungeY = 0;
  }
  for (const event of events) {
    const unit = state.world.byUid(event.uid);
    if (event.type === 'hit' || event.type === 'counter') {
      if (unit) unit.flash = 0.8;
      floater(event.x, event.y, `-${event.amount}`, event.type === 'counter' ? '#ffb3b3' : '#ffd166');
      burst(event.x, event.y, ['#ffd166', '#ff8c42', '#ffffff'], 16);
      play('hit');
    } else if (event.type === 'crit') {
      if (unit) unit.flash = 1;
      floater(event.x, event.y, `CRIT -${event.amount}`, '#ffdf6b', 30);
      burst(event.x, event.y, ['#ffdf6b', '#e5534b', '#ffffff'], 30);
      play('crit');
    } else if (event.type === 'splash') {
      floater(event.x, event.y, `splash -${event.amount}`, '#ffab7a', 17);
      burst(event.x, event.y, ['#ff8c42', '#ffb347'], 12);
    } else if (event.type === 'miss') {
      floater(event.x, event.y, 'MISS', '#cfe3f5', 20);
      play('miss');
    } else if (event.type === 'heal') {
      floater(event.x, event.y, `+${event.amount} HP`, '#7be495', 20);
      burst(event.x, event.y, ['#7be495', '#d8ffe2'], 14);
      play('heal');
    } else if (event.type === 'levelup') {
      if (unit) floater(unit.x, unit.y, `LEVEL ${event.level}!`, '#7fc4e8', 24);
      play('levelup');
    } else if (event.type === 'death') {
      burst(event.x, event.y, ['#cfe8f5', '#7fc4e8', '#ffffff'], 30);
      play('death');
      if (unit) {
        for (let i = 0; i < 10; i += 1) {
          unit.fade = 1 - i / 10;
          await sleep(34);
        }
        unit.fade = 0;
      }
    }
    await sleep(170);
  }
  await sleep(240);
}

async function doAction(attacker, target) {
  state.phase = 'busy';
  clearHighlights();
  const events = state.world.resolveAction(attacker, target);
  await animateEvents(attacker, target, events);
  await finishTurn();
}

async function runEnemy(unit) {
  const plan = state.world.planEnemy(unit);
  if (plan.path.length > 1) await animateMove(unit, plan.path);
  else { unit.x = plan.to[0]; unit.y = plan.to[1]; }
  await sleep(220);
  if (plan.targetUid) {
    const target = state.world.byUid(plan.targetUid);
    if (target && target.alive) {
      const events = state.world.resolveAction(unit, target);
      await animateEvents(unit, target, events);
    }
  } else {
    state.world.log.unshift(`${unit.name} advances.`);
  }
  await finishTurn();
}

// ------------------------------------------------------------ input

function toLogical(event) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
  const offsetX = (rect.width - FIELD.width * scale) / 2;
  const offsetY = (rect.height - FIELD.height * scale) / 2;
  return {
    x: (event.clientX - rect.left - offsetX) / scale,
    y: (event.clientY - rect.top - offsetY) / scale,
  };
}

function tileAtPoint(px, py) {
  const x = Math.floor((px - BOARD.x) / BOARD.tile);
  const y = Math.floor((py - BOARD.y) / BOARD.tile);
  return x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows ? { x, y } : null;
}

function updateCursor(tile) {
  state.cursor = tile;
  const { world } = state;
  const active = world.active();
  const occupant = world.unitAt(tile.x, tile.y);
  state.inspect = occupant ?? active;
  state.forecast = null;
  state.healForecast = null;
  state.pathPreview = null;
  if (!active || active.side !== 'player' || state.phase === 'busy') return;
  if (state.phase === 'move' && state.moveTiles) {
    const node = state.moveTiles.get(key(tile.x, tile.y));
    if (node && node.path.length > 1) state.pathPreview = node.path;
  }
  if (occupant && state.attackTiles.has(key(tile.x, tile.y))) {
    state.forecast = { attacker: active, target: occupant, f: world.forecast(active, occupant) };
  } else if (occupant && state.healTiles.has(key(tile.x, tile.y))) {
    state.healForecast = {
      attacker: active, target: occupant,
      amount: Math.min(CLASSES[active.cls].heal, occupant.maxHp - occupant.hp),
    };
  }
}

async function confirmTile(tile) {
  const { world } = state;
  const active = world.active();
  if (!active || active.side !== 'player' || state.phase === 'busy') return;
  const occupant = world.unitAt(tile.x, tile.y);
  if (occupant && (state.attackTiles.has(key(tile.x, tile.y)) ||
      state.healTiles.has(key(tile.x, tile.y)))) {
    await doAction(active, occupant);
    return;
  }
  if (state.phase === 'move' && state.moveTiles) {
    const node = state.moveTiles.get(key(tile.x, tile.y));
    if (node && node.path.length > 1) {
      state.phase = 'busy';
      clearHighlights();
      play('move');
      await animateMove(active, node.path);
      state.movedThisTurn = true;
      state.phase = 'action';
      refreshTargets(active);
      state.cursor = { x: active.x, y: active.y };
      state.instruction = state.attackTiles.size > 0
        ? `${active.name} — click a red foe to attack, or Wait (E). Esc undoes the move.`
        : state.healTiles.size > 0
          ? `${active.name} — click a green ally to mend, or Wait (E). Esc undoes the move.`
          : `${active.name} — no foe in range. Wait (E) to end the turn, Esc to undo.`;
      announce(state.instruction);
    }
  }
}

async function waitTurn() {
  const active = state.world.active();
  if (!active || active.side !== 'player' || state.phase === 'busy') return;
  state.world.log.unshift(`${active.name} waits.`);
  await finishTurn();
}

function undoMove() {
  const active = state.world.active();
  if (!active || state.phase !== 'action' || !state.turnStart) return;
  active.x = state.turnStart.x;
  active.y = state.turnStart.y;
  active.ax = active.x;
  active.ay = active.y;
  state.movedThisTurn = false;
  state.phase = 'move';
  state.moveTiles = state.world.moveRange(active);
  refreshTargets(active);
  state.cursor = { x: active.x, y: active.y };
  state.instruction = `${active.name}’s turn — move undone. Choose again.`;
  play('select');
}

function advanceScreen() {
  if (state.screen === SCREEN_TITLE || state.screen === SCREEN_CAMPAIGN) startCampaign();
  else if (state.screen === SCREEN_WIN) startMission(state.missionIndex + 1);
  else if (state.screen === SCREEN_LOSE) startMission(state.missionIndex);
}

canvas.addEventListener('pointermove', (event) => {
  const point = toLogical(event);
  const button = BUTTONS.find((b) =>
    point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
  state.hoverButton = button?.id ?? null;
  canvas.style.cursor = button || state.screen !== SCREEN_PLAY ? 'pointer' : 'default';
  if (state.screen !== SCREEN_PLAY || state.help) return;
  const tile = tileAtPoint(point.x, point.y);
  if (tile) updateCursor(tile);
});

canvas.addEventListener('pointerdown', async (event) => {
  const point = toLogical(event);
  if (state.help) { state.help = false; return; }
  if (state.screen !== SCREEN_PLAY) { advanceScreen(); return; }
  const button = BUTTONS.find((b) =>
    point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
  if (button) {
    if (button.id === 'wait') await waitTurn();
    else if (button.id === 'help') state.help = true;
    else if (button.id === 'mute') {
      state.muted = !state.muted;
      setMuted(state.muted);
    }
    return;
  }
  const tile = tileAtPoint(point.x, point.y);
  if (tile) {
    updateCursor(tile);
    await confirmTile(tile);
  }
});

window.addEventListener('keydown', async (event) => {
  const k = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) event.preventDefault();
  if (k === 'm') {
    state.muted = !state.muted;
    setMuted(state.muted);
    return;
  }
  if (k === 'h') { state.help = !state.help; return; }
  if (state.help) {
    if (k === 'escape') state.help = false;
    return;
  }
  if (state.screen !== SCREEN_PLAY) {
    if (k === ' ' || k === 'enter') advanceScreen();
    return;
  }
  const moves = {
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  };
  if (moves[k]) {
    const [dx, dy] = moves[k];
    updateCursor({
      x: Math.max(0, Math.min(BOARD.cols - 1, state.cursor.x + dx)),
      y: Math.max(0, Math.min(BOARD.rows - 1, state.cursor.y + dy)),
    });
    play('select');
  } else if (k === 'enter' || k === ' ') {
    await confirmTile(state.cursor);
  } else if (k === 'e') {
    await waitTurn();
  } else if (k === 'escape') {
    undoMove();
  }
});

// ------------------------------------------------------------ frame loop

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;
  for (const floaterItem of state.floaters) {
    floaterItem.life -= dt;
    floaterItem.y -= dt * 34;
  }
  state.floaters = state.floaters.filter((f) => f.life > 0);
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 190 * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const shot of state.projectiles) {
    shot.life -= dt;
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
  }
  state.projectiles = state.projectiles.filter((s) => s.life > 0);
  if (state.banner) {
    state.banner.life -= dt;
    if (state.banner.life <= 0) state.banner = null;
  }
  for (const unit of state.world.units) {
    if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - dt * 2.4);
  }
  const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0d1219';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale,
    (canvas.width - FIELD.width * scale) / 2,
    (canvas.height - FIELD.height * scale) / 2);
  draw(ctx, state);
  requestAnimationFrame(frame);
}

// Screenshot staging (?shot=start|play|combat|end) or a fresh title screen.
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  if (shot === 'end') {
    state.missionIndex = 2;
    state.world = new World(MISSIONS[2], {
      bram: { level: 3, xp: 40, atkBonus: 2, defBonus: 1 },
      sella: { level: 3, xp: 10, atkBonus: 2, defBonus: 1 },
      wren: { level: 3, xp: 65, atkBonus: 2, defBonus: 1 },
      odric: { level: 2, xp: 80, atkBonus: 1, defBonus: 1 },
      mira: { level: 2, xp: 30, atkBonus: 1, defBonus: 1 },
      kit: { level: 3, xp: 55, atkBonus: 2, defBonus: 1 },
    });
  }
  stageShot(shot, state);
} else {
  state.instruction = 'Six heroes. Three missions. One frozen valley.';
}
announce('Ember Banner Tactics. Click or press Space to begin Mission I.');
requestAnimationFrame(frame);
