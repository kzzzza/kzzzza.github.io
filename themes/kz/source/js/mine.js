/**
 * mine — minesweeper, as a foreground program in kz-sh.
 *
 * Everything else the shell draws is output: a command prints a thing into
 * the scrollback and is finished with it. This one reads the keyboard, so it
 * runs as an *app* instead — the panel is handed over, the prompt goes away,
 * and `q` gives it all back. The contract it implements is the one
 * terminal.js defines: { node, title, start, stop, key }, plus an `exit`
 * slot the shell fills in.
 *
 * The board is a grid of elements rather than the <pre> that scope, pid and
 * donut use. Two reasons, and neither is decorative: a <pre> has no cells to
 * click, and a <pre> makes glyph width load-bearing — `⚑` is not guaranteed
 * to be one column wide in every mono fallback, and one wide glyph would
 * shear the whole grid. Here CSS owns the geometry and the characters are
 * only ink.
 */

export const MINE_LEVELS = Object.assign(Object.create(null), {
  easy: { w: 9, h: 9, n: 10 },
  medium: { w: 16, h: 16, n: 40 },
  hard: { w: 30, h: 16, n: 99 }
});

export const LEVEL_NAMES = Object.keys(MINE_LEVELS);
export const DEFAULT_LEVEL = 'easy';
export const MAX_SIDE = 40;

const BEST_KEY = 'kz-mine-best';

const HIDDEN = 0;
const REVEALED = 1;
const FLAGGED = 2;

// A covered cell carries no character at all: _mine.styl paints it as a
// tile, because the shade block this wants only renders as one in fonts
// the site does not serve.
const GLYPH_HIDDEN = '';
const GLYPH_FLAG = '⚑';
const GLYPH_EMPTY = '·';
const GLYPH_MINE = '*';
const GLYPH_WRONG = 'x';

const LONG_PRESS_MS = 450;

/* =============================================================
 * Best times
 *
 * Same treatment as kz-scheme and kz-sh-history: wrapped, because a
 * private window throws on the property access itself.
 * ========================================================== */

function readBest() {
  try {
    const raw = JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch (e) {
    return {};
  }
}

function writeBest(table) {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(table));
  } catch (e) { /* private mode */ }
}

/**
 * One row per level. `tail` is what goes in the last column — the best
 * time for `mine --best`, the default marker for `mine -h`. Both tables
 * are generated from MINE_LEVELS so they cannot drift out of step with
 * the levels themselves.
 */
function levelRows(tail) {
  return LEVEL_NAMES.map(name => {
    const s = MINE_LEVELS[name];
    return '  ' + name.padEnd(8) +
      String(s.w + '×' + s.h).padEnd(8) +
      String(s.n + ' mines').padEnd(11) +
      tail(name);
  });
}

export function bestText() {
  const table = readBest();
  return levelRows(name => typeof table[name] === 'number' ? fmtTime(table[name]) : '—').join('\n');
}

/**
 * The long help. `help mine` gives the one-line summary every command
 * has; this is the page you want once you are actually playing, so it
 * covers the two things a summary cannot fit — what chording is, and what
 * the game does and does not remember.
 *
 * Plain text, so it pipes: `mine -h | grep chord`.
 */
export function helpText() {
  return [
    'mine — minesweeper, as a program in the shell',
    '',
    'usage',
    '  mine [level]       start a game',
    '  mine W H N         a board of your own, up to ' + MAX_SIDE + '×' + MAX_SIDE,
    '  mine --best        list best times',
    '  mine -h, --help    this',
    '',
    'levels'
  ].concat(
    levelRows(name => (name === DEFAULT_LEVEL ? '(default)' : ''))
      .map(row => row.replace(/\s+$/, ''))
  ).concat([
    '',
    'mouse',
    '  left             reveal',
    '  right            flag, or take a flag back',
    '  double / middle  chord',
    '  hold             flag, on a touchscreen',
    '',
    'keys',
    '  hjkl  ← ↓ ↑ →    move the cursor',
    '  space            reveal, or chord on a number',
    '  f                flag',
    '  r                restart',
    '  q  esc  ctrl-c   back to the prompt',
    '',
    'chord',
    '  A revealed number with exactly that many flags around it',
    '  opens every other neighbour at once. If the flags are in',
    '  the wrong places, that is how you lose.',
    '',
    'notes',
    '  The first click is never a mine: the field is laid out',
    '  around it, so the opening move always clears a region.',
    '  Best times are per level, kept in this browser, and',
    '  survive closing it. Custom boards are not recorded.',
    '  Closing the shell pauses the game and its clock; reloading',
    '  the page starts over.'
  ]).join('\n');
}

/* =============================================================
 * Small helpers
 * ========================================================== */

function fmtTime(sec) {
  const s = Math.max(0, Math.min(99 * 60 + 59, Math.floor(sec)));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

/** Column ruler: a…z, then A…N. Hard mode is 30 wide. */
function colLabel(i) {
  return i < 26 ? String.fromCharCode(97 + i) : String.fromCharCode(65 + i - 26);
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

/* =============================================================
 * The game
 * ========================================================== */

export function createMine(options) {
  const o = options || {};
  const w = o.w;
  const h = o.h;
  const n = o.n;
  const level = o.level || null;   // named level, or null for a custom board
  const size = w * h;

  /* ---- DOM ------------------------------------------------- */
  const node = el('div', 'mine');

  const status = el('div', 'mine-status');
  const elFlags = el('span', 'mine-stat');
  const elTime = el('span', 'mine-stat');
  const elBest = el('span', 'mine-stat is-best');
  status.append(elFlags, elTime, elBest);

  const msg = el('div', 'mine-msg');

  const scroll = el('div', 'mine-scroll');
  const board = el('div', 'mine-board');
  board.style.setProperty('--cols', String(w));
  board.setAttribute('aria-label', 'minesweeper board, ' + w + ' by ' + h + ', ' + n + ' mines');
  scroll.appendChild(board);

  const legend = el('div', 'mine-legend');
  legend.textContent =
    'click reveal · right-click / f flag · double-click a number chords\n' +
    'hjkl or arrows move · space reveal · r restart · q quit';

  node.append(status, msg, scroll, legend);

  // Ruler row, then one ruler cell + w cells per row. One grid holds the
  // whole thing so the labels cannot drift out of register with the board.
  const cells = new Array(size);
  board.appendChild(el('span', 'mine-rule', ''));
  for (let x = 0; x < w; x++) board.appendChild(el('span', 'mine-rule', colLabel(x)));
  for (let y = 0; y < h; y++) {
    board.appendChild(el('span', 'mine-rule', String(y + 1)));
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const cell = el('span', 'mine-cell');
      cell.dataset.i = String(i);
      cells[i] = cell;
      board.appendChild(cell);
    }
  }

  /* ---- state ----------------------------------------------- */
  let mines = new Uint8Array(size);
  let counts = new Uint8Array(size);
  let cellState = new Uint8Array(size);
  let cursor = 0;
  let started = false;   // first reveal happened, so the mines exist
  let over = false;
  let won = false;
  let boom = -1;
  let revealed = 0;
  let flags = 0;
  // Read once and after a win, not on every clock tick: localStorage is
  // synchronous, and the status line repaints every second.
  let best = level ? readBest()[level] : undefined;

  /* ---- clock ------------------------------------------------
   * An accumulator, not `now - startedAt`: closing the shell mid-game
   * pauses the app, and a paused clock that keeps counting is a lie. */
  let elapsed = 0;
  let since = null;
  let timer = null;

  function elapsedSec() {
    return Math.floor((elapsed + (since === null ? 0 : Date.now() - since)) / 1000);
  }

  function clockStart() {
    if (!started || over) return;
    if (since === null) since = Date.now();
    if (timer) return;
    // One tick a second. createLoop is rAF machinery for frame animation;
    // a wall clock is neither. Self-cancelling on a detached node, the way
    // the boot cat's timer does.
    timer = setInterval(() => {
      if (!node.isConnected) return clockStop();
      paintStatus();
    }, 1000);
  }

  function clockStop() {
    if (since !== null) {
      elapsed += Date.now() - since;
      since = null;
    }
    if (timer) clearInterval(timer);
    timer = null;
  }

  /* ---- board ------------------------------------------------ */
  function forEachNeighbour(i, fn) {
    const x = i % w;
    const y = (i - x) / w;
    for (let dy = -1; dy <= 1; dy++) {
      const ny = y + dy;
      if (ny < 0 || ny >= h) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        if ((dx === 0 && dy === 0) || nx < 0 || nx >= w) continue;
        fn(ny * w + nx);
      }
    }
  }

  /**
   * Mines are laid *after* the first reveal, around it: the opening click
   * can never be a mine, and never a bare number either, so every game
   * starts by opening a region. The nine-cell exclusion is dropped only if
   * the board is too crowded to honour it — the command guarantees
   * n < size, so excluding the clicked cell alone always leaves room.
   */
  function placeMines(safe) {
    const forbidden = new Set([safe]);
    forEachNeighbour(safe, j => forbidden.add(j));

    let pool = [];
    for (let i = 0; i < size; i++) if (!forbidden.has(i)) pool.push(i);
    if (pool.length < n) {
      pool = [];
      for (let i = 0; i < size; i++) if (i !== safe) pool.push(i);
    }

    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    for (let k = 0; k < n; k++) mines[pool[k]] = 1;

    for (let i = 0; i < size; i++) {
      if (mines[i]) continue;
      let c = 0;
      forEachNeighbour(i, j => { if (mines[j]) c++; });
      counts[i] = c;
    }
  }

  function reveal(i) {
    if (over || cellState[i] !== HIDDEN) return;

    if (!started) {
      started = true;
      placeMines(i);
      clockStart();
    }

    if (mines[i]) { boom = i; finish(false); return; }

    // Explicit stack: a 30×16 flood is shallow, but recursion here buys
    // nothing and a stack is the same number of lines.
    const stack = [i];
    while (stack.length) {
      const j = stack.pop();
      if (cellState[j] !== HIDDEN) continue;
      cellState[j] = REVEALED;
      revealed++;
      if (counts[j] === 0) {
        forEachNeighbour(j, k => { if (cellState[k] === HIDDEN) stack.push(k); });
      }
    }

    if (revealed === size - n) finish(true);
  }

  function toggleFlag(i) {
    if (over) return;
    if (cellState[i] === HIDDEN) { cellState[i] = FLAGGED; flags++; }
    else if (cellState[i] === FLAGGED) { cellState[i] = HIDDEN; flags--; }
  }

  /**
   * Chord: a revealed number with exactly that many flags around it opens
   * the rest. Standard rules — if the flags are in the wrong places, this
   * is how you lose.
   */
  function chord(i) {
    if (over || cellState[i] !== REVEALED || counts[i] === 0) return;
    let f = 0;
    forEachNeighbour(i, j => { if (cellState[j] === FLAGGED) f++; });
    if (f !== counts[i]) return;
    const targets = [];
    forEachNeighbour(i, j => { if (cellState[j] === HIDDEN) targets.push(j); });
    for (const j of targets) {
      reveal(j);
      if (over) return;
    }
  }

  function finish(victory) {
    over = true;
    won = victory;
    clockStop();
    if (!victory) return;

    // Winning flags the last mines for you — there is nothing left to decide.
    for (let i = 0; i < size; i++) {
      if (mines[i] && cellState[i] !== FLAGGED) { cellState[i] = FLAGGED; flags++; }
    }
    if (!level) return;   // custom boards are not comparable, so not recorded
    const table = readBest();
    const t = elapsedSec();
    if (typeof table[level] !== 'number' || t < table[level]) {
      table[level] = t;
      writeBest(table);
    }
    best = table[level];
  }

  function reset() {
    clockStop();
    mines = new Uint8Array(size);
    counts = new Uint8Array(size);
    cellState = new Uint8Array(size);
    started = false;
    over = false;
    won = false;
    boom = -1;
    revealed = 0;
    flags = 0;
    elapsed = 0;
    since = null;
    cursor = Math.floor(h / 2) * w + Math.floor(w / 2);
    paint();
  }

  /* ---- painting -------------------------------------------- */
  function faceOf(i) {
    const st = cellState[i];

    if (over && !won) {
      if (st === FLAGGED) {
        return mines[i]
          ? { text: GLYPH_FLAG, cls: ' is-flag' }
          : { text: GLYPH_WRONG, cls: ' is-wrong' };
      }
      if (mines[i]) {
        return { text: GLYPH_MINE, cls: i === boom ? ' is-mine is-boom' : ' is-mine' };
      }
    } else if (st === FLAGGED) {
      return { text: GLYPH_FLAG, cls: ' is-flag' };
    }

    if (st === REVEALED) {
      return counts[i]
        ? { text: String(counts[i]), cls: ' is-clear n-' + counts[i] }
        : { text: GLYPH_EMPTY, cls: ' is-clear' };
    }
    return { text: GLYPH_HIDDEN, cls: '' };
  }

  function paintStatus() {
    elFlags.textContent = GLYPH_FLAG + ' ' + String(Math.max(0, n - flags)).padStart(2, '0');
    elTime.textContent = fmtTime(elapsedSec());
    elBest.textContent = typeof best === 'number' ? 'best ' + fmtTime(best) : '';

    msg.textContent = over
      ? (won ? 'cleared in ' + fmtTime(elapsedSec()) + ' — r to play again'
             : 'boom — r to play again')
      : '';
    msg.classList.toggle('is-lost', over && !won);
    msg.classList.toggle('is-won', over && won);
  }

  function paint() {
    for (let i = 0; i < size; i++) {
      const face = faceOf(i);
      const cls = 'mine-cell' + face.cls + (i === cursor ? ' is-cursor' : '');
      const cell = cells[i];
      if (cell.textContent !== face.text) cell.textContent = face.text;
      if (cell.className !== cls) cell.className = cls;
    }
    // Tiles stop being buttons the moment the game is decided; the CSS
    // hangs its hover rule off this.
    board.classList.toggle('is-over', over);
    paintStatus();
  }

  /* ---- pointer ---------------------------------------------- */
  function indexOf(target) {
    const cell = target && target.closest ? target.closest('.mine-cell') : null;
    if (!cell || !board.contains(cell)) return -1;
    const i = Number(cell.dataset.i);
    return Number.isInteger(i) ? i : -1;
  }

  let pressTimer = null;
  let suppressClick = false;

  function cancelPress() {
    if (pressTimer) clearTimeout(pressTimer);
    pressTimer = null;
  }

  board.addEventListener('click', e => {
    const i = indexOf(e.target);
    if (i < 0) return;
    // A long press already flagged this cell; the click it also produces
    // must not then reveal it.
    if (suppressClick) { suppressClick = false; return; }
    cursor = i;
    reveal(i);
    paint();
  });

  board.addEventListener('dblclick', e => {
    const i = indexOf(e.target);
    if (i < 0) return;
    cursor = i;
    chord(i);
    paint();
  });

  // Right-click flags, and only inside the board — the rest of the panel
  // keeps its normal context menu.
  board.addEventListener('contextmenu', e => {
    const i = indexOf(e.target);
    if (i < 0) return;
    e.preventDefault();
    cursor = i;
    toggleFlag(i);
    paint();
  });

  board.addEventListener('auxclick', e => {
    if (e.button !== 1) return;
    const i = indexOf(e.target);
    if (i < 0) return;
    e.preventDefault();
    cursor = i;
    chord(i);
    paint();
  });

  // Touch has no second button: hold to flag.
  board.addEventListener('touchstart', e => {
    const i = indexOf(e.target);
    if (i < 0) return;
    suppressClick = false;
    cancelPress();
    pressTimer = setTimeout(() => {
      pressTimer = null;
      suppressClick = true;
      cursor = i;
      toggleFlag(i);
      paint();
    }, LONG_PRESS_MS);
  }, { passive: true });

  board.addEventListener('touchend', cancelPress);
  board.addEventListener('touchmove', cancelPress, { passive: true });
  board.addEventListener('touchcancel', cancelPress);

  /* ---- keyboard --------------------------------------------- */
  function move(dx, dy) {
    const x = cursor % w;
    const y = (cursor - x) / w;
    const nx = Math.max(0, Math.min(w - 1, x + dx));
    const ny = Math.max(0, Math.min(h - 1, y + dy));
    cursor = ny * w + nx;
  }

  const api = {
    node,
    title: 'mine',
    exit: null,   // the shell fills this in

    start() { clockStart(); },
    stop() { clockStop(); cancelPress(); },

    key(e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return false;
      switch (e.key) {
        case 'q': case 'Q':
          if (api.exit) api.exit();
          return true;
        case 'r': case 'R':
          reset();
          return true;
        case 'f': case 'F':
          toggleFlag(cursor); paint();
          return true;
        case ' ': case 'Enter':
          // Space is reveal on a covered cell and chord on a number, so one
          // key does what a click and a double-click do.
          if (cellState[cursor] === REVEALED) chord(cursor);
          else reveal(cursor);
          paint();
          return true;
        case 'h': case 'ArrowLeft': move(-1, 0); paint(); return true;
        case 'l': case 'ArrowRight': move(1, 0); paint(); return true;
        case 'k': case 'ArrowUp': move(0, -1); paint(); return true;
        case 'j': case 'ArrowDown': move(0, 1); paint(); return true;
        default:
          return false;
      }
    }
  };

  reset();
  return api;
}
