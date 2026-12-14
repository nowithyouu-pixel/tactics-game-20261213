// Canvas renderer for Ember Banner Tactics. Everything is drawn with paths —
// terrain, pinewoods, rivers, unit tokens and weapons — so the game ships no
// image assets and plays fully offline. `draw(ctx, state)` reads the state
// object main.js owns; it never mutates game rules.

import { BOARD, CLASSES, FIELD, FONT, PALETTE, PANEL, TERRAIN, TITLE_FONT } from './config.js';
import { key } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_WIN = 'win';
export const SCREEN_LOSE = 'lose';
export const SCREEN_CAMPAIGN = 'campaign';

/** Panel buttons, shared with main.js hit-testing. */
export const BUTTONS = [
  { id: 'wait', label: 'Wait  (E)', x: PANEL.x + 14, y: 588, w: 112, h: 38 },
  { id: 'help', label: 'Help  (H)', x: PANEL.x + 138, y: 588, w: 112, h: 38 },
  { id: 'mute', label: 'Sound  (M)', x: PANEL.x + 262, y: 588, w: 120, h: 38 },
];

const tilePx = (x) => BOARD.x + x * BOARD.tile;
const tilePy = (y) => BOARD.y + y * BOARD.tile;
const centre = (x, y) => [tilePx(x) + BOARD.tile / 2, tilePy(y) + BOARD.tile / 2];

/** Deterministic per-tile hash so decoration is stable between frames. */
function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, colour, align = 'left', weight = 400, font = FONT) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxWidth, size, colour, lineHeight = size + 5) {
  ctx.font = `400 ${size}px ${FONT}`;
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cy, size, colour);
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, size, colour);
  return cy + lineHeight;
}

// ---------------------------------------------------------------- terrain

const GROUND = {
  '.': ['#4a7c46', '#527f4a'],
  '=': ['#9a8258', '#a38a5e'],
  F: ['#3d6b3f', '#426f42'],
  H: ['#8a7a52', '#937f56'],
  '~': ['#2e6b9e', '#32729f'],
  '#': ['#6b6f78', '#71757e'],
  '+': ['#7a6a4e', '#827254'],
  V: ['#5d8a4c', '#628f50'],
};

function drawTerrain(ctx, world, time) {
  const t = BOARD.tile;
  for (let y = 0; y < BOARD.rows; y += 1) {
    for (let x = 0; x < BOARD.cols; x += 1) {
      const ch = world.terrain[y][x];
      const px = tilePx(x);
      const py = tilePy(y);
      ctx.fillStyle = GROUND[ch][(x + y) % 2];
      ctx.fillRect(px, py, t, t);
      // Speckle so flat tiles still read as ground.
      for (let i = 0; i < 5; i += 1) {
        const sx = px + 4 + hash(x, y, i) * (t - 8);
        const sy = py + 4 + hash(x, y, i + 9) * (t - 8);
        ctx.fillStyle = hash(x, y, i + 20) > 0.5 ? 'rgba(255,255,240,0.07)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(sx, sy, 3, 2);
      }
      if (ch === 'F') drawPines(ctx, x, y);
      else if (ch === 'H') drawHill(ctx, x, y);
      else if (ch === '~') drawRiver(ctx, x, y, time);
      else if (ch === '#') drawCrag(ctx, x, y);
      else if (ch === '+') drawFort(ctx, x, y, time);
      else if (ch === 'V') drawVillage(ctx, x, y);
      else if (ch === '=') drawRoad(ctx, world, x, y);
      ctx.strokeStyle = 'rgba(10,16,24,0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, t - 1, t - 1);
    }
  }
  ctx.strokeStyle = '#0d1219';
  ctx.lineWidth = 3;
  ctx.strokeRect(BOARD.x - 1, BOARD.y - 1, BOARD.cols * t + 2, BOARD.rows * t + 2);
}

function drawPines(ctx, x, y) {
  const [cx, cy] = centre(x, y);
  const spots = [[-13, 6, 1], [12, 8, 0.85], [0, -8, 1.15]];
  for (const [dx, dy, s] of spots) {
    const bx = cx + dx;
    const by = cy + dy;
    ctx.fillStyle = '#5a4030';
    ctx.fillRect(bx - 2, by + 6 * s, 4, 7 * s);
    for (let i = 0; i < 3; i += 1) {
      const w = (15 - i * 4) * s;
      const top = by + 8 * s - i * 9 * s;
      ctx.fillStyle = ['#24512e', '#2c6038', '#357040'][i];
      ctx.beginPath();
      ctx.moveTo(bx - w, top);
      ctx.lineTo(bx + w, top);
      ctx.lineTo(bx, top - 14 * s);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(240,248,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(bx - 4 * s, by - 16 * s);
    ctx.lineTo(bx + 4 * s, by - 16 * s);
    ctx.lineTo(bx, by - 22 * s);
    ctx.closePath();
    ctx.fill();
  }
}

function drawHill(ctx, x, y) {
  const [cx, cy] = centre(x, y);
  ctx.fillStyle = '#a08a5c';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 12, 24, 13, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#b39c6a';
  ctx.beginPath();
  ctx.ellipse(cx - 4, cy + 8, 16, 9, 0, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,56,32,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 14, cy + 4);
  ctx.lineTo(cx - 6, cy - 4);
  ctx.lineTo(cx + 2, cy + 4);
  ctx.moveTo(cx + 4, cy + 10);
  ctx.lineTo(cx + 12, cy + 2);
  ctx.stroke();
  // A tiny banner marks the high ground.
  ctx.strokeStyle = '#4a3826';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + 10, cy - 2);
  ctx.lineTo(cx + 10, cy - 20);
  ctx.stroke();
  ctx.fillStyle = PALETTE.ember;
  ctx.beginPath();
  ctx.moveTo(cx + 10, cy - 20);
  ctx.lineTo(cx + 20, cy - 16);
  ctx.lineTo(cx + 10, cy - 12);
  ctx.closePath();
  ctx.fill();
}

function drawRiver(ctx, x, y, time) {
  const px = tilePx(x);
  const py = tilePy(y);
  const t = BOARD.tile;
  ctx.fillStyle = 'rgba(160,215,250,0.25)';
  for (let i = 0; i < 3; i += 1) {
    const wy = py + 10 + i * 16;
    const off = Math.sin(time * 2 + x * 1.3 + i * 2.1) * 4;
    ctx.beginPath();
    ctx.ellipse(px + t / 2 + off, wy, 13, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(230,245,255,0.5)';
  for (let i = 0; i < 4; i += 1) {
    ctx.fillRect(px + 5 + hash(x, y, i + 40) * (t - 12), py + 4 + hash(x, y, i + 50) * (t - 8), 5, 2);
  }
}

function drawCrag(ctx, x, y) {
  const [cx, cy] = centre(x, y);
  const rock = (dx, dy, w, h, shade) => {
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(cx + dx - w, cy + dy);
    ctx.lineTo(cx + dx - w * 0.3, cy + dy - h);
    ctx.lineTo(cx + dx + w * 0.5, cy + dy - h * 0.75);
    ctx.lineTo(cx + dx + w, cy + dy);
    ctx.closePath();
    ctx.fill();
  };
  rock(-9, 16, 15, 30, '#565b66');
  rock(10, 17, 14, 38, '#676c78');
  rock(1, 18, 12, 24, '#7a7f8a');
  ctx.fillStyle = 'rgba(245,250,255,0.9)';
  ctx.beginPath();
  ctx.moveTo(cx + 4, cy - 21);
  ctx.lineTo(cx + 11, cy - 21);
  ctx.lineTo(cx + 17, cy - 11);
  ctx.lineTo(cx + 8, cy - 13);
  ctx.closePath();
  ctx.fill();
}

function drawFort(ctx, x, y, time) {
  const px = tilePx(x);
  const py = tilePy(y);
  const t = BOARD.tile;
  ctx.fillStyle = '#8d8578';
  ctx.fillRect(px + 5, py + 14, t - 10, t - 20);
  ctx.fillStyle = '#7c7466';
  for (let i = 0; i < 4; i += 1) ctx.fillRect(px + 5 + i * 12, py + 8, 8, 9);
  ctx.fillStyle = '#5c554a';
  ctx.fillRect(px + t / 2 - 6, py + t - 24, 12, 18);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 5.5, py + 14.5, t - 11, t - 21);
  const wave = Math.sin(time * 5 + x) * 2;
  ctx.strokeStyle = '#3a2e20';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px + t / 2, py + 14);
  ctx.lineTo(px + t / 2, py - 2);
  ctx.stroke();
  ctx.fillStyle = '#c94f38';
  ctx.beginPath();
  ctx.moveTo(px + t / 2, py - 2);
  ctx.lineTo(px + t / 2 + 15, py + 2 + wave);
  ctx.lineTo(px + t / 2, py + 7);
  ctx.closePath();
  ctx.fill();
}

function drawVillage(ctx, x, y) {
  const [cx, cy] = centre(x, y);
  ctx.fillStyle = '#c9b18c';
  ctx.fillRect(cx - 15, cy - 2, 30, 19);
  ctx.fillStyle = '#9c4a32';
  ctx.beginPath();
  ctx.moveTo(cx - 19, cy - 2);
  ctx.lineTo(cx, cy - 19);
  ctx.lineTo(cx + 19, cy - 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6b4a2e';
  ctx.fillRect(cx - 4, cy + 4, 8, 13);
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(cx - 12, cy + 3, 6, 6);
  ctx.fillRect(cx + 7, cy + 3, 6, 6);
  ctx.fillStyle = '#8a8a92';
  ctx.fillRect(cx + 9, cy - 16, 5, 9);
}

function drawRoad(ctx, world, x, y) {
  const [cx, cy] = centre(x, y);
  const t = BOARD.tile;
  ctx.fillStyle = '#b39b6e';
  const road = (nx, ny) => nx >= 0 && ny >= 0 && nx < BOARD.cols && ny < BOARD.rows &&
    (world.terrain[ny][nx] === '=' || world.terrain[ny][nx] === '+');
  ctx.fillRect(cx - 11, cy - 11, 22, 22);
  if (road(x - 1, y)) ctx.fillRect(cx - t / 2, cy - 11, t / 2, 22);
  if (road(x + 1, y)) ctx.fillRect(cx, cy - 11, t / 2, 22);
  if (road(x, y - 1)) ctx.fillRect(cx - 11, cy - t / 2, 22, t / 2);
  if (road(x, y + 1)) ctx.fillRect(cx - 11, cy, 22, t / 2);
  ctx.fillStyle = 'rgba(90,70,44,0.5)';
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.ellipse(cx - 14 + hash(x, y, i + 60) * 28, cy - 12 + hash(x, y, i + 70) * 24, 3.4, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------------------------------------------------------------- units

function drawWeapon(ctx, cls, cx, cy, s, facing) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(facing * s, s);
  ctx.lineCap = 'round';
  const steel = '#dfe6ee';
  const wood = '#7a5636';
  switch (cls) {
    case 'knight':
    case 'husk': {
      ctx.strokeStyle = steel; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(10, 2); ctx.lineTo(24, -16); ctx.stroke();
      ctx.strokeStyle = '#c9a24e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(6, -2); ctx.lineTo(14, 6); ctx.stroke();
      if (cls === 'knight') { // shield
        ctx.fillStyle = '#a83e2c';
        ctx.beginPath();
        ctx.moveTo(-20, -6); ctx.lineTo(-8, -6); ctx.lineTo(-8, 8);
        ctx.quadraticCurveTo(-14, 16, -20, 8); ctx.closePath(); ctx.fill();
        ctx.fillStyle = PALETTE.gold;
        ctx.beginPath(); ctx.arc(-14, 2, 3.4, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'lancer':
    case 'warden': {
      ctx.strokeStyle = wood; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(2, 14); ctx.lineTo(26, -24); ctx.stroke();
      ctx.fillStyle = steel;
      ctx.beginPath();
      ctx.moveTo(26, -24); ctx.lineTo(20, -16); ctx.lineTo(28, -15); ctx.closePath(); ctx.fill();
      break;
    }
    case 'archer': {
      ctx.strokeStyle = wood; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.arc(12, -4, 17, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,230,0.85)'; ctx.lineWidth = 1.4;
      const ax = 12 + Math.cos(1.25) * 17;
      const ay = Math.sin(1.25) * 17;
      ctx.beginPath(); ctx.moveTo(ax, -4 - ay); ctx.lineTo(ax, -4 + ay); ctx.stroke();
      ctx.strokeStyle = steel; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(2, -4); ctx.lineTo(24, -4); ctx.stroke();
      break;
    }
    case 'mage':
    case 'hexer': {
      ctx.strokeStyle = wood; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(12, 16); ctx.lineTo(16, -18); ctx.stroke();
      const orb = cls === 'mage' ? '#ff8c42' : '#9fd8ff';
      const glow = ctx.createRadialGradient(16, -22, 1, 16, -22, 11);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.35, orb);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(16, -22, 11, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'cleric': {
      ctx.strokeStyle = wood; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(10, 8); ctx.lineTo(20, -10); ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath(); ctx.arc(21, -13, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c94f38';
      ctx.fillRect(-19, -8, 5, 15);
      ctx.fillRect(-24, -3, 15, 5);
      break;
    }
    case 'rogue':
    case 'stalker': {
      ctx.strokeStyle = steel; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(11, 4); ctx.lineTo(22, -6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-11, 4); ctx.lineTo(-22, -6); ctx.stroke();
      break;
    }
    case 'brute': {
      ctx.strokeStyle = wood; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(8, 12); ctx.lineTo(20, -12); ctx.stroke();
      ctx.fillStyle = '#bfe0f2';
      ctx.beginPath();
      ctx.moveTo(12, -20); ctx.lineTo(28, -16); ctx.lineTo(26, -4); ctx.lineTo(13, -6);
      ctx.closePath(); ctx.fill();
      break;
    }
    default: break;
  }
  ctx.restore();
}

/** One unit token at pixel centre (cx, cy); s scales the 54px tile design. */
export function drawUnitToken(ctx, unit, cx, cy, s = 1, time = 0) {
  const cls = CLASSES[unit.cls];
  const boss = cls.boss ? 1.22 : 1;
  const k = s * boss;
  ctx.save();
  ctx.globalAlpha = unit.fade ?? 1;
  // Ground shadow + team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 19 * k, 17 * k, 6 * k, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? PALETTE.player : PALETTE.enemy;
  ctx.lineWidth = 3 * s;
  ctx.beginPath(); ctx.ellipse(cx, cy + 19 * k, 18 * k, 7 * k, 0, 0, Math.PI * 2); ctx.stroke();
  // Cloak body.
  const bob = Math.sin(time * 3 + unit.uid * 1.7) * 1.1 * s;
  const by = cy + bob;
  const grad = ctx.createLinearGradient(cx, by - 22 * k, cx, by + 20 * k);
  grad.addColorStop(0, cls.cloak);
  grad.addColorStop(1, shade(cls.cloak, -42));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx - 13 * k, by + 19 * k);
  ctx.quadraticCurveTo(cx - 15 * k, by - 8 * k, cx - 8 * k, by - 15 * k);
  ctx.lineTo(cx + 8 * k, by - 15 * k);
  ctx.quadraticCurveTo(cx + 15 * k, by - 8 * k, cx + 13 * k, by + 19 * k);
  ctx.quadraticCurveTo(cx, by + 23 * k, cx - 13 * k, by + 19 * k);
  ctx.fill();
  // Trim sash.
  ctx.strokeStyle = cls.trim;
  ctx.lineWidth = 3.4 * k;
  ctx.beginPath();
  ctx.moveTo(cx - 10 * k, by + 8 * k);
  ctx.lineTo(cx + 10 * k, by - 4 * k);
  ctx.stroke();
  // Head, hood and eyes.
  ctx.fillStyle = cls.skin;
  ctx.beginPath(); ctx.arc(cx, by - 19 * k, 9.5 * k, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = shade(cls.cloak, -18);
  ctx.beginPath(); ctx.arc(cx, by - 21 * k, 10.5 * k, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
  ctx.fillRect(cx - 10.5 * k, by - 22 * k, 21 * k, 3.4 * k);
  ctx.fillStyle = unit.side === 'player' ? '#2a2018' : '#dff4ff';
  ctx.beginPath();
  ctx.arc(cx - 3.4 * k, by - 18 * k, 1.5 * k, 0, Math.PI * 2);
  ctx.arc(cx + 3.4 * k, by - 18 * k, 1.5 * k, 0, Math.PI * 2);
  ctx.fill();
  if (cls.boss) { // crown of ice
    ctx.fillStyle = '#cfeaff';
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 7 * k - 3 * k, by - 27 * k);
      ctx.lineTo(cx + i * 7 * k, by - (38 + (i === 0 ? 5 : 0)) * k);
      ctx.lineTo(cx + i * 7 * k + 3 * k, by - 27 * k);
      ctx.closePath(); ctx.fill();
    }
  }
  drawWeapon(ctx, unit.cls, cx, by, k, unit.side === 'player' ? 1 : -1);
  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash) * (unit.fade ?? 1);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cx, by - 4 * k, 19 * k, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = unit.fade ?? 1;
  }
  ctx.restore();
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amount));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amount));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amount));
  return `rgb(${r},${g},${b})`;
}

function drawUnits(ctx, state) {
  const { world, time } = state;
  const active = world.active();
  const units = [...world.units].filter((u) => u.alive || u.fade > 0)
    .sort((a, b) => a.ay - b.ay);
  for (const unit of units) {
    const [cx, cy] = centre(unit.ax + unit.lungeX, unit.ay + unit.lungeY);
    if (active && unit.uid === active.uid && state.screen === SCREEN_PLAY) {
      const pulse = 0.65 + Math.sin(time * 5) * 0.3;
      ctx.strokeStyle = `rgba(242,193,78,${pulse})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 19, 23, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
      const bounce = Math.abs(Math.sin(time * 4)) * 6;
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy - 46 - bounce);
      ctx.lineTo(cx + 8, cy - 46 - bounce);
      ctx.lineTo(cx, cy - 34 - bounce);
      ctx.closePath();
      ctx.fill();
    }
    drawUnitToken(ctx, unit, cx, cy, 1, time);
    if (!unit.alive) continue;
    if (unit.acted && (!active || unit.uid !== active.uid)) {
      ctx.fillStyle = 'rgba(16,22,34,0.45)';
      ctx.beginPath(); ctx.arc(cx, cy - 2, 21, 0, Math.PI * 2); ctx.fill();
      text(ctx, 'done', cx, cy + 30, 10, 'rgba(230,238,248,0.85)', 'center', 700);
    }
    // HP bar with numbers.
    const w = 42;
    const frac = unit.hp / unit.maxHp;
    ctx.fillStyle = 'rgba(8,12,18,0.78)';
    roundRect(ctx, cx - w / 2 - 1, cy + 24, w + 2, 9, 3);
    ctx.fill();
    ctx.fillStyle = frac > 0.5 ? '#5ec95e' : frac > 0.25 ? '#f2c14e' : '#e5534b';
    if (frac > 0) {
      roundRect(ctx, cx - w / 2, cy + 25, Math.max(4, w * frac), 7, 3);
      ctx.fill();
    }
    text(ctx, `${unit.hp}`, cx, cy + 28.5, 9, '#ffffff', 'center', 800);
    // Class glyph badge.
    ctx.fillStyle = unit.side === 'player' ? '#7a3b1e' : '#274b66';
    ctx.beginPath(); ctx.arc(cx + 19, cy - 24, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    text(ctx, CLASSES[unit.cls].glyph, cx + 19, cy - 23.5, 11, '#ffffff', 'center', 800);
  }
}

// ---------------------------------------------------------------- overlays on board

function drawHighlights(ctx, state) {
  const t = BOARD.tile;
  if (state.moveTiles) {
    for (const node of state.moveTiles.values()) {
      ctx.fillStyle = PALETTE.moveFill;
      ctx.fillRect(tilePx(node.x) + 1, tilePy(node.y) + 1, t - 2, t - 2);
      ctx.strokeStyle = PALETTE.moveEdge;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(tilePx(node.x) + 2, tilePy(node.y) + 2, t - 4, t - 4);
    }
  }
  if (state.attackTiles) {
    for (const k of state.attackTiles) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = PALETTE.attackFill;
      ctx.fillRect(tilePx(x) + 1, tilePy(y) + 1, t - 2, t - 2);
      ctx.strokeStyle = PALETTE.attackEdge;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(tilePx(x) + 2, tilePy(y) + 2, t - 4, t - 4);
      const px = tilePx(x);
      const py = tilePy(y);
      const c = 11;
      ctx.beginPath();
      for (const [ox, oy, dx, dy] of [[0, 0, 1, 1], [t, 0, -1, 1], [0, t, 1, -1], [t, t, -1, -1]]) {
        ctx.moveTo(px + ox + dx * c, py + oy + 2 * dy);
        ctx.lineTo(px + ox + 2 * dx, py + oy + 2 * dy);
        ctx.lineTo(px + ox + 2 * dx, py + oy + dy * c);
      }
      ctx.stroke();
    }
  }
  if (state.healTiles) {
    for (const k of state.healTiles) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = PALETTE.healFill;
      ctx.fillRect(tilePx(x) + 1, tilePy(y) + 1, t - 2, t - 2);
      const [cx, cy] = centre(x, y);
      ctx.fillStyle = 'rgba(220,255,235,0.95)';
      ctx.fillRect(cx - 3, cy - 24, 6, 16);
      ctx.fillRect(cx - 8, cy - 19, 16, 6);
    }
  }
  if (state.pathPreview && state.pathPreview.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 4;
    ctx.setLineDash([2, 9]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    state.pathPreview.forEach(([x, y], i) => {
      const [cx, cy] = centre(x, y);
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const [lx, ly] = state.pathPreview[state.pathPreview.length - 1];
    const [cx, cy] = centre(lx, ly);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
  }
  const cursor = state.cursor;
  if (cursor && state.screen === SCREEN_PLAY) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    const px = tilePx(cursor.x);
    const py = tilePy(cursor.y);
    const c = 13;
    ctx.beginPath();
    for (const [ox, oy, dx, dy] of [[0, 0, 1, 1], [t, 0, -1, 1], [0, t, 1, -1], [t, t, -1, -1]]) {
      ctx.moveTo(px + ox + dx * c, py + oy + 2 * dy);
      ctx.lineTo(px + ox + 2 * dx, py + oy + 2 * dy);
      ctx.lineTo(px + ox + 2 * dx, py + oy + dy * c);
    }
    ctx.stroke();
  }
}

function drawEffects(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const shot of state.projectiles) {
    ctx.strokeStyle = shot.colour;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(shot.x - shot.vx * 0.05, shot.y - shot.vy * 0.05);
    ctx.lineTo(shot.x, shot.y);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(shot.x, shot.y, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  for (const f of state.floaters) {
    const alpha = Math.min(1, f.life / 0.45);
    ctx.globalAlpha = alpha;
    ctx.font = `800 ${f.size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(8,10,16,0.85)';
    ctx.strokeText(f.str, f.x, f.y);
    ctx.fillStyle = f.colour;
    ctx.fillText(f.str, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- chrome

function drawTopBar(ctx, state) {
  const { world } = state;
  ctx.fillStyle = 'rgba(13,18,28,0.96)';
  ctx.fillRect(0, 0, FIELD.width, 78);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(0, 78, FIELD.width, 2);
  text(ctx, 'EMBER BANNER', 26, 24, 21, PALETTE.gold, 'left', 800, TITLE_FONT);
  text(ctx, world.mission.title, 26, 52, 14, PALETTE.muted);
  text(ctx, `ROUND ${world.round}`, 330, 24, 17, PALETTE.text, 'left', 800);
  const foes = world.alive('enemy').length;
  const objective = world.mission.objective === 'boss'
    ? 'Objective: defeat the Pale Warden'
    : `Objective: rout all foes (${foes} left)`;
  text(ctx, objective, 330, 52, 14, PALETTE.muted);
  // Turn-order bar: initiative chips, active lit, acted dimmed.
  text(ctx, 'TURN ORDER', 640, 16, 10.5, PALETTE.muted, 'left', 700);
  const order = world.order();
  const active = world.active();
  const chipW = Math.min(46, 610 / Math.max(1, order.length));
  order.forEach((unit, i) => {
    const x = 640 + i * chipW;
    const isActive = active && unit.uid === active.uid;
    ctx.fillStyle = isActive ? '#5c4517' : unit.acted ? '#232b3c' : '#2b364c';
    roundRect(ctx, x + 1, 28, chipW - 3, 40, 7);
    ctx.fill();
    ctx.strokeStyle = isActive ? PALETTE.gold : unit.side === 'player' ? 'rgba(255,179,71,0.55)' : 'rgba(127,196,232,0.55)';
    ctx.lineWidth = isActive ? 2.4 : 1.3;
    ctx.stroke();
    drawUnitToken(ctx, { ...unit, fade: unit.acted && !isActive ? 0.45 : 1 }, x + chipW / 2 - 1, 47, 0.52, state.time);
    if (i < order.length - 1) {
      text(ctx, '›', x + chipW - 2, 48, 14, PALETTE.muted, 'center', 700);
    }
  });
}

function statLine(ctx, label, value, x, y) {
  text(ctx, label, x, y, 12.5, PALETTE.muted, 'left', 700);
  text(ctx, String(value), x + 52, y, 14, PALETTE.text, 'left', 800);
}

function drawPanel(ctx, state) {
  const { world } = state;
  const x = PANEL.x;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, BOARD.y, PANEL.width, BOARD.rows * BOARD.tile, 12);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  const active = world.active();
  const shown = state.inspect ?? active;
  if (shown) {
    const cls = CLASSES[shown.cls];
    const isActive = active && shown.uid === active.uid;
    text(ctx, isActive ? (shown.side === 'player' ? 'YOUR TURN' : 'ENEMY TURN') : 'INSPECTING',
      x + 16, BOARD.y + 22, 11.5, isActive ? PALETTE.gold : PALETTE.muted, 'left', 800);
    drawUnitToken(ctx, shown, x + 52, BOARD.y + 74, 1.35, state.time);
    text(ctx, shown.name, x + 96, BOARD.y + 52, 23, PALETTE.text, 'left', 800, TITLE_FONT);
    text(ctx, `${cls.label} · Lv ${shown.level} · ${cls.weapon}`, x + 96, BOARD.y + 78, 13.5, PALETTE.muted);
    // HP + XP bars.
    const barX = x + 96;
    const barW = PANEL.width - 112;
    ctx.fillStyle = '#111827';
    roundRect(ctx, barX, BOARD.y + 92, barW, 16, 5); ctx.fill();
    const frac = shown.hp / shown.maxHp;
    ctx.fillStyle = frac > 0.5 ? '#5ec95e' : frac > 0.25 ? '#f2c14e' : '#e5534b';
    if (frac > 0) { roundRect(ctx, barX, BOARD.y + 92, Math.max(8, barW * frac), 16, 5); ctx.fill(); }
    text(ctx, `HP ${shown.hp} / ${shown.maxHp}`, barX + barW / 2, BOARD.y + 100.5, 12, '#ffffff', 'center', 800);
    if (shown.side === 'player') {
      ctx.fillStyle = '#111827';
      roundRect(ctx, barX, BOARD.y + 113, barW, 8, 4); ctx.fill();
      ctx.fillStyle = '#7fc4e8';
      if (shown.xp > 0) { roundRect(ctx, barX, BOARD.y + 113, barW * shown.xp / 100, 8, 4); ctx.fill(); }
      text(ctx, `XP ${shown.xp}`, barX + barW + 2, BOARD.y + 117, 10, PALETTE.muted, 'right', 700);
    }
    const sy = BOARD.y + 146;
    statLine(ctx, 'ATK', world.atkOf(shown), x + 16, sy);
    statLine(ctx, 'DEF', world.defOf(shown), x + 104, sy);
    statLine(ctx, 'MOVE', cls.move, x + 196, sy);
    statLine(ctx, 'SPEED', cls.speed, x + 288, sy);
    const [lo, hi] = world.rangeAt(shown, shown.x, shown.y);
    statLine(ctx, 'RANGE', lo === hi ? lo : `${lo}–${hi}`, x + 16, sy + 26);
    statLine(ctx, 'HIT', `${cls.hit}%`, x + 104, sy + 26);
    statLine(ctx, 'CRIT', `${cls.crit}%`, x + 196, sy + 26);
    statLine(ctx, 'KILLS', shown.kills, x + 288, sy + 26);
    wrap(ctx, cls.blurb, x + 16, sy + 52, PANEL.width - 32, 13, PALETTE.muted);
  }

  // Terrain under the cursor.
  const cursor = state.cursor;
  let ty = BOARD.y + 262;
  if (cursor) {
    const ground = world.terrainAt(cursor.x, cursor.y);
    const occupant = world.unitAt(cursor.x, cursor.y);
    text(ctx, `Tile: ${ground.name}${occupant ? ` — ${occupant.name}` : ''}`, x + 16, ty, 14, PALETTE.text, 'left', 700);
    const bits = [];
    if (Number.isFinite(ground.cost)) bits.push(`move cost ${ground.cost}`);
    else bits.push('impassable');
    if (ground.def) bits.push(`+${ground.def} DEF`);
    if (ground.dodge) bits.push(`+${ground.dodge}% dodge`);
    if (ground.rangeBonus) bits.push('+1 ranged reach');
    if (ground.heal) bits.push(`heals ${ground.heal}/turn`);
    text(ctx, bits.join(' · '), x + 16, ty + 21, 12.5, PALETTE.muted);
  }

  // Combat forecast.
  ty += 52;
  if (state.forecast) {
    const { attacker, target, f } = state.forecast;
    ctx.fillStyle = '#2a1e24';
    roundRect(ctx, x + 12, ty, PANEL.width - 24, 96, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,122,122,0.65)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text(ctx, 'FORECAST', x + 24, ty + 18, 11.5, PALETTE.bad, 'left', 800);
    text(ctx, `${attacker.name} → ${target.name}`, x + 24, ty + 40, 16.5, PALETTE.text, 'left', 800);
    text(ctx, `${f.dmg} dmg · ${f.hit}% hit · ${f.crit}% crit${f.splash ? ` · splash ${f.splash}` : ''}`,
      x + 24, ty + 62, 14, PALETTE.gold, 'left', 700);
    text(ctx, f.counter
      ? `Counter: ${f.counter.dmg} dmg · ${f.counter.hit}% hit`
      : 'No counterattack',
    x + 24, ty + 82, 13, PALETTE.muted);
    ty += 108;
  } else if (state.healForecast) {
    const { attacker, target, amount } = state.healForecast;
    ctx.fillStyle = '#1e2a22';
    roundRect(ctx, x + 12, ty, PANEL.width - 24, 72, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(123,228,149,0.65)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text(ctx, 'MEND', x + 24, ty + 18, 11.5, PALETTE.good, 'left', 800);
    text(ctx, `${attacker.name} → ${target.name}: +${amount} HP`, x + 24, ty + 44, 16, PALETTE.text, 'left', 800);
    ty += 84;
  }

  // Battle log.
  text(ctx, 'BATTLE LOG', x + 16, ty + 4, 11, PALETTE.muted, 'left', 800);
  world.log.slice(0, 3).forEach((line, i) => {
    const shownLine = line.length > 52 ? `${line.slice(0, 51)}…` : line;
    text(ctx, shownLine, x + 16, ty + 24 + i * 19, 12.5, i === 0 ? PALETTE.text : PALETTE.muted);
  });

  for (const button of BUTTONS) {
    const hover = state.hoverButton === button.id;
    ctx.fillStyle = hover ? '#3a4a68' : '#2b364c';
    roundRect(ctx, button.x, button.y, button.w, button.h, 9);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    const label = button.id === 'mute' ? (state.muted ? 'Muted  (M)' : 'Sound  (M)') : button.label;
    text(ctx, label, button.x + button.w / 2, button.y + button.h / 2 + 1, 13.5, PALETTE.text, 'center', 700);
  }
}

function drawBottomBar(ctx, state) {
  ctx.fillStyle = 'rgba(13,18,28,0.96)';
  ctx.fillRect(0, 640, FIELD.width, 80);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(0, 640, FIELD.width, 2);
  text(ctx, state.instruction, 26, 668, 19, PALETTE.text, 'left', 700);
  text(ctx, 'Click / arrows + Enter · Esc cancel · E wait · H help · M sound',
    26, 698, 13, PALETTE.muted);
  text(ctx, `Campaign score ${state.campaignScore}`, FIELD.width - 26, 668, 16, PALETTE.gold, 'right', 800);
  if (state.best > 0) {
    text(ctx, `Best ${state.best}`, FIELD.width - 26, 698, 13, PALETTE.muted, 'right');
  }
}

function drawBanner(ctx, state) {
  if (!state.banner) return;
  const alpha = Math.min(1, state.banner.life / 0.4, (state.banner.maxLife - state.banner.life) / 0.25 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const w = 560;
  const x = (BOARD.x + BOARD.cols * BOARD.tile / 2) - w / 2;
  ctx.fillStyle = 'rgba(13,18,28,0.88)';
  roundRect(ctx, x, 300, w, 92, 14);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, state.banner.title, x + w / 2, 332, 34, PALETTE.gold, 'center', 800, TITLE_FONT);
  if (state.banner.sub) text(ctx, state.banner.sub, x + w / 2, 364, 16, PALETTE.text, 'center');
  ctx.restore();
}

// ---------------------------------------------------------------- screens

function dim(ctx, alpha = 0.62) {
  ctx.fillStyle = `rgba(8,11,18,${alpha})`;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
}

function drawTitle(ctx, state) {
  dim(ctx, 0.7);
  const cx = FIELD.width / 2;
  // Ember sparks drifting up.
  for (let i = 0; i < 42; i += 1) {
    const px = hash(i, 7) * FIELD.width;
    const speed = 14 + hash(i, 8) * 30;
    const py = FIELD.height - ((state.time * speed + hash(i, 9) * FIELD.height) % FIELD.height);
    ctx.fillStyle = `rgba(255,${140 + Math.floor(hash(i, 10) * 80)},60,${0.35 + hash(i, 11) * 0.5})`;
    ctx.beginPath();
    ctx.arc(px + Math.sin(state.time + i) * 12, py, 1.6 + hash(i, 12) * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  text(ctx, 'EMBER BANNER', cx, 150, 84, PALETTE.gold, 'center', 800, TITLE_FONT);
  text(ctx, 'T A C T I C S', cx, 212, 34, PALETTE.ember, 'center', 800, TITLE_FONT);
  wrap(ctx, 'Six heroes carry the last warm banner into a frozen valley. Move on a terrain grid, ' +
    'strike in initiative order, and bring the Pale Warden down across three missions.',
  cx - 330, 262, 660, 17, PALETTE.text, 24);
  // Hero roster strip.
  const heroes = state.world.units.filter((u) => u.side === 'player');
  heroes.forEach((hero, i) => {
    const hx = cx - 330 + i * 132;
    ctx.fillStyle = 'rgba(29,37,54,0.92)';
    roundRect(ctx, hx - 58, 330, 116, 128, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,179,71,0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    drawUnitToken(ctx, hero, hx, 382, 1.15, state.time);
    text(ctx, hero.name, hx, 428, 16, PALETTE.text, 'center', 800);
    text(ctx, CLASSES[hero.cls].label, hx, 447, 12, PALETTE.muted, 'center');
  });
  const pulse = 0.75 + Math.sin(state.time * 4) * 0.25;
  ctx.save();
  ctx.globalAlpha = pulse;
  text(ctx, 'Click or press Space — Mission I: The Frozen Ford', cx, 510, 23, '#ffffff', 'center', 800);
  ctx.restore();
  text(ctx, 'Mouse or keyboard · terrain gives cover, hills extend range, forts heal · H for help',
    cx, 548, 15, PALETTE.muted, 'center');
  if (state.best > 0) text(ctx, `Best campaign score: ${state.best}`, cx, 584, 15, PALETTE.gold, 'center', 700);
}

function drawEndScreen(ctx, state) {
  dim(ctx, 0.72);
  const cx = FIELD.width / 2;
  const { world } = state;
  if (state.screen === SCREEN_LOSE) {
    text(ctx, 'THE BANNER FALLS', cx, 220, 62, '#ff8a8a', 'center', 800, TITLE_FONT);
    text(ctx, `${world.mission.title} — the valley keeps its cold a little longer.`,
      cx, 282, 19, PALETTE.text, 'center');
    text(ctx, `Survived to round ${world.round} · ${world.kills} foes felled`,
      cx, 322, 17, PALETTE.muted, 'center');
    text(ctx, 'Click or press Space to retry the mission', cx, 420, 22, '#ffffff', 'center', 800);
    return;
  }
  const score = world.score();
  const campaign = state.screen === SCREEN_CAMPAIGN;
  text(ctx, campaign ? 'THE VALLEY THAWS' : 'MISSION COMPLETE', cx, 170, 60, PALETTE.gold, 'center', 800, TITLE_FONT);
  text(ctx, world.mission.title, cx, 224, 20, PALETTE.text, 'center');
  // Rank medallion.
  ctx.fillStyle = '#5c4517';
  ctx.beginPath(); ctx.arc(cx, 330, 62, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 4;
  ctx.stroke();
  text(ctx, score.rank, cx, 334, 76, PALETTE.gold, 'center', 800, TITLE_FONT);
  text(ctx, `Rank ${score.rank} · ${score.total} pts`, cx, 428, 22, '#ffffff', 'center', 800);
  text(ctx, `${world.kills} foes felled · ${score.survivors}/6 heroes standing · round ${world.round} (par ${world.mission.par})`,
    cx, 464, 17, PALETTE.muted, 'center');
  if (campaign) {
    text(ctx, `Campaign score ${state.campaignScore}${state.best ? ` · best ${state.best}` : ''}`,
      cx, 500, 19, PALETTE.gold, 'center', 800);
    text(ctx, 'Click or press Space to play again', cx, 556, 22, '#ffffff', 'center', 800);
  } else {
    text(ctx, 'Heroes keep their levels. Click or press Space for the next mission.',
      cx, 520, 20, '#ffffff', 'center', 800);
  }
}

function drawHelp(ctx, state) {
  dim(ctx, 0.72);
  const x = 290;
  const y = 84;
  const w = 700;
  const h = 552;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'HOW TO PLAY', x + w / 2, y + 40, 30, PALETTE.gold, 'center', 800, TITLE_FONT);
  const lines = [
    ['Turn order', 'Units act one at a time in SPEED order (bar at the top). Your hero glows gold.'],
    ['Move', 'Blue tiles are reachable. Terrain costs movement: pinewood and hills cost 2,'],
    ['', 'rivers and crags are impassable. Hover a tile to preview the path, click to move.'],
    ['Attack', 'Red tiles are foes in range — before or after moving. The forecast shows'],
    ['', 'damage, hit and crit chance, and whether the foe counterattacks.'],
    ['Terrain', 'Pinewood +2 DEF & dodge · hill +1 DEF and +1 range for bow/staff ·'],
    ['', 'fort and village heal each turn and blunt damage.'],
    ['Classes', 'Knight tank · Lancer reach 2 · Archer range 2–3 · Pyromancer splashes ·'],
    ['', 'Cleric mends 12 HP · Rogue acts first with 35% crit.'],
    ['Keys', 'Arrows/WASD cursor · Enter/Space confirm · Esc cancel move · E wait ·'],
    ['', 'H help · M sound. Clicking does everything too.'],
    ['Campaign', 'Three missions. Heroes gain XP, level up, and carry levels forward.'],
    ['', 'Win fast with everyone standing for an S rank.'],
  ];
  lines.forEach(([head, body], i) => {
    const ly = y + 92 + i * 33;
    if (head) text(ctx, head, x + 36, ly, 15.5, PALETTE.gold, 'left', 800);
    text(ctx, body, x + 150, ly, 15.5, PALETTE.text);
  });
  text(ctx, 'Press H, Esc or click to close', x + w / 2, y + h - 30, 15, PALETTE.muted, 'center', 700);
}

export function draw(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  grad.addColorStop(0, '#1a2233');
  grad.addColorStop(1, PALETTE.backdrop);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  drawTopBar(ctx, state);
  drawTerrain(ctx, state.world, state.time);
  drawHighlights(ctx, state);
  drawUnits(ctx, state);
  drawEffects(ctx, state);
  drawPanel(ctx, state);
  drawBottomBar(ctx, state);
  drawBanner(ctx, state);
  if (state.screen === SCREEN_TITLE) drawTitle(ctx, state);
  else if (state.screen !== SCREEN_PLAY) drawEndScreen(ctx, state);
  if (state.help) drawHelp(ctx, state);
}

export { centre as tileCentre, key as tileKey };
