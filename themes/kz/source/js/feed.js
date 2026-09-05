/**
 * Theme "kz" — the index page's two controls.
 *
 * The server renders every post, grouped by year and month. This module
 * only ever hides rows and re-counts what is left, so the page is whole
 * without it: with JS off you get the full compact list, and the tag
 * chips are plain links to /tags/<name>/.
 */

const DENSITY_KEY = 'kz-feed-density';

/** localStorage throws in private mode on some browsers. */
function readStored(key) {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

function writeStored(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (e) {
    /* a remembered preference is not worth an exception */
  }
}

/* ---------------------------------------------------------------
 * URL state:  #kind=Note&tag=Robot,Summary
 * ------------------------------------------------------------- */
function readHash() {
  const state = { kind: '', tags: [] };
  const hash = location.hash.replace(/^#/, '');
  if (!hash) return state;

  hash.split('&').forEach(pair => {
    const eq = pair.indexOf('=');
    if (eq < 0) return;
    const key = decodeURIComponent(pair.slice(0, eq));
    const value = decodeURIComponent(pair.slice(eq + 1));
    if (key === 'kind') state.kind = value;
    else if (key === 'tag') state.tags = value.split(',').filter(Boolean);
  });
  return state;
}

function writeHash(state) {
  const parts = [];
  if (state.kind) parts.push('kind=' + encodeURIComponent(state.kind));
  if (state.tags.length) parts.push('tag=' + state.tags.map(encodeURIComponent).join(','));

  // replaceState, not assignment: setting location.hash to '' leaves a bare
  // '#' behind and pushes a history entry for every chip click.
  const url = location.pathname + location.search + (parts.length ? '#' + parts.join('&') : '');
  history.replaceState(null, '', url);
}

/* ------------------------------------------------------------- */
export function mountFeed() {
  const root = document.getElementById('feed');
  if (!root) return;

  const items = Array.from(root.querySelectorAll('.feed-item'));
  const months = Array.from(root.querySelectorAll('.feed-month'));
  const years = Array.from(root.querySelectorAll('.feed-year'));
  const empty = root.querySelector('.feed-empty');
  const count = root.querySelector('.feed-count');
  const clear = root.querySelector('.feed-clear');

  // The template ships the entries pre-parsed so the filter loop stays
  // string-free.
  const rows = items.map(el => ({
    el,
    kind: el.dataset.kind || '',
    tags: (el.dataset.tags || '').split('|').filter(Boolean)
  }));

  const state = readHash();

  /* ---- density ---------------------------------------------- */
  const density = root.querySelector('.feed-density');
  const modes = Array.from(root.querySelectorAll('.feed-mode'));

  function setDensity(mode, remember) {
    root.classList.toggle('is-excerpt', mode === 'excerpt');
    modes.forEach(b => {
      const on = b.dataset.density === mode;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    if (remember) writeStored(DENSITY_KEY, mode);
  }

  if (density) {
    density.hidden = false;
    setDensity(readStored(DENSITY_KEY) === 'excerpt' ? 'excerpt' : 'compact', false);
    modes.forEach(btn => {
      btn.addEventListener('click', () => setDensity(btn.dataset.density, true));
    });
  }

  /* ---- filters ---------------------------------------------- */
  const kindFacet = root.querySelector('[data-facet="kind"]');
  const kindPicks = Array.from(root.querySelectorAll('[data-kind].feed-pick'));
  const tagPicks = Array.from(root.querySelectorAll('[data-tag].feed-pick'));

  // The kind buttons have no page of their own to fall back to, so they
  // stay hidden until there is JS to make them work.
  if (kindFacet) kindFacet.hidden = false;

  function matches(row) {
    if (state.kind && row.kind !== state.kind) return false;
    // Tags intersect: picking two narrows, it does not widen.
    return state.tags.every(tag => row.tags.indexOf(tag) !== -1);
  }

  function apply() {
    let shown = 0;
    rows.forEach(row => {
      const on = matches(row);
      row.el.hidden = !on;
      if (on) shown++;
    });

    // A month with nothing left is a heading over a gap; so is its year.
    months.forEach(section => {
      section.hidden = !section.querySelector('.feed-item:not([hidden])');
    });
    years.forEach(section => {
      const live = section.querySelectorAll('.feed-item:not([hidden])').length;
      section.hidden = live === 0;
      const label = section.querySelector('[data-year-count]');
      if (label) label.textContent = label.textContent.replace(/\d+/, live);
    });

    if (count) count.textContent = count.textContent.replace(/\d+/, shown);
    if (empty) empty.hidden = shown !== 0;

    kindPicks.forEach(b => {
      const on = (b.dataset.kind || '') === state.kind;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    tagPicks.forEach(a => {
      const on = state.tags.indexOf(a.dataset.tag) !== -1;
      a.classList.toggle('is-on', on);
      // A link, so aria-pressed would be wrong; current says "this is the
      // filter you are looking at".
      if (on) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    if (clear) clear.hidden = !state.kind && !state.tags.length;

    writeHash(state);
  }

  kindPicks.forEach(btn => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.kind || '';
      state.kind = state.kind === kind ? '' : kind;
      apply();
    });
  });

  tagPicks.forEach(link => {
    link.addEventListener('click', event => {
      // Let modified clicks open /tags/<name>/ in a new tab as usual.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      const tag = link.dataset.tag;
      const at = state.tags.indexOf(tag);
      if (at === -1) state.tags.push(tag);
      else state.tags.splice(at, 1);
      apply();
    });
  });

  if (clear) {
    clear.addEventListener('click', () => {
      state.kind = '';
      state.tags = [];
      apply();
    });
  }

  window.addEventListener('hashchange', () => {
    const next = readHash();
    state.kind = next.kind;
    state.tags = next.tags;
    apply();
  });

  apply();
}
