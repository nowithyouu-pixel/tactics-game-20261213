// Ember Banner Tactics — every tuning number, colour and class stat in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };
export const BOARD = { cols: 15, rows: 10, tile: 54, x: 26, y: 88 };
export const PANEL = { x: 858, width: 396 };
export const STEP = 1 / 60;
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const TITLE_FONT = 'Georgia, "Times New Roman", serif';

/**
 * Terrain table. `cost` is movement points to enter (Infinity = impassable),
 * `def` subtracts from incoming damage, `dodge` lowers the attacker's hit
 * chance, `rangeBonus` extends a ranged unit's reach, `heal` restores HP at
 * the start of the unit's turn.
 */
export const TERRAIN = {
  '.': { name: 'Embergrass', cost: 1, def: 0, dodge: 0, rangeBonus: 0, heal: 0 },
  '=': { name: 'Old road', cost: 1, def: 0, dodge: 0, rangeBonus: 0, heal: 0 },
  F: { name: 'Pinewood', cost: 2, def: 2, dodge: 20, rangeBonus: 0, heal: 0 },
  H: { name: 'High hill', cost: 2, def: 1, dodge: 10, rangeBonus: 1, heal: 0 },
  '~': { name: 'River', cost: Infinity, def: 0, dodge: 0, rangeBonus: 0, heal: 0 },
  '#': { name: 'Crag rock', cost: Infinity, def: 0, dodge: 0, rangeBonus: 0, heal: 0 },
  '+': { name: 'Banner fort', cost: 1, def: 3, dodge: 15, rangeBonus: 0, heal: 3 },
  V: { name: 'Village', cost: 1, def: 2, dodge: 10, rangeBonus: 0, heal: 4 },
};

/**
 * Unit classes. `range` is [min, max] Manhattan distance for the attack,
 * `heal` marks a support action instead of damage, `aoe` splashes the tiles
 * orthogonally adjacent to the target, `crit` is the base critical chance,
 * `speed` drives the initiative order (higher acts earlier each round).
 */
export const CLASSES = {
  knight: {
    label: 'Knight', glyph: 'K', hp: 30, atk: 11, def: 6, move: 5, speed: 7,
    range: [1, 1], hit: 92, crit: 5, weapon: 'Ember sword',
    blurb: 'Armoured front line. Shrugs off blows.',
    cloak: '#c94f38', trim: '#f2c14e', skin: '#f0c8a0',
  },
  lancer: {
    label: 'Lancer', glyph: 'L', hp: 26, atk: 10, def: 4, move: 6, speed: 9,
    range: [1, 2], hit: 88, crit: 10, weapon: 'Long lance',
    blurb: 'Strikes from two tiles away, no counter.',
    cloak: '#2e7d6b', trim: '#bfe8d8', skin: '#d9a06b',
  },
  archer: {
    label: 'Archer', glyph: 'A', hp: 21, atk: 10, def: 2, move: 5, speed: 11,
    range: [2, 3], hit: 90, crit: 15, weapon: 'Yew longbow',
    blurb: 'Deadly at range. Hills extend her reach.',
    cloak: '#5b8c3e', trim: '#e8d98a', skin: '#f0c8a0',
  },
  mage: {
    label: 'Pyromancer', glyph: 'M', hp: 19, atk: 13, def: 1, move: 4, speed: 8,
    range: [1, 2], hit: 85, crit: 8, weapon: 'Cinder staff', aoe: true,
    blurb: 'Fireball splashes every adjacent tile.',
    cloak: '#7a3e9d', trim: '#ffb347', skin: '#e8b48c',
  },
  cleric: {
    label: 'Cleric', glyph: 'C', hp: 22, atk: 7, def: 3, move: 5, speed: 10,
    range: [1, 2], hit: 95, crit: 0, weapon: 'Dawn mace', heal: 12,
    blurb: 'Mends an ally for 12 HP, or smites.',
    cloak: '#e8e3d5', trim: '#c94f38', skin: '#8a5a3b',
  },
  rogue: {
    label: 'Rogue', glyph: 'R', hp: 23, atk: 9, def: 3, move: 7, speed: 14,
    range: [1, 1], hit: 95, crit: 35, weapon: 'Twin daggers',
    blurb: 'Fastest feet, sharpest crits. Acts first.',
    cloak: '#3a4a6b', trim: '#9fd8e8', skin: '#d9a06b',
  },
  husk: {
    label: 'Frost husk', glyph: 'h', hp: 22, atk: 8, def: 3, move: 4, speed: 6,
    range: [1, 1], hit: 85, crit: 5, weapon: 'Ice claws',
    blurb: 'A shambling shell of rime and spite.',
    cloak: '#5a7a94', trim: '#cfe8f5', skin: '#b8d4e4',
  },
  stalker: {
    label: 'Rime stalker', glyph: 's', hp: 20, atk: 9, def: 2, move: 6, speed: 12,
    range: [1, 1], hit: 90, crit: 20, weapon: 'Frost fangs',
    blurb: 'Fast and cruel. Hunts your wounded.',
    cloak: '#46617d', trim: '#e8f4fb', skin: '#a8c8dc',
  },
  hexer: {
    label: 'Winter hexer', glyph: 'x', hp: 18, atk: 11, def: 1, move: 4, speed: 9,
    range: [1, 2], hit: 86, crit: 8, weapon: 'Hex shard', aoe: false,
    blurb: 'Hurls shards of killing cold.',
    cloak: '#3d4a7a', trim: '#a8c8ff', skin: '#c4d8ea',
  },
  brute: {
    label: 'Glacier brute', glyph: 'b', hp: 36, atk: 12, def: 5, move: 3, speed: 4,
    range: [1, 1], hit: 80, crit: 5, weapon: 'Ice maul',
    blurb: 'Slow mountain of ice. Hits like one too.',
    cloak: '#6b8aa8', trim: '#ffffff', skin: '#d4e8f4',
  },
  warden: {
    label: 'The Pale Warden', glyph: 'W', hp: 44, atk: 13, def: 5, move: 4, speed: 10,
    range: [1, 2], hit: 90, crit: 12, weapon: 'Warden’s glaive', boss: true,
    blurb: 'It froze the valley. End it.',
    cloak: '#2c3e5c', trim: '#9fd8ff', skin: '#e4f0f8',
  },
};

export const PALETTE = {
  backdrop: '#141a26',
  panel: '#1d2536',
  panelEdge: '#39465f',
  text: '#f2ead8',
  muted: '#a8b2c4',
  gold: '#f2c14e',
  ember: '#ff8c42',
  player: '#ffb347',
  enemy: '#7fc4e8',
  moveFill: 'rgba(88, 180, 255, 0.34)',
  moveEdge: 'rgba(150, 215, 255, 0.9)',
  attackFill: 'rgba(255, 70, 70, 0.48)',
  attackEdge: 'rgba(255, 140, 140, 0.95)',
  healFill: 'rgba(110, 255, 170, 0.34)',
  good: '#7be495',
  bad: '#ff7a7a',
};

export const SAVE_KEY = 'ember-banner-tactics.best';
