// Keep an embedded workbench usable when its host does not allow native fullscreen.
(() => {
  'use strict';
  const page = document.querySelector('.studio-page');
  const frame = page?.querySelector('.widget-frame');
  if (!frame) return;
  let expanded = false;
  let previousScroll = 0;
  let currentRequest = 0;
  function restoreScroll() {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!expanded && !document.fullscreenElement) window.scrollTo(0, previousScroll);
    }));
  }

  function setExpanded(value) {
    if (value === expanded) return;
    if (value) previousScroll = window.scrollY;
    expanded = value;
    page.classList.toggle('studio-workspace-expanded', value);
    document.documentElement.classList.toggle('studio-workspace-open', value);
    if (!value) restoreScroll();
    frame.focus({ preventScroll: true });
  }

  window.addEventListener('message', event => {
    if (event.source !== frame.contentWindow || event.origin !== window.location.origin) return;
    if (event.data?.type !== 'studio-workspace') return;
    currentRequest = event.data.requestId;
    setExpanded(event.data.expanded === true);
    // Capture the original page position before the child requests native fullscreen.
    frame.contentWindow.postMessage({ type: 'studio-workspace-ready', requestId: currentRequest, expanded }, window.location.origin);
  });

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !expanded) return;
    event.preventDefault();
    setExpanded(false);
    frame.contentWindow.postMessage({ type: 'studio-workspace-exit', requestId: currentRequest }, window.location.origin);
  }, true);
  document.addEventListener('fullscreenchange', () => {
    if (!expanded && !document.fullscreenElement) restoreScroll();
  });
})();
