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

// Block elements end a line; everything else is inline. Without this the
// whole post collapses to a single line and the shell's line tools — head,
// tail, grep, wc -l — have nothing to work with.
const BLOCK_RE = /<\/(?:p|div|h[1-6]|li|tr|blockquote|section|article|ul|ol|table|figure|figcaption|dt|dd)\s*>/gi;

function toLines(html) {
  return String(html || '')
    .replace(/<pre[\s\S]*?<\/pre>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(BLOCK_RE, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .split('\n')
    .map(l => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function toPlain(html) {
  return toLines(html).join(' ');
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
      const lines = toLines(post.content);
      const plain = lines.join(' ');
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
        lines: lines
      };
      posts.children[section].children[name] = node;

      node.tags.forEach(tag => {
        if (!tags.children[tag]) tags.children[tag] = dir();
        // Tag entries are links back into posts/, like symlinks. They carry
        // only what a listing needs — the body lives at the target, and
        // copying it here would serialise every post once per tag.
        tags.children[tag].children[name] = {
          type: 'link',
          target: '/posts/' + section + '/' + name,
          title: node.title,
          url: node.url,
          date: node.date,
          tags: node.tags,
          words: node.words,
          size: node.size
        };
      });
    });

  // Standalone pages become top-level files. Assets that Hexo happens
  // to model as pages (stray .css/.js under source/) are not content.
  locals.pages.each(page => {
    if (!/\.md$/i.test(String(page.source || ''))) return;
    // A `redirect:` page is a signpost left at a retired URL, not a file.
    if (page.redirect) return;
    const lines = toLines(page.content);
    const plain = lines.join(' ');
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
      lines: lines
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
