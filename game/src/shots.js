// Deterministic screenshot scenes behind ?shot=start|play|combat|end. Each one
// stages a real mid-game state with the game's own rules (move ranges and
// forecasts are computed by world.js, never faked), so a screenshot is a frame
// a player could genuinely reach and the same URL always gives the same frame.

import { SCREEN_CAMPAIGN, SCREEN_PLAY, SCREEN_TITLE, tileCentre } from './render.js';
import { key } from './world.js';

function place(world, name, x, y, hp = null, acted = false) {
  const unit = world.units.find((u) => u.name === name);
  unit.x = x;
  unit.y = y;
  unit.ax = x;
  unit.ay = y;
  if (hp !== null) unit.hp = hp;
  unit.acted = acted;
  return unit;
}

function attackTilesFrom(world, unit, x = unit.x, y = unit.y) {
  const { foes, mend } = world.targetsFrom(unit, x, y);
  return {
    foes,
    attackTiles: new Set(foes.map((t) => key(t.x, t.y))),
    healTiles: new Set(mend.map((t) => key(t.x, t.y))),
  };
}

/** Stage `state` for the named shot. Returns true when a shot was staged. */
export function stageShot(name, state) {
  const { world } = state;
  if (name === 'start') {
    state.screen = SCREEN_TITLE;
    state.instruction = 'Six heroes. Three missions. One frozen valley.';
    return true;
  }
  if (name === 'play') {
    // Round 3 at the ford: Kit and the stalker have acted, Wren stands on the
    // hill with her move range lit and a husk in bow range across the road.
    world.round = 3;
    place(world, 'Kit', 6, 5, 17, true);
    place(world, 'Rime stalker A', 9, 6, 14, true);
    place(world, 'Wren', 5, 3, 21);
    place(world, 'Bram', 6, 4, 24);
    place(world, 'Sella', 7, 5, 26);
    place(world, 'Mira', 4, 5, 19);
    place(world, 'Odric', 4, 6, 19);
    place(world, 'Frost husk A', 8, 3, 15);
    place(world, 'Frost husk B', 9, 4, 22);
    place(world, 'Frost husk C', 11, 3, 22);
    place(world, 'Winter hexer A', 12, 4, 18);
    place(world, 'Frost husk D', 12, 6, 9);
    const wren = world.units.find((u) => u.name === 'Wren');
    state.screen = SCREEN_PLAY;
    state.phase = 'move';
    state.cursor = { x: 8, y: 3 };
    state.moveTiles = world.moveRange(wren);
    const targets = attackTilesFrom(world, wren);
    state.attackTiles = targets.attackTiles;
    state.healTiles = targets.healTiles;
    const husk = world.units.find((u) => u.name === 'Frost husk A');
    state.forecast = { attacker: wren, target: husk, f: world.forecast(wren, husk) };
    state.pathPreview = state.moveTiles.get(key(7, 3))?.path ?? null;
    state.instruction = 'Wren’s turn — blue tiles move, red tiles are in bow range. Click a foe to shoot.';
    world.log = [
      'Kit crits Rime stalker A for 11.',
      'Rime stalker A hits Kit for 6.',
      '— Round 3. Kit acts first.',
      'Odric’s fireball splashes Frost husk D for 5.',
    ];
    return true;
  }
  if (name === 'combat') {
    // Odric's fireball mid-flight into a packed ford crossing, damage numbers
    // and splash already in the air, Mira's mend queued behind him.
    world.round = 4;
    place(world, 'Kit', 7, 6, 12, true);
    place(world, 'Rime stalker A', 9, 6, 6, true);
    place(world, 'Wren', 5, 3, 16, true);
    place(world, 'Mira', 6, 5, 22, true);
    place(world, 'Sella', 8, 5, 20, true);
    const odric = place(world, 'Odric', 7, 4, 14);
    place(world, 'Bram', 8, 4, 18, true);
    const husk = place(world, 'Frost husk A', 9, 4, 4);
    place(world, 'Frost husk B', 9, 5, 13);
    place(world, 'Frost husk C', 10, 4, 17);
    place(world, 'Winter hexer A', 12, 4, 18, true);
    place(world, 'Frost husk D', 11, 6, 22);
    state.screen = SCREEN_PLAY;
    state.phase = 'busy';
    state.cursor = { x: 9, y: 4 };
    state.moveTiles = null;
    state.attackTiles = new Set([key(9, 4), key(9, 5), key(10, 4)]);
    state.healTiles = new Set();
    state.forecast = { attacker: odric, target: husk, f: world.forecast(odric, husk) };
    state.instruction = 'Odric casts Cinder Burst — splash hits every tile beside the target!';
    const [fx, fy] = tileCentre(9, 4);
    const [ox, oy] = tileCentre(7, 4);
    state.projectiles = [{
      x: (ox + fx) / 2 + 20, y: oy - 34, vx: 520, vy: 90, tx: fx, ty: fy - 10,
      colour: '#ff8c42', life: 10,
    }];
    state.floaters = [
      { x: fx - 6, y: fy - 52, str: '-10', colour: '#ffd166', size: 30, life: 10 },
      { x: fx - 2, y: fy + 36, str: 'splash -5', colour: '#ffab7a', size: 17, life: 10 },
      { x: fx + 64, y: fy - 34, str: 'splash -5', colour: '#ffab7a', size: 17, life: 10 },
      { x: fx - 54, y: fy + 66, str: '+12 HP', colour: '#7be495', size: 17, life: 10 },
    ];
    for (let i = 0; i < 46; i += 1) {
      const angle = (i / 46) * Math.PI * 2;
      const dist = 8 + (i % 7) * 7;
      state.particles.push({
        x: fx + Math.cos(angle) * dist,
        y: fy - 12 + Math.sin(angle) * dist * 0.7,
        vx: Math.cos(angle) * 60, vy: Math.sin(angle) * 45 - 30,
        size: 2 + (i % 3), colour: ['#ffb347', '#ff8c42', '#ffd166', '#e5534b'][i % 4],
        life: 10, maxLife: 10,
      });
    }
    world.log = [
      'Odric hits Frost husk A for 10.',
      'Flames splash Frost husk B for 5.',
      'Sella hits Frost husk B for 9.',
      '— Round 4. Kit acts first.',
    ];
    return true;
  }
  if (name === 'end') {
    // The Warden has fallen: campaign victory with the rank medallion.
    state.missionIndex = 2;
    world.round = 7;
    world.kills = 7;
    for (const unit of world.units) {
      if (unit.side === 'enemy') { unit.alive = false; unit.hp = 0; unit.fade = 0; }
    }
    state.campaignScore = 3240;
    state.best = 3240;
    state.screen = SCREEN_CAMPAIGN;
    state.instruction = 'The Pale Warden is defeated. The banner still burns.';
    return true;
  }
  return false;
}
