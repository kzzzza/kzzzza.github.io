#!/usr/bin/env node
/**
 * Build-time translation for the "kz" theme.
 *
 * Reads the Chinese content in source/, translates it with DeepSeek, and
 * writes English counterparts to i18n/en/. The theme generator turns those
 * into real static pages under /en/ — nothing here touches the rendering
 * path, and a site with no translations still builds.
 *
 * Three kinds of content, one cache and one set of rules:
 *
 *   posts   source/_posts/*.md   -> i18n/en/*.md
 *   pages   source/<page>.md     -> i18n/en/pages/<page>.md
 *   data    source/_data/*.yml   -> i18n/en/data/*.yml   (gallery captions)
 *
 * Design notes:
 *   - Code, formulas, Hexo tags, raw HTML and URLs are lifted out behind
 *     opaque placeholders before the text is sent, and every placeholder is
 *     verified on the way back. A dropped placeholder is a hard failure, not
 *     a warning — silently mangling a formula is worse than not translating.
 *   - Work is cached per chunk, keyed by the chunk's own content, so editing
 *     one paragraph re-translates one chunk.
 *   - `reviewed: true` in an output file freezes it. Human edits always win.
 *   - `translate: false` in a source document's front matter skips it, and
 *     with no output file the theme emits no /en/ copy of it either.
 *
 * Usage:
 *   cp .env.example .env && $EDITOR .env   # set DEEPSEEK_API_KEY
 *   node tools/translate.mjs --status      # what is translated / stale / frozen
 *   node tools/translate.mjs --dry-run     # plan + cost estimate, no API calls
 *   node tools/translate.mjs               # translate what changed
 *   node tools/translate.mjs --force       # ignore the cache/hash
 *   node tools/translate.mjs --only rl     # filename substring filter
 *   node tools/translate.mjs --only pages/ # just the standalone pages
 *
 * Updating after editing a post is just `npm run translate`: unchanged posts
 * are skipped by their `source_hash`, and within a changed post only the
 * chunks whose text actually moved miss the cache and cost anything.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import process from 'node:process';
import yaml from 'js-yaml';
import frontMatter from 'hexo-front-matter';

import { protect, restore, verify } from './lib/protect.mjs';
import { chunk } from './lib/chunk.mjs';
import { DeepSeek, isPeak, priceOf } from './lib/deepseek.mjs';
import { loadEnv } from './lib/env.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

// Secrets and tuning live in .env (gitignored; see .env.example). Anything
// already exported in the shell or injected by CI wins over that file.
const env = loadEnv(ROOT);
const SOURCE = path.join(ROOT, 'source');
const POSTS = path.join(SOURCE, '_posts');
const GALLERY_DATA = path.join(SOURCE, '_data/gallery.yml');
const CACHE = path.join(ROOT, '.cache/translate');

// Bump when the prompt changes so stale cache entries are not reused.
const PROMPT_VERSION = 'v1';

/* ---------------------------------------------------------------- */

const args = process.argv.slice(2);
const flag = n => args.includes(n);
const opt = (n, d) => {
  const i = args.indexOf(n);
  return i === -1 ? d : args[i + 1];
};

const DRY = flag('--dry-run') || flag('--status');
const STATUS = flag('--status');
const FORCE = flag('--force');
const FORCE_REVIEWED = flag('--force-reviewed');
const ONLY = opt('--only', null);
const LIMIT = Number(opt('--limit', 0)) || 0;
// Precedence for tunables: CLI flag > .env / shell > built-in default.
const CONCURRENCY = Number(opt('--concurrency', process.env.TRANSLATE_CONCURRENCY)) || 3;
const MAX_CHARS = Number(opt('--max-chars', process.env.TRANSLATE_MAX_CHARS)) || 3500;

/* ---------------------------------------------------------------- */

async function readYaml(file, fallback = {}) {
  try {
    return yaml.load(await fs.readFile(file, 'utf8')) || fallback;
  } catch {
    return fallback;
  }
}

async function loadConfig() {
  const site = await readYaml(path.join(ROOT, '_config.yml'));
  const theme = site.theme || 'kz';
  const themeDefaults = await readYaml(path.join(ROOT, 'themes', theme, '_config.yml'));
  const siteOverride = await readYaml(path.join(ROOT, `_config.${theme}.yml`));
  const i18n = Object.assign({}, themeDefaults.i18n, siteOverride.i18n);
  return {
    theme,
    source_language: i18n.source_language || 'zh-CN',
    target_language: i18n.target_language || 'en',
    translations_dir: i18n.translations_dir || 'i18n',
    mode: i18n.mode || 'single'
  };
}

const sha = s => crypto.createHash('sha256').update(s).digest('hex');

/* ---------------------------------------------------------------- */

function systemPrompt(glossary, targetName) {
  const terms = Object.entries(glossary)
    .map(([zh, en]) => `  ${zh} → ${en}`)
    .join('\n');

  return `You are a professional technical translator. You translate Simplified Chinese technical blog posts into natural, idiomatic ${targetName} for a technical audience (robotics, reinforcement learning, control theory, developer tooling).

Follow these rules exactly:

1. Output ONLY the translation. No preamble, no commentary, no wrapping code fence.
2. Preserve the Markdown structure exactly: heading levels, list markers and their nesting depth, blockquote markers, table pipes, emphasis markers, footnotes, and the blank lines between blocks.
3. Tokens shaped like ⟦0⟧, ⟦17⟧ are protected placeholders standing in for code, formulas, HTML and URLs. Reproduce every placeholder EXACTLY as it appears — same digits, same count, same relative order. Never translate, renumber, merge, drop, duplicate or invent one. This rule outranks fluency: if keeping a placeholder in place makes the sentence awkward, keep the placeholder anyway.
4. Do not translate proper nouns, product names, library names, command names, file paths, or author names in citations.
5. Translate meaning, not words. Chinese technical prose is often more compressed than English; expand only as much as clarity requires, and never add information that is not in the source.
6. Keep the author's register: direct, concise, first person where the original is first person. Do not add hedges, disclaimers, or summary sentences the author did not write.
7. Text that is already ${targetName} stays exactly as it is.
${terms ? `\nUse these translations for the following terms, consistently:\n${terms}\n` : ''}`;
}

async function translateChunk(client, system, text, label, hint) {
  const ask = extra =>
    client.complete({
      system,
      user: [hint, extra, text].filter(Boolean).join('\n\n---\n\n'),
      maxTokens: Math.min(16384, Math.max(2048, text.length * 3))
    });

  // An empty answer to non-empty input is a failure, not a translation.
  // Left unchecked it caches as "" and silently blanks a title or a section
  // — the quietest way this pipeline could corrupt the site.
  const check = out =>
    !out.trim() && text.trim()
      ? ['the model returned nothing']
      : verify(text, out, []);

  let out = (await ask()).trim();
  let problems = check(out);

  if (problems.length) {
    // One corrective retry, naming the exact failure.
    const reminder = problems[0] === 'the model returned nothing'
      ? 'Your previous attempt returned an empty response. Translate the text below and output the translation, nothing else.'
      : 'Your previous attempt did not reproduce the ⟦n⟧ placeholders correctly:\n' +
        problems.map(p => '- ' + p).join('\n') +
        '\nTranslate the text again and reproduce every placeholder exactly once, in order.';
    out = (await ask(reminder)).trim();
    problems = check(out);
  }

  if (problems.length) {
    throw new Error(`${label}: ` + problems.join('\n    '));
  }
  return out;
}

/* ---------------------------------------------------------------- */

/** Is this chunk already translated? Used by --status / --dry-run. */
async function isCached(key) {
  try {
    await fs.access(path.join(CACHE, key + '.txt'));
    return true;
  } catch {
    return false;
  }
}

/** Rough token count: one per CJK char, one per four other chars. */
function estimateTokens(text) {
  const cjk = (String(text).match(/[\u4e00-\u9fff]/g) || []).length;
  return cjk + Math.ceil((String(text).length - cjk) / 4);
}

async function cached(key, produce) {
  const file = path.join(CACHE, key + '.txt');
  try {
    return { text: await fs.readFile(file, 'utf8'), hit: true };
  } catch { /* miss */ }
  const text = await produce();
  if (text !== '') {
    await fs.mkdir(CACHE, { recursive: true });
    await fs.writeFile(file, text, 'utf8');
  }
  return { text, hit: false };
}

async function pool(items, limit, worker) {
  const out = new Array(items.length);
  let i = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return out;
}

/* ---------------------------------------------------------------- */

/** Every markdown file under source/ that is not a post, draft or data file. */
async function findPages(dir) {
  const out = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('_') || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await findPages(full)));
    else if (entry.name.endsWith('.md')) out.push(full);
  }
  return out;
}

/** `source/about/index.md` -> `about`;  `source/notes/x.md` -> `notes/x` */
function pageKey(absolute) {
  return path
    .relative(SOURCE, absolute)
    .split(path.sep)
    .join('/')
    .replace(/\.md$/i, '')
    .replace(/\/index$/i, '');
}

/**
 * Is there anything left to translate once code and markup are behind
 * placeholders? A page that answers no is markup, not prose — the gallery
 * is one big <script>, the links page is empty front matter — and sending
 * it would spend money to risk the model rewriting code.
 */
function hasSourceText(text, sourceLanguage) {
  const bare = String(text).replace(/⟦\d+⟧/g, '');
  if (/^zh/i.test(sourceLanguage)) return /[㐀-䶿一-鿿]/.test(bare);
  return /\S/.test(bare);
}

/* ---------------------------------------------------------------- */

/**
 * Translate a list of short strings in one request.
 *
 * Album titles and photo captions are far too small to be worth a request
 * each, and they carry no Markdown, so the placeholder machinery is not
 * needed. They go out as a numbered list and the numbering is the contract:
 * every index must come back exactly once, or the batch fails.
 */
function parseNumbered(out, n) {
  const found = new Map();
  for (const line of String(out).split(/\r?\n/)) {
    const m = /^\s*(\d+)\s*[.、)]\s*(.*\S)\s*$/.exec(line);
    if (!m) continue;
    const i = Number(m[1]);
    if (i >= 1 && i <= n && !found.has(i)) found.set(i, m[2]);
  }
  return found;
}

async function translateStrings(client, system, list, label) {
  const numbered = list.map((s, i) => `${i + 1}. ${s}`).join('\n');
  const instruction =
    `Translate each of the ${list.length} numbered items below. They are photo-album ` +
    'titles, album descriptions and photo captions for a personal blog.\n' +
    `Output exactly ${list.length} lines. Each line must begin with the same number ` +
    'followed by ". ". Do not merge, split, reorder, renumber or omit any item, and ' +
    'do not add commentary. Keep captions short, and keep dates and proper nouns as ' +
    'they are.';

  const ask = extra =>
    client.complete({
      system,
      user: (extra ? extra + '\n\n' : '') + instruction + '\n\n' + numbered,
      maxTokens: Math.min(8192, Math.max(1024, numbered.length * 4))
    });

  let found = parseNumbered(await ask(), list.length);

  if (found.size !== list.length) {
    const missing = list.map((_, i) => i + 1).filter(i => !found.has(i));
    found = parseNumbered(
      await ask(
        `Your previous attempt returned ${found.size} of ${list.length} items` +
        (missing.length ? ` (missing ${missing.join(', ')})` : '') +
        '. Return every item exactly once, numbered as given.'
      ),
      list.length
    );
  }

  if (found.size !== list.length) {
    throw new Error(`${label}: got ${found.size} of ${list.length} strings back`);
  }
  return list.map((_, i) => found.get(i + 1));
}

/* ---------------------------------------------------------------- */

/**
 * The gallery's translatable strings, in a fixed order, alongside enough
 * identity (`cover`, `src`) for the theme to pair a translation back to the
 * photo it belongs to. Reordering the album file therefore cannot shuffle
 * captions onto the wrong images.
 */
function collectGallery(data) {
  const slots = [];
  const shape = { albums: [] };

  for (const album of data.albums || []) {
    // Keys are declared up front so the written file reads in the same
    // order as the source, rather than in the order slots happen to fill.
    const outAlbum = { cover: album.cover, name: '', description: '', photos: [] };
    shape.albums.push(outAlbum);
    slots.push({ set: v => { outAlbum.name = v; }, value: album.name || '' });
    slots.push({ set: v => { outAlbum.description = v; }, value: album.description || '' });
    for (const photo of album.photos || []) {
      const outPhoto = { src: photo.src };
      outAlbum.photos.push(outPhoto);
      slots.push({ set: v => { outPhoto.caption = v; }, value: photo.caption || '' });
    }
  }
  return { slots, shape };
}

async function translateGallery(ctx) {
  const { client, system, promptKey, cfg, outDir, model } = ctx;
  const src = await readYaml(GALLERY_DATA, null);
  if (!src || !Array.isArray(src.albums)) return null;

  const { slots, shape } = collectGallery(src);
  const label = 'data/gallery.yml';
  const outFile = path.join(outDir, 'data/gallery.yml');

  // Only strings that still hold source-language text are sent; the rest
  // (`Wallpaper 1`, `taste`) are already English and pass through untouched.
  const todoIdx = slots
    .map((s, i) => i)
    .filter(i => hasSourceText(slots[i].value, cfg.source_language));

  const hash = sha(promptKey + '|gallery|' + JSON.stringify(slots.map(s => s.value)));

  let existing = null;
  try {
    existing = yaml.load(await fs.readFile(outFile, 'utf8'));
  } catch { /* not translated yet */ }

  const sourceMoved = existing ? existing.source_hash !== hash : true;

  if (existing && existing.reviewed === true && !FORCE_REVIEWED) {
    return { label, skipped: true, stale: sourceMoved };
  }
  if (existing && !sourceMoved && !FORCE) {
    return { label, skipped: true, unchanged: true };
  }
  if (!todoIdx.length) {
    return { label, skipped: true, empty: true };
  }

  const payload = todoIdx.map(i => slots[i].value);
  const key = sha(promptKey + '|strings|' + payload.join('\n'));
  const alreadyCached = await isCached(key);

  const report = {
    label,
    strings: slots.length,
    sending: payload.length,
    requests: alreadyCached ? 0 : 1,
    verdict: existing ? 'source changed' : 'not translated yet'
  };

  if (DRY) {
    report.est = alreadyCached
      ? 0
      : priceOf(model, {
          prompt_tokens: estimateTokens(system) + estimateTokens(payload.join('\n')),
          completion_tokens: estimateTokens(payload.join('\n'))
        });
    return report;
  }

  const { text, hit } = await cached(key, async () =>
    (await translateStrings(client, system, payload, label)).join('\n')
  );
  const lines = text.split('\n');
  if (lines.length !== payload.length) {
    throw new Error(`${label}: cached batch has ${lines.length} lines, expected ${payload.length}`);
  }

  // Untranslated slots keep their source value, so the output file is
  // always complete and the theme never has to fall back per-string.
  slots.forEach(s => s.set(s.value));
  todoIdx.forEach((slotIndex, n) => slots[slotIndex].set(lines[n]));

  const head = {
    source: path.relative(ROOT, GALLERY_DATA),
    source_hash: hash,
    lang: cfg.target_language,
    translator: `deepseek/${model}`,
    translated_at: new Date().toISOString().slice(0, 10),
    reviewed: false
  };

  await fs.mkdir(path.dirname(outFile), { recursive: true });
  await fs.writeFile(
    outFile,
    '# Generated by tools/translate.mjs — edit and set `reviewed: true` to freeze.\n' +
    '# Only the strings are translated; `cover` and `src` are identity, used to\n' +
    '# pair each translation back to its album and photo.\n\n' +
    yaml.dump(Object.assign(head, shape), { lineWidth: 100 }),
    'utf8'
  );

  return Object.assign(report, { wrote: outFile, hit, requests: hit ? 0 : 1 });
}

/* ---------------------------------------------------------------- */

async function main() {
  const cfg = await loadConfig();
  const outDir = path.join(ROOT, cfg.translations_dir, cfg.target_language);
  const glossary = await readYaml(path.join(ROOT, 'tools/glossary.yml'), {});
  const targetName = cfg.target_language === 'en' ? 'English' : cfg.target_language;

  if (cfg.mode !== 'bilingual') {
    console.log(`i18n.mode is "${cfg.mode}" — nothing to translate. Set it to "bilingual" in _config.${cfg.theme}.yml.`);
    return;
  }

  const system = systemPrompt(glossary, targetName);
  const promptKey = sha(PROMPT_VERSION + system);
  const model = process.env.DEEPSEEK_MODEL || 'deepseek-v4-pro';

  /* ---- What there is to translate --------------------------
   * Posts keep their filename. Pages go one level down so a page called
   * `about` can never collide with a post called `about`.
   */
  let units = [];

  for (const name of (await fs.readdir(POSTS)).filter(n => n.endsWith('.md')).sort()) {
    units.push({
      kind: 'post',
      label: name,
      src: path.join(POSTS, name),
      out: path.join(outDir, name)
    });
  }

  for (const full of (await findPages(SOURCE)).sort()) {
    const key = pageKey(full);
    units.push({
      kind: 'page',
      label: `pages/${key}.md`,
      src: full,
      out: path.join(outDir, 'pages', key + '.md')
    });
  }

  if (ONLY) units = units.filter(u => u.label.includes(ONLY));
  if (LIMIT) units = units.slice(0, LIMIT);
  const wantGallery = !ONLY || 'data/gallery.yml'.includes(ONLY);

  if (!DRY && !process.env.DEEPSEEK_API_KEY) {
    console.error('DEEPSEEK_API_KEY is not set.\n');
    console.error('  cp .env.example .env   then fill in DEEPSEEK_API_KEY');
    console.error('  (.env is gitignored; an exported shell variable also works)\n');
    console.error('Run with --dry-run to see the plan without an API key.');
    process.exit(1);
  }

  const client = DRY
    ? null
    : new DeepSeek({
        apiKey: process.env.DEEPSEEK_API_KEY,
        model,
        baseUrl: process.env.DEEPSEEK_BASE_URL,
        log: m => console.log(`    ${m}`)
      });

  await fs.mkdir(outDir, { recursive: true });

  // Report which variables came from .env — names only, never values.
  if (env.found && env.applied.length) {
    console.log(`loaded from ${path.basename(env.file)}: ${env.applied.join(', ')}`);
  }
  console.log(
    `${DRY ? '[dry run] ' : ''}${cfg.source_language} → ${cfg.target_language}` +
    `${DRY ? '' : `  ·  ${model}  ·  ${isPeak() ? 'PEAK' : 'off-peak'} pricing`}\n`
  );

  let translated = 0, skipped = 0, failed = 0, chunkTotal = 0, chunkCached = 0, estCost = 0;
  let total = units.length;
  const reviewedStale = [];

  for (const unit of units) {
    const raw = await fs.readFile(unit.src, 'utf8');
    const parsed = frontMatter.parse(raw);

    if (parsed.hide === true) {
      console.log(`— ${unit.label}  (hidden)`);
      skipped++;
      continue;
    }

    // `translate: false` opts one document out and leaves everything else
    // about it alone. `hide` was the only existing way to keep a post out
    // of here, and it also takes the post off every listing on the site —
    // the wrong price for "this one stays in Chinese". With no
    // i18n/en/<name>.md the mirror emits no /en/ copy and kz_alternate()
    // returns null, so the language switcher drops off that page by
    // itself; nothing in the theme has to know.
    if (parsed.translate === false) {
      console.log(`— ${unit.label}  (translate: false)`);
      skipped++;
      continue;
    }

    const body = parsed._content || '';
    const { text: protectedBody, slots } = protect(body);

    // Markup-only pages (the gallery, the empty links page) are not content.
    // Their translatable strings, if any, live in source/_data.
    if (unit.kind === 'page' && !hasSourceText(protectedBody, cfg.source_language)) {
      if (STATUS) console.log(`— ${unit.label}  (markup only, nothing to translate)`);
      total--;
      continue;
    }

    const hash = sha(promptKey + '\n' + (parsed.title || '') + '\n' + body);

    let existing = null;
    try {
      existing = frontMatter.parse(await fs.readFile(unit.out, 'utf8'));
    } catch { /* not translated yet */ }

    const sourceMoved = existing ? existing.source_hash !== hash : true;

    if (existing && existing.reviewed === true && !FORCE_REVIEWED) {
      if (sourceMoved) {
        // The important case: a proof-read translation whose source has since
        // been edited. Freezing it is correct — silently letting it look
        // current is not.
        console.log(`⚠ ${unit.label}  (reviewed, but THE SOURCE HAS CHANGED — translation is stale)`);
        reviewedStale.push(unit.label);
      } else {
        console.log(`— ${unit.label}  (reviewed, up to date)`);
      }
      skipped++;
      continue;
    }
    if (existing && !sourceMoved && !FORCE) {
      console.log(`— ${unit.label}  (unchanged)`);
      skipped++;
      continue;
    }

    const chunks = chunk(protectedBody, { maxChars: MAX_CHARS });

    // Work out what will actually cost money: chunks already in the cache are
    // free, so a one-paragraph edit is one request, not a whole document.
    const titleKey = parsed.title ? sha(promptKey + '|title2|' + parsed.title) : null;
    const chunkKeys = chunks.map(c => sha(promptKey + '|' + c));
    const allKeys = titleKey ? [titleKey, ...chunkKeys] : chunkKeys;
    const cachedFlags = await Promise.all(allKeys.map(isCached));
    const cachedNow = cachedFlags.filter(Boolean).length;
    const todo = allKeys.length - cachedNow;

    chunkTotal += todo;
    if (DRY) {
      const pending = chunks.filter((_, i) => !cachedFlags[titleKey ? i + 1 : i]);
      const inTok = pending.reduce((n, c) => n + estimateTokens(system) + estimateTokens(c), 0);
      const outTok = pending.reduce((n, c) => n + estimateTokens(c), 0);
      estCost += priceOf(model, { prompt_tokens: inTok, completion_tokens: outTok });
    }

    const verdict = existing ? 'source changed' : 'not translated yet';
    console.log(
      `▸ ${unit.label}  (${verdict})  ${body.length} chars → ` +
      `${chunks.length} chunk(s)${titleKey ? ' + title' : ''}, ` +
      `${cachedNow}/${allKeys.length} cached, ${todo} to translate`
    );

    if (DRY) continue;

    try {
      const titleOut = parsed.title
        ? (await cached(sha(promptKey + '|title2|' + parsed.title), () =>
            translateChunk(
              client, system, parsed.title, `${unit.label} (title)`,
              'The text below is the title of a blog post or page. Translate it as a ' +
              'title: keep it short, no trailing punctuation, no quotation marks, and ' +
              'output the title alone.'
            )
          ))
        : { text: '', hit: false };
      if (titleOut.hit) chunkCached++;

      const results = await pool(chunks, CONCURRENCY, async (c, i) => {
        const r = await cached(sha(promptKey + '|' + c), () =>
          translateChunk(client, system, c, `${unit.label} chunk ${i + 1}/${chunks.length}`)
        );
        if (r.hit) chunkCached++;
        return r.text;
      });

      const joined = results.join('\n\n');
      const finalBody = restore(joined, slots);

      const head = {
        source: path.relative(ROOT, unit.src),
        source_hash: hash,
        title: titleOut.text || parsed.title || path.basename(unit.src),
        lang: cfg.target_language,
        translator: `deepseek/${model}`,
        translated_at: new Date().toISOString().slice(0, 10),
        // Flip to true after you proof-read; the translator will then leave
        // this file alone even when the source changes.
        reviewed: false
      };

      await fs.mkdir(path.dirname(unit.out), { recursive: true });
      await fs.writeFile(
        unit.out,
        '---\n' + yaml.dump(head, { lineWidth: 100 }) + '---\n\n' + finalBody.trim() + '\n',
        'utf8'
      );
      console.log(`  ✓ ${path.relative(ROOT, unit.out)}`);
      translated++;
    } catch (err) {
      console.error(`  ✗ ${unit.label}: ${err.message}`);
      console.error('    left untranslated — the previous output, if any, is untouched');
      failed++;
    }
  }

  /* ---- Data files ------------------------------------------ */
  if (wantGallery) {
    try {
      const g = await translateGallery({ client, system, promptKey, cfg, outDir, model });
      if (g) {
        total++;
        if (g.skipped) {
          skipped++;
          if (g.stale) {
            console.log(`⚠ ${g.label}  (reviewed, but THE SOURCE HAS CHANGED — translation is stale)`);
            reviewedStale.push(g.label);
          } else if (g.empty) {
            console.log(`— ${g.label}  (nothing to translate)`);
          } else {
            console.log(`— ${g.label}  (unchanged)`);
          }
        } else {
          chunkTotal += g.requests;
          estCost += g.est || 0;
          console.log(
            `▸ ${g.label}  (${g.verdict})  ${g.strings} string(s), ` +
            `${g.sending} to translate, ${g.requests} request(s)`
          );
          if (!DRY) {
            if (g.hit) chunkCached++;
            console.log(`  ✓ ${path.relative(ROOT, g.wrote)}`);
            translated++;
          }
        }
      }
    } catch (err) {
      console.error(`  ✗ data/gallery.yml: ${err.message}`);
      failed++;
      total++;
    }
  }

  console.log('');
  if (reviewedStale.length) {
    console.log(
      `${reviewedStale.length} reviewed translation(s) are stale: ${reviewedStale.join(', ')}`
    );
    console.log('  Re-review by hand, or re-translate with --force-reviewed (discards your edits).\n');
  }

  if (STATUS) {
    console.log(
      `${total - skipped} need work · ${skipped} up to date/frozen/hidden · ` +
      `${reviewedStale.length} reviewed-but-stale`
    );
    return;
  }
  if (DRY) {
    console.log(
      `Would translate ${total - skipped} document(s) in ${chunkTotal} request(s) ` +
      `(cached chunks are free).`
    );
    console.log(`Estimated cost ≈ $${estCost.toFixed(4)} at ${isPeak() ? 'peak' : 'off-peak'} rates.`);
    console.log('Re-run without --dry-run to execute.');
    return;
  }

  const u = client.usage;
  console.log(`translated ${translated}   skipped ${skipped}   failed ${failed}`);
  console.log(
    `requests ${u.requests}  (cache hits ${chunkCached})   ` +
    `in ${u.prompt_tokens.toLocaleString()} tok   out ${u.completion_tokens.toLocaleString()} tok`
  );
  console.log(`cost ≈ $${u.cost.toFixed(4)}`);
  if (failed) process.exitCode = 1;
}

main().catch(err => {
  console.error(err.stack || String(err));
  process.exit(1);
});
