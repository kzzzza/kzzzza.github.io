/* global hexo */
'use strict';

/**
 * Theme "kz" — template helpers.
 * Registered automatically by Hexo at startup.
 */

const i18nConfig = require('./lib/i18n-config');
const { toPlain, summary } = require('./lib/text');

const CJK_RE = /[㐀-䶿一-鿿豈-﫿぀-ヿ]/g;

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
  return summary(post, this.theme.post && this.theme.post.excerpt_length);
});

/**
 * The site has two streams, and a post says which one it is in:
 *
 *   section: notes      technical writing — carries `kind` and `tags`
 *   section: thoughts    everything else — no taxonomy at all
 *
 * `notes` is the default, so only a thought has to declare itself.
 */
hexo.extend.helper.register('kz_stream', function(post) {
  return String(post.section || '').trim().toLowerCase() === 'thoughts' ? 'thoughts' : 'notes';
});

/**
 * A note's genre — why it was written, one of five, declared in front
 * matter. The filename prefix (Note_/Tool_/Bug_...) is the fallback for
 * anything written before `kind:` existed; it is a sort key now, not a
 * classification, so renaming a file no longer moves a post between
 * groups (and no longer changes its URL).
 */
const KINDS = ['project', 'paper', 'bug', 'toolchain', 'guide'];

hexo.extend.helper.register('kz_kind', function(post) {
  const declared = String(post.kind || '').trim().toLowerCase();
  if (KINDS.indexOf(declared) !== -1) return declared;
  const base = String(post.source || '').split('/').pop() || '';
  const m = base.match(/^([A-Za-z]+)_/);
  return m ? m[1].toLowerCase() : 'misc';
});

hexo.extend.helper.register('kz_kinds', function() {
  return KINDS;
});

/**
 * TOC whose headings with inline math do not swallow the MJX CSS.
 *
 * `markdown-it-mathjax3` renders `$...$` server-side and drops a
 * `<style>` block with the SVG scaling rules (`#mjx-... { ... }`)
 * right into the element the math appeared in. Hexo's `toc()` reads
 * heading text with htmlparser2's textContent, which includes the text
 * of a `<style>` — so every heading with math became a TOC entry
 * followed by three kilobytes of CSS. Strip those blocks from a copy
 * used only for the TOC; the page keeps them, because the SVG math
 * does not scale without them.
 */
hexo.extend.helper.register('kz_toc', function(content, options) {
  const clean = String(content || '').replace(
    /(<h([1-6])(?: [^>]*)?>)([\s\S]*?)(<\/h\2>)/gi,
    (m, open, depth, inner, close) =>
      open + inner.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '') + close
  );
  return this.toc(clean, options);
});

/**
 * Serialise theme values that the client-side modules need. */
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
      host: (t.terminal && t.terminal.host) || 'blog'
    },
    profile: {
      name: (t.profile && t.profile.name) || this.config.title,
      avatar: (t.profile && t.profile.avatar) || ''
    }
  });
});

/**
 * Pick a config string for the page's language.
 *
 * Config values do not go through the translation pipeline — that reads
 * markdown, not YAML — so an entry that wants an English form carries it
 * beside the original, suffixed with the target language:
 *
 *   title: 菜鸟教程          title_en: runoob
 *   link:  https://hexo.io/zh-cn/    link_en: https://hexo.io/
 *
 * The suffix is the configured target language rather than a literal
 * `_en`, so renaming the target does not silently strip every override.
 * Anything without an override falls back to the original, which is why
 * a half-translated list still renders completely.
 */
hexo.extend.helper.register('kz_l10n', function(entry, field) {
  if (!entry) return '';
  const cfg = i18nConfig.config(hexo);
  const lang = (this.page && this.page.lang) || '';

  if (cfg.mode === 'bilingual' && lang === cfg.target_language) {
    const localized = entry[field + '_' + cfg.target_language];
    if (localized != null && String(localized) !== '') return localized;
  }
  return entry[field];
});
