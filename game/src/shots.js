// The screenshot scenes behind ?shot=cover|clue|return|end. Each one plays the
// real rules forward from a fresh world, steered by a simple autopilot that
// walks the trail with breadth-first paths, reads the shrine, gathers the gear
// the quest needs, and heads for the objective — so the frame is what a real
// run looks like, and the same seed always gives the same frame.
import { GEAR_CHARM, GEAR_CLOAK, GEAR_LANTERN, GEAR_ROPE, GEAR_TORCH, QUEST_BEAST, QUEST_CURSE, QUEST_RELIC } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const MAX_TURNS = 600;

/**
 * The nearest Iron Ration still on the ground, measured by the walk to it
 * rather than the crow's flight: a ration four cells away through a lake
 * and two gates is not near at all, and chasing it drags the climber off
 * the mountain. Only a ration a few steps away is worth the detour.
 */
function nearestRation(world, maxSteps) {
  const state = world.state;
  let best = null;
  let bestLength = Infinity;
  for (const item of state.items) {
    if (item.taken || item.kind !== 'ration') continue;
    const path = world.findPath(state.player, item);
    if (path && path.length <= maxSteps && path.length < bestLength) {
      bestLength = path.length;
      best = item;
    }
  }
  return best;
}

/**
 * The ration the autopilot has committed to detouring for. Once committed
 * it keeps walking there until it is picked up: a detour that flips on and
 * off at a radius boundary walks the player back and forth forever — the
 * ration is in range from one step and out of range from the next.
 */
let detourRation = null;

/** The cell the player stood on last turn, for spotting a backtrack. */
let lastPlayerCell = null;

/** One step toward `target`, fighting only what blocks the only way. A chaser
 * at your own speed cannot hit a moving target — it only strikes when you
 * stop — so walking on is safer than duelling every wolf on the trail. */
function driveStep(world, target) {
  const state = world.state;
  if (state.outcome) return false;
  if (state.player.hp <= 4 && state.rations > 0) {
    world.step('eat');
    return !state.outcome;
  }
  // Hurt and a ration in sight: a real climber detours for it — but only
  // when truly hurt, or the detour costs more than the ration saves. Once
  // committed, the detour sticks until the ration is picked up.
  let goal = target;
  if (state.player.hp <= 5) {
    if (detourRation && detourRation.taken) detourRation = null;
    if (!detourRation) detourRation = nearestRation(world, 7);
    if (detourRation) goal = detourRation;
  } else {
    detourRation = null;
  }
  const path = world.findPath(state.player, goal);
  if (path && path.length > 1) {
    const next = path[1];
    // A route that flips every turn — an enemy mirroring you across a
    // narrow crossing — walks you back onto the cell you just left. If a
    // foe is in reach, hit it instead of retreating: the crossing clears
    // and the route stops flipping.
    if (lastPlayerCell && next.x === lastPlayerCell.x && next.y === lastPlayerCell.y) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const foe = world.enemyAt(state.player.x + dx, state.player.y + dy);
        if (foe) {
          lastPlayerCell = { x: state.player.x, y: state.player.y };
          world.step({ dx, dy });
          return !state.outcome;
        }
      }
    }
    lastPlayerCell = { x: state.player.x, y: state.player.y };
    world.step({ dx: next.x - state.player.x, dy: next.y - state.player.y });
    return !state.outcome;
  }
  // No open path: something stands in the only corridor — strike it, or
  // scare it off with the torch while you still can.
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const foe = world.enemyAt(state.player.x + dx, state.player.y + dy);
    if (foe) {
      if ((foe.kind === 'wolf' || foe.kind === 'crow') && state.gear.has('torch')
        && state.torchCharges > 0 && state.player.hp <= 5) {
        world.step('torch');
      } else {
        world.step({ dx, dy });
      }
      return !state.outcome;
    }
  }
  world.step('wait');
  return !state.outcome;
}

/** Walk until the player stands on (or beside) `target`, or the turn cap hits. */
function driveTo(world, target, cap) {
  let spent = 0;
  while (!world.state.outcome && spent < (cap ?? MAX_TURNS)) {
    const state = world.state;
    if (state.player.x === target.x && state.player.y === target.y) return true;
    if (Math.abs(state.player.x - target.x) + Math.abs(state.player.y - target.y) === 1 && target.adjacentOk) return true;
    if (!driveStep(world, target)) return false;
    spent += 1;
  }
  return false;
}

function gearSpot(world, kind) {
  const item = world.state.items.find((entry) => entry.kind === kind && !entry.taken);
  return item ? { x: item.x, y: item.y } : null;
}

function readShrine(world) {
  const state = world.state;
  driveTo(world, state.shrine, 200);
  if (world.state.outcome) return;
  // Step beside the shrine if not already there, then read.
  if (Math.abs(state.player.x - state.shrine.x) + Math.abs(state.player.y - state.shrine.y) > 1) {
    const spots = [
      { x: state.shrine.x + 1, y: state.shrine.y },
      { x: state.shrine.x - 1, y: state.shrine.y },
      { x: state.shrine.x, y: state.shrine.y + 1 },
      { x: state.shrine.x, y: state.shrine.y - 1 },
    ];
    for (const spot of spots) {
      if (world.passable(spot.x, spot.y, 'player') && !world.enemyAt(spot.x, spot.y)) {
        driveTo(world, spot, 60);
        break;
      }
    }
  }
  if (!world.state.outcome) world.step('read');
}

function gather(world, kind) {
  const spot = gearSpot(world, kind);
  if (spot) driveTo(world, spot, 200);
}

function finishQuest(world) {
  const state = world.state;
  if (state.questType === QUEST_RELIC) {
    gather(world, GEAR_LANTERN);
    if (!world.state.outcome) driveTo(world, state.target, 300);
  } else if (state.questType === QUEST_CURSE) {
    gather(world, GEAR_CHARM);
    if (!world.state.outcome) driveTo(world, { ...state.bell, adjacentOk: true }, 300);
    if (!world.state.outcome) world.step('read');
  } else if (state.questType === QUEST_BEAST) {
    gather(world, GEAR_TORCH);
    if (!world.state.outcome) {
      let spent = 0;
      while (!world.state.outcome && !state.questDone && spent < 300) {
        const beast = world.state.enemies.find((enemy) => enemy.kind === QUEST_BEAST);
        if (!beast) break;
        const distance = Math.abs(state.player.x - beast.x) + Math.abs(state.player.y - beast.y);
        if (distance === 1) {
          world.step({ dx: beast.x - state.player.x, dy: beast.y - state.player.y });
        } else if (!driveStep(world, { x: beast.x, y: beast.y })) {
          break;
        }
        spent += 1;
      }
    }
  }
}

function headHome(world, turns) {
  let spent = 0;
  while (!world.state.outcome && spent < turns) {
    if (world.state.player.x === world.state.start.x && world.state.player.y === world.state.start.y) break;
    if (!driveStep(world, world.state.start)) break;
    spent += 1;
  }
}

function nearestEnemy(world) {
  const state = world.state;
  let best = null;
  let bestDistance = Infinity;
  for (const enemy of state.enemies) {
    const distance = Math.abs(enemy.x - state.player.x) + Math.abs(enemy.y - state.player.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = enemy;
    }
  }
  return best;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the
 * best run to show. cover: mid-play, geared, in the middle of the pass.
 * clue: at the shrine, the true clue on screen. return: the quest settled, on
 * the way down through a changed pass. end: death, with its outcome.
 */
export function stageShot(name, world) {
  const state = world.state;
  if (name === 'clue') {
    readShrine(world);
    return { screen: state.outcome ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
  }
  if (name === 'return') {
    readShrine(world);
    gather(world, GEAR_ROPE);
    gather(world, GEAR_CLOAK);
    gather(world, GEAR_TORCH);
    finishQuest(world);
    headHome(world, 14);
    return { screen: state.outcome ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    // Reckless: take the rope, skip the cloak, and wait in the Scree's cold.
    // The cloak is lifted off the mountain first, so the walk there cannot
    // stumble onto it and survive the shot.
    gather(world, GEAR_ROPE);
    if (!world.state.outcome) {
      for (const item of world.state.items) {
        if (item.kind === 'cloak') item.taken = true;
      }
      // The Scree is region 6: columns 41-59, rows 10-17.
      const scree = { x: 50, y: 13 };
      driveTo(world, scree, 300);
      let spent = 0;
      while (!world.state.outcome && spent < 60) {
        world.step('wait');
        spent += 1;
      }
    }
    return { screen: SCREEN_OVER, best: 0 };
  }
  // cover: play the opening properly until the middle of the pass.
  readShrine(world);
  gather(world, GEAR_ROPE);
  gather(world, GEAR_CLOAK);
  gather(world, GEAR_TORCH);
  let spent = 0;
  while (!world.state.outcome && spent < 160) {
    const region = world.regionOf(state.player.x, state.player.y);
    if (region >= 5 && state.turns >= 50) break;
    const target = state.questType === QUEST_RELIC
      ? gearSpot(world, GEAR_LANTERN) || state.target
      : state.target;
    if (!driveStep(world, target)) break;
    spent += 1;
  }
  // Close on the nearest enemy, so the cover shows an ordinary encounter.
  for (let step = 0; step < 6 && !world.state.outcome; step += 1) {
    const foe = nearestEnemy(world);
    if (!foe) break;
    const distance = Math.abs(foe.x - state.player.x) + Math.abs(foe.y - state.player.y);
    if (distance <= 2) break;
    if (!driveStep(world, { x: foe.x, y: foe.y })) break;
  }
  return { screen: state.outcome ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
}
