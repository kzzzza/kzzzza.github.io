#!/usr/bin/env node
/**
 * One-off migration: unwrap the hand-written bilingual blocks.
 *
 * Posts used to carry both languages in one file:
 *
 *   <div class="lang-content" data-lang="zh"> …Chinese… </div>
 *   <div class="lang-content" data-lang="en"> …English… </div>
 *
 * …with a floating button toggling `display`. English versions are now
 * generated into i18n/en/ and served as their own pages, so the source file
 * should hold the Chinese original and nothing else.
 *
 * This keeps the `zh` block's contents, drops the `en` block entirely, and
 * removes both wrappers. Run with --dry-run first.
 *
 *   node tools/strip-lang-blocks.mjs --dry-run
 *   node tools/strip-lang-blocks.mjs
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const POST_DIRS = ['source/_posts', 'source/about', 'source/links', 'source/gallery'];
const DRY = process.argv.includes('--dry-run');

const OPEN = /<div class="lang-content" data-lang="(\w+)">/g;
const CLOSE = '</div>';

/** Split front matter from body without needing a YAML parser. */
function splitFrontMatter(raw) {
  if (!raw.startsWith('---')) return { head: '', body: raw };
  const end = raw.indexOf('\n---', 3);
  if (end === -1) return { head: '', body: raw };
  const stop = raw.indexOf('\n', end + 1);
  return { head: raw.slice(0, stop + 1), body: raw.slice(stop + 1) };
}

function strip(body) {
  const opens = [...body.matchAll(OPEN)];
  if (!opens.length) return null;

  const blocks = opens.map(m => {
    const innerStart = m.index + m[0].length;
    const closeAt = body.indexOf(CLOSE, innerStart);
    if (closeAt === -1) throw new Error(`unclosed lang-content block (${m[1]})`);
    return {
      lang: m[1],
      start: m.index,
      innerStart,
      innerEnd: closeAt,
      end: closeAt + CLOSE.length
    };
  });

  // Guard: this migration assumes flat, non-nested blocks. If the file has
  // more </div> than blocks, something else is going on — refuse to touch it.
  const closes = (body.match(/<\/div>/g) || []).length;
  if (closes !== blocks.length) {
    throw new Error(`expected ${blocks.length} </div>, found ${closes} — not a plain bilingual file`);
  }

  const keep = blocks.find(b => b.lang === 'zh');
  if (!keep) throw new Error('no zh block to keep');

  const first = blocks[0];
  const last = blocks[blocks.length - 1];

  const before = body.slice(0, first.start);
  const inner = body.slice(keep.innerStart, keep.innerEnd);
  const after = body.slice(last.end);

  return (before.trimEnd() + '\n\n' + inner.trim() + '\n' + after.trimEnd() + '\n')
    .replace(/\n{3,}/g, '\n\n');
}

let changed = 0;
let skipped = 0;

for (const dir of POST_DIRS) {
  const abs = path.join(ROOT, dir);
  let entries;
  try {
    entries = await fs.readdir(abs);
  } catch {
    continue;
  }
  for (const name of entries.filter(n => n.endsWith('.md'))) {
    const file = path.join(abs, name);
    const raw = await fs.readFile(file, 'utf8');
    const { head, body } = splitFrontMatter(raw);

    let out;
    try {
      out = strip(body);
    } catch (err) {
      console.error(`  !! ${path.relative(ROOT, file)}: ${err.message}`);
      continue;
    }
    if (out == null) {
      skipped++;
      continue;
    }

    const before = body.length;
    const after = out.length;
    console.log(
      `  ${DRY ? '[dry] ' : ''}${path.relative(ROOT, file)}  ${before} -> ${after} chars ` +
      `(-${Math.round((1 - after / before) * 100)}%)`
    );
    if (!DRY) await fs.writeFile(file, head + out, 'utf8');
    changed++;
  }
}

console.log(`\n${DRY ? 'Would rewrite' : 'Rewrote'} ${changed} file(s); ${skipped} had no bilingual block.`);
if (DRY) console.log('Re-run without --dry-run to apply.');
