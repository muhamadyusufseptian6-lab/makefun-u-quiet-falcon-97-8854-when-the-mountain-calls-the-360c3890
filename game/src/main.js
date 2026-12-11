// Boot and the turn loop: one keypress is one turn, enemies answer it, and the
// renderer paints what is there. The game moves between five screens: title,
// play, paused, help and game over (won or dead).
//
// ?seed=N fixes the mountain. ?shot=cover|clue|return|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, NEXT_SEED_STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_HELP, ACTION_NEW_RUN, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_HELP, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const world = createWorld(createRandom(seed), seed);
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let world = createWorld(createRandom(seed), seed);
  let screen = SCREEN_TITLE;
  let best = readBest();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    screen = SCREEN_PLAY;
    renderer.draw(world.state, screen, best);
    announce(`Playing. ${world.state.quest.name}. Find the shrine at Alder, region 3.`);
  }

  function newRun() {
    const nextSeed = world.state.seed + NEXT_SEED_STEP;
    world = createWorld(createRandom(nextSeed), nextSeed);
    screen = SCREEN_PLAY;
    renderer.draw(world.state, screen, best);
    announce(`A new mountain. Seed ${nextSeed}. ${world.state.quest.name}.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.outcome === 'won') {
      if (best === 0 || world.state.turns < best) {
        best = world.state.turns;
        saveBest(best);
      }
      announce(`You came down alive in ${world.state.turns} turns.`);
    } else {
      announce(`The mountain keeps you. ${world.state.deathCause}`);
    }
    renderer.draw(world.state, screen, best);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_NEW_RUN && screen === SCREEN_OVER) {
      newRun();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      if (screen === SCREEN_TITLE) startGame();
      else newRun();
      return;
    }
    if (actions & ACTION_HELP && (screen === SCREEN_PLAY || screen === SCREEN_HELP)) {
      screen = screen === SCREEN_HELP ? SCREEN_PLAY : SCREEN_HELP;
      renderer.draw(world.state, screen, best);
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      renderer.draw(world.state, screen, best);
      announce('Paused.');
      return;
    }
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      renderer.draw(world.state, screen, best);
      announce('Playing.');
    }
  }

  function handleTurns() {
    if (screen !== SCREEN_PLAY) return;
    for (const turn of input.takeTurns()) {
      if (screen !== SCREEN_PLAY) break;
      world.step(turn);
      if (world.state.outcome) {
        endGame();
        return;
      }
    }
    renderer.draw(world.state, screen, best);
  }

  // One frame: take whatever the player pressed, apply it, paint.
  function frame() {
    requestAnimationFrame(frame);
    handleActions();
    handleTurns();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      renderer.draw(world.state, screen, best);
      announce('Paused.');
    }
  });

  renderer.draw(world.state, screen, best);
  announce('When the Mountain Calls. Press Enter or click to climb.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
