# Translations

Machine-translated copies of everything in `source/` that holds prose,
produced by `npm run translate` and consumed by the theme's
`kz-translations` generator.

```
i18n/en/
  *.md              one per post in source/_posts/
  pages/*.md        one per standalone page (about, …)
  data/gallery.yml  album names, descriptions, photo captions
```

**These files are meant to be committed.** They are the deliverable: the theme
turns them into real static pages under `/en/`, which is what makes the English
side indexable. Regenerating them requires an API key (`DEEPSEEK_API_KEY` in `.env`); the
build does not.

## Chinese-only posts

To keep a note or thought in Chinese only, add `translate: false` (an unquoted
YAML boolean) to the original post in `source/_posts/`:

```yaml
---
title: 只保留中文的文章
date: 2026-10-17 12:00:00
translate: false
---
```

The translator skips it even with `--force` or `--force-reviewed`. The theme
excludes it from English pages, listings and feeds even if its translation file
already exists or is marked `reviewed: true`. The Chinese page keeps its normal
visibility and has no language switcher.

Run `npm run translate:status` to check for `(translate: false)`, then
`npm run build` and deploy the result. Disabling English output needs no API key.

Translation files are preserved. Remove the flag or set it to `true` and rebuild
to publish existing translations again. If there is no translation yet, or the
source has changed, run `npm run translate` first. Omitting the flag keeps the
default translation behavior.

The source flag controls translation and publication. The `reviewed` field in
the English file controls whether automatic translation may overwrite edits.

## Translation front matter

| Field | Meaning |
| --- | --- |
| `source` | The file this translates. The pairing key — do not edit. |
| `source_hash` | Hash of the source at translation time. Drives incremental runs. |
| `title` | Translated title. |
| `translator` | Which model produced it. |
| `translated_at` | Date of the run. |
| `reviewed` | **Set to `true` once you have proof-read the file.** The translator then never overwrites it, even when the source changes. |

## Updating after editing a post

Just `npm run translate`. Unchanged files are skipped on their `source_hash`;
within a changed file, only chunks whose text moved miss the cache. Run
`npm run translate:status` first if you want to see what it will do.

`data/gallery.yml` is the one file that is not Markdown. Its strings go out as
a single batch, so editing one caption re-translates all of them — one request,
a fraction of a cent. Only the strings are translated: `cover` and `src` are
identity fields the theme uses to pair each translation back to the photo it
belongs to, which is why reordering the album file cannot shuffle captions onto
the wrong images.

A file with `reviewed: true` is never overwritten — but if its source has
changed since you reviewed it, `--status` reports it as **stale** so it cannot
quietly drift out of date.

## Reviewing

Machine translation is the draft; you are the editor. Fix a file in place, set
`reviewed: true`, and it is frozen — `npm run translate` will skip it and say
so. To deliberately re-translate a frozen file, pass `--force-reviewed`.

Terminology belongs in `tools/glossary.yml`, not in per-file edits: fix a term
there once and every future translation uses it.
