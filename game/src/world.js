// When the Mountain Calls — the game's rules and state, with no drawing and no
// browser in it. One seeded pass of nine connected regions, one @ adventurer, one
// quest per seed (relic / curse / beast), gear that gates danger, and a pass that
// changes when the quest is settled and you turn for home. step() advances one
// keyboard turn and returns what happened as bit flags, so the caller can react
// without the world knowing about screens or sound. Everything random comes from
// the seeded RNG passed in: the same seed builds the same pass, quest and clue.

import {
  BRIDGE_GATE, CHAIN, COLD_DAMAGE, COLD_REGION, COLS, ENEMIES, ENEMY_BEAST,
  ENEMY_CROW, ENEMY_MITE, ENEMY_WOLF, FAR_REGIONS, GEAR, GEAR_CHARM,
  GEAR_CLOAK, GEAR_LANTERN, GEAR_RATION, GEAR_ROPE, GEAR_TORCH, PLAYER_MAX_HP,
  QUESTS, QUEST_BEAST, QUEST_CURSE, QUEST_RELIC, RATION_HEAL, REGION_H,
  REGION_W, REGIONS, ROWS, THORN_DAMAGE, TILE, TORCH_CHARGES,
} from './config.js';

export const EVENT_HIT = 1;
export const EVENT_PICKUP = 2;
export const EVENT_QUEST = 4;
export const EVENT_CHANGED = 8;
export const EVENT_DEATH = 16;
export const EVENT_WIN = 32;
export const EVENT_READ = 64;

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

function regionCol(n) {
  return (n - 1) % 3;
}

function regionRow(n) {
  return Math.floor((n - 1) / 3);
}

/** Inclusive bounds of region n. */
export function regionRect(n) {
  const x0 = 1 + regionCol(n) * (REGION_W + 1);
  const y0 = 1 + regionRow(n) * (REGION_H + 1);
  return { x0, y0, x1: x0 + REGION_W - 1, y1: y0 + REGION_H - 1 };
}

export function regionOf(x, y) {
  if (x < 1 || y < 1 || x > COLS - 2 || y > ROWS - 2) return 0;
  const col = Math.floor((x - 1) / (REGION_W + 1));
  const row = Math.floor((y - 1) / (REGION_H + 1));
  return row * 3 + col + 1;
}

function randomFloor(random, rect) {
  return {
    x: rect.x0 + Math.floor(random() * REGION_W),
    y: rect.y0 + Math.floor(random() * REGION_H),
  };
}

export function createWorld(random, seed) {
  const grid = [];
  for (let y = 0; y < ROWS; y += 1) grid.push(new Array(COLS).fill(TILE.wall));

  // --- the quest: one per seed, and everything else follows from it. ---
  const questType = pick(random, [QUEST_RELIC, QUEST_CURSE, QUEST_BEAST]);
  const quest = QUESTS[questType];
  const targetRegion = pick(random, FAR_REGIONS);
  const ropeRegion = pick(random, [2, 3]);
  const cloakRegion = pick(random, [2, 3]);
  const torchRegion = pick(random, [3, 4]);
  const lanternRegion = pick(random, [6, 7]);
  const charmRegion = pick(random, [5, 6]);
  const cacheRegion = pick(random, FAR_REGIONS);

  // --- gates: one opening per link of the chain, plus where it moves to
  // when the pass changes behind you. Both are fixed at build time, so the
  // change is deterministic too. ---
  const gates = [];
  for (const [a, b] of CHAIN) {
    const gate = { a, b, cells: [], changedCells: [], bridge: a === BRIDGE_GATE[0] && b === BRIDGE_GATE[1] };
    const vertical = regionRow(a) === regionRow(b);
    if (vertical) {
      const wallX = Math.min(regionRect(a).x1, regionRect(b).x1) + 1;
      const rect = regionRect(a);
      const at = rect.y0 + Math.floor(random() * (REGION_H - 1));
      const wide = random() < 0.4 ? 2 : 1;
      for (let i = 0; i < wide; i += 1) gate.cells.push({ x: wallX, y: at + i });
      let changedAt = rect.y0 + Math.floor(random() * (REGION_H - 1));
      if (changedAt === at) changedAt = rect.y0 + ((at - rect.y0 + 3) % (REGION_H - 1));
      gate.changedCells.push({ x: wallX, y: changedAt });
      if (wide === 2) gate.changedCells.push({ x: wallX, y: changedAt + 1 <= rect.y1 ? changedAt + 1 : changedAt - 1 });
    } else {
      const wallY = Math.min(regionRect(a).y1, regionRect(b).y1) + 1;
      const rect = regionRect(a);
      const at = rect.x0 + Math.floor(random() * (REGION_W - 1));
      const wide = random() < 0.4 ? 2 : 1;
      for (let i = 0; i < wide; i += 1) gate.cells.push({ x: at + i, y: wallY });
      let changedAt = rect.x0 + Math.floor(random() * (REGION_W - 1));
      if (changedAt === at) changedAt = rect.x0 + ((at - rect.x0 + 5) % (REGION_W - 1));
      gate.changedCells.push({ x: changedAt, y: wallY });
      if (wide === 2) gate.changedCells.push({ x: changedAt + 1 <= rect.x1 ? changedAt + 1 : changedAt - 1, y: wallY });
    }
    gates.push(gate);
  }

  // --- carve the regions and their flavour. ---
  for (let n = 1; n <= 9; n += 1) {
    const rect = regionRect(n);
    for (let y = rect.y0; y <= rect.y1; y += 1) {
      for (let x = rect.x0; x <= rect.x1; x += 1) grid[y][x] = TILE.floor;
    }
  }
  for (const gate of gates) {
    for (const cell of gate.cells) grid[cell.y][cell.x] = gate.bridge ? TILE.chasm : TILE.floor;
  }

  // Cells beside a gate (original or changed) stay clear of decor: a pine
  // on the only approach to a gate seals the region behind it, and the
  // changed gate is no kinder than the first.
  const gateApproach = new Set();
  for (const gate of gates) {
    for (const cell of [...gate.cells, ...gate.changedCells]) {
      for (const [dx, dy] of DIRS) gateApproach.add(`${cell.x + dx},${cell.y + dy}`);
    }
  }
  function scatter(region, glyph, count) {
    const rect = regionRect(region);
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < 200) {
      guard += 1;
      const spot = randomFloor(random, rect);
      if (grid[spot.y][spot.x] === TILE.floor && !gateApproach.has(`${spot.x},${spot.y}`)) {
        grid[spot.y][spot.x] = glyph;
        placed += 1;
      }
    }
  }

  scatter(1, TILE.pine, 8);
  scatter(2, TILE.thorn, 6);
  scatter(3, TILE.pine, 3);
  scatter(4, TILE.scree, 10);
  scatter(5, TILE.thorn, 4);
  scatter(6, TILE.scree, 12);
  scatter(7, TILE.pine, 4);
  scatter(8, TILE.rubble, 8);
  scatter(9, TILE.scree, 4);

  // Hollow Lake: a band of water across region 5 with one plank crossing.
  // The band never covers a gate row, and the cells just inside region 5
  // beside every gate (original and changed) stay dry: a lake that seals
  // the only door into a region strands the run.
  {
    const rect = regionRect(5);
    const gateRows = new Set();
    for (const gate of gates) {
      if (gate.a !== 5 && gate.b !== 5) continue;
      for (const cell of [...gate.cells, ...gate.changedCells]) gateRows.add(cell.y);
    }
    let bandY = rect.y0 + 3;
    for (let tryY = rect.y0 + 2; tryY <= rect.y0 + 5; tryY += 1) {
      if (!gateRows.has(tryY) && !gateRows.has(tryY + 1)) {
        bandY = tryY;
        break;
      }
    }
    const crossingX = rect.x0 + 3 + Math.floor(random() * (REGION_W - 6));
    for (let x = rect.x0; x <= rect.x1; x += 1) {
      if (grid[bandY][x] === TILE.floor) grid[bandY][x] = TILE.water;
      if (grid[bandY + 1] && grid[bandY + 1][x] === TILE.floor && Math.abs(x - crossingX) > 1) grid[bandY + 1][x] = TILE.water;
    }
    grid[bandY][crossingX] = TILE.planks;
    grid[bandY][crossingX + 1] = TILE.planks;
    if (grid[bandY + 1]) {
      grid[bandY + 1][crossingX] = TILE.planks;
      grid[bandY + 1][crossingX + 1] = TILE.planks;
    }
    for (const gate of gates) {
      if (gate.a !== 5 && gate.b !== 5) continue;
      for (const cell of [...gate.cells, ...gate.changedCells]) {
        for (const [dx, dy] of DIRS) {
          const nx = cell.x + dx;
          const ny = cell.y + dy;
          if (nx >= rect.x0 && nx <= rect.x1 && ny >= rect.y0 && ny <= rect.y1 && grid[ny][nx] === TILE.water) {
            grid[ny][nx] = TILE.floor;
          }
        }
      }
    }
  }

  // --- fixed points: start, shrine, bell, quest target, gear. ---
  const startRect = regionRect(1);
  const start = { x: startRect.x0 + 2, y: startRect.y1 - 1 };
  grid[start.y][start.x] = TILE.floor;

  const shrineSpot = randomFloor(random, regionRect(3));
  grid[shrineSpot.y][shrineSpot.x] = TILE.shrine;

  const bellSpot = randomFloor(random, regionRect(9));
  grid[bellSpot.y][bellSpot.x] = TILE.bell;

  const targetSpot = randomFloor(random, regionRect(targetRegion));
  let targetGuard = 0;
  while ((grid[targetSpot.y][targetSpot.x] !== TILE.floor
    || (targetSpot.x === bellSpot.x && targetSpot.y === bellSpot.y)) && targetGuard < 100) {
    targetGuard += 1;
    const retry = randomFloor(random, regionRect(targetRegion));
    targetSpot.x = retry.x;
    targetSpot.y = retry.y;
  }
  const relicHidden = questType === QUEST_RELIC;
  if (questType === QUEST_RELIC) grid[targetSpot.y][targetSpot.x] = TILE.rubble;

  const items = [];
  function placeGear(kind, region) {
    const rect = regionRect(region);
    let spot = randomFloor(random, rect);
    let guard = 0;
    while (grid[spot.y][spot.x] !== TILE.floor && guard < 100) {
      guard += 1;
      spot = randomFloor(random, rect);
    }
    items.push({ kind, x: spot.x, y: spot.y, taken: false });
    return spot;
  }
  placeGear(GEAR_ROPE, ropeRegion);
  placeGear(GEAR_CLOAK, cloakRegion);
  placeGear(GEAR_TORCH, torchRegion);
  placeGear(GEAR_LANTERN, lanternRegion);
  if (questType === QUEST_CURSE) placeGear(GEAR_CHARM, charmRegion);
  placeGear(GEAR_RATION, 2);
  placeGear(GEAR_RATION, 5);
  placeGear(GEAR_RATION, 7);
  placeGear(GEAR_RATION, 8);

  const cacheSpot = randomFloor(random, regionRect(cacheRegion));
  const cache = { x: cacheSpot.x, y: cacheSpot.y, found: false };

  // --- the clue: true, because it is written from the layout itself. ---
  let clue = '';
  if (questType === QUEST_RELIC) {
    clue = `The ${quest.target} sleeps beneath ${REGIONS[targetRegion].name} — region ${targetRegion}. It hides as rubble; only a Lantern shows it.`;
  } else if (questType === QUEST_CURSE) {
    clue = `The ${quest.target} waits at ${REGIONS[9].name} — region 9. Its charm lies in ${REGIONS[charmRegion].name} — region ${charmRegion}. Ring it, then come down.`;
  } else {
    clue = `The ${quest.target} dens in ${REGIONS[targetRegion].name} — region ${targetRegion}. It fears only fire — bring a Torch.`;
  }
  clue += ' The Goat Bridge wants a Rope; the Scree wants a Warm Cloak.';

  // --- enemies. ---
  const enemies = [];
  function spawnEnemy(kind, region) {
    const rect = regionRect(region);
    let spot = randomFloor(random, rect);
    let guard = 0;
    while ((grid[spot.y][spot.x] !== TILE.floor || enemyAt(spot.x, spot.y)) && guard < 100) {
      guard += 1;
      spot = randomFloor(random, rect);
    }
    enemies.push({ kind, x: spot.x, y: spot.y, hp: ENEMIES[kind].hp, tick: 0 });
  }
  spawnEnemy(ENEMY_WOLF, 2); spawnEnemy(ENEMY_WOLF, 2);
  spawnEnemy(ENEMY_CROW, 3);
  spawnEnemy(ENEMY_MITE, 4); spawnEnemy(ENEMY_MITE, 4);
  spawnEnemy(ENEMY_CROW, 5); spawnEnemy(ENEMY_WOLF, 5);
  spawnEnemy(ENEMY_MITE, 6); spawnEnemy(ENEMY_MITE, 6); spawnEnemy(ENEMY_WOLF, 6);
  spawnEnemy(ENEMY_CROW, 7); spawnEnemy(ENEMY_CROW, 7);
  spawnEnemy(ENEMY_MITE, 8); spawnEnemy(ENEMY_MITE, 8);
  spawnEnemy(ENEMY_WOLF, 9); spawnEnemy(ENEMY_CROW, 9);
  let beast = null;
  if (questType === QUEST_BEAST) {
    beast = { kind: ENEMY_BEAST, x: targetSpot.x, y: targetSpot.y, hp: ENEMIES[ENEMY_BEAST].hp, tick: 0 };
    enemies.push(beast);
  }

  const state = {
    seed,
    grid,
    player: { x: start.x, y: start.y, hp: PLAYER_MAX_HP },
    start: { x: start.x, y: start.y },
    enemies,
    items,
    cache,
    shrine: shrineSpot,
    bell: bellSpot,
    target: targetSpot,
    targetRegion,
    questType,
    quest,
    clue,
    clueRead: false,
    gear: new Set(),
    rations: 1,
    torchCharges: 0,
    turns: 0,
    visited: new Set([1]),
    farthest: 1,
    questDone: false,
    passChanged: false,
    outcome: null,
    deathCause: '',
    log: [`Seed ${seed}. The mountain calls. You carry one Iron Ration.`, 'Find the shrine at Alder — region 3. Its clue is true.'],
  };

  function log(message) {
    state.log.push(message);
    if (state.log.length > 5) state.log.shift();
  }

  function tileAt(x, y) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return TILE.wall;
    return grid[y][x];
  }

  function enemyAt(x, y) {
    for (const enemy of enemies) if (enemy.x === x && enemy.y === y) return enemy;
    return null;
  }

  function itemAt(x, y) {
    for (const item of items) if (!item.taken && item.x === x && item.y === y) return item;
    return null;
  }

  /** Can `who` ('player' or an enemy kind) step onto x,y right now? */
  function passable(x, y, who) {
    const tile = tileAt(x, y);
    if (tile === TILE.wall || tile === TILE.pine || tile === TILE.rockfall) return false;
    if (tile === TILE.water) return who === ENEMY_CROW;
    if (tile === TILE.chasm) return who === 'player' && state.gear.has(GEAR_ROPE);
    return true;
  }

  function isGateCell(x, y) {
    for (const gate of gates) {
      for (const cell of gate.cells) if (cell.x === x && cell.y === y) return gate;
    }
    return null;
  }

  function changeThePass() {
    if (state.passChanged) return;
    state.passChanged = true;
    for (const gate of gates) {
      // The Goat Bridge never changes: its chasm is the rope's whole job,
      // and a second floor crossing would let the way back skip it.
      if (gate.bridge) continue;
      for (const cell of gate.cells) {
        if (state.player.x === cell.x && state.player.y === cell.y) continue;
        if (enemyAt(cell.x, cell.y)) continue;
        grid[cell.y][cell.x] = TILE.rockfall;
      }
      for (const cell of gate.changedCells) {
        if (grid[cell.y][cell.x] === TILE.wall) grid[cell.y][cell.x] = TILE.floor;
      }
    }
    const kinds = [ENEMY_WOLF, ENEMY_CROW, ENEMY_MITE];
    let spawned = 0;
    for (const region of [...state.visited]) {
      if (region < 4 || spawned >= 4) continue;
      spawnEnemy(pick(random, kinds), region);
      spawned += 1;
    }
    log('The mountain stirs — the pass behind you has changed.');
  }

  function die(cause) {
    state.outcome = 'died';
    state.deathCause = cause;
    log(`The mountain keeps you. ${cause}`);
  }

  function hurtPlayer(damage, cause) {
    state.player.hp -= damage;
    if (state.player.hp <= 0) {
      state.player.hp = 0;
      die(cause);
    }
  }

  /**
   * Settling the quest is a milestone, and the mountain knows it: the
   * climber catches their breath before the changed pass home. Without
   * this the return journey — through a pass that has just grown new
   * teeth — kills a run that already won its quest.
   */
  function catchBreath() {
    if (state.player.hp < PLAYER_MAX_HP) {
      state.player.hp = Math.min(PLAYER_MAX_HP, state.player.hp + 3);
      log('You catch your breath. The mountain lets you breathe.');
    }
  }

  function attack(enemy) {
    // A sharp blade: ordinary foes fall in one or two hits, so a fight costs
    // a turn and a bruise, not the run. The Grey Maw still takes real work.
    let damage = 3 + (random() < 0.5 ? 1 : 0);
    if (enemy.kind === ENEMY_BEAST && !state.gear.has(GEAR_TORCH)) {
      log('Your blade glances off the Grey Maw — it fears only fire.');
      return EVENT_HIT;
    }
    enemy.hp -= damage;
    if (enemy.hp <= 0) {
      enemies.splice(enemies.indexOf(enemy), 1);
      if (enemy.kind === ENEMY_BEAST) {
        state.questDone = true;
        log('The Grey Maw flees howling into the dark. The beast is driven out.');
        catchBreath();
        changeThePass();
        return EVENT_QUEST | EVENT_CHANGED;
      }
      log(`You drive off the ${ENEMIES[enemy.kind].name}.`);
      return EVENT_HIT;
    }
    if (enemy.kind === ENEMY_BEAST && enemy.hp <= 2) {
      enemies.splice(enemies.indexOf(enemy), 1);
      state.questDone = true;
      log('Wounded and afraid of your fire, the Grey Maw flees. The beast is driven out.');
      catchBreath();
      changeThePass();
      return EVENT_QUEST | EVENT_CHANGED;
    }
    log(`You strike the ${ENEMIES[enemy.kind].name} (${enemy.hp} left).`);
    return EVENT_HIT;
  }

  function pickup() {
    let events = 0;
    const item = itemAt(state.player.x, state.player.y);
    if (item) {
      item.taken = true;
      if (item.kind === GEAR_RATION) {
        state.rations += 1;
        log('Picked up an Iron Ration. Press e to eat it.');
      } else {
        state.gear.add(item.kind);
        if (item.kind === GEAR_TORCH) state.torchCharges += TORCH_CHARGES;
        log(`Picked up ${GEAR[item.kind].name}. ${GEAR[item.kind].line}`);
      }
      events |= EVENT_PICKUP;
    }
    if (questType === QUEST_RELIC && !state.questDone
      && state.player.x === targetSpot.x && state.player.y === targetSpot.y
      && state.gear.has(GEAR_LANTERN)) {
      state.questDone = true;
      log('Your lantern catches a glint in the rubble — the Sunstone Idol. It is yours.');
      catchBreath();
      changeThePass();
      events |= EVENT_QUEST | EVENT_CHANGED;
    }
    if (!state.cache.found && state.player.x === cache.x && state.player.y === cache.y
      && state.gear.has(GEAR_LANTERN)) {
      state.cache.found = true;
      state.rations += 1;
      state.torchCharges += 1;
      log('Your lantern finds a hidden cache: a ration and a torch charge.');
      events |= EVENT_PICKUP;
    }
    return events;
  }

  function moveEnemies() {
    let events = 0;
    const player = state.player;

    /** Move `enemy` onto nx,ny, taking thorn damage there. False if it died. */
    function stepEnemy(enemy, nx, ny) {
      enemy.x = nx;
      enemy.y = ny;
      if (tileAt(nx, ny) === TILE.thorn && enemy.kind !== ENEMY_CROW) {
        enemy.hp -= THORN_DAMAGE;
        if (enemy.hp <= 0) {
          enemies.splice(enemies.indexOf(enemy), 1);
          log(`A ${ENEMIES[enemy.kind].name} bleeds out in the thorns.`);
          return false;
        }
      }
      return true;
    }

    for (const enemy of [...enemies]) {
      if (state.outcome) break;
      const spec = ENEMIES[enemy.kind];
      if (spec.slow) {
        enemy.tick += 1;
        if (enemy.tick % 2 === 1) continue;
      }
      const dx = player.x - enemy.x;
      const dy = player.y - enemy.y;
      const distance = Math.abs(dx) + Math.abs(dy);
      if (distance === 1) {
        hurtPlayer(spec.damage, `Slain by ${spec.article === 'the' ? spec.name : `${spec.article} ${spec.name}`}.`);
        log(`${spec.article === 'the' ? 'The Grey Maw' : `${spec.article === 'an' ? 'An' : 'A'} ${spec.name}`} hits you for ${spec.damage}.`);
        events |= EVENT_HIT;
        continue;
      }
      if (distance > spec.roam) {
        // Wander, one seeded step.
        const dir = pick(random, DIRS);
        const nx = enemy.x + dir[0];
        const ny = enemy.y + dir[1];
        if (passable(nx, ny, enemy.kind) && !enemyAt(nx, ny) && !(nx === player.x && ny === player.y)) {
          stepEnemy(enemy, nx, ny);
        }
        continue;
      }
      // Chase: the passable step that closes the distance fastest.
      let best = null;
      let bestScore = distance;
      const order = [...DIRS].sort(() => random() - 0.5);
      for (const [ox, oy] of order) {
        const nx = enemy.x + ox;
        const ny = enemy.y + oy;
        if (!passable(nx, ny, enemy.kind) || enemyAt(nx, ny)) continue;
        if (nx === player.x && ny === player.y) continue;
        const score = Math.abs(player.x - nx) + Math.abs(player.y - ny);
        if (enemy.kind === ENEMY_WOLF && state.gear.has(GEAR_TORCH) && score <= 1) continue;
        if (score < bestScore) {
          bestScore = score;
          best = { x: nx, y: ny };
        }
      }
      if (best) {
        stepEnemy(enemy, best.x, best.y);
      } else {
        // No step closes the distance — a chasm or a wall is in the way.
        // Pace aside instead of standing in the doorway forever, or a
        // two-wide gate stays blocked and nobody can pass.
        for (const [ox, oy] of order) {
          const nx = enemy.x + ox;
          const ny = enemy.y + oy;
          if (!passable(nx, ny, enemy.kind) || enemyAt(nx, ny)) continue;
          if (nx === player.x && ny === player.y) continue;
          stepEnemy(enemy, nx, ny);
          break;
        }
      }
    }
    return events;
  }

  /**
   * One keyboard turn. `action` is {dx, dy}, 'wait', 'eat', 'torch' or 'read'.
   * A refused move spends no turn. Returns event bit flags.
   */
  function step(action) {
    if (state.outcome) return 0;
    const player = state.player;
    let events = 0;
    let spent = false;

    if (action && typeof action === 'object') {
      const nx = player.x + action.dx;
      const ny = player.y + action.dy;
      const foe = enemyAt(nx, ny);
      if (foe) {
        events |= attack(foe);
        spent = true;
      } else if (!passable(nx, ny, 'player')) {
        const tile = tileAt(nx, ny);
        if (tile === TILE.chasm) log('The gap yawns below — you need a Rope to cross.');
        else if (tile === TILE.water) log('The lake is too cold and deep to wade.');
        else if (tile === TILE.rockfall) log('Rockfall. The old way is shut.');
        else log('Rock. No way through.');
        return 0;
      } else {
        player.x = nx;
        player.y = ny;
        spent = true;
        if (tileAt(nx, ny) === TILE.thorn) {
          hurtPlayer(THORN_DAMAGE, 'Bled out in the thorns.');
          log('Thorns tear at you.');
          events |= EVENT_HIT;
        }
        events |= pickup();
        const region = regionOf(nx, ny);
        if (region >= 1 && !state.visited.has(region)) {
          state.visited.add(region);
          if (region > state.farthest) state.farthest = region;
          log(`Region ${region}/9 — ${REGIONS[region].name}.`);
        }
        if (state.questDone && nx === state.start.x && ny === state.start.y) {
          state.outcome = 'won';
          log('You came down alive. The mountain lets you go.');
          return EVENT_WIN;
        }
      }
    } else if (action === 'wait') {
      spent = true;
      log('You hold still and listen. The mountain breathes.');
    } else if (action === 'eat') {
      if (state.rations > 0 && player.hp < PLAYER_MAX_HP) {
        state.rations -= 1;
        player.hp = Math.min(PLAYER_MAX_HP, player.hp + RATION_HEAL);
        log(`You eat a ration. +${RATION_HEAL} HP.`);
        spent = true;
      } else if (state.rations === 0) {
        log('No rations to eat.');
        return 0;
      } else {
        log('Already hale — save the ration.');
        return 0;
      }
    } else if (action === 'torch') {
      if (!state.gear.has(GEAR_TORCH) || state.torchCharges <= 0) {
        log('No torch to brandish.');
        return 0;
      }
      state.torchCharges -= 1;
      let scared = 0;
      for (const enemy of [...enemies]) {
        if ((enemy.kind === ENEMY_WOLF || enemy.kind === ENEMY_CROW)
          && Math.abs(enemy.x - player.x) + Math.abs(enemy.y - player.y) <= 2) {
          for (let push = 0; push < 3; push += 1) {
            const ox = Math.sign(enemy.x - player.x);
            const oy = Math.sign(enemy.y - player.y);
            const nx = enemy.x + (ox !== 0 ? ox : (random() < 0.5 ? 1 : -1));
            const ny = enemy.y + (oy !== 0 ? oy : 0);
            if (passable(nx, ny, enemy.kind) && !enemyAt(nx, ny)) {
              enemy.x = nx;
              enemy.y = ny;
            } else break;
          }
          scared += 1;
        }
      }
      log(scared > 0 ? 'You brandish the torch — the pack scatters.' : 'You brandish the torch. Nothing near to scare.');
      spent = true;
    } else if (action === 'read') {
      const near = (spot) => Math.abs(spot.x - player.x) + Math.abs(spot.y - player.y) <= 1
        || (spot.x === player.x && spot.y === player.y);
      if (near(shrineSpot) && !state.clueRead) {
        state.clueRead = true;
        log(`The shrine speaks: ${state.clue}`);
        spent = true;
        events |= EVENT_READ;
      } else if (near(bellSpot) && questType === QUEST_CURSE) {
        if (!state.gear.has(GEAR_CHARM)) {
          log('The Grey Bell is silent. It wants its charm.');
          return 0;
        }
        if (!state.questDone) {
          state.questDone = true;
          log('You ring the Grey Bell with its charm. The curse breaks like ice.');
          catchBreath();
          changeThePass();
          spent = true;
          events |= EVENT_QUEST | EVENT_CHANGED;
        } else {
          log('The bell has rung. The mountain is quiet now.');
          return 0;
        }
      } else if (near(shrineSpot)) {
        log('The shrine has told you all it knows.');
        return 0;
      } else {
        log('Nothing here to read.');
        return 0;
      }
    } else {
      return 0;
    }

    if (!spent || state.outcome) return events;
    state.turns += 1;

    events |= moveEnemies();
    if (state.outcome) return events;

    // The Scree's cold, and the curse's gnaw.
    if (regionOf(player.x, player.y) === COLD_REGION && !state.gear.has(GEAR_CLOAK)) {
      hurtPlayer(COLD_DAMAGE, 'Frozen on the Scree.');
      if (!state.outcome) log('The Scree cold bites through your coat.');
      events |= EVENT_HIT;
    }
    if (state.outcome) return events;
    if (questType === QUEST_CURSE && !state.questDone && state.turns % 75 === 0) {
      hurtPlayer(1, 'Wasted away by the Grey Bell curse.');
      if (!state.outcome) log('The curse gnaws at you.');
      events |= EVENT_HIT;
    }
    return events;
  }

  /**
   * Breadth-first path from `from` to `to` over tiles the player can cross.
   * The destination counts as reachable even when an enemy stands on it —
   * that is the point of walking at it. Three passes, cheapest first: one
   * that keeps a cell clear of every enemy, one that only avoids thorn beds,
   * and one that takes what is left. The trail only bleeds when there is no
   * other way, and a fight only happens in a corridor with no way around.
   */
  function findPath(from, to) {
    for (const pass of [0, 1, 2]) {
      const path = search(from, to, pass);
      if (path) return path;
    }
    return null;
  }

  function nearEnemy(x, y, to) {
    for (const [dx, dy] of DIRS) {
      const foe = enemyAt(x + dx, y + dy);
      if (foe && !(x + dx === to.x && y + dy === to.y)) return true;
    }
    return false;
  }

  function search(from, to, pass) {
    const key = (x, y) => `${x},${y}`;
    const prev = new Map([[key(from.x, from.y), null]]);
    const queue = [{ x: from.x, y: from.y }];
    while (queue.length > 0) {
      const cell = queue.shift();
      if (cell.x === to.x && cell.y === to.y) {
        const path = [];
        let at = key(to.x, to.y);
        while (at) {
          const [x, y] = at.split(',').map(Number);
          path.unshift({ x, y });
          at = prev.get(at);
        }
        return path;
      }
      for (const [dx, dy] of DIRS) {
        const nx = cell.x + dx;
        const ny = cell.y + dy;
        if (!passable(nx, ny, 'player')) continue;
        if (pass < 2 && tileAt(nx, ny) === TILE.thorn) continue;
        if (pass === 0 && nearEnemy(nx, ny, to)) continue;
        // The first two passes route around enemies. The last pass walks
        // straight at one: stepping onto it is an attack, which is how a
        // climber clears a beast sitting in the only gap.
        if (pass < 2 && enemyAt(nx, ny) && !(nx === to.x && ny === to.y)) continue;
        const k = key(nx, ny);
        if (!prev.has(k)) {
          prev.set(k, key(cell.x, cell.y));
          queue.push({ x: nx, y: ny });
        }
      }
    }
    return null;
  }

  function reset() {
    // A world is built once per seed; a fresh run is a fresh world.
    throw new Error('reset is not used: build a new world per seed');
  }

  return { state, step, reset, tileAt, enemyAt, itemAt, passable, findPath, isGateCell, regionOf };
}
