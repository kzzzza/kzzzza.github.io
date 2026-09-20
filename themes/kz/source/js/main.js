/**
 * Theme "kz" — entry module.
 *
 * Everything heavy is behind a dynamic import(): the terminal only
 * loads when it is actually summoned, so it costs nothing on first
 * paint. The landing animation is CSS; JS only feeds it data.
 */

import { decode } from './decode.js';
import { mountAsciiAvatar } from './ascii.js';
import { mountSaScrollbar } from './scrollbar.js';

const CONFIG = readConfig();
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function readConfig() {
  const el = document.getElementById('kz-config');
  if (!el) return {};
  try {
    return JSON.parse(el.textContent);
  } catch (e) {
    return {};
  }
}

/* ---------------------------------------------------------------
 * Colour scheme toggle
 * ------------------------------------------------------------- */
function initScheme() {
  const btn = document.getElementById('scheme-toggle');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const now = document.documentElement.getAttribute('data-scheme') === 'dark' ? 'light' : 'dark';
    setScheme(now);
  });
}

function setScheme(scheme) {
  document.documentElement.setAttribute('data-scheme', scheme);
  try {
    localStorage.setItem('kz-scheme', scheme);
  } catch (e) { /* private mode */ }
}

/* ---------------------------------------------------------------
 * Landing page
 * ------------------------------------------------------------- */
function initHome() {
  const avatar = document.getElementById('avatar');
  if (avatar && CONFIG.ascii && CONFIG.ascii.enable !== false) {
    mountAsciiAvatar(avatar, CONFIG.ascii, reduceMotion);
  }

  if (reduceMotion) return;
  const dur = (CONFIG.banner && CONFIG.banner.decode_duration) || 420;
  document.querySelectorAll('[data-decode]').forEach(el => {
    // Wait for the CSS fade-in delay so the scramble is visible.
    const delay = 900;
    setTimeout(() => decode(el, { duration: dur }), delay);
  });
}

/* ---------------------------------------------------------------
 * Table of contents: highlight the section you are reading
 * ------------------------------------------------------------- */
function initToc() {
  const toc = document.querySelector('.toc-body');
  const content = document.getElementById('post-content');
  if (!toc || !content) return;

  const links = new Map();
  toc.querySelectorAll('a[href^="#"]').forEach(a => {
    const id = decodeURIComponent(a.getAttribute('href').slice(1));
    if (id) links.set(id, a);
  });
  if (!links.size) return;

  const headings = [...content.querySelectorAll('h1[id], h2[id], h3[id], h4[id]')]
    .filter(h => links.has(h.id));
  if (!headings.length) return;

  let current = null;
  const mark = id => {
    if (current === id) return;
    current = id;
    links.forEach(a => a.parentElement.classList.remove('is-current'));
    const a = links.get(id);
    if (a) a.parentElement.classList.add('is-current');
  };

  const io = new IntersectionObserver(entries => {
    // Pick the topmost heading currently in the upper part of the viewport.
    const visible = entries.filter(e => e.isIntersecting)
      .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
    if (visible.length) mark(visible[0].target.id);
  }, { rootMargin: '-10% 0px -70% 0px', threshold: 0 });

  headings.forEach(h => io.observe(h));
}

/* ---------------------------------------------------------------
 * Sa(x) scrollbar
 * ------------------------------------------------------------- */
function initScrollbar() {
  const el = document.getElementById('sa-scrollbar');
  if (!el) return;
  mountSaScrollbar(el, reduceMotion);
}

/* ---------------------------------------------------------------
 * Post index — filters and the density switch
 * ------------------------------------------------------------- */
function initFeed() {
  // Only /posts/ has it, and the page reads fine without the module,
  // so it costs every other page nothing.
  if (!document.getElementById('feed')) return;
  import('./feed.js').then(m => m.mountFeed());
}

/* ---------------------------------------------------------------
 * Interactive widgets — the iframe bridge
 * ------------------------------------------------------------- */
function initWidgets() {
  // Only a post that embeds one has them, and the module is pure
  // enhancement: without it the frames keep the height the tag wrote.
  if (!document.querySelector('.widget-frame')) return;
  import('./widget.js').then(m => m.mountWidgets());
}

/* ---------------------------------------------------------------
 * Terminal — lazy loaded on first summon
 * ------------------------------------------------------------- */
function initTerminal() {
  const root = document.getElementById('term');
  if (!root) return;

  let pending = null;
  let api = null;

  const load = () => {
    if (api) return Promise.resolve(api);
    if (!pending) {
      pending = import('./terminal.js')
        .then(m => {
          api = m.createTerminal(root, CONFIG);
          return api;
        })
        .catch(err => {
          pending = null;
          throw err;
        });
    }
    return pending;
  };

  const open = () => load().then(t => t.open()).catch(() => {});

  // An extension point, not dead code: no template emits this attribute any
  // more — the footer's shell button was removed — but `footer.content` takes
  // raw HTML, so this is how you put a click target back without touching the
  // theme. The chord below is the only trigger the theme ships with.
  document.querySelectorAll('[data-open-terminal]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.preventDefault();
      open();
    });
  });

  // Summoned by a two-key chord, tmux-style: Ctrl+K arms the prefix, Z
  // fires. A single key is too easy to hit by accident on a page you came
  // to read, and Ctrl+K alone is the browser's own search shortcut. The
  // prefix expires so an armed-and-forgotten Ctrl+K cannot swallow a later
  // keystroke.
  const PREFIX_MS = 2000;
  let armed = 0;

  document.addEventListener('keydown', e => {
    if (isTyping(e.target)) return;

    if (e.key.toLowerCase() === 'k' && e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      armed = Date.now();
      return;
    }

    if (!armed) return;
    // Modifiers alone do not resolve the chord — Ctrl held down through
    // both keys still counts as Ctrl+K then Z.
    if (e.key === 'Control' || e.key === 'Shift' || e.key === 'Alt' || e.key === 'Meta') return;

    const fresh = Date.now() - armed < PREFIX_MS;
    armed = 0;
    if (fresh && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      open();
    }
  });
}

function isTyping(node) {
  if (!node) return false;
  // The terminal handles its own keys.
  if (node.closest && node.closest('#term')) return true;
  const tag = node.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || node.isContentEditable;
}

/* ------------------------------------------------------------- */
function boot() {
  initScheme();
  initHome();
  initToc();
  initFeed();
  initWidgets();
  initScrollbar();
  initTerminal();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
