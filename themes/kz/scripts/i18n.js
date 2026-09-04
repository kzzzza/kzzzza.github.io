/* global hexo */
'use strict';

const fs = require('fs');
const path = require('path');
const yamlFront = require('hexo-front-matter');

/**
 * Theme "kz" — internationalisation.
 *
 * Two modes:
 *
 *   single    One language. UI strings come from `i18n.ui_language`, posts
 *             render from their source files exactly as written, and no
 *             translated routes or language switcher are produced. This is
 *             the default, so the theme works out of the box for a
 *             monolingual site.
 *
 *   bilingual Posts are written in `source_language` and served at their
 *             normal permalink. Machine translations are read from
 *             `translations_dir/<target_language>/` and served as a
 *             self-contained section under /<target_language>/ — posts,
 *             the post index, and the archive — cross-linked to the
 *             originals by hreflang.
 *
 * Translations are produced out of band by `tools/translate.mjs`; this file
 * only consumes what is on disk. A site with no translation files still
 * builds — it just serves one language.
 */

const DEFAULTS = {
  mode: 'single',
  ui_language: 'en',
  source_language: 'zh-CN',
  target_language: 'en',
  translations_dir: 'i18n',
  show_translation_notice: true
};

function normalise(raw) {
  const cfg = Object.assign({}, DEFAULTS, raw || {});
  if (cfg.mode !== 'bilingual') cfg.mode = 'single';
  return cfg;
}

function config() {
  return normalise(hexo.theme.config && hexo.theme.config.i18n);
}

/** The language the default (untranslated) side of the site is written in. */
function baseLanguage(cfg) {
  return cfg.mode === 'bilingual' ? cfg.source_language : cfg.ui_language;
}

function translationsRoot(cfg) {
  return path.resolve(hexo.base_dir, cfg.translations_dir, cfg.target_language);
}

/* =============================================================
 * Locale binding
 *
 * Hexo derives the locale from `page.lang`, falling back to
 * `config.language`. Driving it from the theme's own config instead means
 * someone adopting the theme only edits `_config.<theme>.yml`, never the
 * site config.
 * ========================================================== */

hexo.extend.filter.register('template_locals', function(locals) {
  const cfg = config();
  const page = locals.page || {};
  // Hexo's own i18n filter has already guessed a language from
  // `config.language`. Override it: only pages this theme generated carry
  // `kz_forced_lang`, and everything else is the base language.
  const lang = page.kz_forced_lang || baseLanguage(cfg);

  page.lang = lang;
  locals.page = page;

  const chain = [...new Set([lang, baseLanguage(cfg), 'default'].filter(Boolean))];
  locals.__ = this.theme.i18n.__(chain);
  locals._p = this.theme.i18n._p(chain);
  locals.kz_i18n = cfg;
}, 20); // after Hexo's own i18n filter (priority 10)

/* =============================================================
 * Helpers
 * ========================================================== */

/**
 * Translate with sprintf-style arguments, falling back to the last key
 * segment when the key is missing — so a half-finished language file
 * degrades to something readable instead of printing `page.entries`.
 */
hexo.extend.helper.register('t', function(key, ...args) {
  const out = this.__(key, ...args);
  if (out !== key) return out;
  return String(key).split('.').pop().replace(/_/g, ' ');
});

/**
 * Absolute URL for canonical/hreflang use. Trailing `index.html` is dropped
 * so both language sides advertise the same directory-style URL regardless
 * of how a given page was generated.
 */
hexo.extend.helper.register('kz_abs_url', function(p) {
  const clean = String(p || '/').replace(/index\.html$/, '');
  const base = String(hexo.config.url || '').replace(/\/$/, '');
  return base + '/' + clean.replace(/^\/+/, '');
});

hexo.extend.helper.register('kz_lang', function() {
  return (this.page && this.page.lang) || baseLanguage(config());
});

hexo.extend.helper.register('kz_is_bilingual', function() {
  return config().mode === 'bilingual';
});

/**
 * Rewrite a nav URL to its counterpart in the current language, when one
 * exists. Sections that are not translated (tags, gallery, links, about)
 * keep pointing at the default side rather than 404ing.
 */
hexo.extend.helper.register('kz_localized_url', function(url) {
  const cfg = config();
  const page = this.page || {};
  if (cfg.mode !== 'bilingual' || page.lang !== cfg.target_language) return url;

  const routes = hexo.locals.get('kz_localized_routes') || {};
  const key = routeKey(url);
  return routes[key] ? '/' + routes[key] : url;
});

/**
 * The same page in the other language, or null. Drives the header switcher
 * and the hreflang links.
 */
hexo.extend.helper.register('kz_alternate', function() {
  const cfg = config();
  if (cfg.mode !== 'bilingual') return null;

  const page = this.page || {};
  const target = cfg.target_language;
  const prefix = new RegExp('^' + target + '/');

  if (page.lang === target) {
    return {
      lang: baseLanguage(cfg),
      path: routeKey(page.path).replace(prefix, '')
    };
  }

  const routes = hexo.locals.get('kz_localized_routes') || {};
  const key = routeKey(page.path);
  return routes[key] ? { lang: target, path: routes[key] } : null;
});

/* =============================================================
 * Reading translation files
 * ========================================================== */

function listTranslations(cfg) {
  const dir = translationsRoot(cfg);
  let names;
  try {
    names = fs.readdirSync(dir);
  } catch (e) {
    return []; // no translations yet — the site still builds
  }
  return names
    .filter(n => n.endsWith('.md'))
    .map(name => {
      const raw = fs.readFileSync(path.join(dir, name), 'utf8');
      let parsed;
      try {
        parsed = yamlFront.parse(raw);
      } catch (e) {
        hexo.log.warn('[kz] cannot parse translation %s: %s', name, e.message);
        return null;
      }
      if (!parsed.source) {
        hexo.log.warn('[kz] translation %s has no `source` field; skipping', name);
        return null;
      }
      return { file: name, data: parsed };
    })
    .filter(Boolean);
}

/** Route keys are directory-style; `posts/index.html` and `posts/` are one page. */
function routeKey(p) {
  return String(p || '').replace(/index\.html$/, '').replace(/^\/+/, '');
}

/** `source/_posts/Note_learn_rl.md` -> `Note_learn_rl.md` */
function sourceKey(source) {
  return String(source || '').split('/').pop();
}

/* =============================================================
 * Generator
 *
 * Emits a complete section for the target language: one page per
 * translated post, a paginated post index, and an archive. Everything is
 * plain data — the same templates render both language sides.
 * ========================================================== */

hexo.extend.generator.register('kz-translations', function(locals) {
  const cfg = config();
  const empty = () => {
    hexo.locals.set('kz_localized_routes', () => ({}));
    return [];
  };

  if (cfg.mode !== 'bilingual') return empty();

  const translations = listTranslations(cfg);
  if (!translations.length) return empty();

  const bySource = new Map();
  locals.posts.each(post => bySource.set(sourceKey(post.source), post));

  const target = cfg.target_language;
  const routes = {};
  const jobs = [];

  for (const { file, data } of translations) {
    const post = bySource.get(sourceKey(data.source));
    if (!post) {
      hexo.log.warn('[kz] translation %s points at a post that no longer exists (%s)', file, data.source);
      continue;
    }
    if (post.hide) continue;

    const originalPath = String(post.path);
    const localizedPath = target + '/' + originalPath;
    routes[originalPath] = localizedPath;

    jobs.push(
      hexo.post
        .render(null, { content: data._content, engine: 'md' })
        .then(rendered => ({
          post,
          entry: {
            path: localizedPath,
            title: data.title || post.title,
            date: post.date,
            updated: post.updated,
            tags: post.tags,
            source: post.source,
            content: rendered.content,
            excerpt: '',
            reviewed: data.reviewed === true,
            translator: data.translator || '',
            translated_at: data.translated_at || '',
            canonical_path: originalPath
          }
        }))
        .catch(err => {
          hexo.log.error('[kz] failed to render translation %s: %s', file, err.message);
          return null;
        })
    );
  }

  return Promise.all(jobs).then(results => {
    const items = results.filter(Boolean).map(r => r.entry);
    if (!items.length) return empty();

    items.sort((a, b) => b.date - a.date);

    const pages = [];

    // ---- Post pages ------------------------------------------
    items.forEach((entry, i) => {
      const newer = items[i - 1];
      const older = items[i + 1];
      pages.push({
        path: entry.path,
        layout: ['post'],
        data: Object.assign({}, entry, {
          lang: target,
          kz_forced_lang: target,
          kz_translated: true,
          prev: newer ? { title: newer.title, path: newer.path } : null,
          next: older ? { title: older.title, path: older.path } : null
        })
      });
    });

    // ---- Paginated post index --------------------------------
    const perPage = (hexo.config.index_generator && hexo.config.index_generator.per_page) || 10;
    const base = target + '/' + (hexo.config.index_generator.path || 'posts');
    const paginationDir = hexo.config.pagination_dir || 'page';
    const total = perPage > 0 ? Math.ceil(items.length / perPage) : 1;

    routes[(hexo.config.index_generator.path || 'posts') + '/'] = base + '/';

    for (let i = 0; i < total; i++) {
      const current = i + 1;
      const slice = perPage > 0 ? items.slice(i * perPage, (i + 1) * perPage) : items;
      const pagePath = current === 1 ? base + '/' : `${base}/${paginationDir}/${current}/`;
      pages.push({
        path: pagePath,
        layout: ['index'],
        data: {
          lang: target,
          kz_forced_lang: target,
          canonical_path: current === 1
            ? (hexo.config.index_generator.path || 'posts') + '/'
            : `${hexo.config.index_generator.path || 'posts'}/${paginationDir}/${current}/`,
          posts: slice,
          total,
          current,
          prev: current > 1 ? current - 1 : 0,
          next: current < total ? current + 1 : 0,
          prev_link: current > 1
            ? (current - 1 === 1 ? base + '/' : `${base}/${paginationDir}/${current - 1}/`)
            : '',
          next_link: current < total ? `${base}/${paginationDir}/${current + 1}/` : '',
          kz_entry_count: items.length
        }
      });
    }

    // ---- Archive ---------------------------------------------
    const archiveDir = hexo.config.archive_dir || 'archives';
    routes[archiveDir + '/'] = target + '/' + archiveDir + '/';
    pages.push({
      path: target + '/' + archiveDir + '/',
      layout: ['archive'],
      data: {
        lang: target,
        kz_forced_lang: target,
        canonical_path: archiveDir + '/',
        posts: items,
        total: 1,
        current: 1,
        kz_entry_count: items.length
      }
    });

    hexo.locals.set('kz_localized_routes', () => routes);
    hexo.log.info('[kz] generated %d %s post(s) + index + archive', items.length, target);
    return pages;
  });
});
