/* global hexo */
'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Theme "kz" — index pages that have no markdown source of their own.
 * Anything the site does provide in source/ wins, so adding
 * source/tags/index.md later simply takes over.
 */

function missing(...segments) {
  return !fs.existsSync(path.join(hexo.source_dir, ...segments));
}

if (missing('tags', 'index.md')) {
  hexo.extend.generator.register('kz-tags', function(locals) {
    return { path: 'tags/index.html', data: { title: 'tags' }, layout: 'tags' };
  });
}

if (missing('categories', 'index.md')) {
  hexo.extend.generator.register('kz-categories', function(locals) {
    // Only worth a page once something is actually categorised.
    if (!locals.categories.length) return;
    return { path: 'categories/index.html', data: { title: 'categories' }, layout: 'categories' };
  });
}

if (missing('404.html') && missing('404.md')) {
  hexo.extend.generator.register('kz-404', function(locals) {
    return { path: '404.html', data: { title: '404' }, layout: '404' };
  });
}
