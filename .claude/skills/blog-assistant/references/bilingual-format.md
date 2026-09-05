# Bilingual Guide

## The format this file used to describe is gone

The blog used to keep both languages in one file:

```html
<div class="lang-content" data-lang="zh"> …Chinese… </div>
<div class="lang-content" data-lang="en"> …English… </div>
```

…with a floating button toggling `display`. That was migrated away.
`tools/strip-lang-blocks.mjs` was written to unwrap those blocks: it kept the
`zh` contents, dropped the `en` block, and removed both wrappers. No post
contains them any more.

**Do not reintroduce it.** If a user asks for the side-by-side toggle, explain
that the whole site is now served in both languages and a per-post toggle
would be putting two languages back into one page while `/en/` already exists.
(One dead CSS rule survives at `themes/kz/source/css/_post.styl:347`; it
styles nothing.)

## How it works now

Posts are written in Chinese and stay Chinese. English versions are generated
ahead of time into `i18n/en/` as real files and committed. The theme then
mirrors the **entire** site under `/en/` — posts, indexes, archives,
taxonomies and standalone pages — so the language switcher is on every page
and never dead-ends. A build never calls an API; it only reads what is on
disk.

```
source/_posts/Note_learn_rl.md   ->  i18n/en/Note_learn_rl.md
source/about/index.md            ->  i18n/en/pages/about.md
source/_data/gallery.yml         ->  i18n/en/data/gallery.yml
```

`i18n.entry_language: en` in `_config.kz.yml` makes the site open in English.
It changes links and the landing page's language only — Chinese keeps the
canonical root URLs, so no existing link breaks.

## Commands

```sh
npm run translate:status   # what is translated / stale / frozen
npm run translate:dry      # plan + cost estimate, no API calls
npm run translate          # translate what changed
npm run translate:check    # placeholder round-trip tests, no API key needed
```

It is incremental at two levels: a post whose source is unchanged is skipped
on its `source_hash` without an API call, and inside a changed post only the
chunks that actually moved are re-translated (cache in `.cache/translate/`).

## Reviewing a translation

Generated files carry `reviewed: false`. Setting `reviewed: true` freezes that
file — `npm run translate` will never overwrite it again.

The case worth watching is a file you froze whose Chinese source was later
edited. `translate:status` reports those as **stale** rather than letting them
pass as current. Re-review by hand, or re-translate with `--force-reviewed`,
which discards your edits.

## The API key

Translation needs `DEEPSEEK_API_KEY`, read from the gitignored `.env`
(`.env.example` is the committed template). An exported shell variable or a CI
secret takes precedence over the file.

**Never** paste the key into the conversation, into a tracked file, or into a
commit. The tooling logs variable *names* loaded from `.env`, never values.
`hexo generate` needs no secret at all, so deploys do not have one configured.

## What is protected during translation

`tools/translate.mjs` hides code, formulas, Hexo tags, raw HTML and URLs
behind opaque placeholders and **verifies every one survived** before writing
a file — a dropped placeholder fails the post rather than silently corrupting
a formula. If you touch `tools/lib/`, run `npm run translate:check`, which
tests exactly that and needs no API key.

Terminology is steered by `tools/glossary.yml`. Fixing a recurring bad
translation there and re-running is usually better than hand-editing the
output, which the next run may overwrite unless you also set `reviewed: true`.

## A section with no translation

The mirror is complete on purpose: a section with a translation file uses it,
and a section without one mirrors its source body — same text, right language
shell, correct route. A reader in English never gets dropped back into Chinese
mid-navigation. The only page with no switcher is the landing page, which
belongs to no language.
