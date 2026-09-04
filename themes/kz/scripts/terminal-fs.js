/* global hexo */
'use strict';

/**
 * Theme "kz" — build-time generator for the terminal's virtual filesystem.
 *
 * Emits /terminal-fs.json, a static snapshot of the site's content shaped
 * like a POSIX tree. The terminal fetches it lazily on first summon, so it
 * costs nothing on first paint.
 */

const CJK_RE = /[㐀-䶿一-鿿豈-﫿぀-ヿ]/g;

function toPlain(html) {
  return String(html || '')
    .replace(/<pre[\s\S]*?<\/pre>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function countWords(text) {
  const cjk = (text.match(CJK_RE) || []).length;
  const latin = text.replace(CJK_RE, ' ').split(/\s+/).filter(Boolean).length;
  return cjk + latin;
}

/** `source/_posts/Note_learn_rl.md` -> { section: 'Note', name: 'learn_rl.md' } */
function splitSource(source) {
  const base = String(source || '').split('/').pop() || 'untitled.md';
  const m = base.match(/^([A-Za-z]+)_(.+)$/);
  if (m) return { section: m[1], name: m[2] };
  return { section: 'misc', name: base };
}

function dir() {
  return { type: 'dir', children: {} };
}

hexo.extend.generator.register('kz-terminal-fs', function(locals) {
  const cfg = this.config;
  const theme = this.theme.config || {};

  const root = dir();
  const posts = dir();
  const tags = dir();
  root.children.posts = posts;
  root.children.tags = tags;

  let totalWords = 0;
  let earliest = null;

  locals.posts
    .filter(p => !p.hide)
    .sort('-date')
    .each(post => {
      const plain = toPlain(post.content);
      const words = countWords(plain);
      totalWords += words;

      const when = post.date ? post.date.toDate() : null;
      if (when && (!earliest || when < earliest)) earliest = when;

      const { section, name } = splitSource(post.source);
      if (!posts.children[section]) posts.children[section] = dir();

      const node = {
        type: 'file',
        title: post.title || name,
        url: cfg.root.replace(/\/$/, '') + '/' + String(post.path).replace(/^\//, ''),
        date: post.date ? post.date.format('YYYY-MM-DD') : '',
        tags: (post.tags && post.tags.map(t => t.name)) || [],
        words: words,
        size: plain.length,
        excerpt: plain.slice(0, 400)
      };
      posts.children[section].children[name] = node;

      node.tags.forEach(tag => {
        if (!tags.children[tag]) tags.children[tag] = dir();
        // Tag entries are links back into posts/, like symlinks.
        tags.children[tag].children[name] = Object.assign({}, node, {
          type: 'link',
          target: '/posts/' + section + '/' + name
        });
      });
    });

  // Standalone pages become top-level files. Assets that Hexo happens
  // to model as pages (stray .css/.js under source/) are not content.
  locals.pages.each(page => {
    if (!/\.md$/i.test(String(page.source || ''))) return;
    const plain = toPlain(page.content);
    const base = String(page.source || '').replace(/\/index\.md$/, '').replace(/\.md$/, '');
    const name = (base.split('/').pop() || 'page') + '.md';
    if (name === 'index.md') return; // the landing page itself
    root.children[name] = {
      type: 'file',
      title: page.title || name,
      url: cfg.root.replace(/\/$/, '') + '/' + String(page.path).replace(/^\//, ''),
      date: page.date ? page.date.format('YYYY-MM-DD') : '',
      tags: [],
      words: countWords(plain),
      size: plain.length,
      excerpt: plain.slice(0, 400)
    };
  });

  const payload = {
    site: {
      title: cfg.title,
      author: cfg.author,
      url: cfg.url,
      description: cfg.description || '',
      postCount: locals.posts.filter(p => !p.hide).length,
      tagCount: Object.keys(tags.children).length,
      words: totalWords,
      since: earliest ? earliest.getFullYear() : (theme.footer && theme.footer.since) || '',
      generator: 'Hexo ' + (hexo.version || '')
    },
    tree: root
  };

  return {
    path: 'terminal-fs.json',
    data: JSON.stringify(payload)
  };
});
