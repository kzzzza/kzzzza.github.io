/**
 * "Decode" reveal: each character scrambles through a few random
 * glyphs before settling. Only ever run this on monospace text —
 * in a proportional font the line width jitters as glyphs change.
 */

const GLYPHS = '!<>-_\\/[]{}—=+*^?#$%&@';

/**
 * @param {HTMLElement} el
 * @param {{duration?: number, stagger?: number}} [opts]
 */
export function decode(el, opts = {}) {
  const final = el.dataset.decodeText || el.textContent;
  if (!final.trim()) return;

  el.dataset.decodeText = final;

  const chars = Array.from(final);
  const duration = opts.duration || 420;
  const stagger = opts.stagger != null ? opts.stagger : 22;
  const start = performance.now();

  // Each character settles at its own moment; the tail of the line
  // keeps scrambling while the head is already readable.
  const settleAt = chars.map((_, i) => i * stagger + duration);
  const total = settleAt[settleAt.length - 1];

  function tick(now) {
    const t = now - start;
    let out = '';
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (ch === ' ' || t >= settleAt[i]) {
        out += ch;
      } else if (t < i * stagger) {
        out += ' ';
      } else {
        out += GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
    }
    el.textContent = out;
    if (t < total) {
      requestAnimationFrame(tick);
    } else {
      el.textContent = final;
    }
  }

  requestAnimationFrame(tick);
}
