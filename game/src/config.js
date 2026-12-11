// When the Mountain Calls — every tuning number, name and colour in one place.
// The pass is one ASCII grid, 61 wide by 28 tall, cut into nine regions in a
// 3-by-3 snake: 1 2 3 / 6 5 4 / 7 8 9, so the trail winds back on itself and the
// way home is never the way up. No rule below depends on the screen size.

export const COLS = 61;
export const ROWS = 28;

/** Region grid: each region is 19 wide, 8 tall, split by 1-cell rock walls. */
export const REGION_W = 19;
export const REGION_H = 8;

export const PLAYER_MAX_HP = 10;
export const TORCH_CHARGES = 3;
export const RATION_HEAL = 3;

/** The cold of the Scree bites this hard each turn without a Warm Cloak. */
export const COLD_DAMAGE = 1;
/** Thorns bite anything that steps into them, player or beast. */
export const THORN_DAMAGE = 1;
/** A fresh seed for the next run: the old seed plus this, so a new run stays seeded. */
export const NEXT_SEED_STEP = 7919;

export const QUEST_RELIC = 'relic';
export const QUEST_CURSE = 'curse';
export const QUEST_BEAST = 'beast';

export const QUESTS = {
  [QUEST_RELIC]: {
    name: 'Recover the Sunstone Idol',
    short: 'RELIC',
    target: 'Sunstone Idol',
  },
  [QUEST_CURSE]: {
    name: 'Break the Curse of the Grey Bell',
    short: 'CURSE',
    target: 'Grey Bell',
  },
  [QUEST_BEAST]: {
    name: 'Drive out the Grey Maw',
    short: 'BEAST',
    target: 'Grey Maw',
  },
};

/** The nine regions, in the order the trail visits them. */
export const REGIONS = [
  null, // 1-based
  { name: 'Pine Gate', flavour: 'pines' },
  { name: 'Wolf Hollow', flavour: 'wolves' },
  { name: 'Shrine of Alder', flavour: 'shrine' },
  { name: 'The Switchbacks', flavour: 'scree' },
  { name: 'Hollow Lake', flavour: 'lake' },
  { name: 'The Scree', flavour: 'cold' },
  { name: "The Crows' Roost", flavour: 'crows' },
  { name: 'The Old Quarry', flavour: 'quarry' },
  { name: 'The Summit Shrine', flavour: 'summit' },
];

/** The trail's chain of gates, region to region, in walking order. */
export const CHAIN = [[1, 2], [2, 3], [3, 6], [6, 5], [5, 4], [4, 7], [7, 8], [8, 9]];

/** The gate between these two regions is the Goat Bridge: a chasm only a Rope crosses. */
export const BRIDGE_GATE = [3, 6];
/** The Scree's cold lives in this region. */
export const COLD_REGION = 6;
/** The bell, the relic and the beast all wait in the far regions. */
export const FAR_REGIONS = [7, 8, 9];

export const ENEMY_WOLF = 'wolf';
export const ENEMY_CROW = 'crow';
export const ENEMY_MITE = 'mite';
export const ENEMY_BEAST = 'beast';

export const ENEMIES = {
  [ENEMY_WOLF]: { glyph: 'w', name: 'grey wolf', article: 'a', hp: 3, damage: 1, roam: 4 },
  [ENEMY_CROW]: { glyph: 'c', name: 'ash crow', article: 'an', hp: 2, damage: 1, roam: 4, flies: true },
  [ENEMY_MITE]: { glyph: 'm', name: 'stone mite', article: 'a', hp: 4, damage: 1, roam: 4, slow: true },
  [ENEMY_BEAST]: { glyph: 'B', name: 'the Grey Maw', article: 'the', hp: 8, damage: 1, roam: 6 },
};

export const GEAR_ROPE = 'rope';
export const GEAR_CLOAK = 'cloak';
export const GEAR_TORCH = 'torch';
export const GEAR_LANTERN = 'lantern';
export const GEAR_CHARM = 'charm';
export const GEAR_RATION = 'ration';

export const GEAR = {
  [GEAR_ROPE]: { glyph: 'r', name: 'Rope', line: 'Rope — cross the Goat Bridge' },
  [GEAR_CLOAK]: { glyph: 'C', name: 'Warm Cloak', line: 'Warm Cloak — the Scree cannot bite' },
  [GEAR_TORCH]: { glyph: 't', name: 'Torch', line: 'Torch — wolves keep their distance' },
  [GEAR_LANTERN]: { glyph: 'l', name: 'Lantern', line: 'Lantern — shows what the mountain hides' },
  [GEAR_CHARM]: { glyph: 'b', name: 'Bell Charm', line: 'Bell Charm — ring the Grey Bell' },
  [GEAR_RATION]: { glyph: '=', name: 'Iron Ration', line: 'Iron Ration — eat (e) to heal 3' },
};

/** Tile glyphs. */
export const TILE = {
  wall: '#',
  floor: '.',
  scree: ',',
  pine: 'T',
  water: '~',
  planks: '=',
  thorn: '^',
  chasm: ' ',
  rockfall: 'X',
  rubble: '%',
  shrine: '?',
  bell: 'O',
  relic: '*',
  hiddenRelic: '%',
};

export const PALETTE = {
  backdrop: '#0d0f14',
  panel: '#171b26',
  panelEdge: '#2a3040',
  text: '#e8e4d8',
  muted: '#9a94a0',
  dim: '#5c6470',
  gold: '#e8b34b',
  green: '#7fb069',
  red: '#d95f4b',
  blue: '#6fa8c9',
  purple: '#a78bda',
  white: '#f2f0e6',
};

export const FONT = 'ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace';
/** Map cell size in the 1280x720 logical field. */
export const CELL = 16;
/** The map's top-left corner in the logical field. */
export const MAP_X = 8;
export const MAP_Y = 48;
/** The side panel's left edge. */
export const PANEL_X = 984;
export const PANEL_W = 288;
/** The log's top edge. */
export const LOG_Y = 480;

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'mountain-calls.best';
