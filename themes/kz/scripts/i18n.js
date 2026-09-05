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
 *   bilingual Posts and pages are written in `source_language` and served at
 *             their normal permalink. The whole site is mirrored under
 *             /<target_language>/ — posts, the post index, the archive, the
 *             taxonomies and every standalone page — so the language
 *             switcher is present on every document and never dead-ends.
 *
 * The mirror is built from whatever is on disk. A section with a
 * translation file uses it; a section without one (the gallery, whose
 * translatable strings live in a data file, or a page you have not
 * translated yet) mirrors its source content so the route still exists.
 * That is deliberate: a missing translation must degrade to "same text,
 * right language shell", never to a missing page and a vanished switcher.
 *
 * `entry_language` picks which side a visitor lands on. It changes links
 * and the language the home page renders in — never URLs, so the source
 * language keeps its canonical permalinks.
 *
 * Translations are produced out of band by `tools/translate.mjs`; this file
 * only consumes what is on disk.
 */

const shared = require('./lib/i18n-config');
const { baseLanguage, entryLanguage, routeKey, outPath, isEntryPath } = shared;

const config = () => shared.config(hexo);
const translationsRoot = cfg => shared.translationsRoot(hexo, cfg);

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
  // `config.language`. Override it: pages this theme generated carry
  // `kz_forced_lang`, the landing page and the 404 take the entry
  // language, and everything else is the base language.
  const lang = page.kz_forced_lang
    || (isEntryPath(page.path) ? entryLanguage(cfg) : baseLanguage(cfg));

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

hexo.extend.helper.register('kz_entry_lang', function() {
  return entryLanguage(config());
});

hexo.extend.helper.register('kz_is_bilingual', function() {
  return config().mode === 'bilingual';
});

/** The landing page carries no switcher — it is the door, not a room. */
hexo.extend.helper.register('kz_is_home', function() {
  return routeKey(this.page && this.page.path) === '';
});

/**
 * Rewrite a nav URL to its counterpart in the current language. Every
 * section of the site is mirrored, so in practice this always resolves;
 * anything that somehow has no counterpart keeps its original URL rather
 * than 404ing.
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
 * and the hreflang links. The landing page has no counterpart by design.
 */
hexo.extend.helper.register('kz_alternate', function() {
  const cfg = config();
  if (cfg.mode !== 'bilingual') return null;

  const page = this.page || {};
  if (isEntryPath(page.path)) return null;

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

/**
 * Translated standalone pages live one level down, in
 * `i18n/<lang>/pages/<key>.md`, keyed the same way `pageKey` derives from a
 * page's source path.
 */
function readPageTranslation(cfg, key) {
  const file = path.join(translationsRoot(cfg), 'pages', key + '.md');
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (e) {
    return null;
  }
  try {
    return yamlFront.parse(raw);
  } catch (e) {
    hexo.log.warn('[kz] cannot parse page translation %s: %s', key, e.message);
    return null;
  }
}

/** `source/_posts/Note_learn_rl.md` -> `Note_learn_rl.md` */
function sourceKey(source) {
  return String(source || '').split('/').pop();
}

/** `about/index.md` -> `about`;  `notes/foo.md` -> `notes/foo` */
function pageKey(source) {
  return String(source || '')
    .replace(/\.md$/i, '')
    .replace(/\/index$/i, '');
}

/**
 * Copy a page's front matter without the identity fields — those are
 * rewritten for the mirrored copy and must not leak from the original.
 */
const PAGE_OMIT = new Set([
  'path', 'permalink', 'full_source', 'source', 'asset_dir', 'raw', '_id',
  'lang', 'language', 'content', 'excerpt', 'more', 'layout', 'prev', 'next'
]);

function carryFrontMatter(page) {
  const out = {};
  for (const key of Object.keys(page)) {
    if (PAGE_OMIT.has(key)) continue;
    out[key] = page[key];
  }
  return out;
}

/* =============================================================
 * Generator
 *
 * Emits a complete mirror of the site in the target language. Everything is
 * plain data — the same templates render both language sides.
 * ========================================================== */

hexo.extend.generator.register('kz-translations', function(locals) {
  const cfg = config();
  const empty = () => {
    hexo.locals.set('kz_localized_routes', () => ({}));
    return [];
  };

  if (cfg.mode !== 'bilingual') return empty();

  const target = cfg.target_language;
  const routes = {};
  const pages = [];

  /* ---- Posts ------------------------------------------------
   * Only posts with a translation file are mirrored. A post with no
   * translation legitimately has no other-language version, and the
   * switcher correctly disappears on it rather than linking to Chinese
   * text dressed up as English. `npm run translate:status` lists them.
   */
  const bySource = new Map();
  locals.posts.each(post => bySource.set(sourceKey(post.source), post));

  const postJobs = [];
  for (const { file, data } of listTranslations(cfg)) {
    const post = bySource.get(sourceKey(data.source));
    if (!post) {
      hexo.log.warn('[kz] translation %s points at a post that no longer exists (%s)', file, data.source);
      continue;
    }
    if (post.hide) continue;

    const originalRoute = routeKey(post.path);
    const localizedRoute = target + '/' + originalRoute;
    routes[originalRoute] = localizedRoute;

    postJobs.push(
      hexo.post
        .render(null, { content: data._content, engine: 'md' })
        .then(rendered => ({
          path: localizedRoute,
          title: data.title || post.title,
          date: post.date,
          updated: post.updated,
          tags: post.tags,
          tag_names: (post.tags && post.tags.toArray ? post.tags.toArray() : []).map(t => t.name),
          source: post.source,
          // The filing is the source post's; only the prose is translated.
          section: post.section,
          kind: post.kind,
          content: rendered.content,
          excerpt: '',
          reviewed: data.reviewed === true,
          translator: data.translator || '',
          translated_at: data.translated_at || '',
          canonical_path: originalRoute
        }))
        .catch(err => {
          hexo.log.error('[kz] failed to render translation %s: %s', file, err.message);
          return null;
        })
    );
  }

  /* ---- Standalone pages -------------------------------------
   * Mirrored unconditionally. With a translation file the body is the
   * translation; without one it is the source body, which is right for
   * pages whose translatable strings live elsewhere (the gallery) or are
   * simply not translated yet. Either way the route exists, so the nav
   * and the switcher never drop a visitor back into the other language.
   */
  const pageJobs = [];
  locals.pages.each(p => {
    if (!/\.md$/i.test(String(p.source || ''))) return; // stray source/ assets
    if (p.hide === true) return;

    const originalRoute = routeKey(p.path);
    if (originalRoute === '' || originalRoute === '404.html') return; // entry pages

    const localizedRoute = target + '/' + originalRoute;
    routes[originalRoute] = localizedRoute;

    const key = pageKey(p.source);
    const tr = readPageTranslation(cfg, key);
    const base = carryFrontMatter(p);

    const finish = (content, translated, title) =>
      pages.push({
        path: outPath(localizedRoute),
        layout: [p.layout || 'page', 'page'],
        data: Object.assign(base, {
          title: title || p.title,
          content,
          lang: target,
          kz_forced_lang: target,
          kz_translated: translated,
          reviewed: tr ? tr.reviewed === true : false,
          canonical_path: originalRoute
        })
      });

    if (!tr) {
      finish(p.content, false, p.title);
      return;
    }

    pageJobs.push(
      hexo.post
        .render(null, { content: tr._content || '', engine: 'md' })
        .then(rendered => finish(rendered.content, true, tr.title))
        .catch(err => {
          hexo.log.error('[kz] failed to render page translation %s: %s', key, err.message);
          finish(p.content, false, p.title);
        })
    );
  });

  return Promise.all([Promise.all(postJobs), Promise.all(pageJobs)]).then(([postResults]) => {
    const items = postResults.filter(Boolean);
    items.sort((a, b) => b.date - a.date);

    // The same split the site makes: notes carry the taxonomy, thoughts
    // carry none. prev/next below still walks every translated post, so
    // reading order inside an article is unaffected.
    const isThought = e => String(e.section || '').trim().toLowerCase() === 'thoughts';
    const noteItems = items.filter(e => !isThought(e));
    const thoughtItems = items.filter(isThought);

    /* ---- Post pages ---------------------------------------- */
    items.forEach((entry, i) => {
      const newer = items[i - 1];
      const older = items[i + 1];
      pages.push({
        path: outPath(entry.path),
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

    /* ---- Paginated listings --------------------------------
     * Only the post index goes through here now, and at perPage 0 it is a
     * single page. The pagination arithmetic stays because it is what makes
     * the mirror match Hexo's own generators the moment paging comes back.
     */
    const paginationDir = hexo.config.pagination_dir || 'page';

    function paginate(sourceDir, list, layout, extra) {
      const perPage = extra.perPage;
      const localBase = target + '/' + sourceDir;
      const total = perPage > 0 ? Math.max(1, Math.ceil(list.length / perPage)) : 1;

      routes[sourceDir] = localBase;

      for (let i = 0; i < total; i++) {
        const current = i + 1;
        const slice = perPage > 0 ? list.slice(i * perPage, (i + 1) * perPage) : list;
        const suffix = current === 1 ? '' : `${paginationDir}/${current}/`;
        const route = localBase + suffix;
        if (current > 1) routes[sourceDir + suffix] = route;

        pages.push({
          path: outPath(route),
          layout: [layout],
          data: Object.assign({}, extra.data, {
            lang: target,
            kz_forced_lang: target,
            canonical_path: sourceDir + suffix,
            posts: slice,
            total,
            current,
            prev: current > 1 ? current - 1 : 0,
            next: current < total ? current + 1 : 0,
            prev_link: current > 1
              ? localBase + (current - 1 === 1 ? '' : `${paginationDir}/${current - 1}/`)
              : '',
            next_link: current < total ? `${localBase}${paginationDir}/${current + 1}/` : '',
            kz_entry_count: list.length
          })
        });
      }
    }

    /* ---- Taxonomies ----------------------------------------
     * Counts come from the translated posts, not the source ones: a tag
     * page in the English section lists what actually exists in English.
     * A tag with nothing translated under it is skipped, so the index
     * never links to an empty page.
     */
    const termIndex = {};

    [
      // `indexLayout: null` — /tags/ was folded into the post index, so the
      // terms are still counted (the index page's rail needs them) but no
      // page of their own is emitted.
      { collection: 'tags', dirKey: 'tag_dir', fallbackDir: 'tags', field: 'tag_names', pageKeyName: 'tag', indexLayout: null, itemLayout: 'tag' },
      { collection: 'categories', dirKey: 'category_dir', fallbackDir: 'categories', field: 'category_names', pageKeyName: 'category', indexLayout: 'categories', itemLayout: 'category' }
    ].forEach(spec => {
      const source = locals[spec.collection];
      if (!source || !source.length) return;

      const dir = hexo.config[spec.dirKey] || spec.fallbackDir;
      const listed = [];

      source.each(term => {
        const tagged = noteItems.filter(e => (e[spec.field] || []).indexOf(term.name) !== -1);
        if (!tagged.length) return; // exists in the source language only

        const originalRoute = routeKey(term.path);
        const localizedRoute = target + '/' + originalRoute;
        routes[originalRoute] = localizedRoute;

        listed.push({ name: term.name, length: tagged.length, path: localizedRoute });
        pages.push({
          path: outPath(localizedRoute),
          layout: [spec.itemLayout],
          data: {
            lang: target,
            kz_forced_lang: target,
            canonical_path: originalRoute,
            [spec.pageKeyName]: term.name,
            posts: tagged
          }
        });
      });

      listed.sort((a, b) => b.length - a.length);
      termIndex[spec.collection] = listed;

      if (!spec.indexLayout) return;

      routes[dir + '/'] = target + '/' + dir + '/';
      pages.push({
        path: outPath(target + '/' + dir + '/'),
        layout: [spec.indexLayout],
        data: {
          lang: target,
          kz_forced_lang: target,
          canonical_path: dir + '/',
          kz_terms: listed
        }
      });
    });

    /* ---- Post index ----------------------------------------
     * Last, because the rail lists the English tag counts and those are
     * only known once the taxonomies above have been walked. `perPage: 0`
     * mirrors the site config: the whole index is one page now.
     */
    const indexPath = (hexo.config.index_generator && hexo.config.index_generator.path) || 'notes';
    paginate(indexPath + '/', noteItems, 'index', {
      perPage: (hexo.config.index_generator && hexo.config.index_generator.per_page) || 0,
      data: { kz_terms: termIndex.tags || [] }
    });

    /* ---- Thoughts ------------------------------------------
     * Mirrored even when empty: the nav links to it from every English
     * page, and a nav item that 404s is worse than an empty page.
     */
    const thoughtsDir = (hexo.theme.config && hexo.theme.config.thoughts_dir) || 'thoughts';
    const thoughtsRoute = thoughtsDir.replace(/^\/*|\/*$/g, '') + '/';
    routes[thoughtsRoute] = target + '/' + thoughtsRoute;
    pages.push({
      path: outPath(target + '/' + thoughtsRoute),
      layout: ['thoughts'],
      data: {
        lang: target,
        kz_forced_lang: target,
        canonical_path: thoughtsRoute,
        posts: thoughtItems,
        kz_entry_count: thoughtItems.length
      }
    });

    hexo.locals.set('kz_localized_routes', () => routes);
    hexo.log.info(
      '[kz] mirrored %d route(s) into /%s/ (%d translated post(s))',
      Object.keys(routes).length, target, items.length
    );
    return pages;
  });
});

