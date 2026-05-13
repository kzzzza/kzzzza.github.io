# Image Guide

How images are organized and referenced in this blog.

## Directory Structure

```
source/img/
  gallery/              # Personal photos (album feature)
    ds1.jpg, ds2.jpg, ...
  image_blog/
    fp/                 # Paper figures for blog posts
      portela2024-fig1-force-control-demo.jpg
      zhi2025-fig1-unified-policy.jpg
      ...
  random/               # Unused random banner images
    wallpaper1.png, ...
  tx.jpg                # Favicon / avatar
  wallpaper01.png       # Banner / cover images
  wallpaper02.png, ...
```

## How Images Are Referenced in Posts

All image paths are root-relative, starting with `/img/`:

**In Markdown body:**
```markdown
![Portela2024 Fig.1](/img/image_blog/fp/portela2024-fig1-force-control-demo.jpg)
```

**In front matter:**
```yaml
index_img: /img/wallpaper01.png
banner_img: /img/wallpaper01.png
```

## Image Naming Convention

For paper/blog figures in `source/img/image_blog/fp/`:
```
<firstauthor><year>-fig<number>-<short-description>.jpg
```

Examples:
- `portela2024-fig1-force-control-demo.jpg`
- `zhi2025-fig1-unified-policy.jpg`
- `quietwalk2026-fig3-pinn-structure.jpg`

For general blog images, create a subdirectory under `source/img/image_blog/<topic-slug>/` and use descriptive filenames.

## Key Config Notes

- `post_asset_folder: false` — there is NO per-post asset folder. All images go under `source/img/`.
- Fluid theme features enabled: image zoom (fancybox), image captions, lazy loading.
- The `default_index_img` in theme config is `/img/wallpaper01.png` — used when a post has no `index_img`.

## When Adding Images for a New Post

1. Create a subdirectory: `source/img/image_blog/<topic-slug>/`
2. Copy images there with descriptive names
3. Reference them in the post as `/img/image_blog/<topic-slug>/<filename>`
4. For front matter cover (`index_img`/`banner_img`), choose from existing wallpapers or create a custom one

## Image Display Settings

The Fluid theme applies these automatically:
- **Image zoom**: Click to enlarge (via fancybox)
- **Image captions**: Alt text becomes visible caption below image
- **Lazy loading**: Images load as you scroll
- Always provide meaningful alt text in `![alt text](path)` since it becomes the visible caption.
