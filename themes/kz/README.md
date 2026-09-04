# hexo-theme-kz

Monochrome, line-and-ASCII personal theme for Hexo. Amber accent, serif
body copy, monospace structure.

Four things make it what it is:

1. **A landing page that is only a landing page.** `/` is one fixed
   viewport — avatar, one line of intro, an index of destinations. It
   does not scroll. The post list lives at `/posts/`.
2. **An ASCII avatar that dissolves into the photo.** Sampled at runtime
   from the same `<img>` the page already loads. Hover brings the ASCII
   back.
3. **A Sa(x) scroll indicator.** The main lobe of a sinc curve tracks
   scroll position; amplitude is `A(v) + A_0`, so the waveform is
   legible at rest and opens up with scroll speed, ringing down when you
   stop. No thumb — the main lobe is the indicator. Draggable, so it is
   still a scrollbar.
4. **`kz-sh`, a simulated shell.** Press `` ` `` or `Ctrl+K` anywhere.
   Real pipes, globs, tab completion and ghost suggestions over a
   build-time snapshot of the site's content.
5. **Optional bilingual mode.** Posts stay in one language; machine
   translations are generated ahead of time into real static pages under
   `/<lang>/`, cross-linked by hreflang. Off by default — a monolingual
   site just picks its UI language and never thinks about it.

## Install

```yaml
# _config.yml
theme: kz
index_generator:
  path: 'posts'     # the landing page takes over /
```

Create `source/index.md`:

```yaml
---
layout: home
title: ''
---
```

Put site-specific values in `_config.kz.yml` at the site root. Hexo
merges it over `themes/kz/_config.yml`, so this directory stays
upgradable — never edit the theme's own `_config.yml` for your content.

## Requirements

- `hexo-renderer-ejs` — templates
- `hexo-renderer-stylus` — styles (`hexo-config()` reads theme config)
- `hexo-pagination` — used by the index generator

## Configuration

See `_config.yml`; every key is commented. The ones worth knowing:

| Key | What it does |
| --- | --- |
| `accent` | The single accent colour. Used sparingly by design. |
| `font.measure` | Content column width. `43.2em` is tuned for CJK. |
| `ascii.cols` | ASCII avatar resolution. Fewer columns = larger, clearer glyphs. |
| `ascii.charset` | Darkest → lightest. Try `█▓▒░ ` for a harder look. |
| `scrollbar.lobe` | λ in the sinc. Smaller = tighter side lobes (higher frequency). |
| `scrollbar.rest_amplitude` | A_0 — how open the waveform is when nothing is scrolling. |
| `scrollbar.ring_decay` | Closer to 1 = the curve rings longer after you stop. |
| `terminal.enable` | The shell. `hint` shows the "press \`" line on the landing page. |
| `post.words_per_minute` | Reading estimate; counts CJK characters as words. |
| `i18n.mode` | `single` (default) or `bilingual`. See below. |
| `i18n.ui_language` | In `single` mode, the language of every UI string. |

## Internationalisation

UI strings live in `languages/<lang>.yml`. A missing key falls back to the
key's own last segment, so a partially translated language file still
renders — useful when adding a language.

### `single` mode (default)

One language, chosen by `i18n.ui_language`. Posts render from their source
files exactly as written, whatever language that is. No extra routes, no
language switcher, nothing to maintain.

```yaml
i18n:
  mode: single
  ui_language: en     # any file in languages/
```

### `bilingual` mode

Posts are written in `source_language` and served at their normal permalink.
Translations are read from `translations_dir/<target_language>/` and served
as a self-contained section — posts, post index, archive — under
`/<target_language>/`, with `hreflang` linking the two sides. Sections that
have no translated counterpart (tags, gallery, links, about) keep pointing at
the default side rather than 404ing.

```yaml
i18n:
  mode: bilingual
  source_language: zh-CN
  target_language: en
  translations_dir: i18n
  show_translation_notice: true
```

Translations are produced out of band — the theme only reads what is on disk,
so a build never needs an API key and a site with no translation files still
works. To generate them:

```sh
cp .env.example .env                  # then fill in DEEPSEEK_API_KEY
npm run translate:check               # placeholder round-trip tests, no API calls
npm run translate:status              # what is translated / stale / frozen
npm run translate:dry                 # plan + cost estimate, no API calls
npm run translate                     # translate what changed
```

### Keeping translations in sync

`npm run translate` *is* the update command — there is no separate full/
incremental mode. Editing one post and re-running touches only that post, and
inside it only the paragraphs that actually moved:

- **Post level.** Each translation records a `source_hash`. Posts whose source
  is unchanged are skipped without a single API call.
- **Chunk level.** Chunks are cached under `.cache/translate/`, keyed by their
  own text. A one-paragraph edit re-translates one chunk; the rest are free.

`--status` shows where every post stands, including the case worth watching:
a translation you marked `reviewed: true` whose Chinese source has since been
edited. Those stay frozen — your edits are never overwritten — but they are
reported as **stale** rather than quietly passing as current. Re-review by
hand, or re-translate with `--force-reviewed` (which discards your edits).

`.env` is gitignored; `.env.example` is the committed template listing every
variable the tooling reads. An already-exported shell variable or a CI secret
takes precedence over the file, so `.env` is a convenience for local work, not
the only way in.

`tools/translate.mjs` protects code, formulas, Hexo tags, raw HTML and URLs
behind opaque placeholders and **verifies every one survived** before writing
a file — a dropped placeholder fails the post rather than silently corrupting
a formula. Work is cached per chunk keyed by content, so editing one paragraph
re-translates one chunk. Setting `reviewed: true` in a translation freezes it
against further overwrites.

## Front matter

Two flags inherited from the previous theme are honoured, so existing
posts keep their meaning:

- `hide: true` — hidden from every listing; its permalink still works
- `archive: true` — hidden from `/posts/` only
- `sticky: N` — higher floats to the top of `/posts/`

## Content tags

`{% note info %}…{% endnote %}`, `{% label success @text %}` and
`{% fold info @summary %}…{% endfold %}` are implemented in
`scripts/tags.js` with this theme's markup.

## Structure

```
layout/            EJS templates; _partials/ are not routable
scripts/
  helpers.js       word count, read time, excerpt, section
  post-filter.js   hide/archive/sticky + the index generator
  pages.js         /tags/, /categories/, /404.html when no source exists
  tags.js          {% note %} {% label %} {% fold %}
  terminal-fs.js   emits /terminal-fs.json
source/css/        Stylus; _tokens.styl holds every colour and font
source/js/         ES modules; terminal.js is loaded on demand only
```

## Accessibility and degradation

- `prefers-reduced-motion` is honoured throughout: the entrance
  choreography resolves to its end state, the ASCII paint-in is skipped,
  and the scroll indicator keeps its resting waveform but stops ringing.
- Without JavaScript the landing page shows the photo and every link
  works. Only the ASCII, the decode reveal, the indicator and the shell
  need JS.
- The scroll indicator hides itself below 700px and on touch pointers.

## Known gaps (v1)

- Fonts are system stacks. Self-hosted, subsetted CJK webfonts are the
  single biggest remaining typography win — see `font.serif`.
- The TOC is desktop-only (≥1300px, right-hand column); narrow
  viewports get no TOC.
- Mixed CJK/Latin spacing is not adjusted. `text-spacing-trim` or a
  build-time filter would tighten it.
- `markdown-it-mathjax3` inlines its stylesheet once per formula, which
  makes math-heavy posts large. Pre-existing, worth fixing separately.
