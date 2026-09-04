/**
 * Guards on the compiled stylesheet. No API key, no browser — run after
 * `hexo generate`:
 *
 *   npm run css:check
 *
 * Both checks exist because both bugs shipped.
 *
 * 1. A quoted custom property. `hexo-config()` returns YAML values as Stylus
 *    *strings*, so `--accent $accent-hex` emits `--accent: '#ffb000'`. That
 *    is a string, not a colour: every `var(--accent)` becomes invalid at
 *    computed-value time. Colour usages fail silently — the property falls
 *    back to inherited ink and still looks deliberate — so the whole site
 *    lost its accent and nothing complained. Only a `background: var(--bar)`
 *    made it visible, by painting nothing at all.
 *
 * 2. One class, two components. The taxonomy chart was first namespaced
 *    `term-*`, which is the terminal's prefix, and `.term-bar` was already
 *    the shell's title bar. The rulesets merged in both directions: the
 *    chart's rows inherited the title bar's padding and border, and the
 *    title bar grew an absolutely-positioned amber block. Checked against
 *    the Stylus sources rather than the bundle, because the signal is
 *    "two stylesheets both style this", which the merged output has lost.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const CSS = path.resolve('public/css/style.css');

let css;
try {
  css = await fs.readFile(CSS, 'utf8');
} catch {
  console.error(`✗ ${path.relative(process.cwd(), CSS)} not found — run \`npm run build\` first.`);
  process.exit(2);
}

const problems = [];

// ---- 1. every custom property must be a bare value ----------------
// The whole value, not the first token: a font stack legitimately opens
// with a quoted family name and then keeps going (`"Noto Serif SC",
// Georgia, serif`). What is never right is a value that is *only* a
// quoted string.
for (const m of css.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;}]+)/g)) {
  const [, name, raw] = m;
  const value = raw.trim();
  const quoted = /^(['"])(.*)\1$/.exec(value);
  if (quoted && !quoted[2].includes(quoted[1])) {
    problems.push(
      `${name} is a quoted string (${value}), so every var(${name}) using it ` +
      `is invalid — wrap the Stylus value in unquote()`
    );
  }
}

// ---- 2. no class may be styled by two stylesheets -----------------
// Each file in source/css owns a component. A class appearing as a rule
// head in two of them means two components are fighting over it, which is
// exactly the .term-bar collision and is otherwise invisible once Stylus
// has concatenated everything.
const STYL = path.resolve('themes/kz/source/css');
// .wrap is deliberately shared: _base.styl sizes the column, _post.styl
// widens it for the TOC.
const SHARED = new Set(['wrap']);

const owners = new Map();
let sheets = [];
try {
  sheets = (await fs.readdir(STYL)).filter(f => f.endsWith('.styl'));
} catch {
  console.error(`✗ ${path.relative(process.cwd(), STYL)} not found`);
  process.exit(2);
}

for (const file of sheets) {
  const src = await fs.readFile(path.join(STYL, file), 'utf8');
  for (const raw of src.split('\n')) {
    const line = raw.trim();
    // A Stylus rule head starts with the selector and carries no value.
    if (!line.startsWith('.')) continue;
    for (const m of line.matchAll(/\.([a-z][a-z0-9-]*)/g)) {
      if (!owners.has(m[1])) owners.set(m[1], new Set());
      owners.get(m[1]).add(file);
    }
  }
}

for (const [cls, files] of owners) {
  if (files.size > 1 && !SHARED.has(cls)) {
    problems.push(`.${cls} is styled by ${files.size} stylesheets (${[...files].join(', ')}) — two components are sharing one class`);
  }
}

const counts = `${owners.size} classes across ${sheets.length} stylesheets`;

if (problems.length) {
  console.error(`✗ ${problems.length} problem(s) in public/css/style.css\n`);
  for (const p of problems) console.error(`  · ${p}`);
  process.exit(1);
}

console.log('✓ no quoted custom properties, no class shared between components');
console.log(`  (${counts})`);
