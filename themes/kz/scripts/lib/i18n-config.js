'use strict';

const path = require('path');

/**
 * Theme "kz" — shared i18n configuration and route arithmetic.
 *
 * A plain module rather than a Hexo script: Hexo injects `hexo` into each
 * script's own scope, so scripts cannot borrow it from one another. Every
 * function here that needs it takes it as an argument, which lets both
 * `i18n.js` and `gallery.js` read one definition of the config instead of
 * keeping two in sync.
 */

const DEFAULTS = {
  mode: 'single',
  ui_language: 'en',
  source_language: 'zh-CN',
  target_language: 'en',
  entry_language: '',
  translations_dir: 'i18n',
  show_translation_notice: true
};

function normalise(raw) {
  const cfg = Object.assign({}, DEFAULTS, raw || {});
  if (cfg.mode !== 'bilingual') cfg.mode = 'single';
  return cfg;
}

function config(hexo) {
  return normalise(hexo.theme.config && hexo.theme.config.i18n);
}

/** The language the default (untranslated) side of the site is written in. */
function baseLanguage(cfg) {
  return cfg.mode === 'bilingual' ? cfg.source_language : cfg.ui_language;
}

/**
 * The language a visitor arrives in. Only the home page and the 404 belong
 * to no language section, so they render in this one and their links point
 * into it; everything else is decided by which side of the site it is on.
 */
function entryLanguage(cfg) {
  if (cfg.mode !== 'bilingual') return baseLanguage(cfg);
  const wanted = String(cfg.entry_language || '').trim();
  return wanted === cfg.target_language ? cfg.target_language : baseLanguage(cfg);
}

function translationsRoot(hexo, cfg) {
  return path.resolve(hexo.base_dir, cfg.translations_dir, cfg.target_language);
}

/** Route keys are directory-style; `posts/index.html` and `posts/` are one page. */
function routeKey(p) {
  return String(p || '').replace(/index\.html$/, '').replace(/^\/+/, '');
}

/** A route key Hexo can write to disk: `en/about/` -> `en/about/index.html`. */
function outPath(route) {
  const clean = String(route).replace(/^\/+/, '');
  if (/\.[a-z0-9]+$/i.test(clean)) return clean;
  return clean.replace(/\/?$/, '/') + 'index.html';
}

/** Pages that belong to no language section: the landing page and the 404. */
function isEntryPath(p) {
  const key = routeKey(p);
  return key === '' || key === '404.html';
}

module.exports = {
  DEFAULTS, normalise, config, baseLanguage, entryLanguage,
  translationsRoot, routeKey, outPath, isEntryPath
};
