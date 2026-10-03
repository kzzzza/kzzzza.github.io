'use strict';

/**
 * Theme "kz" — turning rendered HTML back into plain text.
 *
 * A plain module rather than a Hexo script, for the reason spelled out in
 * `i18n-config.js`: Hexo gives each script its own scope, so `helpers.js`
 * and `feed.js` cannot borrow a function from one another. Both need the
 * same definition of "what this post says with the markup taken off" — the
 * post list shows it under a title, the feed hands it to a reader — and two
 * copies would drift.
 */

/**
 * Strip HTML tags and collapse whitespace. Embedded styles/scripts are not
 * article prose (MathJax includes a style block with each rendered formula).
 *
 * `<pre>` and `<code>` go first and whole: a code sample says nothing about
 * what an article is about, and its contents would otherwise dominate the
 * first 200 characters of a post that opens with a snippet.
 */
function toPlain(html) {
  return String(html || '')
    .replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<pre[\s\S]*?<\/pre>/gi, ' ')
    .replace(/<code[\s\S]*?<\/code>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** `toPlain`, then the first `len` characters with an ellipsis if it cut. */
function excerpt(html, len) {
  const text = toPlain(html);
  const limit = len > 0 ? len : 200;
  return text.length > limit ? text.slice(0, limit) + '…' : text;
}

/**
 * A post's summary: the author's `<!-- more -->` cut if they made one,
 * otherwise the opening `len` characters.
 *
 * The marker only wins when there is text above it. A post that opens with a
 * figure and then cuts — `![](…)` followed by `<!-- more -->` — has an excerpt
 * that is truthy HTML containing no words, and taking it at face value ships
 * an empty summary: a blank row in the post list, a blank entry in the feed.
 */
function summary(post, len) {
  if (post.excerpt) {
    const marked = toPlain(post.excerpt);
    if (marked) return marked;
  }
  return excerpt(post.content, len);
}

module.exports = { toPlain, excerpt, summary };
