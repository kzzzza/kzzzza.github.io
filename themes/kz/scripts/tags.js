/* global hexo */
'use strict';

/**
 * Theme "kz" — content tags.
 *
 * The existing posts were written against Fluid's tag set, so the
 * same names are kept here with the theme's own markup. Only the
 * tags actually used in source/ are implemented; add more as needed.
 */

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
