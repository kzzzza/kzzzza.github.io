/* global hexo */
'use strict';

/**
 * Theme "kz" — content tags.
 *
 * The existing posts were written against Fluid's tag set, so the
 * same names are kept here with the theme's own markup. Only the
 * tags actually used in source/ are implemented; add more as needed.
 */

const widgets = require('./lib/widgets');

const VALID_NOTE = ['info', 'success', 'warning', 'danger', 'primary', 'default'];

function renderInner(content) {
  return hexo.render.renderSync({ text: content, engine: 'markdown' });
}

/*
 * {% note info %}
 * body
 * {% endnote %}
 */
hexo.extend.tag.register('note', (args, content) => {
  let kind = (args[0] || 'info').toLowerCase();
  if (!VALID_NOTE.includes(kind)) kind = 'info';
  return '<div class="note note-' + kind + '">' + renderInner(content) + '</div>';
}, { ends: true });

/*
 * {% label success @text %}
 */
hexo.extend.tag.register('label', args => {
  const parts = args.join(' ').split('@');
  const kind = (parts[0] || 'default').trim();
  const text = (parts[1] || '').trim();
  return '<span class="label label-' + kind + '">' + text + '</span>';
}, { ends: false });

/*
 * {% fold info @summary %}
 * body
 * {% endfold %}
 */
hexo.extend.tag.register('fold', (args, content) => {
  const parts = args.join(' ').split('@');
  const kind = (parts[0] || 'default').trim();
  const text = (parts[1] || 'details').trim();
  return '<details class="fold fold-' + kind + '">' +
    '<summary class="fold-title">' + text + '</summary>' +
    '<div class="fold-content">' + renderInner(content) + '</div>' +
    '</details>';
}, { ends: true });

/*
 * {% verse %}                     韻文，一列一句
 * 白髮三千丈
 * {% endverse %}
 *
 * {% verse prose @王國維《人間詞話》 %}    散文，自動折列
 * 古今之成大事業、大學問者…
 * {% endverse %}
 *
 * {% verse lyrics @作者《歌名》 %}      歌词，横排并保留空行分节
 * 第一行歌词
 * 第二行歌词
 * {% endverse %}
 *
 * Quotations and lyrics share the same font and translation protection.
 * Three things make this different from every other tag here:
 *
 * 1. The content is NOT run through the markdown renderer. A poem is
 *    verbatim text — `*` is a character, not emphasis, and a blank line is
 *    a stanza break rather than a paragraph. It is escaped and split on
 *    newlines instead, one element per line.
 * 2. tools/lib/protect.mjs sends the whole block to the translator as a
 *    single opaque token, so the poem reaches the English pages in the
 *    script it was quoted in.
 * 3. Write the traditional original here; nothing converts it, because
 *    简→繁 is one-to-many and gets 云/雲 and 卷/捲 wrong in exactly the
 *    pre-Tang texts worth quoting.
 *
 * The modes have different line-breaking rules:
 *
 *   verse (default)  A column IS a line, so a line must never wrap —
 *                    「舉頭望明月，低頭思故鄉」 split across two columns is
 *                    two lines that were never two lines. The block is
 *                    therefore as long as its longest line and has no
 *                    height cap: a cap plus an unwrappable line can only
 *                    ever mean text is cut off.
 *   prose            A quoted paragraph — 詞話, 序, 註 — has no lines to
 *                    preserve, and a vertical book sets it by flowing it
 *                    into column after column, right to left. Wrapping is
 *                    correct here, so the 70vh cap is safe: it makes more
 *                    columns instead of losing characters.
 *   lyrics           Horizontal lines, with blank lines separating stanzas.
 *                    Long lines wrap to the available width, with no height
 *                    cap or vertical verse's 32-character limit.
 */
const MODES = ['verse', 'prose', 'lyrics'];

/*
 * Guard rail. In verse mode a line cannot wrap, so a pasted paragraph
 * becomes one absurdly long column instead of the poem the author meant.
 * 32 characters is far above any real line — 「路漫漫其修遠兮，吾將上下而求索」
 * is 15 — and far below a paragraph, so this only ever fires on the actual
 * mistake. It throws rather than trims: this exact case used to lose two
 * thirds of a quotation with no sign on the page, and how much it lost
 * depended on the reader's window height.
 */
const MAX_VERSE_LINE = 32;

const ESCAPE = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = s => String(s).replace(/[&<>"]/g, c => ESCAPE[c]);

/*
 * Stand short runs of digits upright in one square instead of leaving them
 * on their side. Done here rather than asked of the author, who cannot pass
 * markup through an escaped block anyway. Only one or two digits: three
 * combined into a single square is wider than the column.
 */
const upright = s => s.replace(/\d{1,2}(?!\d)/g, m => '<span class="verse-num">' + m + '</span>');
const verseText = s => upright(escapeHtml(s));

hexo.extend.tag.register('verse', function (args, content) {
  const head = args.join(' ').split('@');
  const mode = (head[0] || '').trim().toLowerCase() || 'verse';
  const src = head[1];

  const where = (this && (this.source || this.title)) ? ` (${this.source || this.title})` : '';
  if (!MODES.includes(mode)) {
    throw new Error(`verse: no such mode: ${mode}${where} — use one of ${MODES.join(', ')}`);
  }

  const body = String(content).trim();
  const sourceLines = body ? body.split(/\r?\n/).map(l => l.trim()) : [];
  const raw = mode === 'lyrics' ? sourceLines : sourceLines.filter(Boolean);

  if (mode === 'verse') {
    const long = raw.find(l => l.length > MAX_VERSE_LINE);
    if (long) {
      throw new Error(
        `verse: a line is ${long.length} characters${where}, and a verse line cannot wrap — ` +
        `it would run past the block and be cut off.\n` +
        `  ${long.slice(0, 24)}…\n` +
        `  Break it into lines, or use {% verse prose %} if it is prose rather than verse.`
      );
    }
  }

  const text = mode === 'lyrics' ? escapeHtml : verseText;
  const lines = raw.map(l => '<span class="verse-line">' + text(l) + '</span>');
  if (src) lines.push('<span class="verse-src">' + text(src.trim()) + '</span>');

  const cls = mode === 'verse' ? 'verse' : 'verse is-' + mode;
  return '<div class="' + cls + '"><div class="verse-inner">' + lines.join('') + '</div></div>';
}, { ends: true });

/*
 * {% widget guitar/01_plucked_string 420 @ 弦振动与谐波频谱 %}
 * 说明文字，走 markdown，可以省略。
 * {% endwidget %}
 *
 * Embeds a piece of interactive HTML from `source/_widgets/<id>.html`.
 * The file is served as its own document at /widget/<id>/ (see
 * scripts/widget.js) and shown here in an iframe — one frame per widget,
 * because the fragments a chat exports each assume they own the document
 * and collide on ids and top-level names the moment two share one.
 *
 * Arguments: the id, an optional initial height in pixels, then `@` and
 * the title. The height only decides how much room the frame takes
 * before its script reports the real one, so it is a hint against layout
 * shift, not a constraint — getting it wrong costs a small jump, and the
 * default suits most of them.
 *
 * Both the title and the file are required, and a missing one throws
 * rather than degrades: a widget is the point of the paragraph around
 * it, so a silently dead iframe is worse than a failed build. The title
 * is the frame's accessible name — without it a screen reader announces
 * thirteen frames called "iframe".
 */
const DEFAULT_HEIGHT = 460;

hexo.extend.tag.register('widget', function (args, content) {
  const head = args.join(' ').split('@');
  const spec = (head[0] || '').trim().split(/\s+/).filter(Boolean);
  const title = (head[1] || '').trim();
  const where = (this && (this.source || this.title)) ? ` (${this.source || this.title})` : '';

  const id = spec[0];
  if (!id) throw new Error(`widget: no widget named${where} — {% widget <group>/<name> @ <title> %}`);
  if (!title) {
    throw new Error(
      `widget: ${id} has no title${where} — write {% widget ${id} @ <title> %}.\n` +
      `  It is the frame's accessible name; without it the page has an unnamed iframe in it.`
    );
  }

  let height = DEFAULT_HEIGHT;
  if (spec.length > 1) {
    if (!/^\d{2,4}$/.test(spec[1])) {
      throw new Error(`widget: ${id} — "${spec[1]}" is not a height in pixels${where}`);
    }
    height = Number(spec[1]);
  }

  const found = widgets.resolve(hexo, id);
  if (!found) {
    throw new Error(
      `widget: no such widget: ${id}${where}\n` +
      `  Expected source/_widgets/${id}.html.\n` +
      `  Known: ${widgets.list(hexo).map(w => w.id).join(', ') || '(none)'}`
    );
  }

  const href = widgets.url(hexo, found.id);
  const note = String(content || '').trim();

  // A fragment's frame grows to its content; a complete page keeps the
  // height written here and scrolls inside it.
  const fixed = widgets.isPage(found.file) ? ' data-fixed' : '';

  return '<figure class="widget">' +
    '<iframe class="widget-frame" src="' + href + '" title="' + escapeHtml(title) + '"' +
    ' height="' + height + '" loading="lazy"' + fixed + '></iframe>' +
    '<figcaption class="widget-cap">' +
    '<a class="widget-open" href="' + href + '" target="_blank" rel="noopener">' +
    escapeHtml(title) + '</a>' +
    (note ? '<span class="widget-note">' + renderInner(note) + '</span>' : '') +
    '</figcaption>' +
    '</figure>';
}, { ends: true });
