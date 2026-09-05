# Image Guide

How images are organized, referenced and processed.

## Directory Structure

```
source/img/
  gallery/          # Personal photos, shown by the /gallery/ page
  image_blog/
    bfm/            # Paper figures, grouped by post topic
    fp/
    retarget/
  thumb/            # GENERATED — never edit, never commit (see below)
  tx.jpg            # Avatar / favicon
```

There is no `random/` directory and there are no `wallpaper*.png` files. Both
belonged to Fluid's random-banner feature and were deleted.

`post_asset_folder: false` — there is no per-post asset folder. Every image
lives under `source/img/`.

## Referencing Images

Paths are root-relative, starting with `/img/`:

```markdown
![Portela2024 Fig.1](/img/image_blog/fp/portela2024-fig1-force-control-demo.jpg)
```

Front matter takes **no** image keys — see `front-matter-guide.md`. `kz`
renders no post cover or banner.

## Naming

Paper and blog figures:

```
<firstauthor><year>-fig<number>-<short-description>.jpg
```

- `portela2024-fig1-force-control-demo.jpg`
- `zhi2025-fig1-unified-policy.jpg`
- `quietwalk2026-fig3-pinn-structure.jpg`

For a new post, create `source/img/image_blog/<topic-slug>/` and use
descriptive filenames.

## Adding Images for a New Post

1. `mkdir source/img/image_blog/<topic-slug>/`
2. Copy the images in with descriptive names.
3. Reference them as `/img/image_blog/<topic-slug>/<filename>`.
4. Give every image real alt text.
5. **Keep them small.** Post figures are screenshots and diagrams — they
   should be tens of KB, not megabytes. Only gallery photos get the
   downsizing treatment below; nothing resizes an oversized post figure for
   you.

## The Gallery Pipeline

This applies to `source/img/gallery/` only, and it is easy to break by hand.

**Thumbnails are generated, not written.** `tools/thumbs.mjs` produces 800px
JPEGs into `source/img/thumb/` plus a manifest at `.cache/thumbs.json`, and
`npm run build` and `npm run server` both run it first. Both outputs are
gitignored on purpose: they are derivatives of `source/img/`, and committing
them would put image bytes back into git history, which is the thing the
pipeline exists to avoid.

- **Never commit anything under `source/img/thumb/`.**
- **Never edit a thumbnail** — it is overwritten on the next build.
- Use `npm run build`, not bare `hexo generate`. The bare command skips
  thumbnail generation and the gallery silently serves full-size originals.
- Adding a photo to `source/_data/gallery.yml` is enough; the next build
  generates its thumbnail and prunes any orphans.

**Source photos are capped at 2560px** on the long edge:

```sh
npm run images              # report what is oversized — writes nothing
npm run images -- --write   # apply. Lossy and irreversible.
```

Run the reporting form first and read the table. `--write` overwrites the
originals in place, so make sure the camera originals exist somewhere else
before you run it.

## Display Behaviour

`kz` does very little to images, and none of what Fluid did:

- **No fancybox zoom** and **no automatic captions** in post bodies. Alt text
  is alt text; it is not rendered as a visible caption.
- The **gallery** has its own lightbox with keyboard navigation and an
  optional tiled watermark, driven by `source/_data/gallery.yml`.
- Gallery images are lazy-loaded and the grid loads thumbnails, so an album
  page costs well under a megabyte.

## Gallery Data

Album names, descriptions and photo captions live in
`source/_data/gallery.yml` — they are content, so they get translated into
`i18n/en/data/gallery.yml` like a post. Image paths, watermark flags and album
order always come from the source file; a translation can only change words.
