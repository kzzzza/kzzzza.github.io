/**
 * ASCII avatar: sample the photo into a character matrix, paint it
 * in, hold, then dissolve to the real photo. Hovering brings the
 * ASCII back.
 *
 * Everything is derived at runtime from the same <img> the page
 * already loads, so there is no extra request and no build step.
 */

const DEFAULTS = {
  cols: 44,
  charset: '@%#*+=-:. ',
  invert: false,
  reveal_duration: 900,
  hold: 600,
  dissolve_duration: 700,
  hover_revert: true
};

export function mountAsciiAvatar(root, options, reduceMotion) {
  const cfg = Object.assign({}, DEFAULTS, options || {});
  const pre = root.querySelector('.avatar-ascii');
  const img = root.querySelector('.avatar-photo');
  if (!pre || !img) return;

  const cols = parseInt(root.dataset.cols, 10) || cfg.cols;
  const charset = root.dataset.charset || cfg.charset;
  const invert = root.dataset.invert === '1' || cfg.invert;

  whenReady(img)
    .then(() => {
      const matrix = sample(img, pre, cols, charset, invert);
      if (!matrix) return;

      if (reduceMotion) {
        pre.textContent = matrix.rows.join('\n');
        root.classList.add('is-photo');
      } else {
        runSequence(root, pre, matrix, cfg);
      }

      if (cfg.hover_revert) bindHover(root, pre, matrix);
    })
    .catch(() => {
      // Sampling failed (decode error, tainted canvas). The photo is
      // already in the DOM, so just show it.
      root.classList.add('is-photo');
    });
}

function whenReady(img) {
  if (img.complete && img.naturalWidth) {
    return img.decode ? img.decode().catch(() => {}) : Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    img.addEventListener('load', () => resolve(), { once: true });
    img.addEventListener('error', reject, { once: true });
  });
}

/**
 * Measure the monospace cell aspect ratio for the font the <pre>
 * actually resolved to, rather than assuming 0.6.
 */
function cellRatio(pre) {
  const style = getComputedStyle(pre);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = '100px ' + style.fontFamily;
  const w = ctx.measureText('M').width;
  return w > 0 ? w / 100 : 0.6;
}

function sample(img, pre, cols, charset, invert) {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  if (!iw || !ih) return null;

  const ratio = cellRatio(pre);
  const rows = Math.max(1, Math.round(cols * ratio * (ih / iw)));

  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, cols, rows);

  let data;
  try {
    data = ctx.getImageData(0, 0, cols, rows).data;
  } catch (e) {
    return null;
  }

  const n = charset.length;
  const lines = [];
  for (let y = 0; y < rows; y++) {
    let line = '';
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4;
      // Rec. 709 luma; alpha-weighted so transparent edges read as light.
      const a = data[i + 3] / 255;
      const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) * a + 255 * (1 - a);
      let idx = Math.floor((lum / 256) * n);
      if (invert) idx = n - 1 - idx;
      line += charset[Math.min(n - 1, Math.max(0, idx))];
    }
    lines.push(line);
  }

  // Size the text so the matrix exactly fills the avatar box.
  const box = pre.getBoundingClientRect();
  const fs = box.width / (cols * ratio);
  pre.style.fontSize = fs.toFixed(3) + 'px';
  pre.style.lineHeight = '1';

  return { rows: lines, cols, rowCount: rows };
}

function runSequence(root, pre, matrix, cfg) {
  const { rows, cols, rowCount } = matrix;

  // A per-cell threshold gives the paint-in a grainy, non-linear feel.
  const thresholds = new Float32Array(cols * rowCount);
  for (let i = 0; i < thresholds.length; i++) thresholds[i] = Math.random();

  const duration = cfg.reveal_duration;
  const start = performance.now();
  root.classList.add('is-ascii');

  function tick(now) {
    const p = Math.min(1, (now - start) / duration);
    let out = '';
    for (let y = 0; y < rowCount; y++) {
      const line = rows[y];
      for (let x = 0; x < cols; x++) {
        out += thresholds[y * cols + x] < p ? line[x] : ' ';
      }
      if (y < rowCount - 1) out += '\n';
    }
    pre.textContent = out;

    if (p < 1) {
      requestAnimationFrame(tick);
    } else {
      pre.textContent = rows.join('\n');
      setTimeout(() => {
        root.classList.add('is-photo');
        root.classList.remove('is-ascii');
        root.dataset.settled = '1';
      }, cfg.hold);
    }
  }

  requestAnimationFrame(tick);
}

function bindHover(root, pre, matrix) {
  const show = () => {
    if (root.dataset.settled !== '1') return;
    pre.textContent = matrix.rows.join('\n');
    root.classList.add('is-ascii');
    root.classList.remove('is-photo');
  };
  const hide = () => {
    if (root.dataset.settled !== '1') return;
    root.classList.add('is-photo');
    root.classList.remove('is-ascii');
  };
  root.addEventListener('mouseenter', show);
  root.addEventListener('mouseleave', hide);
  root.addEventListener('focusin', show);
  root.addEventListener('focusout', hide);
}
