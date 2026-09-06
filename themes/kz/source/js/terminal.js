/**
 * kz-sh — a zsh-flavoured shell, simulated in JavaScript.
 *
 * There is no server and no process table here: the "filesystem" is
 * a static snapshot of the site's content generated at build time
 * (/terminal-fs.json), and every command is a pure function over it.
 * What is real is the ergonomics — pipes, globs, history, ghost
 * suggestions and zsh-style menu completion.
 */

import { createScope, MODE_NAMES } from './scope.js';
import { createPid, LOOP_NAMES } from './pid.js';
import { createDonut } from './donut.js';
import { createClip, CLIP_NAMES, DEFAULT_CLIP, clipDesc } from './maodie.js';
import {
  createMine, MINE_LEVELS, LEVEL_NAMES, DEFAULT_LEVEL, MAX_SIDE, bestText, helpText
} from './mine.js';

const PROMPT_HOME = '~';

/* =============================================================
 * Path helpers
 * ========================================================== */

function splitPath(p) {
  return String(p).split('/').filter(s => s.length && s !== '.');
}

/** Resolve `input` against `cwd` (array of segments). Returns segments. */
function resolve(cwd, input) {
  if (input == null || input === '') return cwd.slice();
  let segs;
  if (input === '~' || input.startsWith('~/')) {
    segs = splitPath(input.slice(1));
  } else if (input.startsWith('/')) {
    segs = splitPath(input);
  } else {
    segs = cwd.concat(splitPath(input));
  }
  const out = [];
  for (const s of segs) {
    if (s === '..') out.pop();
    else out.push(s);
  }
  return out;
}

function fmtPath(segs) {
  return segs.length ? PROMPT_HOME + '/' + segs.join('/') : PROMPT_HOME;
}

function getNode(tree, segs) {
  let node = tree;
  for (const s of segs) {
    if (!node || node.type !== 'dir' || !node.children) return null;
    node = node.children[s];
  }
  return node || null;
}

function isDir(node) {
  return !!node && node.type === 'dir';
}

/** Follow a `link` node to the post it points at. */
function deref(tree, node) {
  if (node && node.type === 'link' && node.target) {
    const t = getNode(tree, splitPath(node.target));
    if (t) return t;
  }
  return node;
}

/* =============================================================
 * Globbing
 * ========================================================== */

function globToRe(pattern, flags) {
  let re = '';
  for (const ch of pattern) {
    if (ch === '*') re += '[^/]*';
    else if (ch === '?') re += '[^/]';
    else re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + re + '$', flags);
}

function hasGlob(s) {
  return /[*?]/.test(s);
}

/** Expand one argument into matching paths, or return it untouched. */
function expandGlob(fs, cwd, arg) {
  if (!hasGlob(arg)) return [arg];
  const idx = arg.lastIndexOf('/');
  const dirPart = idx >= 0 ? arg.slice(0, idx) : '';
  const namePart = idx >= 0 ? arg.slice(idx + 1) : arg;
  const dirSegs = resolve(cwd, dirPart || '.');
  const dir = getNode(fs.tree, dirSegs);
  if (!isDir(dir)) return [arg];
  const re = globToRe(namePart);
  const hits = Object.keys(dir.children)
    .filter(n => re.test(n))
    .sort()
    .map(n => (dirPart ? dirPart + '/' + n : n));
  return hits.length ? hits : [arg];
}

/* =============================================================
 * Tokenizer
 * ========================================================== */

function tokenize(line) {
  const tokens = [];
  let cur = '';
  let quote = null;
  let has = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = null;
      else cur += c;
      continue;
    }
    if (c === '"' || c === "'") { quote = c; has = true; continue; }
    if (c === '|') {
      if (has || cur) { tokens.push(cur); cur = ''; has = false; }
      tokens.push('|');
      continue;
    }
    if (/\s/.test(c)) {
      if (has || cur) { tokens.push(cur); cur = ''; has = false; }
      continue;
    }
    cur += c;
    has = true;
  }
  if (has || cur) tokens.push(cur);
  return tokens;
}

/** Split a token stream into pipeline stages. */
function pipeline(tokens) {
  const stages = [];
  let cur = [];
  for (const t of tokens) {
    if (t === '|') { stages.push(cur); cur = []; }
    else cur.push(t);
  }
  stages.push(cur);
  return stages.filter(s => s.length);
}

/** Pull short flags (-la, -n 5) out of an argv list. */
function parseFlags(argv, withValue = []) {
  const flags = new Set();
  const long = new Set();
  const values = {};
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    // `--name` is one option, not a cluster of five single-letter ones.
    if (a.length > 2 && a[0] === '-' && a[1] === '-') {
      long.add(a.slice(2));
      continue;
    }
    if (a.length > 1 && a[0] === '-' && a !== '--') {
      const body = a.slice(1);
      if (withValue.includes(body)) {
        values[body] = argv[++i];
        continue;
      }
      for (const ch of body) flags.add(ch);
    } else {
      rest.push(a);
    }
  }
  return { flags, long, values, rest };
}

/* =============================================================
 * Commands
 *
 * Each returns { out, nodes?, err?, app? }:
 *   out   — plain text, this is what flows through a pipe
 *   nodes — optional rich DOM, used only for the final stage
 *   app   — a foreground program that takes the panel over (see runApp)
 * ========================================================== */

const MAX_TRACES = 3;

const COMMANDS = {};

function def(name, meta, run) {
  COMMANDS[name] = Object.assign({ name, run }, meta);
}

const ok = (out, nodes) => ({ out: out || '', nodes: nodes || null });
const fail = msg => ({ out: msg, err: true });

/* ---- navigation ------------------------------------------- */

def('pwd', { usage: 'pwd', desc: 'print working directory' }, ctx => ok(fmtPath(ctx.cwd)));

def('cd', { usage: 'cd [dir]', desc: 'change directory (supports -, .., ~)' }, (ctx, argv) => {
  const arg = argv[0];
  if (arg === '-') {
    if (!ctx.prevCwd) return fail('cd: OLDPWD not set');
    const back = ctx.prevCwd;
    ctx.prevCwd = ctx.cwd.slice();
    ctx.cwd = back;
    return ok(fmtPath(ctx.cwd));
  }
  const segs = resolve(ctx.cwd, arg == null ? '~' : arg);
  const node = getNode(ctx.fs.tree, segs);
  if (!node) return fail('cd: no such file or directory: ' + arg);
  if (!isDir(node)) return fail('cd: not a directory: ' + arg);
  ctx.prevCwd = ctx.cwd.slice();
  ctx.cwd = segs;
  return ok('');
});

def('ls', { usage: 'ls [-l] [-a] [path...]', desc: 'list directory contents' }, (ctx, argv) => {
  const { flags, rest } = parseFlags(argv);
  const targets = rest.length
    ? rest.flatMap(a => expandGlob(ctx.fs, ctx.cwd, a))
    : ['.'];

  const chunks = [];
  const nodes = [];

  for (const target of targets) {
    const segs = resolve(ctx.cwd, target);
    const node = getNode(ctx.fs.tree, segs);
    if (!node) {
      chunks.push('ls: ' + target + ': no such file or directory');
      nodes.push(line('ls: ' + target + ': no such file or directory', 'is-err'));
      continue;
    }

    if (targets.length > 1) {
      chunks.push(target + ':');
      nodes.push(line(target + ':', 'is-dim'));
    }

    const entries = isDir(node)
      ? Object.keys(node.children).sort().map(n => ({ name: n, node: node.children[n] }))
      : [{ name: segs[segs.length - 1], node }];

    const visible = flags.has('a') ? entries : entries.filter(e => !e.name.startsWith('.'));

    if (flags.has('l')) {
      for (const e of visible) {
        const n = deref(ctx.fs.tree, e.node);
        const kind = isDir(e.node) ? 'd' : e.node.type === 'link' ? 'l' : '-';
        const size = String(n.size || 0).padStart(6);
        const date = (n.date || '').padEnd(10);
        const label = e.name + (isDir(e.node) ? '/' : '');
        chunks.push(kind + '  ' + size + '  ' + date + '  ' + label);
        nodes.push(longRow(kind, size, date, e, n, ctx));
      }
    } else {
      // One entry per line down the pipe — real `ls` only columnises for a
      // tty. Space-joining made the whole listing a single line, so `head`,
      // `tail`, `wc -l` and `grep` downstream all saw exactly one. The
      // on-screen rendering stays in columns; that is `nodes`, not `out`.
      for (const e of visible) chunks.push(e.name + (isDir(e.node) ? '/' : ''));
      nodes.push(columns(visible, ctx));
    }
  }

  return { out: chunks.join('\n'), nodes };
});

def('tree', { usage: 'tree [path]', desc: 'recursive directory listing' }, (ctx, argv) => {
  const segs = resolve(ctx.cwd, argv[0] || '.');
  const root = getNode(ctx.fs.tree, segs);
  if (!root) return fail('tree: ' + (argv[0] || '.') + ': no such file or directory');
  const lines = [fmtPath(segs)];
  let dirs = 0;
  let files = 0;

  (function walk(node, prefix) {
    if (!isDir(node)) return;
    const names = Object.keys(node.children).sort();
    names.forEach((name, i) => {
      const child = node.children[name];
      const last = i === names.length - 1;
      const branch = last ? '└── ' : '├── ';
      lines.push(prefix + branch + name + (isDir(child) ? '/' : ''));
      if (isDir(child)) { dirs++; walk(child, prefix + (last ? '    ' : '│   ')); }
      else files++;
    });
  })(root, '');

  lines.push('');
  lines.push(dirs + ' directories, ' + files + ' files');
  return ok(lines.join('\n'));
});

/* ---- reading ---------------------------------------------- */

def('cat', { usage: 'cat <file...>', desc: 'show a post summary and its link' }, (ctx, argv) => {
  if (!argv.length) return fail('cat: missing operand');
  const chunks = [];
  const nodes = [];
  for (const raw of argv.flatMap(a => expandGlob(ctx.fs, ctx.cwd, a))) {
    const segs = resolve(ctx.cwd, raw);
    let node = getNode(ctx.fs.tree, segs);
    if (!node) {
      chunks.push('cat: ' + raw + ': no such file or directory');
      nodes.push(line('cat: ' + raw + ': no such file or directory', 'is-err'));
      continue;
    }
    if (isDir(node)) {
      chunks.push('cat: ' + raw + ': is a directory');
      nodes.push(line('cat: ' + raw + ': is a directory', 'is-err'));
      continue;
    }
    node = deref(ctx.fs.tree, node);

    const head = [
      node.title,
      [node.date, node.words + ' words', (node.tags || []).map(t => '#' + t).join(' ')]
        .filter(Boolean).join('  ·  ')
    ];
    const blurb = excerptOf(node);
    chunks.push(head.join('\n') + '\n\n' + blurb + '\n\n' + node.url);

    nodes.push(line(node.title, 'is-accent'));
    nodes.push(line(head[1], 'is-dim'));
    nodes.push(line(''));
    nodes.push(line(blurb));
    nodes.push(line(''));
    nodes.push(linkLine('open →', node.url));
  }
  return { out: chunks.join('\n\n'), nodes };
});

/**
 * `head` and `tail` count lines the way coreutils does: `-n 5`, `-n5` and the
 * bare `-5` all say five. parseFlags only knows the spaced form, so `-5` used
 * to shred into five one-letter flags and `-n5` into two — the count then fell
 * back to 10 and, on input shorter than that, `tail` printed what `head` did.
 */
function lineCount(argv) {
  let n = 10;
  let bad = null;
  const rest = [];
  for (let i = 0; i < argv.length && bad === null; i++) {
    const a = argv[i];
    let raw;
    if (a === '-n') raw = argv[++i];
    else if (/^-n\d+$/.test(a)) raw = a.slice(2);
    else if (/^-\d+$/.test(a)) raw = a.slice(1);
    else { rest.push(a); continue; }
    // A count is a plain non-negative integer. The old `parseInt(...) || 10`
    // read both `0` and outright garbage as the default.
    if (raw === undefined) bad = 'option requires an argument -- n';
    else if (!/^\d+$/.test(raw)) bad = raw + ': invalid number of lines';
    else n = parseInt(raw, 10);
  }
  return { n, rest, bad };
}

def('head', { usage: 'head [-n N] [file]', desc: 'first lines of input' }, (ctx, argv, stdin) => {
  const { n, rest, bad } = lineCount(argv);
  if (bad) return fail('head: ' + bad);
  const text = stdin != null ? stdin : readFileText(ctx, rest[0]);
  if (text == null) return fail('head: ' + rest[0] + ': no such file or directory');
  return ok(text.split('\n').slice(0, n).join('\n'));
});

def('tail', { usage: 'tail [-n N] [file]', desc: 'last lines of input' }, (ctx, argv, stdin) => {
  const { n, rest, bad } = lineCount(argv);
  if (bad) return fail('tail: ' + bad);
  const text = stdin != null ? stdin : readFileText(ctx, rest[0]);
  if (text == null) return fail('tail: ' + rest[0] + ': no such file or directory');
  const lines = text.split('\n');
  return ok(lines.slice(Math.max(0, lines.length - n)).join('\n'));
});

/** A post's prose, one paragraph per line — the body of a "file". */
function bodyText(node) {
  return (node.lines || []).join('\n');
}

/** The one-paragraph blurb a `cat` card shows. */
function excerptOf(node) {
  return (node.lines || []).join(' ').slice(0, 400);
}

/**
 * A file reads as a short header and then the post itself. It used to stop at
 * a 400-character excerpt flattened onto a single line, which left `tail` and
 * `wc -l` nothing to bite on: every file was the same five lines, so `tail`
 * returned what `head` did.
 */
function readFileText(ctx, arg) {
  if (!arg) return '';
  const node = deref(ctx.fs.tree, getNode(ctx.fs.tree, resolve(ctx.cwd, arg)));
  if (!node || isDir(node)) return null;
  const tags = (node.tags || []).map(t => '#' + t).join(' ');
  // A page carries no tags; without this it gets a blank line where the tag
  // line would have been, and then another for the separator.
  const header = [node.title, node.date].concat(tags ? [tags] : [], ['']);
  return header.concat(node.lines || []).join('\n');
}

/* ---- searching -------------------------------------------- */

def('grep', { usage: 'grep [-i] [-n] <pattern> [path...]', desc: 'search titles, tags and post text' },
  (ctx, argv, stdin) => {
    const { flags, rest } = parseFlags(argv);
    const pattern = rest.shift();
    if (!pattern) return fail('grep: missing pattern');
    let re;
    try {
      re = new RegExp(pattern, flags.has('i') ? 'i' : '');
    } catch (e) {
      return fail('grep: invalid pattern: ' + pattern);
    }

    // Piped input: plain line filter, like the real thing.
    if (stdin != null && !rest.length) {
      const hits = stdin.split('\n').filter(l => re.test(l));
      return ok(hits.join('\n'));
    }

    const scope = rest.length ? rest : ['/'];
    const out = [];
    const nodes = [];
    for (const target of scope) {
      const segs = resolve(ctx.cwd, target);
      const start = getNode(ctx.fs.tree, segs);
      if (!start) continue;
      walkFiles(ctx.fs.tree, start, segs, (node, path) => {
        const hay = [node.title, (node.tags || []).join(' '), bodyText(node)].join('\n');
        if (!re.test(hay)) return;
        const where = '/' + path.join('/');
        out.push(where + ': ' + node.title);
        nodes.push(hitLine(where, node));
      });
    }
    if (!out.length) return { out: '', nodes: [line('no matches', 'is-dim')] };
    return { out: out.join('\n'), nodes };
  });

def('find', { usage: 'find [path] [-name glob]', desc: 'find entries by name' }, (ctx, argv) => {
  const { values, rest } = parseFlags(argv, ['name']);
  const segs = resolve(ctx.cwd, rest[0] || '.');
  const start = getNode(ctx.fs.tree, segs);
  if (!start) return fail('find: ' + (rest[0] || '.') + ': no such file or directory');
  const re = values.name ? globToRe(values.name, 'i') : null;

  const out = [];
  (function walk(node, path) {
    const name = path[path.length - 1] || '.';
    if (!re || re.test(name)) out.push('/' + path.join('/') || '/');
    if (!isDir(node)) return;
    Object.keys(node.children).sort().forEach(n => walk(node.children[n], path.concat(n)));
  })(start, segs);

  return ok(out.join('\n'));
});

function walkFiles(tree, node, path, visit) {
  if (!isDir(node)) {
    visit(deref(tree, node), path);
    return;
  }
  Object.keys(node.children).sort().forEach(n => {
    const child = node.children[n];
    if (child.type === 'link') return; // do not report tag aliases twice
    walkFiles(tree, child, path.concat(n), visit);
  });
}

/* ---- text utilities (pipe-friendly) ------------------------ */

def('wc', { usage: 'wc [-l|-w|-c]', desc: 'count lines, words, characters' }, (ctx, argv, stdin) => {
  const { flags, rest } = parseFlags(argv);
  const text = stdin != null ? stdin : readFileText(ctx, rest[0]);
  if (text == null) return fail('wc: ' + rest[0] + ': no such file or directory');
  const lines = text === '' ? 0 : text.split('\n').length;
  const words = text.split(/\s+/).filter(Boolean).length;
  const chars = text.length;
  if (flags.has('l')) return ok(String(lines));
  if (flags.has('w')) return ok(String(words));
  if (flags.has('c')) return ok(String(chars));
  return ok(lines + '  ' + words + '  ' + chars);
});

def('sort', { usage: 'sort [-r]', desc: 'sort lines' }, (ctx, argv, stdin) => {
  const { flags } = parseFlags(argv);
  const lines = (stdin || '').split('\n').filter(l => l !== '');
  lines.sort();
  if (flags.has('r')) lines.reverse();
  return ok(lines.join('\n'));
});

def('uniq', { usage: 'uniq [-c]', desc: 'collapse repeated adjacent lines' }, (ctx, argv, stdin) => {
  const { flags } = parseFlags(argv);
  const lines = (stdin || '').split('\n');
  const out = [];
  let prev = null;
  let count = 0;
  const flush = () => {
    if (prev === null) return;
    out.push(flags.has('c') ? String(count).padStart(4) + ' ' + prev : prev);
  };
  for (const l of lines) {
    if (l === prev) { count++; continue; }
    flush();
    prev = l;
    count = 1;
  }
  flush();
  return ok(out.join('\n'));
});

def('echo', { usage: 'echo [text...]', desc: 'print text' }, (ctx, argv) => ok(argv.join(' ')));

/* ---- site + session --------------------------------------- */

def('open', { usage: 'open <file>', desc: 'navigate to a post or page' }, (ctx, argv) => {
  if (!argv.length) return fail('open: missing operand');
  const node = deref(ctx.fs.tree, getNode(ctx.fs.tree, resolve(ctx.cwd, argv[0])));
  if (!node) return fail('open: ' + argv[0] + ': no such file or directory');
  if (isDir(node)) return fail('open: ' + argv[0] + ': is a directory');
  ctx.navigate(node.url);
  return ok('opening ' + node.title + ' …');
});

def('whoami', { usage: 'whoami', desc: 'print the current user' }, ctx => ok(ctx.user));

def('date', { usage: 'date', desc: 'print the current date' }, () => ok(new Date().toString()));

def('history', { usage: 'history', desc: 'list command history' }, ctx =>
  ok(ctx.history.map((h, i) => String(i + 1).padStart(4) + '  ' + h).join('\n')));

def('clear', { usage: 'clear', desc: 'clear the screen' }, ctx => {
  ctx.clear();
  return ok('');
});

def('theme', { usage: 'theme [dark|light]', desc: 'switch colour scheme' }, (ctx, argv) => {
  const want = argv[0];
  const cur = document.documentElement.getAttribute('data-scheme');
  if (!want) return ok(cur);
  if (want !== 'dark' && want !== 'light') return fail('theme: expected `dark` or `light`');
  document.documentElement.setAttribute('data-scheme', want);
  try { localStorage.setItem('kz-scheme', want); } catch (e) { /* noop */ }
  return ok('scheme → ' + want);
});

// Null-prototype: a bare object would make `size constructor` resolve to
// Function and fall through the numeric guard as NaN.
const SIZE_WORDS = Object.assign(Object.create(null), { full: 100, half: 50, min: 30 });
const SIZE_MIN = 20;
const SIZE_MAX = 100;

def('size', { usage: 'size [full|half|min|<percent>|reset]', desc: 'resize the shell' },
  (ctx, argv) => {
    const arg = argv[0];
    if (!arg) return ok(ctx.size() + 'vh');
    if (arg === 'reset' || arg === '-') return ok('size → ' + ctx.size(null) + 'vh');
    let pct = SIZE_WORDS[arg];
    if (pct === undefined) {
      // Anchored, because Number('') is 0 — `size vh` must not read as 0%.
      const m = /^(\d+(?:\.\d+)?)(?:vh|%)?$/.exec(arg);
      if (!m) return fail('size: expected `full`, `half`, `min`, `reset` or a percent');
      pct = Number(m[1]);
    }
    pct = Math.round(Math.min(SIZE_MAX, Math.max(SIZE_MIN, pct)));
    return ok('size → ' + ctx.size(pct) + 'vh');
  });

def('exit', { usage: 'exit', desc: 'close the shell' }, ctx => {
  ctx.close();
  return ok('');
});

const LOGO = [
  '  ██  ██ ████',
  '  ██ ██     ██',
  '  ████   ████',
  '  ██ ██     ██',
  '  ██  ██ ████'
];

def('neofetch', { usage: 'neofetch', desc: 'site summary' }, ctx => {
  const s = ctx.fs.site || {};
  const info = [
    ctx.user + '@' + ctx.host,
    '─'.repeat((ctx.user + '@' + ctx.host).length),
    'site      ' + (s.title || ''),
    'author    ' + (s.author || ''),
    'posts     ' + (s.postCount || 0),
    'tags      ' + (s.tagCount || 0),
    'words     ' + (s.words || 0).toLocaleString('en-US'),
    'since     ' + (s.since || '—'),
    'generator ' + (s.generator || 'Hexo'),
    'shell     kz-sh (zsh-flavoured, simulated)',
    'theme     kz'
  ];

  const wrap = document.createElement('div');
  wrap.className = 'term-line';
  const grid = document.createElement('div');
  grid.style.display = 'flex';
  grid.style.gap = '1.5rem';
  grid.style.flexWrap = 'wrap';

  const art = document.createElement('pre');
  art.className = 'term-ascii';
  art.textContent = LOGO.join('\n');

  const meta = document.createElement('pre');
  meta.style.margin = '0';
  meta.style.whiteSpace = 'pre';
  meta.textContent = info.join('\n');

  grid.appendChild(art);
  grid.appendChild(meta);
  wrap.appendChild(grid);

  return { out: LOGO.join('\n') + '\n' + info.join('\n'), nodes: [wrap] };
});

def('scope', {
  usage: 'scope [mode] [-s]',
  desc: 'oscilloscope: AM FM PM ASK FSK PSK'
}, (ctx, argv) => {
  const { flags, rest } = parseFlags(argv);
  const want = (rest[0] || 'all').toLowerCase();

  if (want !== 'all' && !MODE_NAMES.includes(want)) {
    return fail('scope: no such mode: ' + want +
      '\n       modes: ' + MODE_NAMES.join(' ') + ' all');
  }

  const scope = createScope({
    modes: want === 'all' ? MODE_NAMES.slice() : [want],
    still: flags.has('s')
  });
  ctx.anim.add(scope);

  const hint = scope.still
    ? 'still frame'
    : (want === 'all' ? 'cycling all six · ctrl-c stops it' : 'ctrl-c stops it');

  // `out` is the first frame, so the trace still pipes: `scope fm | wc -l`.
  return { out: scope.text(), nodes: [scope.node, line('  ' + hint, 'is-dim')] };
});

def('pid', {
  usage: 'pid [p|pi|pid] [-s]',
  desc: 'control loop: step response under P, PI and PID'
}, (ctx, argv) => {
  const { flags, rest } = parseFlags(argv);
  const want = (rest[0] || 'all').toLowerCase();

  if (want !== 'all' && !LOOP_NAMES.includes(want)) {
    return fail('pid: no such controller: ' + want +
      '\n     controllers: ' + LOOP_NAMES.join(' ') + ' all');
  }

  const loop = createPid({
    loops: want === 'all' ? LOOP_NAMES.slice() : [want],
    still: flags.has('s')
  });
  ctx.anim.add(loop);

  const hint = loop.still
    ? 'still frame'
    : (want === 'all' ? 'P → PI → PID · ctrl-c stops it' : 'ctrl-c stops it');

  return { out: loop.text(), nodes: [loop.node, line('  ' + hint, 'is-dim')] };
});

def('donut', { usage: 'donut [-s]', desc: 'a torus, rotating' }, (ctx, argv) => {
  const { flags } = parseFlags(argv);
  const donut = createDonut({ still: flags.has('s') });
  ctx.anim.add(donut);
  return {
    out: donut.text(),
    nodes: [donut.node, line(donut.still ? '  still frame' : '  ctrl-c stops it', 'is-dim')]
  };
});

def('maodie', {
  usage: 'maodie [--clip] [-s]',
  desc: 'a cat, in seven moods'
}, (ctx, argv) => {
  const { flags, long } = parseFlags(argv);

  if (long.has('list')) {
    return ok(CLIP_NAMES.map(n =>
      '  --' + n.padEnd(8) + clipDesc(n) + (n === DEFAULT_CLIP ? '  (default)' : '')
    ).join('\n'));
  }

  const picked = CLIP_NAMES.filter(n => long.has(n));
  const unknown = [...long].filter(n => !CLIP_NAMES.includes(n));
  if (unknown.length) {
    return fail('maodie: no such clip: --' + unknown[0] +
      '\n        clips: ' + CLIP_NAMES.map(n => '--' + n).join(' ') + ' --list');
  }

  const name = picked[0] || DEFAULT_CLIP;
  const cat = createClip(name, { still: flags.has('s') });
  ctx.anim.add(cat);

  // The frames arrive a moment later, so unlike `scope` there is nothing to
  // hand a pipe yet. The clip's name is more use downstream than an empty
  // string.
  return {
    out: 'maodie: ' + name,
    nodes: [cat.node, line(cat.still ? '  still frame' : '  ctrl-c stops it', 'is-dim')]
  };
});

const MINE_OPTS = ['best', 'help'];
// Every way of getting the arguments wrong ends by saying where the
// answer is. `-h` is worth nothing if you only find it by reading source.
const HINT = '\n      try `mine -h`';

def('mine', {
  usage: 'mine [easy|medium|hard] [W H N] [--best] [-h]',
  desc: 'minesweeper, in the panel'
}, (ctx, argv) => {
  const { flags, long, rest } = parseFlags(argv);

  // Answered before the arguments are judged, so it still replies on a
  // line that is otherwise nonsense — which is the line you are most
  // likely to be typing when you reach for it.
  if (flags.has('h') || long.has('help')) return ok(helpText());
  if (long.has('best')) return ok(bestText());

  const badLong = [...long].filter(f => !MINE_OPTS.includes(f));
  if (badLong.length) return fail('mine: no such option: --' + badLong[0] + HINT);
  // parseFlags collects short flags and this command reads only one, so
  // anything else used to be dropped in silence: `mine -H`, a plausible
  // stab at help, started a game instead of answering.
  const badShort = [...flags].filter(f => f !== 'h');
  if (badShort.length) return fail('mine: no such option: -' + badShort[0] + HINT);

  let spec = null;
  let level = null;

  if (!rest.length) {
    level = DEFAULT_LEVEL;
    spec = MINE_LEVELS[DEFAULT_LEVEL];
  } else if (rest.length === 1) {
    level = rest[0].toLowerCase();
    spec = MINE_LEVELS[level];
    if (!spec) {
      return fail('mine: no such level: ' + rest[0] +
        '\n      levels: ' + LEVEL_NAMES.join(' ') + '  or  mine W H N' + HINT);
    }
  } else if (rest.length === 3) {
    const [w, h, n] = rest.map(Number);
    if (![w, h, n].every(v => Number.isInteger(v) && v > 0)) {
      return fail('mine: W, H and N must be positive whole numbers' + HINT);
    }
    if (w > MAX_SIDE || h > MAX_SIDE) {
      return fail('mine: board is capped at ' + MAX_SIDE + '×' + MAX_SIDE + HINT);
    }
    // One safe cell is the least a first click can open into, and a board
    // that is all mines has nothing to play.
    if (n >= w * h) {
      return fail('mine: ' + n + ' mines will not fit in ' + w * h + ' cells' + HINT);
    }
    spec = { w, h, n };
  } else {
    return fail('mine: usage: ' + COMMANDS.mine.usage + HINT);
  }

  return { out: '', app: createMine({ w: spec.w, h: spec.h, n: spec.n, level }) };
});

def('help', { usage: 'help [command]', desc: 'list commands' }, (ctx, argv) => {
  if (argv[0]) {
    const c = COMMANDS[argv[0]];
    if (!c) return fail('help: no such command: ' + argv[0]);
    return ok(c.usage + '\n    ' + c.desc);
  }
  const names = Object.keys(COMMANDS).sort();
  const width = Math.max(...names.map(n => n.length)) + 2;
  const body = names.map(n => '  ' + n.padEnd(width) + COMMANDS[n].desc).join('\n');
  const intro = [
    'kz-sh — this blog as a filesystem.',
    '',
    'Pipes work: `ls notes/paper | grep rl | wc -l`.',
    'Globs work: `cat notes/*/l*.md`. Tab completes, ↑/↓ walks history,',
    '→ accepts the grey suggestion. Esc closes.',
    ''
  ].join('\n');
  return ok(intro + body);
});

/* =============================================================
 * Output node builders — all user-derived text goes through
 * textContent, never innerHTML.
 * ========================================================== */

function line(text, cls) {
  const el = document.createElement('div');
  el.className = 'term-line' + (cls ? ' ' + cls : '');
  el.textContent = text;
  return el;
}

function linkLine(text, href) {
  const el = document.createElement('div');
  el.className = 'term-line';
  const a = document.createElement('a');
  a.href = href;
  a.textContent = text;
  el.appendChild(a);
  return el;
}

function columns(entries, ctx) {
  const wrap = document.createElement('div');
  wrap.className = 'term-line term-cols';
  entries.forEach(e => {
    const cell = document.createElement('span');
    if (isDir(e.node)) {
      cell.className = 'term-dir';
      cell.textContent = e.name + '/';
    } else {
      const node = deref(ctx.fs.tree, e.node);
      const a = document.createElement('a');
      a.href = node.url || '#';
      a.textContent = e.name;
      cell.className = 'term-link-file';
      cell.appendChild(a);
    }
    wrap.appendChild(cell);
  });
  return wrap;
}

function longRow(kind, size, date, entry, node, ctx) {
  const el = document.createElement('div');
  el.className = 'term-line';
  const prefix = document.createElement('span');
  prefix.className = 'is-dim';
  prefix.textContent = kind + '  ' + size + '  ' + date + '  ';
  el.appendChild(prefix);
  if (isDir(entry.node)) {
    const s = document.createElement('span');
    s.className = 'term-dir';
    s.textContent = entry.name + '/';
    el.appendChild(s);
  } else {
    const a = document.createElement('a');
    a.href = node.url || '#';
    a.textContent = entry.name;
    el.appendChild(a);
    const t = document.createElement('span');
    t.className = 'is-dim';
    t.textContent = '  ' + (node.title || '');
    el.appendChild(t);
  }
  return el;
}

function hitLine(where, node) {
  const el = document.createElement('div');
  el.className = 'term-line';
  const a = document.createElement('a');
  a.href = node.url || '#';
  a.textContent = where;
  el.appendChild(a);
  const t = document.createElement('span');
  t.className = 'is-dim';
  t.textContent = '  ' + (node.title || '');
  el.appendChild(t);
  return el;
}

/* =============================================================
 * The boot cat
 *
 * The shell used to open with a line of prose telling you to type `help`,
 * which is the least interesting thing a prompt can say. It opens with a cat
 * instead. Poses are all four lines tall so the block never changes height,
 * and one is drawn at random every POSE_MS — random rather than a fixed
 * cycle, so the cat never looks like it is on a loop.
 * ========================================================== */

const CATS = [
  // sitting
  [
    ' /\\_/\\ ',
    '( o.o )',
    ' > ^ < ',
    '(")_(")'
  ],
  // blinking
  [
    ' /\\_/\\ ',
    '( -.- )',
    ' > ^ < ',
    '(")_(")'
  ],
  // ears up, tail up
  [
    ' /\\_/\\  |',
    '( o.o ) |',
    ' > ^ <  /',
    '(")_(") '
  ],
  // stretching
  [
    ' /\\_/\\      ',
    '( o.o )__   ',
    ' >   <   \\_ ',
    '(")    (")  '
  ],
  // loafing
  [
    '        ',
    ' /\\_/\\  ',
    '(-.-  )~',
    '(______)'
  ],
  // pleased
  [
    ' /\\_/\\ ',
    '( ^.^ )',
    ' > w < ',
    '(")_(")'
  ]
];

const POSE_MS = 1500;

function nextPose(current) {
  if (CATS.length < 2) return 0;
  let n = current;
  while (n === current) n = Math.floor(Math.random() * CATS.length);
  return n;
}

/**
 * Returns the <pre> plus the two controls the terminal needs. The timer runs
 * only while the shell is open, and gives up on its own if the node is gone
 * (`clear` empties the scrollback out from under it).
 */
function catBanner() {
  const node = document.createElement('pre');
  node.className = 'term-line term-cat';
  node.setAttribute('aria-hidden', 'true');

  let i = Math.floor(Math.random() * CATS.length);
  node.textContent = CATS[i].join('\n');

  const still = typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let timer = null;

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  function start() {
    if (still || timer) return;
    timer = setInterval(() => {
      if (!node.isConnected) return stop();
      i = nextPose(i);
      node.textContent = CATS[i].join('\n');
    }, POSE_MS);
  }

  return { node, start, stop };
}

/* =============================================================
 * The terminal itself
 * ========================================================== */

export function createTerminal(root, siteConfig) {
  const cfgTerm = (siteConfig && siteConfig.terminal) || {};
  const user = root.dataset.user || cfgTerm.user || 'kz';
  const host = root.dataset.host || cfgTerm.host || 'blog';
  const fsUrl = root.dataset.fs || '/terminal-fs.json';

  /* ---- DOM ------------------------------------------------- */
  root.hidden = false;
  root.innerHTML = '';

  const bar = document.createElement('div');
  bar.className = 'term-bar';
  const barTitle = document.createElement('span');
  barTitle.className = 'term-bar-title';
  barTitle.textContent = 'kz-sh';
  const barHint = document.createElement('span');
  barHint.className = 'term-bar-hint';
  barHint.textContent = 'esc to close';
  const closeBtn = document.createElement('button');
  closeBtn.className = 'term-close';
  closeBtn.type = 'button';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', 'Close shell');
  bar.append(barTitle, barHint, closeBtn);

  const out = document.createElement('div');
  out.className = 'term-out';
  out.setAttribute('role', 'log');
  out.setAttribute('aria-live', 'polite');

  // Where a foreground program lives. It sits alongside the scrollback
  // rather than inside it, so taking the panel over is hiding one element
  // and showing another — and giving it back leaves the scrollback exactly
  // as the program found it.
  const appLayer = document.createElement('div');
  appLayer.className = 'term-app';
  appLayer.tabIndex = -1;
  appLayer.hidden = true;

  const menu = document.createElement('div');
  menu.className = 'term-menu';
  menu.hidden = true;

  const form = document.createElement('div');
  form.className = 'term-form';
  const prompt = document.createElement('span');
  prompt.className = 'term-prompt';
  const inputWrap = document.createElement('div');
  inputWrap.className = 'term-input-wrap';
  const ghost = document.createElement('div');
  ghost.className = 'term-ghost';
  const input = document.createElement('input');
  input.className = 'term-input';
  input.type = 'text';
  input.autocomplete = 'off';
  input.autocapitalize = 'off';
  input.spellcheck = false;
  input.setAttribute('aria-label', 'Shell input');
  inputWrap.append(ghost, input);
  form.append(prompt, inputWrap);

  root.append(bar, out, appLayer, menu, form);

  /* ---- state ----------------------------------------------- */
  const state = {
    fs: null,
    cwd: [],
    prevCwd: null,
    history: loadHistory(),
    histIndex: -1,
    draft: '',
    lastStatus: 0,
    completion: null,
    app: null
  };

  /**
   * Running animations. A scope trace keeps a rAF loop alive, so something
   * has to own it: the loops stop when the shell closes, when the scrollback
   * they live in is wiped, and on ctrl-c, which is the key you would already
   * reach for. Each also self-cancels once its node leaves the DOM, so a
   * missed hook leaks a frame, not a loop.
   */
  const anim = {
    live: new Set(),
    add(h) {
      this.live.add(h);
      // A scrollback of running traces is a battery bill nobody asked for.
      while (this.live.size > MAX_TRACES) {
        const oldest = this.live.values().next().value;
        oldest.stop();
        this.live.delete(oldest);
      }
      h.start();
    },
    pause() { this.live.forEach(h => h.stop()); },
    resume() { this.live.forEach(h => h.start()); },
    kill() { this.live.forEach(h => h.stop()); this.live.clear(); }
  };

  /* ---- foreground programs ----------------------------------
   * The shell runs one at a time, the way a tty does. A program is
   * { node, title, start, stop, key }, the same start/stop contract the
   * animations use, plus `key(e) -> handled` — and the shell hands it back
   * an `exit` so it can quit itself. While one runs the scrollback and the
   * prompt are hidden, not destroyed, so exiting is a restore rather than a
   * redraw.
   * ------------------------------------------------------------- */
  function runApp(app) {
    state.app = app;
    app.exit = exitApp;
    // Traces in the hidden scrollback would keep a rAF loop alive behind a
    // display:none — their own is-connected guard cannot see that.
    anim.pause();
    hideMenu();
    out.hidden = true;
    form.hidden = true;
    appLayer.hidden = false;
    appLayer.innerHTML = '';
    appLayer.appendChild(app.node);
    barTitle.textContent = 'kz-sh — ' + (app.title || 'app');
    barHint.textContent = 'q to quit';
    input.blur();
    appLayer.focus();
    app.start();
  }

  function exitApp() {
    const app = state.app;
    if (!app) return;
    state.app = null;
    app.stop();
    appLayer.hidden = true;
    appLayer.innerHTML = '';
    out.hidden = false;
    form.hidden = false;
    barTitle.textContent = 'kz-sh';
    barHint.textContent = 'esc to close';
    anim.resume();
    input.focus();
    scrollToEnd();
  }

  /**
   * Keys for the running program. On `root` and in the capture phase rather
   * than on the program's own node: focus can land on the close button or
   * be lost to a click on the bar, and a program that goes deaf when you
   * miss the board is not a program.
   */
  root.addEventListener('keydown', e => {
    if (!state.app) return;
    if (e.key === 'Escape') { e.preventDefault(); exitApp(); return; }
    // ctrl-c already means "stop whatever is running" everywhere else here.
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      exitApp();
      return;
    }
    // Arrows and space would otherwise scroll the page under the panel.
    if (state.app.key(e)) e.preventDefault();
  }, true);

  /* ---- size ------------------------------------------------ */
  // `size` drives the panel through --term-h. An inline custom property
  // outranks both the stylesheet default and the mobile override, so
  // setting one is enough and `reset` is just removing it again. Read the
  // property rather than the box: height is transitioned, so a rect
  // measured right after the change still reports the old value.
  function readPct() {
    const n = parseFloat(getComputedStyle(root).getPropertyValue('--term-h'));
    return Number.isFinite(n) ? Math.round(n) : 0;
  }

  function resize(pct) {
    if (pct === undefined) return readPct();
    if (pct === null) root.style.removeProperty('--term-h');
    else root.style.setProperty('--term-h', pct + 'vh');
    // Once now, once after the height transition: the first keeps the view
    // pinned, the second corrects for the scroll extent moving under it
    // while the panel is still animating.
    scrollToEnd();
    setTimeout(scrollToEnd, 220);
    return pct === null ? readPct() : pct;
  }

  const ctx = {
    get fs() { return state.fs; },
    get cwd() { return state.cwd; },
    set cwd(v) { state.cwd = v; renderPrompt(); },
    get prevCwd() { return state.prevCwd; },
    set prevCwd(v) { state.prevCwd = v; },
    get history() { return state.history; },
    user,
    host,
    anim,
    clear: () => { anim.kill(); out.innerHTML = ''; },
    size: resize,
    close: () => close(),
    navigate: url => { window.location.href = url; }
  };

  /* ---- rendering ------------------------------------------- */
  function renderPrompt() {
    prompt.innerHTML = '';
    const who = document.createElement('span');
    who.textContent = user + '@' + host + ' ';
    const path = document.createElement('span');
    path.className = 'term-prompt-path';
    path.textContent = fmtPath(state.cwd);
    const caret = document.createElement('span');
    caret.className = 'term-prompt-caret';
    caret.textContent = '❯';
    prompt.classList.toggle('is-fail', state.lastStatus !== 0);
    prompt.append(who, path, caret);
  }

  function print(node) {
    out.appendChild(node);
  }

  function printText(text, cls) {
    if (text == null || text === '') return;
    String(text).split('\n').forEach(l => print(line(l, cls)));
  }

  function echoCommand(raw) {
    const el = document.createElement('div');
    el.className = 'term-line term-echo';
    const p = document.createElement('span');
    p.textContent = user + '@' + host + ' ' + fmtPath(state.cwd) + ' ❯ ';
    p.className = 'is-dim';
    el.appendChild(p);
    const c = document.createElement('span');
    c.textContent = raw;
    el.appendChild(c);
    print(el);
  }

  function scrollToEnd() {
    out.scrollTop = out.scrollHeight;
  }

  /* ---- execution ------------------------------------------- */
  function run(raw) {
    const trimmed = raw.trim();
    echoCommand(raw);
    if (!trimmed) { state.lastStatus = 0; renderPrompt(); return; }

    pushHistory(trimmed);

    const stages = pipeline(tokenize(trimmed));
    let stdin = null;
    let result = null;

    for (let i = 0; i < stages.length; i++) {
      const [name, ...argv] = stages[i];
      const cmd = COMMANDS[name];
      if (!cmd) {
        state.lastStatus = 127;
        printText('kz-sh: command not found: ' + name, 'is-err');
        printText("try `help`", 'is-dim');
        renderPrompt();
        scrollToEnd();
        return;
      }
      try {
        result = cmd.run(ctx, argv, stdin);
      } catch (e) {
        result = fail(name + ': ' + (e && e.message ? e.message : 'error'));
      }
      if (result.err) {
        state.lastStatus = 1;
        printText(result.out, 'is-err');
        renderPrompt();
        scrollToEnd();
        return;
      }
      // A foreground program takes the whole panel, so it has nowhere to
      // send output and nothing to read from a pipe. Say so rather than
      // silently swallowing the rest of the line.
      if (result.app) {
        if (stages.length > 1) {
          state.lastStatus = 1;
          printText(name + ': cannot be used in a pipeline', 'is-err');
          renderPrompt();
          scrollToEnd();
          return;
        }
        state.lastStatus = 0;
        renderPrompt();
        runApp(result.app);
        return;
      }
      stdin = result.out;
    }

    state.lastStatus = 0;
    if (result) {
      if (result.nodes && result.nodes.length) result.nodes.forEach(print);
      else printText(result.out);
    }
    renderPrompt();
    scrollToEnd();
  }

  /* ---- history --------------------------------------------- */
  function loadHistory() {
    try {
      return JSON.parse(localStorage.getItem('kz-sh-history') || '[]').slice(-200);
    } catch (e) {
      return [];
    }
  }

  function pushHistory(cmd) {
    if (state.history[state.history.length - 1] !== cmd) state.history.push(cmd);
    state.histIndex = -1;
    try {
      localStorage.setItem('kz-sh-history', JSON.stringify(state.history.slice(-200)));
    } catch (e) { /* noop */ }
  }

  /* ---- ghost suggestion (zsh-autosuggestions) -------------- */
  function updateGhost() {
    const value = input.value;
    ghost.textContent = '';
    if (!value) return;
    for (let i = state.history.length - 1; i >= 0; i--) {
      const h = state.history[i];
      if (h.length > value.length && h.startsWith(value)) {
        ghost.textContent = h;
        return;
      }
    }
  }

  function acceptGhost() {
    const g = ghost.textContent;
    if (g && g.startsWith(input.value) && g !== input.value) {
      input.value = g;
      updateGhost();
      return true;
    }
    return false;
  }

  /* ---- completion (zsh menu-select style) ------------------ */
  function candidates(value) {
    const tokens = tokenize(value);
    const endsWithSpace = /\s$/.test(value);
    const editing = endsWithSpace ? '' : (tokens[tokens.length - 1] || '');
    const isFirst = tokens.length === 0 || (tokens.length === 1 && !endsWithSpace);

    if (isFirst) {
      const names = Object.keys(COMMANDS).sort().filter(n => n.startsWith(editing));
      return { editing, list: names, kind: 'cmd' };
    }

    // Path completion, relative to whatever directory was typed.
    const idx = editing.lastIndexOf('/');
    const dirPart = idx >= 0 ? editing.slice(0, idx + 1) : '';
    const namePart = idx >= 0 ? editing.slice(idx + 1) : editing;
    const dir = getNode(state.fs.tree, resolve(state.cwd, dirPart || '.'));
    if (!isDir(dir)) return { editing, list: [], kind: 'path' };
    const list = Object.keys(dir.children).sort()
      .filter(n => n.startsWith(namePart))
      .map(n => dirPart + n + (isDir(dir.children[n]) ? '/' : ''));
    return { editing, list, kind: 'path' };
  }

  function commonPrefix(list) {
    if (!list.length) return '';
    let p = list[0];
    for (const s of list) {
      let i = 0;
      while (i < p.length && i < s.length && p[i] === s[i]) i++;
      p = p.slice(0, i);
    }
    return p;
  }

  function replaceLastToken(value, replacement) {
    const endsWithSpace = /\s$/.test(value);
    if (endsWithSpace) return value + replacement;
    const m = value.match(/(\S+)$/);
    if (!m) return replacement;
    return value.slice(0, value.length - m[1].length) + replacement;
  }

  function showMenu(list, selected) {
    menu.innerHTML = '';
    if (list.length < 2) { menu.hidden = true; return; }
    list.forEach((item, i) => {
      const span = document.createElement('span');
      span.className = 'term-menu-item' + (i === selected ? ' is-sel' : '');
      span.textContent = item;
      menu.appendChild(span);
    });
    menu.hidden = false;
  }

  function hideMenu() {
    menu.hidden = true;
    state.completion = null;
  }

  function complete() {
    if (!state.fs) return;

    // Second and subsequent Tab presses cycle the existing menu.
    if (state.completion && state.completion.source === input.value) {
      const c = state.completion;
      c.index = (c.index + 1) % c.list.length;
      input.value = replaceLastToken(c.base, c.list[c.index]);
      state.completion = { ...c, source: input.value };
      showMenu(c.list, c.index);
      updateGhost();
      return;
    }

    const { list } = candidates(input.value);
    if (!list.length) { hideMenu(); return; }

    if (list.length === 1) {
      input.value = replaceLastToken(input.value, list[0]);
      if (!list[0].endsWith('/')) input.value += ' ';
      hideMenu();
      updateGhost();
      return;
    }

    const prefix = commonPrefix(list);
    const base = input.value;
    const withPrefix = prefix ? replaceLastToken(base, prefix) : base;
    input.value = withPrefix;
    state.completion = { base: withPrefix, list, index: -1, source: withPrefix };
    showMenu(list, -1);
    updateGhost();
  }

  /* ---- keys ------------------------------------------------ */
  input.addEventListener('input', () => {
    hideMenu();
    updateGhost();
  });

  input.addEventListener('keydown', e => {
    switch (e.key) {
      case 'Enter': {
        e.preventDefault();
        const raw = input.value;
        input.value = '';
        ghost.textContent = '';
        hideMenu();
        run(raw);
        return;
      }
      case 'Tab':
        e.preventDefault();
        complete();
        return;
      case 'Escape':
        e.preventDefault();
        if (!menu.hidden) { hideMenu(); return; }
        close();
        return;
      case 'ArrowUp': {
        e.preventDefault();
        if (!state.history.length) return;
        if (state.histIndex === -1) {
          state.draft = input.value;
          state.histIndex = state.history.length;
        }
        state.histIndex = Math.max(0, state.histIndex - 1);
        input.value = state.history[state.histIndex];
        ghost.textContent = '';
        return;
      }
      case 'ArrowDown': {
        e.preventDefault();
        if (state.histIndex === -1) return;
        state.histIndex++;
        if (state.histIndex >= state.history.length) {
          state.histIndex = -1;
          input.value = state.draft;
        } else {
          input.value = state.history[state.histIndex];
        }
        ghost.textContent = '';
        return;
      }
      case 'ArrowRight':
      case 'End':
        if (input.selectionStart === input.value.length && acceptGhost()) e.preventDefault();
        return;
      default:
        break;
    }

    if (e.ctrlKey || e.metaKey) {
      const k = e.key.toLowerCase();
      if (k === 'l') { e.preventDefault(); anim.kill(); out.innerHTML = ''; return; }
      if (k === 'c') {
        e.preventDefault();
        anim.kill();
        echoCommand(input.value + '^C');
        input.value = '';
        ghost.textContent = '';
        hideMenu();
        scrollToEnd();
        return;
      }
      if (k === 'u') { e.preventDefault(); input.value = ''; ghost.textContent = ''; return; }
      if (k === 'a') { e.preventDefault(); input.setSelectionRange(0, 0); return; }
      if (k === 'e') {
        e.preventDefault();
        input.setSelectionRange(input.value.length, input.value.length);
        return;
      }
    }
  });

  // Clicking anywhere in the shell focuses the prompt, except on links.
  root.addEventListener('mousedown', e => {
    // With a program running there is no prompt to focus, and swallowing
    // the default would swallow its clicks. Keep the keys pointed at it
    // and otherwise stay out of the way.
    if (state.app) {
      if (!appLayer.contains(document.activeElement)) appLayer.focus();
      return;
    }
    if (e.target.closest('a') || e.target === input) return;
    e.preventDefault();
    input.focus();
  });

  closeBtn.addEventListener('click', close);

  /* ---- open / close ---------------------------------------- */
  let loaded = null;

  function loadFs() {
    if (loaded) return loaded;
    loaded = fetch(fsUrl, { credentials: 'same-origin' })
      .then(r => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(data => {
        state.fs = data;
        return data;
      })
      .catch(err => {
        loaded = null;
        throw err;
      });
    return loaded;
  }

  let booted = false;
  let cat = null;

  function boot() {
    if (booted) return Promise.resolve();
    booted = true;
    cat = catBanner();
    print(cat.node);
    printText('', null);
    return loadFs().then(
      () => { renderPrompt(); },
      () => {
        printText('kz-sh: cannot read ' + fsUrl, 'is-err');
        printText('the site index could not be loaded; commands are unavailable.', 'is-dim');
      }
    );
  }

  function open() {
    root.hidden = false;
    // Force a frame so the transform transition actually runs.
    requestAnimationFrame(() => root.classList.add('is-open'));
    boot().then(() => {
      if (cat) cat.start();
      if (state.app) {
        state.app.start();
        appLayer.focus();
        return;
      }
      anim.resume();
      input.focus();
      scrollToEnd();
    });
  }

  function close() {
    root.classList.remove('is-open');
    if (cat) cat.stop();
    anim.pause();
    // A program keeps its state across a close — but not its clock. Nothing
    // is running while the panel is up the ceiling.
    if (state.app) state.app.stop();
    // Focus has to leave the *panel*, not just the input. The summon chord
    // in main.js ignores any key whose target is inside #term, so a program
    // still holding the keyboard would make the shell unsummonable — closed,
    // and no way back to it.
    const focused = document.activeElement;
    if (focused && root.contains(focused)) focused.blur();
  }

  function toggle() {
    if (root.classList.contains('is-open')) close();
    else open();
  }

  renderPrompt();

  return { open, close, toggle };
}
