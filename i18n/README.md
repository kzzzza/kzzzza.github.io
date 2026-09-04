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

## Front matter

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
