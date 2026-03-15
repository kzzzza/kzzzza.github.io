# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a personal blog ("Blog of Kz") built with **Hexo 8.x** using the **Fluid** theme. It deploys to GitHub Pages at https://kzzzza.github.io via a GitHub Actions workflow on push to `master`.

## Common Commands

- `npx hexo server` — Start local dev server (default port 4000)
- `npx hexo generate` (or `npm run build`) — Generate static files to `public/`
- `npx hexo clean` (or `npm run clean`) — Clear cache and generated files
- `npx hexo new "Post Title"` — Create a new post in `source/_posts/`
- `npx hexo new draft "Title"` — Create a draft in `source/_drafts/`

## Architecture

- **`_config.yml`** — Main Hexo configuration (site metadata, URL, permalink structure, theme selection)
- **`_config.fluid.yml`** — Fluid theme configuration (overrides theme defaults without modifying the theme directory)
- **`source/_posts/`** — Blog post markdown files (front matter: title, date, tags)
- **`source/img/`** — Image assets referenced by posts and theme config
- **`source/about/`** — About page content
- **`scaffolds/`** — Templates for `hexo new` (post, page, draft)
- **`themes/fluid/`** — Fluid theme (vendored, not a submodule)

## Deployment

Pushing to `master` triggers `.github/workflows/pages.yml`, which runs `npm install` + `npm run build` and deploys `public/` to GitHub Pages.

## Key Details

- Language: `en`, Timezone: `Asia/Shanghai`
- Theme is set to `fluid` in `_config.yml`; all theme customization goes in `_config.fluid.yml`
- Post front matter uses: `title`, `date`, `tags`
