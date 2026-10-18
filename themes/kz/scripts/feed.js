/* global hexo */
'use strict';

/**
 * Theme "kz" — Atom feeds, one per language.
 *
 * A feed is the one thing a static site is perfectly shaped for: a file the
 * reader polls and diffs. So this is a generator like any other, emitting
 * `{ path, data }` the way `terminal-fs.js` emits its JSON — no plugin, no
 * dependency, nothing at request time.
 *
 * Why not `hexo-generator-feed`: it walks `site.posts`, and the English half
 * of this site is not in there. Those pages are data objects built inside the
 * `kz-translations` generator (`i18n.js`), so a plugin cannot see them and the
 * mirror would have no feed — on a site whose whole point is that both
 * languages are equals.
 *
 * Atom rather than RSS 2.0: dates and `<id>` are specified rather than
 * conventional, which is worth more than familiarity in a file nobody looks at.
 *
 * Entries carry a plain-text summary, not the article. The body of a post here
 * leans on things a reader throws away — MathJax renders to a tree of
 * `<mjx-container>` elements, and `{% verse %}` is vertical only because of
 * CSS. Full text would arrive as tag soup and a poem set sideways.
 */

const shared = require('./lib/i18n-config');
const { excerpt, summary } = require('./lib/text');

const MAX_ENTRIES = 20;
const FEED_FILE = 'atom.xml';

/* =============================================================
 * XML
 * ========================================================== */

const ESCAPE = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

/** One escape for both text nodes and attributes, so neither can be forgotten. */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ESCAPE[c]);

/** RFC 3339, which is what Atom wants. Moment → UTC `Z` form. */
function stamp(date) {
  const d = date && typeof date.toDate === 'function' ? date.toDate() : date;
  const when = d instanceof Date && !isNaN(d) ? d : new Date();
  return when.toISOString();
}

function entryXml(entry) {
  const parts = [
    '  <entry>',
    '    <title>' + esc(entry.title) + '</title>',
    '    <link rel="alternate" type="text/html" href="' + esc(entry.url) + '"/>',
    // The permalink is the id: it is date-based, and the README already warns
    // against renaming a published post, so it is stable for the one thing an
    // id must be stable for — a reader deciding whether it has seen this.
    '    <id>' + esc(entry.url) + '</id>',
    '    <published>' + entry.published + '</published>',
    '    <updated>' + entry.updated + '</updated>'
  ];
  entry.tags.forEach(tag => {
    parts.push('    <category term="' + esc(tag) + '"/>');
  });
  parts.push('    <summary type="text">' + esc(entry.summary) + '</summary>');
  parts.push('  </entry>');
  return parts.join('\n');
}

function feedXml(feed) {
  // The latest `updated` of any entry, not the newest entry's — entries are
  // ordered by publication, so an edit to an older post would otherwise leave
  // the feed claiming it had not changed.
  const updated = feed.entries.reduce(
    (latest, entry) => (entry.updated > latest ? entry.updated : latest),
    ''
  ) || stamp(null);
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="' + esc(feed.lang) + '">',
    '  <title>' + esc(feed.title) + '</title>',
    feed.subtitle ? '  <subtitle>' + esc(feed.subtitle) + '</subtitle>' : null,
    '  <link rel="alternate" type="text/html" href="' + esc(feed.siteUrl) + '"/>',
    '  <link rel="self" type="application/atom+xml" href="' + esc(feed.selfUrl) + '"/>',
    '  <id>' + esc(feed.siteUrl) + '</id>',
    '  <updated>' + updated + '</updated>',
    feed.author ? '  <author><name>' + esc(feed.author) + '</name></author>' : null,
    '  <generator uri="https://hexo.io/" version="' + esc(hexo.version || '') + '">Hexo</generator>',
    feed.entries.map(entryXml).join('\n'),
    '</feed>',
    ''
  ].filter(line => line !== null).join('\n');
}

/* =============================================================
 * Entries
 * ========================================================== */

const isThought = post => String(post.section || '').trim().toLowerCase() === 'thoughts';

function absUrl(routeOrPath) {
  const base = String(hexo.config.url || '').replace(/\/$/, '');
  const clean = String(routeOrPath || '').replace(/^\/+/, '').replace(/index\.html$/, '');
  return base + '/' + clean;
}

function excerptLength() {
  const post = hexo.theme.config && hexo.theme.config.post;
  return (post && post.excerpt_length) || 200;
}

/** Thoughts carry no taxonomy, so only a note contributes categories. */
function tagsOf(post) {
  if (isThought(post)) return [];
  const list = post.tags && post.tags.toArray ? post.tags.toArray() : [];
  return list.map(tag => tag.name).filter(Boolean);
}

function entryFrom(post, opts) {
  return {
    title: (opts && opts.title) || post.title || '',
    url: absUrl((opts && opts.route) || post.path),
    published: stamp(post.date),
    updated: stamp(post.updated || post.date),
    tags: tagsOf(post),
    summary: (opts && opts.summary) || ''
  };
}

/* =============================================================
 * Generator
 * ========================================================== */

hexo.extend.generator.register('kz-feed', function(locals) {
  const cfg = shared.config(hexo);
  const config = hexo.config;
  const profile = (hexo.theme.config && hexo.theme.config.profile) || {};

  const base = {
    title: config.title || '',
    subtitle: profile.intro || config.description || '',
    author: config.author || profile.name || ''
  };

  // `locals.posts` is already stripped of `hide` by post-filter.js. `archive`
  // stays in: it only ever meant "keep it off the front index", and a feed is
  // not an index — an archived post is still something that was published.
  const posts = locals.posts.sort('-date').toArray().slice(0, MAX_ENTRIES);

  const zh = {
    path: FEED_FILE,
    data: feedXml(Object.assign({}, base, {
      lang: shared.baseLanguage(cfg),
      siteUrl: absUrl(''),
      selfUrl: absUrl(FEED_FILE),
      entries: posts.map(post => entryFrom(post, {
        summary: summary(post, excerptLength())
      }))
    }))
  };

  if (cfg.mode !== 'bilingual') return zh;

  /* ---- The mirror ------------------------------------------
   * Same posts, translated bodies. The summary comes from rendering the
   * translation's markdown, not from stripping it: a translation file can
   * contain a `{% verse %}` block (the poem is deliberately left in the
   * original), and stripping markdown by regex would leak the tag's own
   * `{% verse @王國維《人間詞話》 %}` text into the summary.
   *
   * That is a second render of these files in one build — `kz-translations`
   * already rendered them. The alternative is reading what that generator
   * produced, and Hexo runs generators concurrently, so it would be a race.
   * Eleven markdown files is the cheaper thing to spend.
   */
  const target = cfg.target_language;
  const bySource = new Map();
  locals.posts.each(post => bySource.set(shared.sourceKey(post.source), post));

  const jobs = [];
  for (const { file, data } of shared.listTranslations(hexo, cfg)) {
    const post = bySource.get(shared.sourceKey(data.source));
    if (!post) continue; // i18n.js already warns about this file
    if (post.translate === false) continue;
    jobs.push(
      hexo.post
        .render(null, { content: data._content || '', engine: 'md' })
        .then(rendered => entryFrom(post, {
          title: data.title || post.title,
          route: target + '/' + shared.routeKey(post.path),
          summary: excerpt(rendered.content, excerptLength())
        }))
        .catch(err => {
          hexo.log.error('[kz] feed: cannot render translation %s: %s', file, err.message);
          return null;
        })
    );
  }

  return Promise.all(jobs).then(results => {
    const entries = results
      .filter(Boolean)
      .sort((a, b) => (a.published < b.published ? 1 : a.published > b.published ? -1 : 0))
      .slice(0, MAX_ENTRIES);

    return [zh, {
      path: target + '/' + FEED_FILE,
      data: feedXml(Object.assign({}, base, {
        lang: target,
        siteUrl: absUrl(target + '/'),
        selfUrl: absUrl(target + '/' + FEED_FILE),
        entries: entries
      }))
    }];
  });
});

/* =============================================================
 * Helper
 * ========================================================== */

/**
 * The feed for the language the current page is in. Both the `<head>`
 * autodiscovery link and the home page's RSS icon go through this, so a
 * reader on the English side is handed the English feed. The landing page
 * counts as whichever language it renders in (`i18n.entry_language`).
 */
hexo.extend.helper.register('kz_feed_url', function() {
  const cfg = shared.config(hexo);
  const lang = (this.page && this.page.lang) || shared.baseLanguage(cfg);
  return cfg.mode === 'bilingual' && lang === cfg.target_language
    ? '/' + cfg.target_language + '/' + FEED_FILE
    : '/' + FEED_FILE;
});
