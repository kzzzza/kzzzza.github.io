/**
 * Shared plumbing for the shell's character-grid animations.
 *
 * Three things every one of them needs and none of them should own: how
 * many columns fit in the panel, how to paint a half-block bitmap, and a
 * frame loop that behaves itself. `scope`, `pid` and `donut` are then only
 * their own maths.
 */

/* =============================================================
 * Raster
 * ========================================================== */

// U+2580/2584/2588. Two sub-rows per character row, so the vertical
// resolution is twice the line count.
export const HALF = [' ', '▀', '▄', '█'];

// Layers are independent elements, so a row that ends in blanks can simply
// end. Dropping the tail keeps the DOM text roughly a quarter of the size.
export const trimEnd = s => s.replace(/ +$/, '');

/**
 * Value to sub-row. Screen y grows downward, so +1 is the top row.
 */
export function toRow(y, range, sub) {
  const v = (1 - y / range) * (sub - 1) / 2;
  return Math.max(0, Math.min(sub - 1, Math.round(v)));
}

/**
 * A stack of one-bit planes over the same grid.
 *
 * Planes rather than one buffer of colour indices because the consumers
 * draw in passes that overlap — a trace crossing an envelope, three curves
 * crossing each other — and `compose` resolves the overlap once, at the
 * end, by a precedence the caller states.
 */
export function createRaster(cols, rows, planeNames) {
  const sub = rows * 2;
  const planes = Object.create(null);
  for (const name of planeNames) planes[name] = new Uint8Array(cols * sub);

  return {
    cols,
    rows,
    sub,

    plot(name, x, y) {
      if (x >= 0 && x < cols && y >= 0 && y < sub) planes[name][y * cols + x] = 1;
    },

    span(name, x, a, b) {
      const buf = planes[name];
      let lo = Math.max(0, Math.min(a, b));
      const hi = Math.min(sub - 1, Math.max(a, b));
      for (; lo <= hi; lo++) buf[lo * cols + x] = 1;
    },

    /**
     * Resolve the planes into one string per row per target.
     *
     * `specs` is a flat precedence list: the first entry whose plane is set
     * at a cell claims it, writes its character into *its* target, and every
     * other target gets a blank there. That single ordering is what keeps a
     * stack of <pre>s registered — the character and the hole it leaves are
     * produced together, so they cannot drift apart.
     *
     * A spec is `{ plane, target, glyph }`; omit `glyph` for half-blocks.
     * `prefix` puts a per-row string (a gutter, an axis label) at the head
     * of one target and pads the rest to the same width.
     */
    compose(specs, targets, prefix) {
      const out = Object.create(null);
      for (const t of targets) out[t] = [];

      for (let r = 0; r < rows; r++) {
        const line = Object.create(null);
        const head = prefix ? prefix.lines[r] : '';
        const pad = ' '.repeat(head.length);
        for (const t of targets) line[t] = prefix && prefix.target === t ? head : pad;

        for (let x = 0; x < cols; x++) {
          let hit = null;
          let ch = ' ';
          for (const spec of specs) {
            const buf = planes[spec.plane];
            const top = buf[(2 * r) * cols + x];
            const bot = buf[(2 * r + 1) * cols + x];
            if (spec.glyph) {
              // A glyph is one character for the whole cell, so either
              // sub-row lighting up is enough to claim it.
              if (top || bot) { hit = spec; ch = spec.glyph; break; }
            } else if (top || bot) {
              hit = spec;
              ch = HALF[top + bot * 2];
              break;
            }
          }
          for (const t of targets) line[t] += hit && hit.target === t ? ch : ' ';
        }

        for (const t of targets) out[t].push(trimEnd(line[t]));
      }
      return out;
    }
  };
}

/**
 * Draw a function of time as a filled band.
 *
 * Each column takes the min and max of the signal over the slice of time it
 * covers and fills between them, which is what an analogue scope does: past
 * a few columns per cycle the trace stops being a curve and becomes a filled
 * band whose thickness *is* the waveform. Sampling the shared boundary
 * between neighbouring columns keeps the trace joined.
 */
export function drawBand(raster, plane, fn, opts) {
  const { t0, dt, range } = opts;
  const cols = opts.cols || raster.cols;
  const n = opts.supersample || 6;
  const sub = raster.sub;

  for (let x = 0; x < cols; x++) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let s = 0; s <= n; s++) {
      const y = fn(t0 + (x + s / n) * dt);
      if (y < lo) lo = y;
      if (y > hi) hi = y;
    }
    raster.span(plane, x, toRow(lo, range, sub), toRow(hi, range, sub));
    // An envelope is two curves, and the lower one is the reflection of the
    // upper — drawing it here keeps the pair in one pass over the columns.
    if (opts.mirror) {
      raster.span(plane, x, toRow(-hi, range, sub), toRow(-lo, range, sub));
    }
  }
}

/* =============================================================
 * Fitting the panel
 * ========================================================== */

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

export function columnsFor(pre, opts) {
  const o = opts || {};
  const gutter = o.gutter || 0;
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

  return Math.max(o.min || 1, Math.min(o.max || Infinity, Math.floor(width / cell) - gutter));
}

/* =============================================================
 * DOM
 * ========================================================== */

/**
 * The layered <pre> stack.
 *
 * One grid drawn in several passes, stacked. The first layer is in flow and
 * sets the height; the rest are lifted onto it. They are identical <pre>s in
 * the same font at the same size, so the cells land on each other exactly —
 * the alternative, one <pre> with a span per run of characters, would
 * rebuild several hundred elements every frame.
 *
 * The caption is a sibling, not a layer: it is dim prose in the page's normal
 * wrapping while the raster is an unwrapped fixed-pitch grid, and one element
 * could not be both.
 */
export function createStack(opts) {
  const o = opts || {};
  const channels = o.channels || 0;

  const node = document.createElement('div');
  node.className = 'term-line term-scope';
  if (o.label) node.setAttribute('aria-label', o.label);

  const cap = document.createElement('div');
  cap.className = 'term-scope-cap';

  const stack = document.createElement('div');
  stack.className = 'term-scope-stack';

  const axis = document.createElement('pre');
  axis.className = 'term-scope-layer is-axis';

  const layers = [];
  for (let i = 0; i < channels; i++) {
    const el = document.createElement('pre');
    el.className = 'term-scope-layer is-ch' + (i + 1);
    // The layers are one picture cut into colours; a screen reader should
    // be handed the whole thing once, from the label, not four slices.
    el.setAttribute('aria-hidden', 'true');
    layers.push(el);
  }

  stack.append(axis, ...layers);
  node.append(cap, stack);

  // Comparing first costs one string compare and saves a DOM write on every
  // layer that did not change this frame — for the analog scope modes the
  // axis never changes at all.
  const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };

  return { node, cap, axis, layers, set };
}

/* =============================================================
 * Frame loop
 * ========================================================== */

/**
 * A rAF loop with the three behaviours every animation here wants:
 * it throttles to `fps`, it hands `onFrame` a *seconds* delta capped at
 * 250ms so a backgrounded tab does not fast-forward on return, and it
 * cancels itself once its node has left the document.
 *
 * `still` short-circuits start() entirely — a reduced-motion visitor gets
 * whatever single frame the caller painted, and no timer at all.
 */
export function createLoop(opts) {
  const { node, onFrame, onStart } = opts;
  const interval = 1000 / (opts.fps || 30);
  const still = !!opts.still;
  let raf = null;
  let last = 0;

  function tick(now) {
    if (!node.isConnected) return stop();
    if (now - last >= interval) {
      const dt = last ? Math.min(0.25, (now - last) / 1000) : 0;
      last = now;
      onFrame(dt, now);
    }
    raf = requestAnimationFrame(tick);
  }

  function start() {
    if (raf || still) return;
    last = 0;
    if (onStart) onStart();
    raf = requestAnimationFrame(tick);
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = null;
  }

  return { start, stop, still };
}

/**
 * Re-measure when the viewport changes — rotating a phone changes how many
 * columns fit. The listener retires itself once the node is gone, since
 * `stop` also fires for a merely-hidden shell that may yet come back.
 */
export function onViewportChange(node, fn) {
  function handler() {
    if (!node.isConnected) return window.removeEventListener('resize', handler);
    fn();
  }
  window.addEventListener('resize', handler);
}
