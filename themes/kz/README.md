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
4. **`kz-sh`, a simulated shell.** Press `Ctrl+K` then `Z` anywhere — a
   tmux-style chord, so nothing opens by accident on a page you came to
   read. Real pipes, globs, tab completion and ghost suggestions over a
   build-time snapshot of the site's content. It boots with an ASCII cat
   that changes pose while the shell is open, and it draws: `scope` (six
   modulation schemes), `pid` (a step response under P, PI and PID),
   `donut` (a z-buffered torus) and `maodie` (seven pre-rendered clips,
   one `--flag` each, fetched only when asked for). All four share `raster.js`,
   all four stop on ctrl-c, and all four hold a single frame when the
   visitor prefers reduced motion. `size` sets the panel height.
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
| `terminal.enable` | The shell, summoned with `Ctrl+K` `Z`. |
| `post.words_per_minute` | Reading estimate; counts CJK characters as words. |
| `i18n.mode` | `single` (default) or `bilingual`. See below. |
| `i18n.ui_language` | In `single` mode, the language of every UI string. |
| `i18n.entry_language` | In `bilingual` mode, the side a visitor lands on. Changes links, not URLs. |
| `profile.social[].icon` | `github`, `mail`, `rss` or `link`. Omitted (or unknown) falls back to `text`. |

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

Content is written in `source_language` and served at its normal permalink.
The theme generates a target-language section under `/<target_language>/`,
including post listings, taxonomies and standalone pages, with `hreflang`
linking each available language pair.

Posts are published in the target language only when a translation file exists
and the source post does not set `translate: false`. Standalone pages use their
translation when available and otherwise mirror the source body, keeping the
navigation usable before all pages have been translated. Posts without a
target-language version have no language switcher; neither does the landing
page, which belongs to no language.

```yaml
i18n:
  mode: bilingual
  source_language: zh-CN
  target_language: en
  entry_language: en      # '' or source_language to land in the source language
  translations_dir: i18n
  show_translation_notice: true
```

#### What gets translated

| Source | Output | Notes |
| --- | --- | --- |
| `source/_posts/*.md` | `i18n/<lang>/*.md` | One file per post. |
| `source/<page>.md` | `i18n/<lang>/pages/<page>.md` | `about`, and any page you add. |
| `source/_data/gallery.yml` | `i18n/<lang>/data/gallery.yml` | Album names and photo captions. |

A page whose body is markup with no prose in it — the gallery is one big
`<script>`, the links page is empty front matter — is detected and skipped
rather than sent. Its translatable strings, if it has any, belong in
`source/_data/`.

#### `entry_language`

`entry_language` decides which side a visitor arrives on. It moves the
landing page's language and every entry link into that language; it does
**not** move any URL. The source language keeps its canonical permalinks, so
turning this on never breaks a link anyone has already shared, and
`hreflang="x-default"` follows it.

#### Gallery strings

Album names, descriptions and photo captions are content, so they live in
`source/_data/gallery.yml`. The `{% gallery_data %}` tag emits every language
as JSON and the page picks its own from `<html lang>`, which is what lets one
gallery page serve both sides. A translation can only ever change words: image
paths, watermark flags and album order always come from the source file.

Translations are produced out of band — the theme only reads what is on disk,
so a build never needs an API key and a site with no translation files still
works. To generate them:

```sh
npm run css:check                     # stylesheet invariants, no browser
```

Two invariants that both cost a release to learn: a custom property whose
value is a quoted string (`hexo-config()` returns YAML values as Stylus
*strings*, so `--accent` needs `unquote()` or every `var(--accent)` on the
site is silently invalid), and a class styled by two of the stylesheets in
`source/css` (each file owns a component; `.term-bar` once belonged to both
the shell's title bar and the taxonomy chart).

```sh
cp .env.example .env                  # then fill in DEEPSEEK_API_KEY
npm run translate:check               # placeholder + post opt-out regression tests, no API calls
npm run translate:status              # what is translated / stale / frozen
npm run translate:dry                 # plan + cost estimate, no API calls
npm run translate                     # translate what changed
```

### Keeping translations in sync

To keep one post in Chinese, add the unquoted boolean `translate: false` to
its source front matter in `source/_posts/`. This works for both notes and
thoughts and takes precedence over `--force`, `--force-reviewed` and a
translation's `reviewed: true`. Run `npm run build` and deploy to update the
published pages; no translation API call is needed to disable English output.
See [Front matter](#front-matter) for the publication behavior.

`npm run translate` *is* the update command — there is no separate full/
incremental mode. Editing one post and re-running touches only that post, and
inside it only the paragraphs that actually moved:

- **Post level.** Each translation records a `source_hash`. Posts whose source
  is unchanged are skipped without a single API call.
- **Chunk level.** Chunks are cached under `.cache/translate/`, keyed by their
  own text. A one-paragraph edit re-translates one chunk; the rest are free.

`--status` shows where every document stands, including the case worth watching:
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

## Gallery images

The gallery grid used to load full-resolution originals into 250x200 cells:
one album was 61.5 MB, and `loading="lazy"` only deferred the requests rather
than shrinking them. Two scripts fix the two halves of that.

```sh
npm run thumbs          # generate the grid thumbnails (part of `npm run build`)
npm run thumbs:check    # are they current? exit 1 if not
npm run images          # report oversized originals — writes nothing
npm run images -- --write   # actually downsize them (lossy, irreversible)
```

`tools/thumbs.mjs` writes 800px JPEGs into `source/img/thumb/` and a manifest
to `.cache/thumbs.json`. Both are gitignored and rebuilt by `npm run build`,
so no derivative ever enters git history. The manifest is the theme's only
image dependency: `{% gallery_data %}` merges `thumb`, `w` and `h` onto each
photo if it is there and emits nothing extra if it is not, so a fresh clone,
a missing entry or a machine without sharp all degrade to serving originals —
slow, never broken.

`tools/images.mjs` rewrites the *tracked* originals down to 2560px on the long
edge, which is what the lightbox loads and what every clone pays for. Writing
is opt-in because it is lossy and cannot be undone once the file is
overwritten. Format is always preserved: converting the wallpaper PNGs to
JPEG would save more than resizing them — a 948x532 photograph costs 1.2 MB
in a lossless format — but the filename is the reference, and renaming an
image is a content edit, not an optimisation. The thumbnails already remove
that cost from the grid.

## Front matter

Two flags inherited from the previous theme are honoured, so existing
posts keep their meaning:

- `hide: true` — hidden from every listing; its permalink still works
- `archive: true` — hidden from `/posts/` only
- `sticky: N` — higher floats to the top of `/posts/`
- `translate: false` — skips automatic translation and excludes the post from
  English pages, listings and feeds, even if a translation already exists on
  disk. The Chinese post keeps its normal visibility and has no language
  switcher. Existing translation files are preserved; remove the flag or set
  it to `true` to publish them again on the next build.

## Content tags

`{% note info %}…{% endnote %}`, `{% label success @text %}` and
`{% fold info @summary %}…{% endfold %}` are implemented in
`scripts/tags.js` with this theme's markup.

`{% verse %}…{% endverse %}` sets a quotation vertically, right to left,
or lyrics horizontally. It takes an optional mode and an optional source:

```
{% verse %}                             韻文，一列一句
{% verse prose %}                       散文，自動折列
{% verse prose @王國維《人間詞話》 %}       兩者都給
{% verse lyrics @作者《歌名》 %}          歌词，横排并保留空行分节
```

It differs from the tags above in two ways, both deliberate:

- **The content is not rendered as Markdown.** A poem is verbatim text: `*`
  is a character, not emphasis. It is escaped and split on newlines, one
  element per line.
- **The block is never translated.** `tools/lib/protect.mjs` sends the whole
  thing to the translator as one opaque token, so it reaches the English
  pages in the script it was quoted in.

The modes have different line-breaking rules:

- **`verse`** (default) — a column *is* a line, so a line must never wrap:
  「舉頭望明月，低頭思故鄉」 across two columns is two lines that were never
  two lines. The block is therefore as long as its longest line and carries
  **no height cap**, because a cap on text that cannot wrap does not shorten
  the block, it hides the end of the poem. `scripts/tags.js` refuses to build
  a line over 32 characters and says to break it up or switch to `prose` —
  the mistake it is there to catch once cost two thirds of a quotation, with
  nothing on the page to show it and the amount lost depending on the
  reader's window height.
- **`prose`** — 詞話, a preface, a gloss: no lines to preserve. A vertical
  book flows prose into column after column, so wrapping is correct, and
  that is what makes the 70vh cap safe here — a longer passage becomes more
  columns rather than fewer characters. Each source line still starts its own
  column, the way a new paragraph does on a printed page.
- **`lyrics`** — horizontal text, one source line per lyric line, with empty
  lines preserved as stanza breaks. Long lines wrap within the article width,
  including on mobile; there is no 32-character limit or height cap. Optional
  attribution follows the lyrics. Text and attribution are escaped as plain
  text, and digits keep their horizontal layout.

All three modes inherit `font.verse` through `--font-verse` and use the same
`source/fonts/verse.woff2` subset. Run `npm run versefont` after adding new
characters to lyrics, just as for vertical quotations, then run
`npm run versefont:check` and commit `source/fonts/`. Changing the font in
`tools/versefont.mjs` changes all three modes together. Lyrics are also covered
by the existing whole-block translation protection and remain unchanged in
English translations.

`npm run verse:check` checks rendering, stanza breaks, escaping, compatibility
with the vertical modes and subset scanning for lyrics in both languages.

```text
{% verse lyrics @作者《歌名》 %}
第一行歌词
第二行歌词

下一节歌词
{% endverse %}
```

Write the quotation in whichever script your source uses — traditional or
simplified, both are fine. What matters is that **nothing converts it**:
简→繁 is one-to-many, and automatic conversion gets 云/雲 and 卷/捲 wrong in
exactly the pre-Tang texts worth quoting, silently, since the page still
renders. So the characters you type are the characters that ship. Pick the
form deliberately and stay consistent inside one block.

### `{% widget %}` — interactive HTML

```
{% widget guitar/01_plucked_string 620 @ 弦振动与谐波频谱 %}
拖动拨弦位置，看前 16 次谐波的频谱怎么变。   （说明文字可省略，走 Markdown）
{% endwidget %}
```

Drop a piece of self-contained interactive HTML into
`source/_widgets/<group>/<name>.html` and embed it with its id. The file is
served as a page of its own at `/widget/<group>/<name>/`, and the tag puts an
iframe around that page.

**One frame per widget, always.** These files come out of a chat that renders
each one alone in a document, so they write as if they owned it: nine of the
first thirteen declare `id="out"`, and every one of them opens with
`const $ = id => document.getElementById(id)` at top level. Two in one
document is two broken widgets. The frame is the isolation, not decoration.

Two kinds of file live in `_widgets/`, told apart by looking at them:

- **a fragment** — a bare `<style>/<div>/<script>` run, the way the chat
  rendered it. `scripts/widget.js` wraps it in a document that supplies the
  CSS custom properties and control styling the chat used to inject
  (`--text-primary`, `--surface-1`, `--radius`, styled `button`/`select`/
  `input[type=range]`, `.sr-only`, and the three Tabler icons the fragments
  ask for, drawn as masked SVG rather than fetched from a CDN). **The
  fragment itself is not edited**, which is what makes the next export a
  copy rather than a port. The frame grows to fit its content.
- **a complete page** — `<!DOCTYPE html>`, its own styling, served as it is
  apart from having its webfont links stripped. Its frame keeps the height
  you wrote and scrolls inside, because a page that brought a sticky
  control bar has nothing to stick to in a frame with no scroll of its own.

Both get a small script appended that reports the frame's height to the post
and follows the site's colour scheme: the post posts `data-scheme` in, the
frame sets `data-mode`/`data-theme` on its own `<html>` and fires a `resize`,
which is what repaints the canvases — every fragment already redraws on
resize and none of them listens for a theme change.

Arguments are the id, an optional height in pixels, then `@` and the title.
The height is only a hint against layout shift for a fragment (its script
reports the real one) and the actual height for a complete page. **The title
is required**, and a missing one — or an id with no file behind it — fails
the build naming the post, rather than shipping a page with an unnamed or
empty frame on it. The title is the frame's accessible name: without it a
screen reader announces thirteen frames called "iframe".

Hexo never watches a `_` directory, so `source/_widgets/` does not reach the
file watcher and the generator's route set goes stale as soon as a file is
added, edited or briefly missing — which is how a widget ends up answering
`Cannot GET /widget/...` with the file sitting right there on disk. So
`scripts/widget.js` also registers a `server_middleware` that serves the whole
of `/widget/` straight off disk while `hexo server` is running: edit a widget
and reload, and it is there. `hexo generate` is untouched and builds from the
generator; both go through the same `render()`.

## Structure

```
layout/            EJS templates; _partials/ are not routable
scripts/
  helpers.js       word count, read time, excerpt, section
  post-filter.js   hide/archive/sticky + the index generator
  pages.js         /tags/, /categories/, /404.html when no source exists
  tags.js          {% note %} {% label %} {% fold %} {% verse %} {% widget %}
  widget.js        wraps source/_widgets/*.html into /widget/<id>/ pages
  icons.js         kz_icon() — inline SVG for profile.social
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
