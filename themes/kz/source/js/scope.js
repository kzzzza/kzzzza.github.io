/**
 * scope.js — an ASCII oscilloscope for the shell.
 *
 * Six modulation schemes drawn as live traces in a <pre>. Everything is
 * plain text: a half-block raster (▀ ▄ █) doubles the vertical resolution
 * of the character grid, so a 5-row lane is really 10 samples tall.
 *
 * Half blocks rather than braille on purpose. The mono stack is entirely
 * system fonts (SF Mono, Menlo, …) with no webfont, and braille patterns
 * are missing from several of them — a fallback glyph would be a different
 * width and shear the whole grid. U+2580/2584/2588 are everywhere.
 *
 * The animation follows the same contract as the terminal's ASCII cat:
 * `{ node, start, stop }`, self-cancelling once the node leaves the DOM.
 */

const TAU = Math.PI * 2;

/* =============================================================
 * Signal model
 *
 * One "time unit" is one bit period. Every frequency below is an
 * integer number of cycles per bit, which buys two things: bit
 * transitions land on a carrier zero-crossing, and the whole trace
 * is exactly periodic, so scrolling can wrap without a seam.
 * ========================================================== */

const BITS = [1, 0, 1, 1, 0, 0, 1, 0, 1, 1, 1, 0, 0, 1, 0, 0];
const FC = 2;      // carrier, cycles per bit period
const FM = 0.25;   // analog message, cycles per bit period (one per screen)
const COLS_PER_BIT = 32;  // horizontal resolution, held constant
const MIN_WIN = 4;        // ...but never show less than one message cycle
const H = 0.8;     // AM modulation index
const BETA = 4;    // FM/PM peak phase deviation, radians
const MSG_PERIOD = 1 / FM;  // bit periods per message cycle
const F0 = 1;      // FSK space tone
const F1 = 3;      // FSK mark tone

/**
 * How much time the screen shows.
 *
 * A scope has a timebase, not a fixed number of divisions: widening the
 * window shows more signal at the same density, it does not stretch what
 * was already there. So the window grows with the panel, and the trace
 * keeps COLS_PER_BIT columns per symbol at every width. The floor keeps a
 * narrow phone from showing less than one full message cycle, which is the
 * least that makes AM or FM readable at all.
 */
const windowFor = cols => Math.max(MIN_WIN, cols / COLS_PER_BIT);

const message = t => Math.cos(TAU * FM * t);
const carrier = t => Math.cos(TAU * FC * t);

function bitAt(t) {
  const n = BITS.length;
  return BITS[((Math.floor(t) % n) + n) % n];
}

/**
 * Cycles completed by the FSK tone at the start of each bit. Both tones
 * fit a whole number of cycles into a bit, so accumulating them keeps the
 * phase continuous (this is CPFSK — switching `cos(2πft)` directly would
 * put a step at every bit edge, which no real modulator produces).
 */
const FSK_TURNS = BITS.reduce((acc, b) => {
  acc.push(acc[acc.length - 1] + (b ? F1 : F0));
  return acc;
}, [0]);

function fsk(t) {
  const n = BITS.length;
  const tt = ((t % n) + n) % n;
  const k = Math.floor(tt);
  return Math.cos(TAU * (FSK_TURNS[k] + (BITS[k] ? F1 : F0) * (tt - k)));
}

const square = t => (bitAt(t) ? 1 : -1);

/* =============================================================
 * Modes
 *
 * `lanes` is what the scope stacks vertically. `range` is the lane's
 * full-scale value — AM needs headroom past 1, everything else is
 * unit amplitude. `dots` draws a second, lighter trace (the AM
 * envelope) in whatever cells the main trace left empty.
 * ========================================================== */

const MODES = {
  am: {
    title: 'AM · amplitude modulation',
    formula: 's(t) = [1 + h·m(t)] · cos(2π·fc·t)',
    params: 'fc=2  fm=0.25  h=0.8',
    period: MSG_PERIOD,
    lanes: [
      { label: 'msg', fn: message, range: 1, rows: 6 },
      { label: 'car', fn: carrier, range: 1, rows: 5 },
      {
        label: 'out',
        rows: 10,
        fn: t => (1 + H * message(t)) * carrier(t),
        range: 1 + H,
        dots: t => 1 + H * message(t),
        mirror: true
      }
    ]
  },

  fm: {
    title: 'FM · frequency modulation',
    formula: 's(t) = cos(2π·fc·t + β·∫m)',
    params: 'fc=2  fm=0.25  β=4',
    period: MSG_PERIOD,
    lanes: [
      { label: 'msg', fn: message, range: 1, rows: 6 },
      { label: 'car', fn: carrier, range: 1, rows: 5 },
      {
        label: 'out',
        rows: 10,
        // ∫cos = sin: the deviation tracks the message itself, so the
        // trace is tightest where m(t) peaks.
        fn: t => Math.cos(TAU * FC * t + BETA * Math.sin(TAU * FM * t)),
        range: 1
      }
    ]
  },

  pm: {
    title: 'PM · phase modulation',
    formula: 's(t) = cos(2π·fc·t + β·m(t))',
    params: 'fc=2  fm=0.25  β=4',
    period: MSG_PERIOD,
    lanes: [
      { label: 'msg', fn: message, range: 1, rows: 6 },
      { label: 'car', fn: carrier, range: 1, rows: 5 },
      {
        label: 'out',
        rows: 10,
        // Same message as FM, phase applied directly. Frequency is the
        // derivative of phase, so the squeeze lands on m(t)'s steepest
        // slope instead of its peak — that offset is the whole difference.
        fn: t => Math.cos(TAU * FC * t + BETA * Math.cos(TAU * FM * t)),
        range: 1
      }
    ]
  },

  ask: {
    title: 'ASK · amplitude-shift keying (OOK)',
    formula: 's(t) = b(t) · cos(2π·fc·t)',
    params: 'fc=2  2 cycles/bit',
    period: BITS.length,
    bits: true,
    lanes: [
      { label: 'bit', fn: square, range: 1, rows: 5 },
      { label: 'car', fn: carrier, range: 1, rows: 5 },
      { label: 'out', fn: t => bitAt(t) * carrier(t), range: 1, rows: 10 }
    ]
  },

  fsk: {
    title: 'FSK · frequency-shift keying',
    formula: 's(t) = cos(2π∫f(b)dt)   continuous phase',
    params: 'f0=1  f1=3 cycles/bit',
    period: BITS.length,
    bits: true,
    lanes: [
      { label: 'bit', fn: square, range: 1, rows: 5 },
      { label: 'car', fn: carrier, range: 1, rows: 5 },
      { label: 'out', fn: fsk, range: 1, rows: 10 }
    ]
  },

  psk: {
    title: 'PSK · phase-shift keying (BPSK)',
    formula: 's(t) = cos(2π·fc·t + π·b(t))',
    params: 'fc=2  180° per symbol',
    period: BITS.length,
    bits: true,
    lanes: [
      { label: 'bit', fn: square, range: 1, rows: 5 },
      { label: 'car', fn: carrier, range: 1, rows: 5 },
      { label: 'out', fn: t => square(t) * carrier(t), range: 1, rows: 10 }
    ]
  }
};

export const MODE_NAMES = Object.keys(MODES);

/* =============================================================
 * Raster
 * ========================================================== */

const HALF = [' ', '▀', '▄', '█'];

function makeRaster(cols, rows) {
  const sub = rows * 2;
  const ink = new Uint8Array(cols * sub);   // the trace
  const env = new Uint8Array(cols * sub);   // AM envelope
  const gui = new Uint8Array(cols * sub);   // symbol boundaries

  return {
    sub,
    span(buf, x, a, b) {
      const target = buf === 'env' ? env : buf === 'gui' ? gui : ink;
      let lo = Math.max(0, Math.min(a, b));
      const hi = Math.min(sub - 1, Math.max(a, b));
      for (; lo <= hi; lo++) target[lo * cols + x] = 1;
    },
    /**
     * Two strings per row, not one: the axis furniture (gutter, labels,
     * symbol rules) and the signal itself. They are drawn as separate
     * stacked layers so each can carry its own colour, which a single
     * <pre> could not do without a span per run of characters.
     */
    rows(gutter) {
      const axis = [];
      const signal = [];
      for (let r = 0; r < rows; r++) {
        let a = gutter[r];
        let g = ' '.repeat(gutter[r].length);
        for (let x = 0; x < cols; x++) {
          const top = ink[(2 * r) * cols + x];
          const bot = ink[(2 * r + 1) * cols + x];
          const idx = top + bot * 2;
          if (idx) {
            a += ' ';
            g += HALF[idx];
          } else if (env[(2 * r) * cols + x] || env[(2 * r + 1) * cols + x]) {
            // The envelope is part of the waveform, not an annotation.
            a += ' ';
            g += '·';
          } else if (gui[(2 * r) * cols + x]) {
            a += ':';
            g += ' ';
          } else {
            a += ' ';
            g += ' ';
          }
        }
        axis.push(trimEnd(a));
        signal.push(trimEnd(g));
      }
      return { axis, signal };
    }
  };
}

// Layers are independent elements, so a row that ends in blanks can simply
// end. Dropping the tail keeps the DOM text roughly a quarter of the size.
const trimEnd = s => s.replace(/ +$/, '');

/**
 * Value to sub-row. Screen y grows downward, so +1 is the top row.
 */
function toRow(y, range, sub) {
  const v = (1 - y / range) * (sub - 1) / 2;
  return Math.max(0, Math.min(sub - 1, Math.round(v)));
}

const SUPERSAMPLE = 6;

/**
 * Draw one lane. Each column takes the min and max of the signal over the
 * slice of time it covers and fills between them, which is what an analogue
 * scope does: past a few columns per cycle the trace stops being a curve
 * and becomes a filled band whose thickness *is* the waveform. Sampling
 * the shared boundary between neighbouring columns keeps the trace joined.
 */
function drawLane(raster, lane, t0, dt, cols) {
  const { sub } = raster;

  for (let x = 0; x < cols; x++) {
    let lo = Infinity;
    let hi = -Infinity;
    let dlo = Infinity;
    let dhi = -Infinity;

    for (let s = 0; s <= SUPERSAMPLE; s++) {
      const t = t0 + (x + s / SUPERSAMPLE) * dt;
      const y = lane.fn(t);
      if (y < lo) lo = y;
      if (y > hi) hi = y;

      if (lane.dots) {
        const e = lane.dots(t);
        if (e < dlo) dlo = e;
        if (e > dhi) dhi = e;
      }
    }

    if (lane.dots) {
      raster.span('env', x, toRow(dlo, lane.range, sub), toRow(dhi, lane.range, sub));
      if (lane.mirror) {
        raster.span('env', x, toRow(-dhi, lane.range, sub), toRow(-dlo, lane.range, sub));
      }
    }

    raster.span('ink', x, toRow(lo, lane.range, sub), toRow(hi, lane.range, sub));
  }
}

/* =============================================================
 * Frame
 * ========================================================== */

const GUTTER = 6;
// Every mode draws three lanes, so the stack is built to three.
const CHANNELS = 3;
const MIN_COLS = 40;
const MAX_COLS = 480;

function gutterFor(label, rows) {
  const g = [];
  // Label on the lane's middle row, so it reads as an axis annotation
  // rather than a heading.
  const mid = Math.floor((rows - 1) / 2);
  for (let r = 0; r < rows; r++) {
    g[r] = (r === mid ? ' ' + label : '').padEnd(GUTTER - 1) + '│';
  }
  return g;
}

/**
 * Columns where a new symbol begins. Drawn as faint full-height rules so a
 * phase flip or a tone change can be read against the bit that caused it —
 * the point of the digital modes is that the change lands exactly on the
 * boundary, and without the rule you have to take that on trust.
 */
function symbolEdges(t0, dt, cols) {
  const edges = [];
  for (let x = 0; x < cols; x++) {
    if (Math.floor(t0 + (x + 1) * dt) !== Math.floor(t0 + x * dt)) edges.push(x);
  }
  return edges;
}

/**
 * The bit ruler: each symbol's value centred under its own span.
 *
 * `symbolEdges` gives the *last* column of a symbol — that is the column the
 * transition is drawn in — so the symbol being labelled starts one to the
 * right. A symbol whose centre is off the right edge gets no digit rather
 * than one crowded against the border.
 */
function bitRuler(t0, dt, cols) {
  const row = new Array(cols).fill(' ');
  const width = Math.max(1, Math.round(1 / dt));
  for (const edge of symbolEdges(t0, dt, cols)) {
    const at = edge + 1 + Math.floor(width / 2);
    if (at >= cols) continue;
    row[at] = String(bitAt(t0 + at * dt));
  }
  return ' '.repeat(GUTTER) + row.join('');
}

/**
 * The caption is the one part of the frame that is not on the raster grid,
 * so it is the one part that can be wider than it — and a caption overrunning
 * the columns pushes the whole <pre> into a horizontal scroll while every
 * trace under it still fits. Break it, then truncate it, against the same
 * width the raster was laid out to.
 */
function caption(mode, width) {
  const lines = [' ' + mode.title];
  const joined = ' ' + mode.formula + '   ' + mode.params;
  if (joined.length <= width) {
    lines.push(joined);
  } else {
    lines.push(' ' + mode.formula);
    lines.push(' ' + mode.params);
  }
  return lines.map(l => (l.length > width ? l.slice(0, width - 1) + '…' : l));
}

/**
 * How many caption lines the widest of `names` needs. `scope all` pads every
 * mode to this, so cycling does not shift the traces up and down by a line
 * whenever a longer formula wraps.
 */
export function captionHeight(names, width) {
  return Math.max(...names.map(n => caption(MODES[n], width).length));
}

export function renderFrame(modeName, t0, cols, capRows) {
  const mode = MODES[modeName];
  const dt = windowFor(cols) / cols;
  const edges = mode.bits ? symbolEdges(t0, dt, cols) : [];

  const axis = [];
  const channels = mode.lanes.map(() => []);

  // Every layer has to stay the same height, so a row still has to be pushed
  // into the channels it does not belong to — an empty one. That, and nothing
  // else, is what keeps the stack registered.
  function emit(axisLine, channel, signalLine) {
    axis.push(axisLine);
    channels.forEach((c, i) => c.push(i === channel ? signalLine : ''));
  }

  mode.lanes.forEach((lane, i) => {
    const rows = lane.rows || 5;
    const raster = makeRaster(cols, rows);
    for (const x of edges) raster.span('gui', x, 0, rows * 2 - 1);
    drawLane(raster, lane, t0, dt, cols);

    const painted = raster.rows(gutterFor(lane.label, rows));
    for (let r = 0; r < rows; r++) emit(painted.axis[r], i, painted.signal[r]);

    emit(' '.repeat(GUTTER - 1) + '└' + '─'.repeat(cols), -1, '');
    if (mode.bits && i === 0) emit(bitRuler(t0, dt, cols), -1, '');
  });

  const cap = caption(mode, GUTTER + cols);
  while (cap.length < (capRows || 0)) cap.push('');

  return { caption: cap, axis, channels };
}

/**
 * Flatten the layers back into one block of text — what `scope` hands to a
 * pipe, and the only place the separation has to be undone.
 */
function overlay(base, over) {
  if (!over) return base;
  let s = '';
  for (let i = 0; i < Math.max(base.length, over.length); i++) {
    const c = over[i];
    s += c && c !== ' ' ? c : base[i] || ' ';
  }
  return trimEnd(s);
}

export const frameText = f => f.caption
  .concat(f.axis.map((a, i) => f.channels.reduce((acc, c) => overlay(acc, c[i]), a)))
  .join('\n');

/* =============================================================
 * The animated instance
 * ========================================================== */

const FPS = 30;
const SPEED = 0.55;   // bit periods per second of wall clock
const CYCLE_MS = 4200; // how long `all` dwells on each mode

/**
 * Columns that fit.
 *
 * Measured against an inline <span> of known length placed in the <pre>
 * itself. Two cheaper-looking approaches are both wrong here: a canvas
 * resolves the font stack independently of the document, and `scrollWidth`
 * reports max(content, client), so a probe string narrower than the panel
 * silently returns the panel's own width and the cell comes out as
 * clientWidth/100 — a plausible number that fits nothing.
 */
const PROBE = 'M'.repeat(100);

function columnsFor(pre) {
  const width = pre.clientWidth;
  if (!width) return 0;

  const keep = pre.textContent;
  const probe = document.createElement('span');
  probe.textContent = PROBE;
  pre.textContent = '';
  pre.appendChild(probe);
  const cell = probe.getBoundingClientRect().width / PROBE.length;
  pre.textContent = keep;
  if (!cell) return 0;

  return Math.max(MIN_COLS, Math.min(MAX_COLS, Math.floor(width / cell) - GUTTER));
}

export function createScope(options) {
  const opts = options || {};
  const sequence = opts.modes && opts.modes.length ? opts.modes : ['am'];

  // A scrolling waveform is exactly the kind of motion the reduced-motion
  // preference is about, and the still frame loses nothing but the scroll.
  const still = opts.still || (typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // Caption and raster are separate elements so the caption can be dim prose
  // in the page's normal wrapping, and the raster can be an unwrapped
  // fixed-pitch grid. One <pre> could not be both.
  const node = document.createElement('div');
  node.className = 'term-line term-scope';
  node.setAttribute('aria-label', 'oscilloscope animation: ' + sequence.join(', '));

  const cap = document.createElement('div');
  cap.className = 'term-scope-cap';

  // One grid drawn in four passes, stacked. The axis layer is in flow and
  // sets the height; the channels are lifted onto it. They are identical
  // <pre>s in the same font at the same size, so the cells land on each
  // other exactly — the alternative, one <pre> with a span per run of
  // characters, would rebuild several hundred elements every frame.
  const stack = document.createElement('div');
  stack.className = 'term-scope-stack';

  const axisEl = document.createElement('pre');
  axisEl.className = 'term-scope-layer is-axis';

  const chEls = [];
  for (let i = 0; i < CHANNELS; i++) {
    const el = document.createElement('pre');
    el.className = 'term-scope-layer is-ch' + (i + 1);
    el.setAttribute('aria-hidden', 'true');
    chEls.push(el);
  }

  stack.append(axisEl, ...chEls);
  node.append(cap, stack);

  // Measured on first paint — the node has no box until it is in the DOM.
  let cols = 0;
  let capRows = 0;
  let lastFrame = null;
  let index = 0;
  let raf = null;
  let last = 0;
  let t = 0;
  let modeStarted = 0;

  function measure() {
    // 84 is a sane pre-insertion guess; the real count lands one frame later,
    // once the grid has a box to measure.
    cols = columnsFor(axisEl) || cols || 84;
    capRows = captionHeight(sequence, GUTTER + cols);
  }

  function paint() {
    if (!cols) measure();
    const frame = renderFrame(sequence[index], t, cols, capRows);

    // Only the signal layers actually change every frame. The caption changes
    // when the mode does, and for the analog modes the axis layer — gutter and
    // rules, no symbol markers — never changes at all. Comparing first costs
    // two string compares and saves a DOM write 30 times a second.
    set(cap, frame.caption.join('\n'));
    set(axisEl, frame.axis.join('\n'));
    chEls.forEach((el, i) => {
      set(el, frame.channels[i] ? frame.channels[i].join('\n') : '');
    });
    lastFrame = frame;
  }

  function set(el, text) {
    if (el.textContent !== text) el.textContent = text;
  }

  function frame(now) {
    if (!node.isConnected) return stop();

    if (now - last >= 1000 / FPS) {
      const dt = last ? Math.min(0.25, (now - last) / 1000) : 0;
      last = now;

      const period = MODES[sequence[index]].period;
      t = (t + SPEED * dt) % period;

      if (sequence.length > 1 && now - modeStarted >= CYCLE_MS) {
        modeStarted = now;
        index = (index + 1) % sequence.length;
        t = 0;
      }

      paint();
    }

    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (raf || still) return;
    last = 0;
    modeStarted = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = null;
  }

  // A first frame is painted synchronously so the node is never blank,
  // and so `scope -s` and a reduced-motion visitor get a real trace with
  // no animation at all.
  paint();
  requestAnimationFrame(() => { measure(); paint(); });

  // Rotating a phone changes how many columns fit. Re-measuring on resize is
  // the whole fix; the listener retires itself once the trace is gone, since
  // `stop` also fires for a merely-hidden shell that may yet come back.
  function onResize() {
    if (!node.isConnected) return window.removeEventListener('resize', onResize);
    measure();
    paint();
  }
  window.addEventListener('resize', onResize);

  return {
    node, start, stop, still,
    text: () => (lastFrame ? frameText(lastFrame) : cap.textContent)
  };
}
