/* global hexo */
'use strict';

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const shared = require('./lib/i18n-config');
const { baseLanguage } = shared;

/**
 * Theme "kz" — the {% gallery_data %} tag.
 *
 * The gallery's album names, descriptions and photo captions are content,
 * not markup, so they live in `source/_data/gallery.yml` and are translated
 * like anything else (into `i18n/<lang>/data/gallery.yml`). The page itself
 * is one document served on both language sides, so the tag emits *every*
 * language and the client picks by `<html lang>`.
 *
 * The translation is merged onto the source rather than trusted whole:
 * image paths, watermark flags and album order always come from
 * `source/_data/gallery.yml`. A translation file can therefore only ever
 * change words — never which photo you are looking at.
 *
 * Thumbnails come in through a second, optional channel: `.cache/thumbs.json`,
 * written by `tools/thumbs.mjs` before the build. Each photo picks up a
 * `thumb` (what the grid loads instead of the 4 MB original) and the source
 * `w`/`h` (so the lightbox knows the shape before the photo arrives). The
 * theme never resizes anything itself and has no image dependency — with no
 * manifest on disk the fields are simply absent and the page falls back to
 * the originals, which is what it did before the manifest existed.
 */

function readYaml(file) {
  try {
    return yaml.load(fs.readFileSync(file, 'utf8')) || null;
  } catch (e) {
    if (e.code !== 'ENOENT') hexo.log.warn('[kz] cannot read %s: %s', file, e.message);
    return null;
  }
}

/**
 * Read the thumbnail manifest. Absent is the normal case on a fresh clone
 * that has not built yet, so it is not worth a warning — every consumer
 * treats a missing entry as "use the original".
 */
function readManifest(base) {
  try {
    return JSON.parse(fs.readFileSync(path.join(base, '.cache/thumbs.json'), 'utf8')).entries || {};
  } catch (e) {
    return {};
  }
}

/** Merge a manifest entry onto a photo, dropping keys the manifest lacks. */
function withThumb(photo, manifest) {
  const entry = manifest[photo.src];
  if (!entry) return photo;
  return Object.assign({}, photo, { thumb: entry.thumb, w: entry.w, h: entry.h });
}

const DEFAULT_WATERMARK = {
  text: '',
  fontSize: '18px',
  color: 'rgba(255, 255, 255, 0.3)',
  rotate: -25,
  gap: 120
};

/** Index a list by a stable identifier, so reordering the source is safe. */
function indexBy(list, key) {
  const map = new Map();
  (list || []).forEach((item, i) => {
    const id = item && item[key];
    if (id != null && !map.has(id)) map.set(id, item);
    map.set('#' + i, item); // positional fallback for entries with no id
  });
  return map;
}

function pick(translated, original) {
  const value = translated == null ? '' : String(translated).trim();
  return value || original;
}

function merge(src, tr, manifest) {
  const albums = src.albums || [];
  // `tr` is absent for the source language and for a target language with no
  // translation file yet. The thumbnail merge has to happen either way, so
  // there is no early return here — a missing translation just means every
  // `pick()` below falls through to the original string.
  const trAlbums = tr ? indexBy(tr.albums, 'cover') : new Map();

  return {
    albums: albums.map((album, i) => {
      const ta = trAlbums.get(album.cover) || trAlbums.get('#' + i) || {};
      const trPhotos = indexBy(ta.photos, 'src');
      const cover = manifest[album.cover];
      return Object.assign({}, album, {
        name: pick(ta.name, album.name),
        description: pick(ta.description, album.description),
        // A separate key rather than rewriting `cover`: the card shows the
        // thumbnail, but the album's identity — what the translation file
        // indexes on, and what a reader would bookmark — stays the original.
        cover_thumb: cover ? cover.thumb : undefined,
        photos: (album.photos || []).map((photo, j) => {
          const tp = trPhotos.get(photo.src) || trPhotos.get('#' + j) || {};
          return withThumb(
            Object.assign({}, photo, { caption: pick(tp.caption, photo.caption) }),
            manifest
          );
        })
      });
    }),
    watermark: src.watermark || DEFAULT_WATERMARK
  };
}

hexo.extend.tag.register('gallery_data', function() {
  const cfg = shared.config(hexo);
  const src = readYaml(path.join(hexo.source_dir, '_data/gallery.yml'));

  if (!src) {
    hexo.log.warn('[kz] {% gallery_data %}: source/_data/gallery.yml is missing or empty');
    return '<script id="kz-gallery" type="application/json">{}</script>';
  }

  const manifest = readManifest(hexo.base_dir);
  const sets = {};
  sets[baseLanguage(cfg)] = merge(src, null, manifest);

  if (cfg.mode === 'bilingual') {
    const tr = readYaml(path.join(shared.translationsRoot(hexo, cfg), 'data/gallery.yml'));
    // With no translation on disk the target language still gets an entry,
    // holding the source strings — the page renders, it just is not
    // translated yet.
    sets[cfg.target_language] = merge(src, tr, manifest);
  }

  // `</script>` cannot appear inside a script element, and JSON's `<` is
  // never significant, so escaping it is free insurance.
  const json = JSON.stringify(sets).replace(/</g, '\\u003c');
  return `<script id="kz-gallery" type="application/json">${json}</script>`;
});
