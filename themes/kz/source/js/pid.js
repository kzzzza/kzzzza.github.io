/**
 * A closed loop, running.
 *
 * The reference is a square wave, so every half period is a step response
 * and the panel is never waiting for something to happen. Three controllers
 * take turns on the same plant with the same Kp, so what changes on screen
 * is only the term that was added:
 *
 *   P    the output settles below the reference and stays there
 *   PI   the integrator removes the offset and pays for it in overshoot
 *   PID  the derivative term damps that out
 *
 * The numbers in the caption are measured from the simulated response, not
 * quoted from a textbook — change a gain and they change with it.
 */

import {
  createRaster, drawBand, toRow, columnsFor, createStack, createLoop, onViewportChange
} from './raster.js';

/* =============================================================
 * Plant and controllers
 * ========================================================== */

// x'' + 2ζω x' + ω² x = ω² u — a damped second-order plant with unity DC
// gain. The unity gain is what makes the story legible: the offset P leaves
// behind is entirely the controller's, not the plant's.
const W = 4;      // natural frequency, rad/s
const Z = 0.5;    // damping ratio
const STEP = 0.001;   // integration step, seconds
const PERIOD = 6;     // square wave period, seconds
const WARM = 14;      // periods to run before keeping one

const KP = 3;

const LOOPS = {
  p: { title: 'P · proportional', gains: { kp: KP, ki: 0, kd: 0 },
       law: 'u = Kp·e' },
  pi: { title: 'PI · proportional-integral', gains: { kp: KP, ki: 6, kd: 0 },
        law: 'u = Kp·e + Ki·∫e dt' },
  pid: { title: 'PID · proportional-integral-derivative',
         gains: { kp: KP, ki: 6, kd: 0.6 },
         law: 'u = Kp·e + Ki·∫e dt − Kd·ẏ' }
};

export const LOOP_NAMES = Object.keys(LOOPS);

const reference = t => (t % PERIOD < PERIOD / 2 ? 1 : 0);

/**
 * Integrate until the loop is in its periodic steady state, then keep one
 * period. Keeping a period rather than a transient is what lets the display
 * scroll for ever without drifting or repeating a seam: sampling modulo the
 * period is exact.
 *
 * The derivative acts on the measurement, not the error. On a square
 * reference the two differ enormously — differentiating a step gives an
 * impulse, and the "derivative kick" would be the tallest thing on screen
 * and none of it real.
 */
function simulate(g) {
  const n = Math.round(PERIOD / STEP);
  const total = Math.round(WARM * PERIOD / STEP);
  const r = new Float32Array(n);
  const y = new Float32Array(n);
  const u = new Float32Array(n);

  let x = 0;
  let v = 0;
  let integral = 0;

  for (let i = 0; i < total; i++) {
    const t = i * STEP;
    const ref = reference(t);
    const e = ref - x;
    integral += e * STEP;
    const drive = g.kp * e + g.ki * integral - g.kd * v;

    v += (W * W * (drive - x) - 2 * Z * W * v) * STEP;
    x += v * STEP;

    const k = i - (total - n);
    if (k >= 0) { r[k] = ref; y[k] = x; u[k] = drive; }
  }

  return { r, y, u };
}

/**
 * The three figures anyone reads off a step response. Settling is measured
 * against the reference rather than against wherever the output happened to
 * end up, so a controller with a standing offset never settles — which is
 * the correct answer for P, and the reason it prints as `—`.
 */
function measure(sig) {
  const half = sig.y.length / 2;
  let peak = -Infinity;
  let settle = -1;
  for (let i = 0; i < half; i++) {
    if (sig.y[i] > peak) peak = sig.y[i];
    if (Math.abs(sig.y[i] - 1) > 0.02) settle = i;
  }
  const final = sig.y[half - 1];
  return {
    overshoot: Math.max(0, (peak - 1) * 100),
    settle: settle >= half - 1 ? null : (settle + 1) * STEP,
    error: (1 - final) * 100,
    effort: Math.max(...sig.u.map(Math.abs))
  };
}

// A controller costs a few hundred thousand integration steps to simulate,
// and all three together are ~7ms. On first use, not at import: this module
// is reachable from the shell's own chunk, so at import time it would be
// 7ms of blocking work on every summon for a visitor who never runs it.
// Nothing is precomputed into the file — this module is maths, not data.
const RUNS = Object.create(null);

function runFor(name) {
  if (!RUNS[name]) {
    const sig = simulate(LOOPS[name].gains);
    RUNS[name] = { sig, stats: measure(sig) };
  }
  return RUNS[name];
}

// Sample the stored period. Modulo, so the scroll never reaches an end.
function sampler(buf) {
  const n = buf.length;
  return t => {
    const i = Math.round(t / STEP) % n;
    return buf[i < 0 ? i + n : i];
  };
}

/* =============================================================
 * Frame
 * ========================================================== */

const GUTTER = 6;
const CHANNELS = 3;
const MIN_COLS = 40;
const MAX_COLS = 480;

const SEC_PER_COL = 0.09;   // fixed timebase: a wider panel shows more time
const MIN_WIN = PERIOD + 1; // ...but never less than one full period
const windowFor = cols => Math.max(MIN_WIN, cols * SEC_PER_COL);

// The tracking lane is not symmetric about zero — the interesting range is
// roughly −0.4…1.5 — so it is drawn about the half-way point of the step and
// the axis label says so.
const MID = 0.5;
// The response lives in roughly -0.4…1.4, so the window is drawn about the
// half-way point of the step with just enough headroom for PI's overshoot.
const TRACK_RANGE = 0.95;
const EFFORT_RANGE = 3.4;

// Resolution chosen for the one thing that is hardest to see: P's standing
// offset is a quarter of the step, and at 12 rows it collapsed into the
// character row directly under the reference with no room for the error
// band between them.
const TRACK_ROWS = 14;
const EFFORT_ROWS = 6;

const PLANES = ['ref', 'out', 'err', 'rule'];
const TARGETS = ['axis', 'ch1', 'ch2', 'ch3'];

// Precedence: the two curves are drawn over the error band they bound, and
// all three over the setpoint rules, so nothing an annotation draws can be
// mistaken for signal.
const TRACK_LAYERS = [
  { plane: 'out', target: 'ch2' },
  { plane: 'ref', target: 'ch1' },
  { plane: 'err', target: 'ch3', glyph: '·' },
  { plane: 'rule', target: 'axis', glyph: ':' }
];

const EFFORT_LAYERS = [
  { plane: 'out', target: 'ch3' },
  { plane: 'rule', target: 'axis', glyph: ':' }
];

function gutterFor(label, rows) {
  const g = [];
  const mid = Math.floor((rows - 1) / 2);
  for (let r = 0; r < rows; r++) {
    g[r] = (r === mid ? ' ' + label : '').padEnd(GUTTER - 1) + '│';
  }
  return g;
}

/**
 * Columns where the reference steps. The same rule the scope draws for a
 * symbol boundary, and for the same reason: the response has to be readable
 * against the instant that caused it.
 */
function stepEdges(t0, dt, cols) {
  const edges = [];
  for (let x = 0; x < cols; x++) {
    if (reference(t0 + (x + 1) * dt) !== reference(t0 + x * dt)) edges.push(x);
  }
  return edges;
}

function fmt(stats) {
  const os = 'OS ' + stats.overshoot.toFixed(0) + '%';
  const ts = 'ts(2%) ' + (stats.settle === null ? '—' : stats.settle.toFixed(2) + 's');
  // Rounding a residual of -4e-15 gives "-0.0%", which reads as a defect
  // rather than as zero.
  const err = Math.abs(stats.error) < 0.05 ? 0 : stats.error;
  // Named for when it is measured, not `e(∞)`: PI has not finished settling
  // by the end of the step, and calling that a steady state would be a lie
  // told by the caption about the curve directly under it.
  const ss = 'e(' + (PERIOD / 2) + 's) ' + err.toFixed(1) + '%';
  return os + '   ' + ts + '   ' + ss;
}

function caption(name, width) {
  const loop = LOOPS[name];
  const g = loop.gains;
  const gains = 'Kp=' + g.kp + (g.ki ? '  Ki=' + g.ki : '') + (g.kd ? '  Kd=' + g.kd : '');
  const lines = [' ' + loop.title, ' ' + loop.law + '   ' + gains, ' ' + fmt(runFor(name).stats)];
  return lines.map(l => (l.length > width ? l.slice(0, width - 1) + '…' : l));
}

export function captionHeight(names, width) {
  return Math.max(...names.map(n => caption(n, width).length));
}

export function renderFrame(name, t0, cols, capRows) {
  const run = runFor(name);
  const dt = windowFor(cols) / cols;
  const edges = stepEdges(t0, dt, cols);

  const axis = [];
  const channels = [[], [], []];

  function emit(painted, rows) {
    for (let r = 0; r < rows; r++) {
      axis.push(painted.axis[r]);
      channels[0].push(painted.ch1 ? painted.ch1[r] : '');
      channels[1].push(painted.ch2 ? painted.ch2[r] : '');
      channels[2].push(painted.ch3 ? painted.ch3[r] : '');
    }
  }

  function blank(line) {
    axis.push(line);
    channels.forEach(c => c.push(''));
  }

  /* --- tracking: reference, output, and the error between them --- */
  const ref = sampler(run.sig.r);
  const out = sampler(run.sig.y);
  const track = createRaster(cols, TRACK_ROWS, PLANES);
  for (const x of edges) track.span('rule', x, 0, TRACK_ROWS * 2 - 1);

  // The error is not a fourth curve, it is the area between the two — so it
  // is drawn as the span from one to the other and reads as what it is.
  // A band drawn from one function cannot straddle two, so the error is
  // spanned from reference to output column by column.
  for (let x = 0; x < cols; x++) {
    const t = t0 + x * dt;
    track.span('err', x,
      toRow(ref(t) - MID, TRACK_RANGE, track.sub),
      toRow(out(t) - MID, TRACK_RANGE, track.sub));
  }
  drawBand(track, 'out', t => out(t) - MID, { t0, dt, cols, range: TRACK_RANGE });
  drawBand(track, 'ref', t => ref(t) - MID, { t0, dt, cols, range: TRACK_RANGE });

  emit(track.compose(TRACK_LAYERS, TARGETS, { target: 'axis', lines: gutterFor('r,y', TRACK_ROWS) }), TRACK_ROWS);
  blank(' '.repeat(GUTTER - 1) + '└' + '─'.repeat(cols));

  /* --- what the controller had to do to get it --- */
  const drive = sampler(run.sig.u);
  const effort = createRaster(cols, EFFORT_ROWS, PLANES);
  for (const x of edges) effort.span('rule', x, 0, EFFORT_ROWS * 2 - 1);
  drawBand(effort, 'out', drive, { t0, dt, cols, range: EFFORT_RANGE });

  emit(effort.compose(EFFORT_LAYERS, TARGETS, { target: 'axis', lines: gutterFor('u', EFFORT_ROWS) }), EFFORT_ROWS);
  blank(' '.repeat(GUTTER - 1) + '└' + '─'.repeat(cols));

  const cap = caption(name, GUTTER + cols);
  while (cap.length < (capRows || 0)) cap.push('');

  return { caption: cap, axis, channels };
}

function overlay(base, over) {
  if (!over) return base;
  let s = '';
  for (let i = 0; i < Math.max(base.length, over.length); i++) {
    const c = over[i];
    s += c && c !== ' ' ? c : base[i] || ' ';
  }
  return s.replace(/ +$/, '');
}

export const frameText = f => f.caption
  .concat(f.axis.map((a, i) => f.channels.reduce((acc, c) => overlay(acc, c[i]), a)))
  .join('\n');

/* =============================================================
 * The animated instance
 * ========================================================== */

const FPS = 30;
const SPEED = 1;       // seconds of simulation per second of wall clock
const CYCLE_MS = 8000; // a little longer than one period of the reference

export function createPid(options) {
  const opts = options || {};
  const sequence = opts.loops && opts.loops.length ? opts.loops : LOOP_NAMES.slice();

  const still = opts.still || (typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const view = createStack({
    channels: CHANNELS,
    label: 'control loop animation: ' + sequence.join(', ')
  });
  const { node, cap, axis: axisEl, layers: chEls, set } = view;

  let cols = 0;
  let capRows = 0;
  let lastFrame = null;
  let index = 0;
  let t = 0;
  let started = 0;

  function remeasure() {
    cols = columnsFor(axisEl, { gutter: GUTTER, min: MIN_COLS, max: MAX_COLS }) || cols || 84;
    capRows = captionHeight(sequence, GUTTER + cols);
  }

  function paint() {
    if (!cols) remeasure();
    const frame = renderFrame(sequence[index], t, cols, capRows);
    set(cap, frame.caption.join('\n'));
    set(axisEl, frame.axis.join('\n'));
    chEls.forEach((el, i) => set(el, frame.channels[i] ? frame.channels[i].join('\n') : ''));
    lastFrame = frame;
  }

  const loop = createLoop({
    node,
    fps: FPS,
    still,
    onStart: () => { started = performance.now(); },
    onFrame: (dt, now) => {
      t = (t + SPEED * dt) % PERIOD;
      if (sequence.length > 1 && now - started >= CYCLE_MS) {
        started = now;
        index = (index + 1) % sequence.length;
        t = 0;
      }
      paint();
    }
  });

  paint();
  requestAnimationFrame(() => { remeasure(); paint(); });
  onViewportChange(node, () => { remeasure(); paint(); });

  return {
    node,
    start: loop.start,
    stop: loop.stop,
    still,
    text: () => (lastFrame ? frameText(lastFrame) : cap.textContent)
  };
}
