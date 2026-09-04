/* global hexo */
'use strict';

/**
 * Theme "kz" — inline SVG icons.
 *
 * Inlined rather than loaded as a sprite or an icon font: there are a
 * handful of them, they must inherit `currentColor` so hover works with
 * the rest of the theme, and the landing page should not wait on a
 * second request to draw itself.
 *
 * Everything but the GitHub mark is drawn as strokes on a 24×24 grid, to
 * match the line work the rest of the theme is made of. The GitHub mark is
 * only recognisable filled, so it stays as the official path.
 */

const STROKE =
  'fill="none" stroke="currentColor" stroke-width="1.6" ' +
  'stroke-linecap="round" stroke-linejoin="round"';

const ICONS = {
  github:
    '<path fill="currentColor" d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2q-3.3.7-4-1.6c-.3-.7-.7-1-1.2-1.2-.8-.5 0-.5 0-.5.8 0 1.3.6 1.6 1.1.7 1.3 2 1 2.5.7.1-.6.4-1 .7-1.2-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.2-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.7 1.7.3 2.9.1 3.2a4.6 4.6 0 0 1 1.3 3.2c0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3Z"/>',
  mail:
    '<rect ' + STROKE + ' x="2.8" y="4.8" width="18.4" height="14.4" rx="1.6"/>' +
    '<path ' + STROKE + ' d="m3.4 6.6 8.6 6.1 8.6-6.1"/>',
  rss:
    '<path ' + STROKE + ' d="M4.5 10.5a9 9 0 0 1 9 9"/>' +
    '<path ' + STROKE + ' d="M4.5 4a16 16 0 0 1 15.5 15.5"/>' +
    '<circle fill="currentColor" cx="5.2" cy="18.8" r="1.7"/>',
  link:
    '<path ' + STROKE + ' d="M10 13.8a4 4 0 0 0 5.7 0l3-3a4 4 0 1 0-5.7-5.7l-1.7 1.7"/>' +
    '<path ' + STROKE + ' d="M14 10.2a4 4 0 0 0-5.7 0l-3 3a4 4 0 1 0 5.7 5.7l1.7-1.7"/>'
};

/** Aliases, so `text: mail` in the config keeps working as a name. */
const ALIAS = { email: 'mail', 'e-mail': 'mail', git: 'github', feed: 'rss', web: 'link', site: 'link' };

/**
 * `kz_icon('github')` → an inline <svg>, or '' when there is no such icon.
 * The empty string is the signal to fall back to the link's text, so a
 * social entry naming something we do not draw still renders.
 */
hexo.extend.helper.register('kz_icon', function(name) {
  const key = String(name || '').trim().toLowerCase();
  const body = ICONS[key] || ICONS[ALIAS[key]];
  if (!body) return '';
  return '<svg class="icon" viewBox="0 0 24 24" width="24" height="24" ' +
         'aria-hidden="true" focusable="false">' + body + '</svg>';
});
