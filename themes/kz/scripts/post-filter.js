/* global hexo */
'use strict';

const pagination = require('hexo-pagination');

/**
 * Theme "kz" — post visibility.
 *
 * The existing posts use two front-matter flags inherited from the
 * previous theme, and both are honoured here so nothing silently
 * changes meaning:
 *
 *   hide: true      hidden from every listing (its permalink still works)
 *   archive: true   hidden from the post index only
 *   sticky: N       higher N floats to the top of the index
 */

hexo.extend.filter.register('before_generate', function() {
  if (typeof this._bindLocals === 'function') this._bindLocals();

  const all = this.locals.get('posts');
  const hidden = all.filter(post => post.hide);
  const listed = all.filter(post => !post.hide);
  const indexed = all.filter(post => !post.hide && !post.archive);

  this.locals.set('all_posts', all);
  this.locals.set('hidden_posts', hidden);
  this.locals.set('posts', listed);
  this.locals.set('index_posts', indexed);
});

// Hidden posts still need their own page generated.
const originalPostGenerator = hexo.extend.generator.get('post');

hexo.extend.generator.register('post', function(locals) {
  const merged = new locals.posts.constructor(
    locals.posts.data.concat(locals.hidden_posts ? locals.hidden_posts.data : [])
  );
  return originalPostGenerator.call(this, Object.assign({}, locals, { posts: merged }));
});

// Replaces hexo-generator-index so the listing can respect
// `archive` and `sticky`.
hexo.extend.generator.register('index', function(locals) {
  const config = this.config;
  const source = locals.index_posts || locals.posts;
  const posts = source.sort(config.index_generator.order_by || '-date');

  // Stable within equal sticky values because the date sort ran first.
  posts.data.sort((a, b) => (b.sticky || 0) - (a.sticky || 0));

  return pagination(config.index_generator.path || '', posts, {
    perPage: config.index_generator.per_page,
    layout: ['index'],
    format: (config.pagination_dir || 'page') + '/%d/',
    data: { __index: true }
  });
});
