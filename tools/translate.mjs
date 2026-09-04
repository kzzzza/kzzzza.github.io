#!/usr/bin/env node
/**
 * Build-time translation for the "kz" theme.
 *
 * Reads the Chinese posts in source/_posts, translates them with DeepSeek,
 * and writes English counterparts to i18n/en/. The theme generator turns
 * those into real static pages under /en/ — nothing here touches the
 * rendering path, and a site with no translations still builds.
 *
 * Design notes:
 *   - Code, formulas, Hexo tags, raw HTML and URLs are lifted out behind
 *     opaque placeholders before the text is sent, and every placeholder is
 *     verified on the way back. A dropped placeholder is a hard failure, not
 *     a warning — silently mangling a formula is worse than not translating.
 *   - Work is cached per chunk, keyed by the chunk's own content, so editing
 *     one paragraph re-translates one chunk.
 *   - `reviewed: true` in an output file freezes it. Human edits always win.
 *
 * Usage:
 *   cp .env.example .env && $EDITOR .env   # set DEEPSEEK_API_KEY
 *   node tools/translate.mjs --status      # what is translated / stale / frozen
 *   node tools/translate.mjs --dry-run     # plan + cost estimate, no API calls
 *   node tools/translate.mjs               # translate what changed
 *   node tools/translate.mjs --force       # ignore the cache/hash
 *   node tools/translate.mjs --only rl     # filename substring filter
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
const POSTS = path.join(ROOT, 'source/_posts');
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

async function translateChunk(client, system, text, label) {
  const ask = extra =>
    client.complete({
      system,
      user: extra ? `${extra}\n\n---\n\n${text}` : text,
      maxTokens: Math.min(16384, Math.max(2048, text.length * 3))
    });

  let out = (await ask()).trim();
  let problems = verify(text, out, []);

  if (problems.length) {
    // One corrective retry, naming the exact failure.
    const reminder =
      'Your previous attempt did not reproduce the ⟦n⟧ placeholders correctly:\n' +
      problems.map(p => '- ' + p).join('\n') +
      '\nTranslate the text again and reproduce every placeholder exactly once, in order.';
    out = (await ask(reminder)).trim();
    problems = verify(text, out, []);
  }

  if (problems.length) {
    throw new Error(`${label}: placeholder check failed\n    ` + problems.join('\n    '));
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
  await fs.mkdir(CACHE, { recursive: true });
  await fs.writeFile(file, text, 'utf8');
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

  let names = (await fs.readdir(POSTS)).filter(n => n.endsWith('.md')).sort();
  if (ONLY) names = names.filter(n => n.includes(ONLY));
  if (LIMIT) names = names.slice(0, LIMIT);

  const model = process.env.DEEPSEEK_MODEL || 'deepseek-v4-pro';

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
  const reviewedStale = [];

  for (const name of names) {
    const srcPath = path.join(POSTS, name);
    const raw = await fs.readFile(srcPath, 'utf8');
    const parsed = frontMatter.parse(raw);

    if (parsed.hide === true) {
      console.log(`— ${name}  (hidden)`);
      skipped++;
      continue;
    }

    const body = parsed._content || '';
    const hash = sha(promptKey + '\n' + (parsed.title || '') + '\n' + body);
    const outPath = path.join(outDir, name);

    let existing = null;
    try {
      existing = frontMatter.parse(await fs.readFile(outPath, 'utf8'));
    } catch { /* not translated yet */ }

    const sourceMoved = existing ? existing.source_hash !== hash : true;

    if (existing && existing.reviewed === true && !FORCE_REVIEWED) {
      if (sourceMoved) {
        // The important case: a proof-read translation whose source has since
        // been edited. Freezing it is correct — silently letting it look
        // current is not.
        console.log(`⚠ ${name}  (reviewed, but THE SOURCE HAS CHANGED — translation is stale)`);
        reviewedStale.push(name);
      } else {
        console.log(`— ${name}  (reviewed, up to date)`);
      }
      skipped++;
      continue;
    }
    if (existing && !sourceMoved && !FORCE) {
      console.log(`— ${name}  (unchanged)`);
      skipped++;
      continue;
    }

    const { text: protectedBody, slots } = protect(body);
    const chunks = chunk(protectedBody, { maxChars: MAX_CHARS });

    // Work out what will actually cost money: chunks already in the cache are
    // free, so a one-paragraph edit is one request, not a whole document.
    const titleKey = parsed.title ? sha(promptKey + '|title|' + parsed.title) : null;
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
      `▸ ${name}  (${verdict})  ${body.length} chars → ` +
      `${chunks.length} chunk(s)${titleKey ? ' + title' : ''}, ` +
      `${cachedNow}/${allKeys.length} cached, ${todo} to translate`
    );

    if (DRY) continue;

    try {
      const titleOut = parsed.title
        ? (await cached(sha(promptKey + '|title|' + parsed.title), () =>
            translateChunk(client, system, parsed.title, `${name} (title)`)
          ))
        : { text: '', hit: false };
      if (titleOut.hit) chunkCached++;

      const results = await pool(chunks, CONCURRENCY, async (c, i) => {
        const r = await cached(sha(promptKey + '|' + c), () =>
          translateChunk(client, system, c, `${name} chunk ${i + 1}/${chunks.length}`)
        );
        if (r.hit) chunkCached++;
        return r.text;
      });

      const joined = results.join('\n\n');
      const finalBody = restore(joined, slots);

      const head = {
        source: path.relative(ROOT, srcPath),
        source_hash: hash,
        title: titleOut.text || parsed.title || name,
        lang: cfg.target_language,
        translator: `deepseek/${model}`,
        translated_at: new Date().toISOString().slice(0, 10),
        // Flip to true after you proof-read; the translator will then leave
        // this file alone even when the source changes.
        reviewed: false
      };

      await fs.writeFile(
        outPath,
        '---\n' + yaml.dump(head, { lineWidth: 100 }) + '---\n\n' + finalBody.trim() + '\n',
        'utf8'
      );
      console.log(`  ✓ ${path.relative(ROOT, outPath)}`);
      translated++;
    } catch (err) {
      console.error(`  ✗ ${name}: ${err.message}`);
      console.error('    left untranslated — the previous output, if any, is untouched');
      failed++;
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
      `${names.length - skipped} need work · ${skipped} up to date/frozen/hidden · ` +
      `${reviewedStale.length} reviewed-but-stale`
    );
    return;
  }
  if (DRY) {
    console.log(
      `Would translate ${names.length - skipped} post(s) in ${chunkTotal} request(s) ` +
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
