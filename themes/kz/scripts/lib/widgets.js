'use strict';

/**
 * Theme "kz" — where widgets live, and how an id maps to a file.
 *
 * Shared by the generator (scripts/widget.js), which turns every file
 * into a page, and by the `{% widget %}` tag, which has to fail the
 * build when a post names one that is not there. Registers nothing, and
 * takes `hexo` as an argument, like lib/i18n-config.js.
 */

const fs = require('fs');
const path = require('path');

const DIR = '_widgets';
const ROUTE = 'widget/';

function root(hexo) {
  return path.join(hexo.source_dir, DIR);
}

/** Every `.html` under source/_widgets/, as ids like `guitar/01_foo`. */
function list(hexo, dir, prefix, out) {
  dir = dir || root(hexo);
  prefix = prefix || '';
  out = out || [];

  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (e) {
    return out;
  }

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      list(hexo, full, prefix + entry.name + '/', out);
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      out.push({ id: prefix + entry.name.slice(0, -5), file: full });
    }
  }
  return out;
}

/** Resolve a widget id to `{ id, file }`, or null if there is no such file. */
function resolve(hexo, id) {
  const clean = String(id == null ? '' : id).trim().replace(/^\/+|\/+$/g, '');
  if (!clean || clean.includes('..') || /[\\<>"'`\s]/.test(clean)) return null;

  const base = root(hexo);
  const file = path.join(base, clean + '.html');
  if (!file.startsWith(base + path.sep)) return null;

  return fs.existsSync(file) ? { id: clean, file } : null;
}

/**
 * Is this file a whole document rather than a fragment?
 *
 * It decides two things: whether the generator wraps it in the shim, and
 * whether the frame around it grows to fit its content. A complete page
 * brought its own layout, and the one in the first batch has a sticky
 * control bar — sticky inside a frame with no scroll of its own has
 * nothing to stick to, so a page keeps the height the post gave it and
 * scrolls inside, the way it was built to.
 */
function isPage(file) {
  const head = fs.readFileSync(file, 'utf8').slice(0, 2048);
  return /^\s*(?:<!--[\s\S]*?-->\s*)*(?:<!DOCTYPE|<html[\s>])/i.test(head);
}

/** The public URL of a widget page, honouring `config.root`. */
function url(hexo, id) {
  return (hexo.config.root || '/') + ROUTE + id + '/';
}

module.exports = { DIR, ROUTE, root, list, resolve, isPage, url };
