// The rules of Ember Banner Tactics: initiative order, terrain-cost movement,
// combat forecasts and resolution, enemy AI, experience and mission endings.
// Pure logic — rendering and animation live in render.js and main.js, which
// read this state and play back the events combat returns.

import { BOARD, CLASSES, TERRAIN } from './config.js';
import { HEROES } from './maps.js';

export const key = (x, y) => `${x},${y}`;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

let nextUid = 1;

function makeUnit(name, cls, side, x, y, carry) {
  const base = CLASSES[cls];
  const level = carry?.level ?? 1;
  const maxHp = base.hp + (level - 1) * 3;
  return {
    uid: nextUid++, name, cls, side, x, y,
    hp: maxHp, maxHp, level, xp: carry?.xp ?? 0,
    atkBonus: carry?.atkBonus ?? 0, defBonus: carry?.defBonus ?? 0,
    acted: false, alive: true, kills: 0,
    // Render-only animation offsets, in tile units; logic never reads them.
    ax: x, ay: y, lungeX: 0, lungeY: 0, flash: 0, fade: 1,
  };
}

export class World {
  constructor(mission, carry = {}, rng = Math.random) {
    this.mission = mission;
    this.rng = rng;
    this.terrain = mission.terrain.map((row) => [...row]);
    this.units = [];
    mission.heroes.forEach(([x, y], i) => {
      const hero = HEROES[i];
      this.units.push(makeUnit(hero.name, hero.cls, 'player', x, y, carry[hero.id]));
    });
    const counts = {};
    for (const foe of mission.foes) {
      counts[foe.cls] = (counts[foe.cls] ?? 0) + 1;
      const label = CLASSES[foe.cls].boss
        ? CLASSES[foe.cls].label
        : `${CLASSES[foe.cls].label} ${'ABCDEF'[counts[foe.cls] - 1]}`;
      this.units.push(makeUnit(label, foe.cls, 'enemy', foe.at[0], foe.at[1]));
    }
    this.round = 1;
    this.log = [`${mission.title} — round 1. ${this.order()[0].name} acts first.`];
    this.over = null; // 'win' | 'lose'
    this.kills = 0;
  }

  terrainAt(x, y) {
    return TERRAIN[this.terrain[y][x]];
  }

  unitAt(x, y) {
    return this.units.find((u) => u.alive && u.x === x && u.y === y) ?? null;
  }

  byUid(uid) {
    return this.units.find((u) => u.uid === uid) ?? null;
  }

  alive(side) {
    return this.units.filter((u) => u.alive && (side === undefined || u.side === side));
  }

  /** Initiative order for the round: speed first, heroes win ties. */
  order() {
    return this.alive().sort((a, b) =>
      CLASSES[b.cls].speed - CLASSES[a.cls].speed ||
      (a.side === b.side ? a.uid - b.uid : a.side === 'player' ? -1 : 1));
  }

  /** The unit whose turn it is: first in initiative who has not acted. */
  active() {
    return this.order().find((u) => !u.acted) ?? null;
  }

  atkOf(u) { return CLASSES[u.cls].atk + u.atkBonus; }
  defOf(u) { return CLASSES[u.cls].def + u.defBonus; }

  /** Attack reach [min, max] for a unit standing on tile (x, y); hills extend ranged reach. */
  rangeAt(u, x, y) {
    const [lo, hi] = CLASSES[u.cls].range;
    const bonus = hi > 1 ? this.terrainAt(x, y).rangeBonus : 0;
    return [lo, hi + bonus];
  }

  canHitFrom(u, x, y, target) {
    const [lo, hi] = this.rangeAt(u, x, y);
    const d = manhattan(x, y, target.x, target.y);
    return d >= lo && d <= hi;
  }

  /**
   * Dijkstra movement range: Map of "x,y" -> {x, y, cost, path}. Terrain
   * costs apply; enemies block passage, allies may be passed but not stopped
   * on, and the unit's own tile is always included at cost 0.
   */
  moveRange(u) {
    const budget = CLASSES[u.cls].move;
    const best = new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, path: [[u.x, u.y]] }]]);
    const queue = [best.get(key(u.x, u.y))];
    while (queue.length) {
      queue.sort((a, b) => a.cost - b.cost);
      const cur = queue.shift();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (!inBoard(nx, ny)) continue;
        const step = this.terrainAt(nx, ny).cost;
        if (!Number.isFinite(step)) continue;
        const occupant = this.unitAt(nx, ny);
        if (occupant && occupant.side !== u.side) continue;
        const cost = cur.cost + step;
        if (cost > budget) continue;
        const seen = best.get(key(nx, ny));
        if (seen && seen.cost <= cost) continue;
        const node = { x: nx, y: ny, cost, path: [...cur.path, [nx, ny]] };
        best.set(key(nx, ny), node);
        queue.push(node);
      }
    }
    // Tiles an ally stands on are passable, never a destination.
    for (const [k, node] of best) {
      const occupant = this.unitAt(node.x, node.y);
      if (occupant && occupant.uid !== u.uid) best.delete(k);
    }
    return best;
  }

  /** Enemies `u` could attack if it stood on (x, y), plus healable allies for a cleric. */
  targetsFrom(u, x, y) {
    const foes = this.alive(u.side === 'player' ? 'enemy' : 'player')
      .filter((t) => this.canHitFrom(u, x, y, t));
    const mend = CLASSES[u.cls].heal
      ? this.alive(u.side).filter((t) => t.uid !== u.uid && t.hp < t.maxHp &&
          manhattan(x, y, t.x, t.y) <= 2)
      : [];
    return { foes, mend };
  }

  /** Combat forecast: damage, hit and crit chances, and the counter if any. */
  forecast(attacker, defender, fromX = attacker.x, fromY = attacker.y) {
    const aCls = CLASSES[attacker.cls];
    const ground = this.terrainAt(defender.x, defender.y);
    const dmg = Math.max(1, this.atkOf(attacker) - this.defOf(defender) - ground.def);
    const hit = clamp(aCls.hit - ground.dodge, 30, 100);
    const crit = aCls.crit;
    let counter = null;
    if (this.canHitFrom(defender, defender.x, defender.y, { x: fromX, y: fromY })) {
      const aGround = this.terrainAt(fromX, fromY);
      counter = {
        dmg: Math.max(1, this.atkOf(defender) - this.defOf(attacker) - aGround.def),
        hit: clamp(CLASSES[defender.cls].hit - aGround.dodge, 30, 100),
        crit: CLASSES[defender.cls].crit,
      };
    }
    return { dmg, hit, crit, counter, splash: aCls.aoe ? Math.ceil(dmg / 2) : 0 };
  }

  gainXp(u, amount, events) {
    if (u.side !== 'player' || !u.alive) return;
    u.xp += amount;
    while (u.xp >= 100) {
      u.xp -= 100;
      u.level += 1;
      u.maxHp += 3;
      u.hp = Math.min(u.maxHp, u.hp + 3);
      u.atkBonus += 1;
      if (u.level % 2 === 0) u.defBonus += 1;
      events.push({ type: 'levelup', uid: u.uid, level: u.level });
      this.log.unshift(`${u.name} reaches level ${u.level}! +1 ATK, +3 HP.`);
    }
  }

  damage(target, amount, source, events, kind) {
    target.hp = Math.max(0, target.hp - amount);
    events.push({ type: kind, uid: target.uid, amount, x: target.x, y: target.y });
    if (target.hp === 0 && target.alive) {
      target.alive = false;
      events.push({ type: 'death', uid: target.uid, x: target.x, y: target.y });
      this.log.unshift(`${target.name} falls${source ? ` to ${source.name}` : ''}.`);
      if (source) {
        source.kills += 1;
        if (target.side === 'enemy') this.kills += 1;
        this.gainXp(source, 30, events);
      }
    }
  }

  strike(attacker, defender, events, kind = 'hit') {
    const f = this.forecast(attacker, defender);
    if (this.rng() * 100 >= f.hit) {
      events.push({ type: 'miss', uid: defender.uid, x: defender.x, y: defender.y });
      this.log.unshift(`${attacker.name} attacks ${defender.name} — miss!`);
      return false;
    }
    const crit = this.rng() * 100 < f.crit;
    const dmg = crit ? Math.ceil(f.dmg * 1.7) : f.dmg;
    this.log.unshift(
      `${attacker.name} ${crit ? 'CRITS' : 'hits'} ${defender.name} for ${dmg}` +
      `${kind === 'counter' ? ' (counter)' : ''}.`);
    this.damage(defender, dmg, attacker, events, crit ? 'crit' : kind);
    return true;
  }

  /**
   * Resolve an attack (and splash + counter) or a cleric's mend. Returns the
   * event list for animation; hit points are already applied.
   */
  resolveAction(attacker, target) {
    const events = [];
    if (target.side === attacker.side && CLASSES[attacker.cls].heal) {
      const amount = Math.min(CLASSES[attacker.cls].heal, target.maxHp - target.hp);
      target.hp += amount;
      events.push({ type: 'heal', uid: target.uid, amount, x: target.x, y: target.y });
      this.log.unshift(`${attacker.name} mends ${target.name} for ${amount} HP.`);
      this.gainXp(attacker, 15, events);
      return events;
    }
    const f = this.forecast(attacker, target);
    const landed = this.strike(attacker, target, events);
    if (landed) this.gainXp(attacker, 10, events);
    if (landed && f.splash > 0) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const bystander = this.unitAt(target.x + dx, target.y + dy);
        if (bystander && bystander.side !== attacker.side) {
          this.log.unshift(`Flames splash ${bystander.name} for ${f.splash}.`);
          this.damage(bystander, f.splash, attacker, events, 'splash');
        }
      }
    }
    if (target.alive && f.counter) this.strike(target, attacker, events, 'counter');
    return events;
  }

  /** Start-of-turn terrain healing for the active unit. Returns events. */
  beginTurn(u) {
    const events = [];
    const heal = this.terrainAt(u.x, u.y).heal;
    if (heal > 0 && u.hp < u.maxHp) {
      const amount = Math.min(heal, u.maxHp - u.hp);
      u.hp += amount;
      events.push({ type: 'heal', uid: u.uid, amount, x: u.x, y: u.y });
      this.log.unshift(`${u.name} recovers ${amount} HP at the ${this.terrainAt(u.x, u.y).name.toLowerCase()}.`);
    }
    return events;
  }

  /** Mark the active unit done; roll the round over when everyone has acted. */
  endTurn() {
    const u = this.active();
    if (u) u.acted = true;
    this.checkOver();
    if (!this.over && !this.active()) {
      this.round += 1;
      for (const unit of this.units) unit.acted = false;
      const first = this.active();
      this.log.unshift(`— Round ${this.round}. ${first ? `${first.name} acts first.` : ''}`);
    }
    return this.active();
  }

  checkOver() {
    if (this.over) return this.over;
    if (this.alive('player').length === 0) this.over = 'lose';
    else if (this.mission.objective === 'boss') {
      if (!this.units.some((u) => u.alive && CLASSES[u.cls].boss)) this.over = 'win';
    } else if (this.alive('enemy').length === 0) this.over = 'win';
    return this.over;
  }

  /** Mission score and rank once won: speed, survivors and kills all count. */
  score() {
    const survivors = this.alive('player').length;
    const speed = Math.max(0, (this.mission.par + 4 - this.round)) * 60;
    const total = this.kills * 100 + survivors * 80 + speed;
    const rank = total >= 1250 ? 'S' : total >= 1000 ? 'A' : total >= 750 ? 'B' : 'C';
    return { total, rank, survivors, speed };
  }

  /** Hero progression to carry into the next mission, keyed by hero id. */
  carryOut() {
    const carry = {};
    this.units.filter((u) => u.side === 'player').forEach((u, i) => {
      carry[HEROES[i].id] = {
        level: u.level, xp: u.xp, atkBonus: u.atkBonus, defBonus: u.defBonus,
      };
    });
    return carry;
  }

  /**
   * Enemy AI: take the best attack available from any reachable tile
   * (expected damage, kills first, wounded targets preferred, safe ground
   * favoured); otherwise advance toward the nearest hero, ending on the
   * most defensible tile that closes the distance.
   */
  planEnemy(u) {
    const range = this.moveRange(u);
    let best = null;
    for (const node of range.values()) {
      const ground = this.terrainAt(node.x, node.y);
      const { foes } = this.targetsFrom(u, node.x, node.y);
      for (const target of foes) {
        const f = this.forecast(u, target, node.x, node.y);
        const expected = (f.dmg * f.hit) / 100;
        const kill = f.dmg >= target.hp ? 60 : 0;
        const wounded = (1 - target.hp / target.maxHp) * 8;
        const counterRisk = f.counter ? (f.counter.dmg * f.counter.hit) / 200 : 0;
        const value = expected + kill + wounded + ground.def * 1.5 + ground.dodge / 20 - counterRisk;
        if (!best || value > best.value) {
          best = { value, node, targetUid: target.uid };
        }
      }
    }
    if (best) return { path: best.node.path, to: [best.node.x, best.node.y], targetUid: best.targetUid };

    const heroes = this.alive('player');
    let advance = null;
    for (const node of range.values()) {
      const nearest = Math.min(...heroes.map((h) => manhattan(node.x, node.y, h.x, h.y)));
      const ground = this.terrainAt(node.x, node.y);
      const value = -nearest * 10 + ground.def * 2 + ground.dodge / 10 - node.cost * 0.1;
      if (!advance || value > advance.value) advance = { value, node };
    }
    return { path: advance.node.path, to: [advance.node.x, advance.node.y], targetUid: null };
  }
}
