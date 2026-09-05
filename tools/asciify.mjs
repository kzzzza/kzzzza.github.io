/**
 * Turn an animated GIF into a character-grid animation the shell can play.
 *
 *   node tools/asciify.mjs ~/Downloads/maodie.jpg.gif --name maodie
 *
 * --cols N sets the width, --invert flips the tone for a subject shot
 * against a light background, --sharpen and --clip tune the tone mapping
 * (see below), and --out DIR writes somewhere else (for looking at a
 * candidate before committing to it).
 *
 * Writes themes/kz/source/js/<name>-frames.js. The output is committed and
 * the GIF is not: the text *is* the asset, and keeping image bytes out of
 * git history is the whole point of the thumbnail pipeline next door.
 *
 * Shade blocks rather than a letter ramp. A letter ramp draws each cell with
 * a glyph that has its own shape, and at this size the shapes read as texture
 * instead of tone — the cat comes out as noise. U+2591..2593 plus the full
 * block fill their cell, so they behave like pixels. They are Block Elements,
 * the same range as the scope's half blocks, and measured the same width in
 * this theme's font stack.
 *
 * What is written out, though, is one ASCII digit per cell, with the ramp
 * alongside it; the player maps digits to blocks once, on load. The blocks
 * are three UTF-8 bytes each, so storing them directly would triple the
 * committed file for no gain — the same pixels either way.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import sharp from 'sharp';

const RAMP = ' ░▒▓█';
// Cell width over line height for the theme's mono stack at line-height 1.
// Measured, not assumed: 6.951px / 11.5456px.
const CELL_RATIO = 0.602;

const argv = process.argv.slice(2);
const src = argv.find(a => !a.startsWith('-'));
const flag = (name, fallback) => {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

if (!src) {
  console.error('usage: node tools/asciify.mjs <animated.gif> [--name NAME] ' +
    '[--cols N] [--invert] [--sharpen SIGMA] [--clip PERCENTILE] [--out DIR]');
  process.exit(2);
}

const name = flag('name', path.basename(src).replace(/\..*$/, ''));
const cols = parseInt(flag('cols', '48'), 10);
const invert = argv.includes('--invert');
// Unsharp radius, applied to the character grid. Sharpening the *source*
// instead does almost nothing: averaging 7x11 source pixels into one cell
// undoes it again, which is visible when the two are rendered side by side.
// sharp applies sharpen after resize whatever order you call them in, so
// this is what it was always going to do — now it is deliberate.
const sharpen = parseFloat(flag('sharpen', '1.5'));
// Black and white points, as a percentile of the clip rather than its
// min and max. One blown highlight or one black corner otherwise takes the
// whole range and leaves the subject spanning two of the five levels.
const clip = parseFloat(flag('clip', '0.02'));
const dest = path.resolve(flag('out', 'themes/kz/source/js'), name + '-frames.js');

const meta = await sharp(src, { animated: true }).metadata();
const pages = meta.pages || 1;

// Rows follow from the source's own aspect ratio, not from the column count
// alone: a cell is 0.602 as wide as it is tall, so a square source needs
// 0.602 rows per column and anything else needs that scaled by its shape.
// Assuming square silently stretched every clip that was not.
const first = await sharp(src, { page: 0 }).metadata();
const rows = Math.max(1, Math.round(cols * CELL_RATIO * (first.height / first.width)));

const grey = page => {
  let pipe = sharp(src, { page })
    .flatten({ background: '#000000' })
    .greyscale()
    .resize(cols, rows, { fit: 'fill' });
  if (sharpen > 0) pipe = pipe.sharpen({ sigma: sharpen });
  return pipe.toColourspace('b-w').raw().toBuffer();
};

// One histogram for the whole clip. Normalising each frame against its own
// range would make the brightness pulse as the subject moves — the levels
// have to be fixed across the animation, not per frame.
const buffers = [];
const hist = new Uint32Array(256);
let total = 0;
for (let p = 0; p < pages; p++) {
  const buf = await grey(p);
  buffers.push(buf);
  for (const v of buf) { hist[v]++; total++; }
}

// Black and white points at a percentile of that histogram. The extremes
// are usually a handful of cells — a specular highlight, a shadow in a
// corner — and letting them define the range wastes most of it.
function percentile(q) {
  let seen = 0;
  const want = q * (total - 1);
  for (let v = 0; v < 256; v++) {
    seen += hist[v];
    if (seen > want) return v;
  }
  return 255;
}

const lo = percentile(clip);
const hi = percentile(1 - clip);
const span = hi - lo || 1;

const levels = buffers.map(buf => {
  const lines = [];
  for (let y = 0; y < rows; y++) {
    let line = '';
    for (let x = 0; x < cols; x++) {
      let v = Math.max(0, Math.min(1, (buf[y * cols + x] - lo) / span));
      // A subject shot against white inverts into a solid block of
      // background with a hole where the subject is. --invert puts the ink
      // back on the subject.
      if (invert) v = 1 - v;
      line += String(Math.min(RAMP.length - 1, Math.floor(v * RAMP.length)));
    }
    // Level 0 is blank, so a run of it at the end of a row is nothing.
    lines.push(line.replace(/0+$/, ''));
  }
  return lines.join('\n');
});

const delays = (meta.delay || []).slice(0, pages).map(d => d || 40);

const out = `/**
 * ${levels.length} frames of ${cols}x${rows} cells, generated from
 * ${path.basename(src)} by tools/asciify.mjs. Do not edit by hand.
 *
 * One digit per cell, indexing \`ramp\`. Levels are fixed across the whole
 * clip so the frames are comparable to each other; regenerate the file
 * rather than patching a frame.
 */

export const cols = ${cols};
export const rows = ${rows};
export const ramp = ${JSON.stringify(RAMP)};
export const delays = ${JSON.stringify(delays)};
export const levels = ${JSON.stringify(levels, null, 0)};
`;

await fs.writeFile(dest, out, 'utf8');
const kb = n => (n / 1024).toFixed(1) + ' KB';
console.log(
  `asciify: ${levels.length} frames ${cols}x${rows} -> ` +
  `${path.relative(process.cwd(), dest)} ` +
  `(${kb(Buffer.byteLength(out, 'utf8'))} on disk, ` +
  `black/white ${lo}..${hi}, sharpen ${sharpen})`
);
