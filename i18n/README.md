# Translations

Machine-translated copies of `source/_posts/`, one file per post, produced by
`npm run translate` and consumed by the theme's `kz-translations` generator.

**These files are meant to be committed.** They are the deliverable: the theme
turns them into real static pages under `/en/`, which is what makes the English
side indexable. Regenerating them requires an API key (`DEEPSEEK_API_KEY` in `.env`); the
build does not.

## Front matter

| Field | Meaning |
| --- | --- |
| `source` | The post this translates. The pairing key — do not edit. |
| `source_hash` | Hash of the source at translation time. Drives incremental runs. |
| `title` | Translated title. |
| `translator` | Which model produced it. |
| `translated_at` | Date of the run. |
| `reviewed` | **Set to `true` once you have proof-read the file.** The translator then never overwrites it, even when the source changes. |

## Reviewing

Machine translation is the draft; you are the editor. Fix a file in place, set
`reviewed: true`, and it is frozen — `npm run translate` will skip it and say
so. To deliberately re-translate a frozen file, pass `--force-reviewed`.

Terminology belongs in `tools/glossary.yml`, not in per-file edits: fix a term
there once and every future translation uses it.
