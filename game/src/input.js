// Keyboard and pointer input for a turn-based roguelike. Every keypress is one
// turn: movement keys queue a single step, action keys queue a single act, and
// one-shot presses (start, pause, help, new run) queue bit flags. Nothing is
// held down to move — one press, one turn, as the brief demands.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_HELP = 4;
export const ACTION_NEW_RUN = 8;

const MOVES = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  KeyW: { dx: 0, dy: -1 },
  KeyS: { dx: 0, dy: 1 },
  KeyA: { dx: -1, dy: 0 },
  KeyD: { dx: 1, dy: 0 },
  KeyK: { dx: 0, dy: -1 },
  KeyJ: { dx: 0, dy: 1 },
  KeyH: { dx: -1, dy: 0 },
  KeyL: { dx: 1, dy: 0 },
  Numpad8: { dx: 0, dy: -1 },
  Numpad2: { dx: 0, dy: 1 },
  Numpad4: { dx: -1, dy: 0 },
  Numpad6: { dx: 1, dy: 0 },
};

const CONFIRM = new Set(['Enter', 'Space']);
const PAUSE = new Set(['KeyP', 'Escape']);
const HELP = new Set(['Slash', 'KeyH']);
const NEW_RUN = new Set(['KeyR']);
const WAIT = new Set(['Period', 'Numpad5']);
const EAT = new Set(['KeyE']);
const TORCH = new Set(['KeyF']);
const READ = new Set(['KeyX']);

export function createInput(target) {
  let actions = 0;
  /** Queued single turns, in the order pressed. */
  let turns = [];

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (MOVES[event.code]) {
      turns.push({ dx: MOVES[event.code].dx, dy: MOVES[event.code].dy });
    } else if (CONFIRM.has(event.code)) {
      actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      actions |= ACTION_PAUSE;
    } else if (NEW_RUN.has(event.code)) {
      actions |= ACTION_NEW_RUN;
    } else if (WAIT.has(event.code)) {
      turns.push('wait');
    } else if (EAT.has(event.code)) {
      turns.push('eat');
    } else if (TORCH.has(event.code)) {
      turns.push('torch');
    } else if (READ.has(event.code)) {
      turns.push('read');
    } else if (HELP.has(event.code) && event.code !== 'KeyH') {
      actions |= ACTION_HELP;
    } else if (HELP.has(event.code)) {
      // '?' is Shift+Slash; a bare H is a move key, handled above.
      actions |= ACTION_HELP;
    } else {
      return;
    }
    event.preventDefault();
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The queued turns since the last call, in press order. */
    takeTurns() {
      const taken = turns;
      turns = [];
      return taken;
    },
  };
}
