/**
 * Theme "kz" — the post's half of the widget bridge.
 *
 * A widget is an iframe (see themes/kz/scripts/widget.js for why), and an
 * iframe is a hole in the page: it does not grow with its content and it
 * does not know the site's colour scheme. This closes both gaps.
 *
 * The scheme is watched rather than hooked: main.js's toggle sets
 * `data-scheme` on <html> and knows nothing about widgets, and a
 * MutationObserver on that one attribute keeps it that way.
 */

export function mountWidgets() {
  const frames = Array.from(document.querySelectorAll('.widget-frame'));
  if (!frames.length) return;

  const scheme = () =>
    document.documentElement.getAttribute('data-scheme') === 'dark' ? 'dark' : 'light';

  const push = frame => {
    // Cross-origin would throw; these are same-origin, but a frame that
    // has not loaded yet has no contentWindow to post to.
    try {
      if (frame.contentWindow) {
        frame.contentWindow.postMessage({ type: 'kz-scheme', scheme: scheme() }, '*');
      }
    } catch (e) { /* not ready */ }
  };

  window.addEventListener('message', event => {
    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;

    const frame = frames.find(f => f.contentWindow === event.source);
    if (!frame) return;

    if (msg.type === 'kz-widget-ready') {
      push(frame);
    } else if (msg.type === 'kz-widget-height' && msg.height > 0) {
      // A complete page sizes itself; only fragments are grown to fit.
      if (!frame.hasAttribute('data-fixed')) frame.style.height = msg.height + 'px';
    }
  });

  // `load` covers the frames that were ready before this module was, and
  // the ones lazy-loading brings in later.
  frames.forEach(frame => {
    frame.addEventListener('load', () => push(frame));
    push(frame);
  });

  new MutationObserver(() => frames.forEach(push))
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-scheme'] });
}
