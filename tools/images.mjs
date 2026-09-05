/**
 * Downsize the committed source images in place.
 *
 *   node tools/images.mjs             # report what would change, write nothing
 *   node tools/images.mjs --write     # actually rewrite the files
 *
 * Separate from `tools/thumbs.mjs`, and for a different reason. Thumbnails
 * are derivatives: regenerable, gitignored, they fix what the *grid* loads.
 * This script rewrites the tracked originals, which is what the *lightbox*
 * loads — and what every future `git clone` pays for.
 *
 * The photos are camera originals: up to 4096px on the long edge, 7.5 MB
 * each. Nothing on the web needs that. A 2560px long edge covers a 5K
 * display at full-bleed, and re-encoding at quality 82 with mozjpeg takes
 * the album from 61.5 MB to single digits.
 *
 * Writing is opt-in because this is lossy and irreversible: once a file is
 * rewritten, the only copy of the original is whatever is in git history
 * (and rewriting that history is the separate, later decision). Run it
 * without `--write` first and read the table.
 *
 * Format is always preserved. Converting the wallpaper PNGs to JPEG would
 * save far more than resizing them — they are 948px photographs stored in a
 * lossless format, which is why a 948x532 image costs 1.2 MB — but the
 * filename is the reference, and `banner_img: /img/wallpaper05.png` appears
 * across the posts and in `gallery.yml`. A rename is a content edit, not an
 * image optimisation, so it is not this script's call to make. The
 * thumbnails already neutralise the grid cost; see the note in README.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

// 2560px on the long edge: a 5K display shows 2560 CSS px at 1x, and the
// lightbox caps at 90vw/80vh, so this is already more pixels than the
// largest realistic viewport asks for.
const MAX_EDGE = 2560;
// 88 rather than the usual 82. At 2560px these images are already downsampled
// ~1.5x, which throws away most of the sensor noise the originals spent their
// bytes encoding, and a 100% crop at 82 was indistinguishable from the source.
// The extra quality costs about 4 MB across the whole album — cheap insurance
// on an operation that cannot be undone once the originals are overwritten.
const JPEG_QUALITY = 88;

// Rewrite only when the saving is worth it. This matters more than it looks:
// git stores a rewritten file as a whole new blob, and these are binaries it
// cannot delta-compress. Trading 1 KB on disk for a fresh 600 KB blob in
// history — permanently, since history is append-only — is a straight loss.
// The first pass flagged 31 files, of which 27 saved under 10 KB each.
const MIN_SAVING_RATIO = 0.15;      // at least 15% smaller
const MIN_SAVING_BYTES = 50 * 1024; // and at least 50 KB in absolute terms

const ROOT = path.resolve('source/img');
const SKIP = new Set(['thumb']);          // derivatives; tools/thumbs.mjs owns them
const write = process.argv.includes('--write');

async function walk(dir) {
  const out = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP.has(entry.name)) continue;
      out.push(...await walk(path.join(dir, entry.name)));
    } else if (/\.(jpe?g|png)$/i.test(entry.name)) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

async function main() {
  let sharp;
  try {
    sharp = (await import('sharp')).default;
  } catch {
    console.error('images: sharp is not installed — run `npm install`');
    process.exit(1);
  }

  const files = (await walk(ROOT)).sort();
  const rows = [];
  let before = 0, after = 0;

  for (const file of files) {
    const buf = await fs.readFile(file);
    const meta = await sharp(buf).metadata();
    const edge = Math.max(meta.width, meta.height);
    before += buf.length;

    // Every image goes through the pipeline, not just the oversized ones.
    // Being under the cap says nothing about being efficiently encoded: this
    // album had a 2120x1443 file costing 1.5 MB — 4 bits per pixel, where a
    // reasonable JPEG is under 1.5 — because it was saved at maximum quality.
    // The size guard below is what decides; re-encoding something already
    // well-encoded simply produces a bigger file and gets skipped.
    const pipeline = sharp(buf)
      .rotate()   // bake in EXIF orientation before the metadata is dropped
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true });

    const out = meta.format === 'png'
      ? await pipeline.png({ compressionLevel: 9 }).toBuffer()
      : await pipeline.jpeg({ quality: JPEG_QUALITY, mozjpeg: true }).toBuffer();

    const saved = buf.length - out.length;
    if (saved < MIN_SAVING_BYTES || saved / buf.length < MIN_SAVING_RATIO) {
      after += buf.length;
      continue;
    }

    after += out.length;
    rows.push([path.relative(ROOT, file), meta, edge, buf.length, out.length, '']);
    if (write) await fs.writeFile(file, out);
  }

  const kb = n => (n / 1024).toFixed(0).padStart(6);
  const mb = n => (n / 1048576).toFixed(1);

  if (!rows.length) {
    console.log(`images: nothing over ${MAX_EDGE}px — ${files.length} file(s), ${mb(before)} MB`);
    return;
  }

  console.log(`${write ? 'rewrote' : 'would rewrite'} ${rows.length} of ${files.length} file(s):\n`);
  for (const [rel, meta, edge, was, is, note] of rows) {
    const action = edge > MAX_EDGE ? `-> ${MAX_EDGE}px` : 're-encode '.padEnd(9);
    console.log(
      `  ${rel.padEnd(26)} ${String(meta.width + 'x' + meta.height).padStart(10)}` +
      `  ${action}  ${kb(was)} KB -> ${kb(is)} KB  ${note}`
    );
  }
  console.log(
    `\n  source/img total: ${mb(before)} MB -> ${mb(after)} MB ` +
    `(${(before / Math.max(after, 1)).toFixed(1)}x smaller)`
  );
  if (!write) console.log('\n  nothing written — re-run with --write to apply');
}

main().catch(e => {
  console.error('images:', e.message);
  process.exit(1);
});
