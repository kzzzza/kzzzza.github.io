#!/usr/bin/env node
/**
 * Safety net for the translation pipeline — runs without an API key.
 *
 * The one way this pipeline can quietly corrupt a post is by mishandling the
 * placeholder round trip, so that path is tested against the real corpus
 * rather than toy fixtures:
 *
 *   1. protect(body) then restore(...) must reproduce the source byte for byte.
 *   2. Code, formulas, Hexo tags and URLs must actually end up protected —
 *      no `$$` or ``` may survive into the text that gets sent.
 *   3. Chunking must be lossless and must not split inside a protected span.
 *   4. A simulated bad translation (dropped / duplicated placeholder) must be
 *      caught by verify(), not silently restored.
 *
 * Usage: npm run translate:check
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import frontMatter from 'hexo-front-matter';

import { protect, restore, verify, TOKEN_RE } from './lib/protect.mjs';
import { chunk } from './lib/chunk.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const POSTS = path.join(ROOT, 'source/_posts');

let failures = 0;
const fail = (file, msg) => {
  console.error(`  ✗ ${file}: ${msg}`);
  failures++;
};

const names = (await fs.readdir(POSTS)).filter(n => n.endsWith('.md')).sort();

console.log(`Checking ${names.length} post(s)\n`);

let totalSpans = 0;
let totalChunks = 0;

for (const name of names) {
  const raw = await fs.readFile(path.join(POSTS, name), 'utf8');
  const body = frontMatter.parse(raw)._content || '';
  if (!body.trim()) continue;

  const { text, slots } = protect(body);
  totalSpans += slots.length;

  // 1. Lossless round trip.
  const back = restore(text, slots);
  if (back !== body) {
    const at = firstDiff(back, body);
    fail(name, `round trip differs at offset ${at}\n      src: ${snippet(body, at)}\n      out: ${snippet(back, at)}`);
  }

  // 2. Nothing dangerous left in the text that would be sent.
  const leaks = [
    ['fenced code', /(^|\n)[ \t]*(`{3,}|~{3,})/],
    ['display math', /\$\$/],
    ['hexo tag', /\{%/],
    ['html tag', /<\/?[a-zA-Z][^>]*>/]
  ];
  for (const [what, re] of leaks) {
    if (re.test(text)) fail(name, `${what} was not protected`);
  }

  // 3. Chunking is lossless and never splits a placeholder.
  const chunks = chunk(text, { maxChars: 3500 });
  totalChunks += chunks.length;
  const rejoined = chunks.join('\n\n').replace(/\s+/g, ' ').trim();
  const flat = text.replace(/\s+/g, ' ').trim();
  if (rejoined !== flat) fail(name, 'chunking lost or reordered content');
  for (const c of chunks) {
    const opens = (c.match(/⟦/g) || []).length;
    const closes = (c.match(/⟧/g) || []).length;
    if (opens !== closes) fail(name, 'a chunk boundary split a placeholder');
  }

  // 4. verify() must reject a damaged translation.
  const tokens = text.match(TOKEN_RE) || [];
  if (tokens.length) {
    const dropped = text.replace(tokens[0], '');
    if (verify(text, dropped, slots).length === 0) {
      fail(name, 'verify() did not catch a dropped placeholder');
    }
    const duped = text.replace(tokens[0], tokens[0] + tokens[0]);
    if (verify(text, duped, slots).length === 0) {
      fail(name, 'verify() did not catch a duplicated placeholder');
    }
  }

  const flags = [];
  if (slots.length) flags.push(`${slots.length} spans`);
  flags.push(`${chunks.length} chunks`);
  console.log(`  ✓ ${name.padEnd(32)} ${flags.join(', ')}`);
}

/*
 * 5. Fixtures for spans the corpus does not exercise yet.
 *
 * The checks above are corpus-driven, which is the right default — but a
 * pattern no post uses yet is a pattern nothing tests. {% verse %} is the
 * case that matters most: it protects prose rather than code, so getting it
 * wrong does not throw, it just quietly machine-translates a poem.
 */
const NOTE_BLOCK = '{% note info %}\n这段说明是要翻译的。\n{% endnote %}';
const VERSE_A = '{% verse %}\n白髮三千丈\n緣愁似個長\n{% endverse %}';
const VERSE_B = '{% verse @蘇軾《水調歌頭》 %}\n明月幾時有\n{% endverse %}';
// The mode argument must not stop the block being protected — it is the
// form a quoted 詞話 paragraph takes, which is the longest thing here and
// the worst one to leak.
const VERSE_PROSE = '{% verse prose @王國維《人間詞話》 %}\n古今之成大事業、大學問者，必經過三種之境界。\n{% endverse %}';
const VERSE_LYRICS = '{% verse lyrics @示例作者《示例歌名》 %}\n第一行歌词\n第二行歌词\n\n下一节歌词\n{% endverse %}';

const fixtures = [
  ['a verse block', `前面一段。\n\n${VERSE_A}\n\n後面一段。`, ['白髮三千丈', '緣愁似個長']],
  ['a verse block with attribution', VERSE_B, ['明月幾時有', '蘇軾']],
  ['two verse blocks keep the prose between them', `${VERSE_A}\n\n中間这段要翻译。\n\n${VERSE_B}`, ['白髮三千丈', '明月幾時有']],
  ['a note block beside a verse block', `${NOTE_BLOCK}\n\n${VERSE_A}`, ['白髮三千丈']],
  ['a verse block in prose mode', VERSE_PROSE, ['古今之成大事業', '王國維']],
  ['prose and verse modes together', `${VERSE_PROSE}\n\n中間这段要翻译。\n\n${VERSE_A}`, ['古今之成大事業', '白髮三千丈']],
  ['horizontal lyrics with stanza breaks', VERSE_LYRICS, ['第一行歌词', '下一节歌词', '示例作者']],
  ['lyrics and vertical prose together', `${VERSE_LYRICS}\n\n中間这段要翻译。\n\n${VERSE_PROSE}`, ['第一行歌词', '古今之成大事業']]
];

for (const [what, source, hidden] of fixtures) {
  const { text, slots } = protect(source);

  if (restore(text, slots) !== source) fail(what, 'round trip differs');
  for (const line of hidden) {
    if (text.includes(line)) fail(what, `"${line}" would have been sent to the translator`);
  }
  console.log(`  ✓ ${what.padEnd(46)} ${slots.length} spans`);
}

// The prose *outside* a verse block must survive as translatable text —
// a greedy match would swallow it along with the poems on either side.
{
  const middle = '中間这段要翻译。';
  const { text } = protect(`${VERSE_A}\n\n${middle}\n\n${VERSE_B}`);
  if (!text.includes(middle)) fail('two verse blocks', 'the prose between them was swallowed too');
  const { text: noteText } = protect(NOTE_BLOCK);
  if (!noteText.includes('这段说明是要翻译的。')) fail('a note block', 'its body stopped being translatable');
}

console.log(`\n${totalSpans} protected spans, ${totalChunks} chunks total`);
if (failures) {
  console.error(`\n${failures} check(s) FAILED`);
  process.exit(1);
}
console.log('all checks passed');

function firstDiff(a, b) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return i;
  return n;
}
function snippet(s, at) {
  return JSON.stringify(s.slice(Math.max(0, at - 30), at + 40));
}
