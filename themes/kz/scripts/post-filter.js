/* global hexo */
'use strict';

const pagination = require('hexo-pagination');

/**
 * Theme "kz" — post visibility and the two streams.
 *
 * The existing posts use two front-matter flags inherited from the
 * previous theme, and both are honoured here so nothing silently
 * changes meaning:
 *
 *   hide: true      hidden from every listing (its permalink still works)
 *   archive: true   hidden from the post index only
 *   sticky: N       higher N floats to the top of the index
 *
 * On top of that, `section:` splits the site in two:
 *
 *   section: notes      (default) technical writing, at /notes/
 *   section: thoughts    everything else, at /thoughts/
 *
 * A thought carries no taxonomy. Its `tags:` are ignored rather than
 * merged in — see the `tag` generator below — so a stray tag on a
 * personal entry cannot conjure a /tags/ page or pad a count in the
 * notes rail.
 */

/** `notes` unless the post says otherwise. */
function isThought(post) {
  return String(post.section || '').trim().toLowerCase() === 'thoughts';
}

hexo.extend.filter.register('before_generate', function() {
  if (typeof this._bindLocals === 'function') this._bindLocals();

  const all = this.locals.get('posts');
  const hidden = all.filter(post => post.hide);
  const listed = all.filter(post => !post.hide);
  const indexed = all.filter(post => !post.hide && !post.archive);

  this.locals.set('all_posts', all);
  this.locals.set('hidden_posts', hidden);
  this.locals.set('posts', listed);

  // The two streams, each already stripped of hidden posts.
  this.locals.set('note_posts', listed.filter(post => !isThought(post)));
  this.locals.set('thought_posts', listed.filter(isThought));

  // `archive: true` only ever meant "keep it off the index".
  this.locals.set('index_posts', indexed.filter(post => !isThought(post)));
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
// `archive`, `sticky` and the notes/thoughts split.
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

// The other stream. Strictly chronological — `sticky` is a feed device and
// a journal has no feed to float to the top of.
hexo.extend.generator.register('kz-thoughts', function(locals) {
  const dir = (hexo.theme.config && hexo.theme.config.thoughts_dir) || 'thoughts';
  const posts = (locals.thought_posts || locals.posts.filter(isThought)).sort('-date');

  return {
    path: dir.replace(/\/*$/, '/') + 'index.html',
    layout: ['thoughts'],
    data: { title: 'thoughts', posts: posts, __thoughts: true }
  };
});

/*
 * Tags belong to the notes stream only. This replaces hexo-generator-tag
 * rather than wrapping it: `tag.posts` is a Warehouse virtual, so the post
 * list has to be narrowed on the way past, not assigned over. A tag whose
 * every post is a thought then produces no page at all, instead of a page
 * listing nothing.
 */
hexo.extend.generator.register('tag', function(locals) {
  const config = this.config;
  const opts = config.tag_generator || {};
  const perPage = opts.per_page == null ? 10 : opts.per_page;
  const orderBy = opts.order_by || '-date';
  const paginationDir = config.pagination_dir || 'page';

  const notes = locals.note_posts || locals.posts.filter(post => !isThought(post));
  const keep = new Set(notes.map(post => post._id));

  return locals.tags.toArray().reduce((pages, tag) => {
    const posts = tag.posts.filter(post => keep.has(post._id)).sort(orderBy);
    if (!posts.length) return pages;

    return pages.concat(pagination(tag.path, posts, {
      perPage: perPage,
      layout: ['tag'],
      format: paginationDir + '/%d/',
      data: { tag: tag.name }
    }));
  }, []);
});
