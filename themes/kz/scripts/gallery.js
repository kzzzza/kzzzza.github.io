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
 */

function readYaml(file) {
  try {
    return yaml.load(fs.readFileSync(file, 'utf8')) || null;
  } catch (e) {
    if (e.code !== 'ENOENT') hexo.log.warn('[kz] cannot read %s: %s', file, e.message);
    return null;
  }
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

function merge(src, tr) {
  const albums = src.albums || [];
  if (!tr) return { albums, watermark: src.watermark || DEFAULT_WATERMARK };

  const trAlbums = indexBy(tr.albums, 'cover');

  return {
    albums: albums.map((album, i) => {
      const ta = trAlbums.get(album.cover) || trAlbums.get('#' + i) || {};
      const trPhotos = indexBy(ta.photos, 'src');
      return Object.assign({}, album, {
        name: pick(ta.name, album.name),
        description: pick(ta.description, album.description),
        photos: (album.photos || []).map((photo, j) => {
          const tp = trPhotos.get(photo.src) || trPhotos.get('#' + j) || {};
          return Object.assign({}, photo, { caption: pick(tp.caption, photo.caption) });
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

  const sets = {};
  sets[baseLanguage(cfg)] = merge(src, null);

  if (cfg.mode === 'bilingual') {
    const tr = readYaml(path.join(shared.translationsRoot(hexo, cfg), 'data/gallery.yml'));
    // With no translation on disk the target language still gets an entry,
    // holding the source strings — the page renders, it just is not
    // translated yet.
    sets[cfg.target_language] = merge(src, tr);
  }

  // `</script>` cannot appear inside a script element, and JSON's `<` is
  // never significant, so escaping it is free insurance.
  const json = JSON.stringify(sets).replace(/</g, '\\u003c');
  return `<script id="kz-gallery" type="application/json">${json}</script>`;
});
