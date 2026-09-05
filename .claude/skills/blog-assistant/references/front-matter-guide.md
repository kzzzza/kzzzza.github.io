# Front Matter Guide

The `kz` theme reads six keys and ignores everything else. Verified against
`themes/kz/scripts/post-filter.js` and the layouts.

## Required

| Field | Format | Example |
|-------|--------|---------|
| `title` | String, Chinese or English | `RL个人入门路径分享` |
| `date` | `YYYY-MM-DD HH:mm:ss` | `2026-03-14 14:21:00` |

Existing posts mix `2026-3-14` and `2026-03-21`. Use the zero-padded form.

## Optional

| Field | Type | Behaviour |
|-------|------|-----------|
| `tags` | Array of strings | See `tag-conventions.md` |
| `hide` | Boolean | Hidden from **every** listing. The permalink still works. |
| `archive` | Boolean | Hidden from **the post index (`/posts/`) only**. Still in the archive and taxonomies. |
| `sticky` | Integer | Higher floats to the top of the index. `0`/absent is normal. |

`hide` and `archive` are easy to get backwards — `archive: true` does *not*
mean "hide from the archive page", it means "keep it out of the front list but
leave it in the archive". `themes/kz/scripts/post-filter.js:13-15` is the
source of truth.

## Template

```yaml
---
title: <post title>
date: YYYY-MM-DD HH:mm:ss
tags: [<Type>, <Field>, <Perspective>]
---
```

That is the whole thing. Add `hide`, `archive` or `sticky` only when you
actually want that behaviour.

## Keys that do nothing

Every existing post carries some of these. They are harmless, but do not add
them to new posts and do not treat them as meaningful.

| Field | Why it is dead |
|-------|----------------|
| `index_img` | Fluid's index cover. `kz` renders no post covers — the only `<img>` in the theme's layouts is the home page avatar. |
| `banner_img` | Fluid's post-page banner. Same reason. |
| `banner_img_height`, `banner_mask_alpha` | Fluid banner styling. |
| `author` | The theme uses the site-wide `author` from `_config.yml`, never a per-post one. |

The images these used to point at (`/img/wallpaper01.png` … `wallpaper3.png`)
were deleted along with the Wallpapers gallery album. Writing
`index_img: /img/wallpaper01.png` into a new post now produces a key the theme
ignores pointing at a file that does not exist.

## Notes

- `sticky` orders the index only, after the date sort.
- HTML is allowed in markdown (`markdown.render.html: true` in `_config.yml`).
- Content tags available in the body: `{% note %}`, `{% label %}`, `{% fold %}`
  — implemented in `themes/kz/scripts/tags.js` with this theme's markup.
