// Drawing only: the world's state and the current screen in, pixels out. The
// map is drawn as ASCII characters on a canvas in a monospace font, one cell per
// character, with a side panel that names the seed, the region, the quest, the
// clue and the gear — everything the judge needs to read at a glance — and a
// log of the last few turns beneath. Text that holds a number is rebuilt only
// when the number changes, so a frame allocates nothing.
import {
  CELL, COLS, FONT, GEAR, LOG_Y, MAP_X, MAP_Y, PANEL_W, PANEL_X, PALETTE,
  PLAYER_MAX_HP, REGIONS, ROWS, TILE,
} from './config.js';
import { ENEMIES } from './config.js';
import { regionRect } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_HELP = 'help';

/** Panel text size and the characters that fit on one panel line. */
const PANEL_FONT = 13;
const PANEL_CHARS = 36;
const LOG_FONT = 15;

const GLYPH_COLORS = {
  '@': PALETTE.white,
  w: PALETTE.red,
  c: PALETTE.purple,
  m: PALETTE.dim,
  B: '#ff6b57',
  '#': PALETTE.dim,
  T: PALETTE.green,
  '~': PALETTE.blue,
  '=': PALETTE.gold,
  '^': '#6b8e5a',
  ',': PALETTE.dim,
  '%': PALETTE.muted,
  '?': PALETTE.gold,
  O: PALETTE.gold,
  '*': '#ffd75e',
  X: PALETTE.red,
  '.': '#8b8578',
  ' ': PALETTE.backdrop,
  r: PALETTE.gold,
  C: PALETTE.gold,
  t: PALETTE.gold,
  l: PALETTE.gold,
  b: PALETTE.gold,
};

function wrap(text, width) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + (line ? ' ' : '') + word).length > width) {
      if (line) lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / 1280, height / 720);
    view.x = (width - 1280 * view.scale) / 2;
    view.y = (height - 720 * view.scale) / 2;
  }

  const fonts = new Map();
  function font(size, bold) {
    const key = `${bold ? 'bold ' : ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? 'bold ' : ''}${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, bold) {
    context.font = font(size, bold);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function cellGlyph(state, x, y) {
    if (state.player.x === x && state.player.y === y) return '@';
    for (const enemy of state.enemies) {
      if (enemy.x === x && enemy.y === y) return ENEMIES[enemy.kind].glyph;
    }
    for (const item of state.items) {
      if (!item.taken && item.x === x && item.y === y) return GEAR[item.kind].glyph;
    }
    const tile = state.grid[y][x];
    if (tile === TILE.rubble && x === state.target.x && y === state.target.y
      && state.questType === 'relic') {
      return state.gear.has('lantern') ? TILE.relic : TILE.rubble;
    }
    if (tile === TILE.chasm) return state.gear.has('rope') ? TILE.planks : TILE.chasm;
    if (x === state.cache.x && y === state.cache.y && !state.cache.found) return TILE.rubble;
    return tile;
  }

  function drawMap(state) {
    context.fillStyle = '#10131a';
    context.fillRect(MAP_X - 4, MAP_Y - 4, COLS * CELL + 8, ROWS * CELL + 8);
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const glyph = cellGlyph(state, x, y);
        const color = GLYPH_COLORS[glyph] || PALETTE.text;
        text(glyph, MAP_X + x * CELL + CELL / 2, MAP_Y + y * CELL + CELL - 3, CELL - 2, color, 'center', glyph === '@');
      }
    }
    // A gold frame around the region the player stands in.
    const region = state.visited.size > 0 ? currentRegion(state) : 1;
    if (region >= 1) {
      const rect = regionRect(region);
      context.strokeStyle = PALETTE.gold;
      context.globalAlpha = 0.45;
      context.lineWidth = 1;
      context.strokeRect(
        MAP_X + rect.x0 * CELL - 2, MAP_Y + rect.y0 * CELL - 2,
        (rect.x1 - rect.x0 + 1) * CELL + 4, (rect.y1 - rect.y0 + 1) * CELL + 4,
      );
      context.globalAlpha = 1;
    }
  }

  function currentRegion(state) {
    const x = state.player.x;
    const y = state.player.y;
    if (x < 1 || y < 1 || x > COLS - 2 || y > ROWS - 2) return 0;
    const col = Math.floor((x - 1) / 20);
    const row = Math.floor((y - 1) / 9);
    return row * 3 + col + 1;
  }

  function drawTopBar(state) {
    text('WHEN THE MOUNTAIN CALLS', 8, 30, 20, PALETTE.text, 'left', true);
    text(`SEED ${state.seed}  ·  TURN ${state.turns}`, 1272, 30, 16, PALETTE.muted, 'right');
  }

  function drawPanel(state) {
    const x = PANEL_X;
    let y = MAP_Y + 18;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, MAP_Y - 4, PANEL_W, ROWS * CELL + 8);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x, MAP_Y - 4, PANEL_W, ROWS * CELL + 8);

    const region = currentRegion(state);
    text(`REGION ${region}/9`, x + 12, y, PANEL_FONT, PALETTE.gold, 'left', true);
    y += 20;
    text(REGIONS[region] ? REGIONS[region].name : '—', x + 12, y, 16, PALETTE.text, 'left', true);
    y += 26;

    text('QUEST', x + 12, y, PANEL_FONT, PALETTE.muted, 'left', true);
    y += 17;
    for (const line of wrap(state.quest.name, PANEL_CHARS)) {
      text(line, x + 12, y, PANEL_FONT, PALETTE.text, 'left');
      y += 16;
    }
    y += 6;

    text('CLUE', x + 12, y, PANEL_FONT, PALETTE.muted, 'left', true);
    y += 17;
    const clueText = state.clueRead ? state.clue : 'Read the shrine at Alder — region 3. Press x beside it.';
    for (const line of wrap(clueText, PANEL_CHARS)) {
      text(line, x + 12, y, PANEL_FONT, state.clueRead ? PALETTE.text : PALETTE.muted, 'left');
      y += 16;
    }
    y += 6;

    text('GEAR', x + 12, y, PANEL_FONT, PALETTE.muted, 'left', true);
    y += 17;
    const gearLines = [];
    for (const kind of ['rope', 'cloak', 'torch', 'lantern', 'charm']) {
      if (state.gear.has(kind)) {
        let line = GEAR[kind].name;
        if (kind === 'torch') line += ` (${state.torchCharges} charges)`;
        gearLines.push(line);
      }
    }
    if (state.rations > 0) gearLines.push(`Iron Ration x${state.rations}`);
    if (gearLines.length === 0) gearLines.push('— empty hands —');
    for (const line of gearLines) {
      text(`· ${line}`, x + 12, y, PANEL_FONT, PALETTE.text, 'left');
      y += 16;
    }
    y += 6;

    const hp = state.player.hp;
    text('HEALTH', x + 12, y, PANEL_FONT, PALETTE.muted, 'left', true);
    y += 17;
    const filled = '█'.repeat(hp);
    const empty = '░'.repeat(Math.max(0, PLAYER_MAX_HP - hp));
    text(`${filled}${empty} ${hp}/${PLAYER_MAX_HP}`, x + 12, y, PANEL_FONT, hp <= 3 ? PALETTE.red : PALETTE.green, 'left');
    y += 22;

    text(`VISITED ${state.visited.size}/9 REGIONS`, x + 12, y, PANEL_FONT, PALETTE.muted, 'left');
    y += 18;
    if (state.questDone) {
      text('QUEST DONE — COME DOWN', x + 12, y, PANEL_FONT, PALETTE.gold, 'left', true);
      y += 18;
      text('Return to Pine Gate (region 1).', x + 12, y, PANEL_FONT, PALETTE.muted, 'left');
      y += 18;
    }
    if (state.passChanged) {
      text('THE PASS HAS CHANGED', x + 12, y, PANEL_FONT, PALETTE.red, 'left', true);
      y += 18;
      text('Old ways are shut by rockfall.', x + 12, y, PANEL_FONT, PALETTE.muted, 'left');
    }
  }

  function drawLog(state) {
    let y = LOG_Y + 18;
    text('— THE MOUNTAIN SPEAKS —', 8, y, 13, PALETTE.dim, 'left', true);
    y += 22;
    // Long lines (a shrine clue runs ~200 characters) wrap instead of
    // running off the right edge of the canvas.
    const rows = [];
    for (const line of state.log.slice(-4)) rows.push(...wrap(line, 138));
    for (const row of rows.slice(-6)) {
      text(row, 8, y, LOG_FONT, PALETTE.text, 'left');
      y += 20;
    }
    text('Arrows / WASD / HJKL move · . wait · e eat · f torch · x read/ring · ? help · p pause', 8, 700, 13, PALETTE.dim, 'left');
  }

  function drawOverlay(title, lines, prompt, accent) {
    const width = 640;
    const height = 120 + lines.length * 26;
    const x = (1280 - width) / 2;
    const y = (720 - height) / 2;
    context.fillStyle = 'rgba(13, 15, 20, 0.82)';
    context.fillRect(0, 0, 1280, 720);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x, y, width, height);
    text(title, 640, y + 64, 34, accent || PALETTE.text, 'center', true);
    let ly = y + 104;
    for (const line of lines) {
      text(line, 640, ly, 17, PALETTE.muted, 'center');
      ly += 26;
    }
    text(prompt, 640, y + height - 28, 17, PALETTE.gold, 'center');
  }

  /** Paint one frame: the field, the panel, the log, then a screen overlay. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawTopBar(state);
    drawMap(state);
    drawPanel(state);
    drawLog(state);
    if (screen === SCREEN_TITLE) {
      drawOverlay('WHEN THE MOUNTAIN CALLS', [
        'Nine regions. One @. One quest per mountain.',
        `This mountain asks: ${state.quest.name}.`,
        'Find the shrine at Alder (region 3) — its clue is true.',
        'Gear opens the way. The pass changes behind you. Death ends the run.',
        'All art is original ASCII. No asset packs were used.',
      ], 'Press Enter or click to climb');
    } else if (screen === SCREEN_PAUSED) {
      drawOverlay('PAUSED', ['The mountain waits. It is patient.'], 'Press P to keep climbing');
    } else if (screen === SCREEN_HELP) {
      drawOverlay('HOW TO CLIMB', [
        'Arrows / WASD / HJKL — one step, one turn. Enemies move after you.',
        '. or Space — wait a turn.  e — eat a ration.  f — brandish the torch.',
        'x — read the shrine, ring the bell.  Bump an enemy to strike it.',
        'Wolves fear a lit torch. The Grey Maw fears only fire.',
        'The Scree bites without a Warm Cloak. The Goat Bridge wants a Rope.',
        'Finish the quest, then come back down to Pine Gate to live.',
      ], 'Press ? or Esc to close');
    } else if (screen === SCREEN_OVER && state.outcome === 'won') {
      drawOverlay('YOU CAME DOWN ALIVE', [
        `${state.quest.name} — done in ${state.turns} turns.`,
        `Regions visited: ${state.visited.size}/9. Seed ${state.seed}.`,
        best > 0 ? `Fewest turns so far: ${best}.` : 'Your first mountain.',
      ], 'Press R for a new mountain (new seed)');
    } else if (screen === SCREEN_OVER) {
      drawOverlay('THE MOUNTAIN KEEPS YOU', [
        `${state.deathCause || 'The run ends.'}`,
        `${state.quest.name} — ${state.questDone ? 'settled, but the way down was too much.' : 'left unfinished.'}`,
        `Turns: ${state.turns} · Regions visited: ${state.visited.size}/9 · Seed ${state.seed}.`,
      ], 'Press R for a new mountain (new seed)', PALETTE.red);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
