/* global hexo */
'use strict';

/**
 * Theme "kz" — template helpers.
 * Registered automatically by Hexo at startup.
 */

const CJK_RE = /[㐀-䶿一-鿿豈-﫿぀-ヿ]/g;

/** Strip HTML tags and collapse whitespace. */
function toPlain(html) {
  return String(html || '')
    .replace(/<pre[\s\S]*?<\/pre>/gi, ' ')
    .replace(/<code[\s\S]*?<\/code>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Word count that treats each CJK character as a word, which is the
 * only way the number means anything for this blog's content.
 */
hexo.extend.helper.register('kz_wordcount', function(content) {
  const text = toPlain(content);
  const cjk = (text.match(CJK_RE) || []).length;
  const latin = text.replace(CJK_RE, ' ').split(/\s+/).filter(Boolean).length;
  return cjk + latin;
});

hexo.extend.helper.register('kz_readtime', function(content) {
  const wpm = this.theme.post && this.theme.post.words_per_minute || 380;
  const words = this.kz_wordcount(content);
  return Math.max(1, Math.round(words / wpm));
});

/**
 * Excerpt: honour an explicit `<!-- more -->` marker, otherwise take the
 * first N plain-text characters.
 */
hexo.extend.helper.register('kz_excerpt', function(post) {
  if (post.excerpt) return toPlain(post.excerpt);
  const len = this.theme.post && this.theme.post.excerpt_length || 200;
  const text = toPlain(post.content);
  return text.length > len ? text.slice(0, len) + '…' : text;
});

/**
 * Group posts by the leading token of their source filename
 * (Note_/Tool_/Bug_...). This is the same grouping the terminal's
 * virtual filesystem uses, so the two views agree.
 */
hexo.extend.helper.register('kz_section', function(post) {
  const src = String(post.source || '');
  const base = src.split('/').pop() || '';
  const m = base.match(/^([A-Za-z]+)_/);
  return m ? m[1] : 'misc';
});

/** Serialise theme values that the client-side modules need. */
hexo.extend.helper.register('kz_client_config', function() {
  const t = this.theme;
  return JSON.stringify({
    root: this.config.root || '/',
    title: this.config.title,
    accent: t.accent,
    banner: t.banner || {},
    ascii: t.ascii || {},
    scrollbar: t.scrollbar || {},
    terminal: {
      enable: !!(t.terminal && t.terminal.enable),
      user: (t.terminal && t.terminal.user) || 'kz',
      host: (t.terminal && t.terminal.host) || 'blog',
      motd: (t.terminal && t.terminal.motd) || ''
    },
    profile: {
      name: (t.profile && t.profile.name) || this.config.title,
      avatar: (t.profile && t.profile.avatar) || ''
    }
  });
});
