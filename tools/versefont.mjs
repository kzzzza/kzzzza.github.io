#!/usr/bin/env node
/**
 * The webfont for {% verse %} blocks.
 *
 * A CJK font is 4–6 MB, which is not something to hand a reader for one
 * poem. This subsets one down to exactly the characters the verse blocks
 * actually contain — 900 characters come out around 270 KB — and writes it
 * to source/fonts/, where it is committed like any other asset.
 *
 * The whole-font file is never committed: it is fetched into .cache/ on
 * demand, and .cache/ is gitignored.
 *
 * Run it by hand after adding or editing a verse block, the way
 * tools/asciify.mjs is run by hand:
 *
 *   npm run versefont           rebuild source/fonts/verse.woff2
 *   npm run versefont:check     fail if a verse character is not in it
 *
 * The check is what keeps this from failing silently. A character outside
 * the subset does not break the page — the browser quietly renders that one
 * glyph in the fallback serif, so a new poem comes out with a few characters
 * in the wrong font and nothing says a word. `check` needs no Python and no
 * network: it compares the verse text against the manifest written beside
 * the font.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(ROOT, 'source', 'fonts');
const CACHE_DIR = path.join(ROOT, '.cache', 'fonts');
const WOFF2 = path.join(OUT_DIR, 'verse.woff2');
const MANIFEST = path.join(OUT_DIR, 'verse.json');

/**
 * The font to subset. All three candidates considered are SIL Open Font
 * License, which permits embedding and redistribution as long as the licence
 * travels with the font — hence OFL.txt sitting next to the woff2.
 *
 * To change the face: edit this, run `npm run versefont`, commit both the
 * woff2 and the manifest. Nothing else in the theme names a font file.
 */
// const FONT = {
//   id: 'zhimangxing',
//   family: 'Zhi Mang Xing',
//   cn: '志莽行书',
//   designer: 'Wei Zhimang',
//   license: 'OFL-1.1',
//   file: 'ZhiMangXing-Regular.ttf',
//   url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/zhimangxing/ZhiMangXing-Regular.ttf',
//   licenseUrl: 'https://raw.githubusercontent.com/google/fonts/main/ofl/zhimangxing/OFL.txt'
// };

// 马善政楷书 —— 毛笔楷，最易读，370 KB
const FONT = {
  id: 'mashanzheng', family: 'Ma Shan Zheng', cn: '马善政楷书',
  designer: 'Ma ShanZheng', license: 'OFL-1.1',
  file: 'MaShanZheng-Regular.ttf',
  url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/mashanzheng/MaShanZheng-Regular.ttf',
  licenseUrl: 'https://raw.githubusercontent.com/google/fonts/main/ofl/mashanzheng/OFL.txt'
};

// // 龙藏 —— 偏随性手写，332 KB
// const FONT = {
//   id: 'longcang', family: 'Long Cang', cn: '龙藏',
//   designer: 'Chen Xiaomin', license: 'OFL-1.1',
//   file: 'LongCang-Regular.ttf',
//   url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/longcang/LongCang-Regular.ttf',
//   licenseUrl: 'https://raw.githubusercontent.com/google/fonts/main/ofl/longcang/OFL.txt'
// };



const VERSE_RE = /\{%\s*verse\b[^%]*%\}([\s\S]*?)\{%\s*endverse\s*%\}/g;
const SOURCES = [['source', '_posts'], ['i18n', 'en']];

/** Every character inside a {% verse %} block, across both languages. */
async function verseCharacters() {
  const chars = new Set();
  const seen = [];
  for (const parts of SOURCES) {
    const dir = path.join(ROOT, ...parts);
    if (!existsSync(dir)) continue;
    for (const name of await readdir(dir)) {
      if (!name.endsWith('.md')) continue;
      const text = readFileSync(path.join(dir, name), 'utf8');
      let m, blocks = 0;
      while ((m = VERSE_RE.exec(text))) {
        blocks++;
        for (const ch of m[1]) if (!/\s/.test(ch)) chars.add(ch);
      }
      if (blocks) seen.push(`${parts.join('/')}/${name} (${blocks})`);
    }
  }
  return { chars: [...chars].sort(), files: seen };
}

function readManifest() {
  try {
    return JSON.parse(readFileSync(MANIFEST, 'utf8'));
  } catch {
    return null;
  }
}

/* ---- check -------------------------------------------------- */

async function check() {
  const { chars } = await verseCharacters();
  const manifest = readManifest();

  if (!manifest) {
    console.error('✗ no source/fonts/verse.json — run `npm run versefont`');
    process.exit(1);
  }
  if (!existsSync(WOFF2)) {
    console.error('✗ source/fonts/verse.woff2 is missing — run `npm run versefont`');
    process.exit(1);
  }

  // Characters the source face itself does not draw are recorded once and
  // forgiven here: no amount of re-subsetting will conjure them, and failing
  // on them forever would train everyone to ignore this check.
  const unavailable = new Set(manifest.unavailable || []);
  const covered = new Set(manifest.characters || []);
  const missing = chars.filter(c => !covered.has(c) && !unavailable.has(c));

  if (missing.length) {
    console.error(
      `✗ ${missing.length} character(s) in a verse block are not in the subset:\n` +
      `    ${missing.join(' ')}\n` +
      `  They would render in the fallback serif, mid-poem, without any error.\n` +
      `  Run \`npm run versefont\` and commit source/fonts/.`
    );
    process.exit(1);
  }

  const note = unavailable.size ? `, ${unavailable.size} the face does not draw` : '';
  console.log(`✓ verse font covers all ${chars.length} characters${note}`);
  if (unavailable.size) console.log(`  (fallback serif: ${[...unavailable].join(' ')})`);
}

/* ---- build -------------------------------------------------- */

function fetchTo(url, dest) {
  mkdirSync(path.dirname(dest), { recursive: true });
  execFileSync('curl', ['-sSL', '--max-time', '180', '-o', dest, url], { stdio: 'inherit' });
  if (!existsSync(dest) || statSync(dest).size < 1024) {
    throw new Error(`download looks empty: ${url}`);
  }
}

async function build() {
  const { chars, files } = await verseCharacters();
  if (!chars.length) {
    console.error('✗ no {% verse %} blocks found — nothing to subset');
    process.exit(1);
  }

  console.log(`verse blocks in:\n  ${files.join('\n  ')}`);
  console.log(`${chars.length} distinct characters`);

  const src = path.join(CACHE_DIR, FONT.file);
  if (!existsSync(src)) {
    console.log(`fetching ${FONT.family}…`);
    fetchTo(FONT.url, src);
  }

  // What the face cannot draw, so the check can stop reporting it.
  const cmap = execFileSync('uvx', [
    '--from', 'fonttools', 'python', '-c',
    'import sys;from fontTools.ttLib import TTFont;' +
    'f=TTFont(sys.argv[1],lazy=True);' +
    'print("".join(chr(c) for t in f["cmap"].tables for c in t.cmap))',
    src
  ], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const drawable = new Set(cmap);
  const unavailable = chars.filter(c => !drawable.has(c));
  const wanted = chars.filter(c => drawable.has(c));

  mkdirSync(OUT_DIR, { recursive: true });
  const listFile = path.join(CACHE_DIR, 'verse-chars.txt');
  writeFileSync(listFile, wanted.join(''), 'utf8');

  execFileSync('uvx', [
    '--from', 'fonttools', '--with', 'brotli', 'pyftsubset', src,
    `--text-file=${listFile}`, '--flavor=woff2', `--output-file=${WOFF2}`,
    '--layout-features=*', '--no-hinting'
  ], { stdio: 'inherit' });

  // Always re-fetched, never cached on existence: changing FONT above and
  // keeping the previous face's OFL.txt would ship one font under another
  // font's copyright notice, which is the one thing the licence asks of us.
  fetchTo(FONT.licenseUrl, path.join(OUT_DIR, 'OFL.txt'));

  writeFileSync(MANIFEST, JSON.stringify({
    font: FONT.family,
    cn: FONT.cn,
    designer: FONT.designer,
    license: FONT.license,
    source: FONT.url,
    generated_by: 'npm run versefont',
    characters: wanted,
    unavailable
  }, null, 2) + '\n', 'utf8');

  const kb = (statSync(WOFF2).size / 1024).toFixed(1);
  console.log(`\n✓ source/fonts/verse.woff2  ${kb} KB  (${wanted.length} glyphs)`);
  if (unavailable.length) {
    console.log(`  ${FONT.cn} has no glyph for: ${unavailable.join(' ')} — these fall back to the serif`);
  }
}

const mode = process.argv[2];
if (mode === '--check') await check();
else await build();
