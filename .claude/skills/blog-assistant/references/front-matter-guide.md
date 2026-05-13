# Front Matter Guide

Reference for all front matter fields used in this Hexo + Fluid blog.

## Required Fields

These fields must be present in every post:

| Field | Format | Example |
|-------|--------|---------|
| `title` | String, Chinese or English | `RL个人入门路径分享` |
| `date` | `YYYY-MM-DD HH:mm:ss` | `2026-03-14 14:21:00` |

Note on date format: both `YYYY-M-DD` (e.g. `2026-3-14`) and `YYYY-MM-DD` (e.g. `2026-03-21`) are used in existing posts. Use the zero-padded `YYYY-MM-DD HH:mm:ss` form for consistency.

## Optional Fields

| Field | Type | Default / Behavior | Example |
|-------|------|--------------------|---------|
| `tags` | Array of strings | `[]` (empty = no tags) | `[Note, RL, Summary]` |
| `author` | String | `kzzzza` | `kzzzza` |
| `index_img` | String (path) | Theme default (`/img/wallpaper01.png`) | `/img/wallpaper01.png` |
| `banner_img` | String (path) | Theme default (`/img/wallpaper01.png`) | `/img/wallpaper01.png` |
| `hide` | Boolean | `false` | `true` to hide post site-wide |
| `archive` | Boolean | `false` | `true` to hide from archive page |
| `sticky` | Integer | `0` (not pinned) | `100` = highest priority on homepage |

## Complete Front Matter Template

```yaml
---
title: <post title>
tags: [<tag1>, <tag2>, <tag3>]
index_img: /img/wallpaper01.png
banner_img: /img/wallpaper01.png
date: YYYY-MM-DD HH:mm:ss
author: kzzzza
hide: false
archive: false
sticky: 0
---
```

## Notes

- The `index_img` and `banner_img` fields can be omitted entirely. When absent, the theme uses its configured defaults.
- The `hide` and `archive` fields can be omitted for new posts (defaults to `false`).
- `sticky` determines homepage ordering. Use `0` for normal posts, `50-100` for featured posts.
- The site-wide default author in `_config.yml` is `Kz`, but all posts override it to `kzzzza` in front matter.
- YAML comments (`#`) after fields are cosmetic only and can be omitted.
- HTML is allowed in markdown (`markdown.render.html: true` in `_config.yml`).
