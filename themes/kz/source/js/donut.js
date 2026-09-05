/**
 * The rotating torus, in characters.
 *
 * A z-buffered renderer of a parametric surface lit by a single directional
 * light: for every point on the torus, rotate it, project it, and keep it
 * only if it is nearer than whatever is already in that cell. What you are
 * looking at is a depth test, running at 30fps, in a <pre>.
 *
 * There is no model and no asset — a donut is two nested circles of
 * revolution, so the whole thing is trigonometry and fits in this file.
 */

import { createLoop } from './raster.js';

const TAU = Math.PI * 2;

const R1 = 1;   // tube radius
const R2 = 2;   // distance from the centre of the hole to the centre of the tube
const K2 = 5;   // how far the torus sits from the eye

const ROWS = 26;
// A character cell is about twice as tall as it is wide, so a torus drawn
// with equal steps in x and y comes out as an ellipse. Measured, not guessed:
// 6.951 / 11.5456 in the shell's own font.
const CELL = 0.602;
const COLS = 44;
const K1 = COLS * 0.75;

// Angular steps. Fine enough that the surface has no holes at this size —
// the z-buffer is filled by brute force, so too coarse a step shows through
// as gaps rather than as a rougher surface.
const D_THETA = 0.07;  // around the tube
const D_PHI = 0.02;    // around the hole

/**
 * Shading ramp, dimmest first — the one from donut.c, and kept after
 * rendering the alternatives side by side in this font.
 *
 * The shade blocks `░▒▓█` that won for the cat lose here, and the reason is
 * the subject rather than the glyphs: a photograph has hard edges and few
 * tones, so a letter's own shape becomes noise, while a lit torus is a
 * smooth gradient and *levels* are the whole picture. Four of them flatten
 * it into an orange cut-out; twelve give it a highlight, a dark ring around
 * the hole, and a shadow underneath.
 */
const RAMP = ' .,-~:;=!*#$@';

// The surface never moves relative to itself, so its trigonometry is
// computed once. Only the two rotation angles change per frame.
const THETA = [];
for (let a = 0; a < TAU; a += D_THETA) THETA.push([Math.cos(a), Math.sin(a)]);
const PHI = [];
for (let a = 0; a < TAU; a += D_PHI) PHI.push([Math.cos(a), Math.sin(a)]);

const zbuf = new Float32Array(ROWS * COLS);
const cbuf = new Uint8Array(ROWS * COLS);

/**
 * One frame, as a string. `a` spins it about x, `b` about z.
 */
export function renderFrame(a, b) {
  zbuf.fill(0);
  cbuf.fill(0);

  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const cb = Math.cos(b);
  const sb = Math.sin(b);

  for (let i = 0; i < THETA.length; i++) {
    const ct = THETA[i][0];
    const st = THETA[i][1];
    // A point on the tube's cross-section, and the outward normal there.
    const circleX = R2 + R1 * ct;
    const circleY = R1 * st;

    for (let j = 0; j < PHI.length; j++) {
      const cp = PHI[j][0];
      const sp = PHI[j][1];

      const x = circleX * (cb * cp + sa * sb * sp) - circleY * ca * sb;
      const y = circleX * (sb * cp - sa * cb * sp) + circleY * ca * cb;
      const z = K2 + ca * circleX * sp + circleY * sa;
      const ooz = 1 / z;

      const xp = Math.round(COLS / 2 + K1 * ooz * x);
      const yp = Math.round(ROWS / 2 - K1 * CELL * ooz * y);
      if (xp < 0 || xp >= COLS || yp < 0 || yp >= ROWS) continue;

      // Luminance is the surface normal against a light over the viewer's
      // shoulder and to one side. Negative means the face is turned away,
      // and a face turned away is not drawn at all rather than drawn dark —
      // the far wall of the tube would otherwise show through the near one.
      const lum = cp * ct * sb - ca * ct * sp - sa * st +
        cb * (ca * st - ct * sa * sp);
      if (lum <= 0) continue;

      const idx = yp * COLS + xp;
      if (ooz > zbuf[idx]) {
        zbuf[idx] = ooz;
        // lum is at most sqrt(2); the ramp has one entry for blank.
        cbuf[idx] = Math.min(RAMP.length - 1,
          1 + Math.floor(lum * (RAMP.length - 1) / Math.SQRT2));
      }
    }
  }

  const lines = [];
  for (let r = 0; r < ROWS; r++) {
    let s = '';
    for (let c = 0; c < COLS; c++) s += RAMP[cbuf[r * COLS + c]];
    lines.push(s.replace(/ +$/, ''));
  }
  return lines.join('\n');
}

/* =============================================================
 * The animated instance
 * ========================================================== */

const FPS = 30;
const SPIN_A = 1.1;   // radians per second about x
const SPIN_B = 0.7;   // ...and about z
// An angle where the hole is open and the highlight is on the near face.
const POSTER_A = 1.1;
const POSTER_B = 2.4;

export function createDonut(options) {
  const opts = options || {};

  const still = opts.still || (typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const node = document.createElement('pre');
  node.className = 'term-line term-frames';
  node.setAttribute('aria-label', 'a torus rotating, drawn in characters');

  let a = still ? POSTER_A : 0;
  let b = still ? POSTER_B : 0;

  function paint() {
    const text = renderFrame(a, b);
    if (node.textContent !== text) node.textContent = text;
  }

  const loop = createLoop({
    node,
    fps: FPS,
    still,
    onFrame: dt => {
      a = (a + SPIN_A * dt) % TAU;
      b = (b + SPIN_B * dt) % TAU;
      paint();
    }
  });

  paint();

  return {
    node,
    start: loop.start,
    stop: loop.stop,
    still,
    text: () => node.textContent
  };
}
