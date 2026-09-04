/**
 * Minimal `.env` loader.
 *
 * Deliberately not `dotenv` — this needs no dependency and one behaviour that
 * matters more than features: **an already-set environment variable always
 * wins.** A CI secret or a one-off `KEY=… npm run translate` must not be
 * silently overridden by a stale line in a local file. (`process.loadEnvFile`
 * overwrites, which is the wrong way round for that.)
 *
 * Supported: `KEY=value`, an optional `export ` prefix, `#` comments, blank
 * lines, and values wrapped in single or double quotes. In double quotes,
 * `\n` and `\t` are unescaped. Everything else is taken literally, including
 * `#` inside a quoted value.
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const LINE = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/;

export function parseEnv(text) {
  const out = {};
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;

    const m = LINE.exec(line);
    if (!m) continue;

    const key = m[1];
    let value = m[2].trim();

    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
      value = value.slice(1, -1).replace(/\\n/g, '\n').replace(/\\t/g, '\t');
    } else if (value.startsWith("'") && value.endsWith("'") && value.length >= 2) {
      value = value.slice(1, -1);
    } else {
      // Unquoted: an inline comment ends the value.
      const hash = value.indexOf(' #');
      if (hash !== -1) value = value.slice(0, hash).trim();
    }

    out[key] = value;
  }
  return out;
}

/**
 * Load `<root>/.env` into process.env without clobbering anything already set.
 * Returns the names of the keys it actually applied — useful for a one-line
 * "loaded X from .env" log that never prints a secret's value.
 */
export function loadEnv(root, file = '.env') {
  const target = path.resolve(root, file);
  let text;
  try {
    text = fs.readFileSync(target, 'utf8');
  } catch {
    return { file: target, found: false, applied: [] };
  }

  const applied = [];
  for (const [k, v] of Object.entries(parseEnv(text))) {
    if (v === '') continue; // an unfilled placeholder is not a value
    if (process.env[k] !== undefined && process.env[k] !== '') continue;
    process.env[k] = v;
    applied.push(k);
  }
  return { file: target, found: true, applied };
}
