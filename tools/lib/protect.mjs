/**
 * Placeholder protection.
 *
 * Machine translation must not touch code, formulas, Hexo tags, raw HTML or
 * URLs. Each such span is lifted out and replaced by an opaque token before
 * the text is sent, then put back afterwards.
 *
 * The token is deliberately built from characters that carry no meaning in
 * Markdown and that a translator has no reason to "improve": U+27E6/U+27E7
 * mathematical white square brackets around an ASCII tag. Crucially, the
 * caller must verify every token survived the round trip — see `verify`.
 * A silently dropped token means a mangled formula, so a failed check is a
 * hard error, never a warning.
 */

const OPEN = '⟦';
const CLOSE = '⟧';

/** Order matters: earlier patterns win over later ones. */
const PATTERNS = [
  // Fenced code blocks (``` or ~~~), including the info string.
  { name: 'fence', re: /(^|\n)([ \t]*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n[ \t]*\3[ \t]*(?=\n|$)/g },
  // A whole {% verse %} block, delimiters and all. This has to come before
  // the generic tag rule below, which would otherwise take the two
  // delimiters and leave the poem between them to be translated — the one
  // thing a quotation of a classical text must not be. It is already in the
  // language and the script it belongs in.
  { name: 'verse', re: /\{%\s*verse\b[\s\S]*?\{%\s*endverse\s*%\}/g },
  // Hexo/Nunjucks tag delimiters only — `{% note %}` and `{% endnote %}`
  // become tokens while the prose between them stays translatable.
  { name: 'tag', re: /\{%[\s\S]*?%\}/g },
  // HTML comments
  { name: 'comment', re: /<!--[\s\S]*?-->/g },
  // Display math
  { name: 'mathblock', re: /\$\$[\s\S]*?\$\$/g },
  // Inline math — single $…$ on one line, not a currency amount
  { name: 'mathinline', re: /\$(?!\s)(?:[^$\n\\]|\\.)+?(?<!\s)\$/g },
  // Inline code
  { name: 'code', re: /(`+)(?:[^`]|(?!\1)`)+?\1/g },
  // Raw HTML tags (attributes may hold paths that must not be translated)
  { name: 'html', re: /<\/?[a-zA-Z][^>]*>/g },
  // The URL half of a Markdown link or image: keep the label translatable.
  { name: 'url', re: /\]\((?:[^()\s\u27E6\u27E7]|\([^()\u27E6\u27E7]*\))*\)/g },
  // Bare URLs
  { name: 'bare', re: /\bhttps?:\/\/[^\s<>()\[\]{}"'`\u27E6\u27E7\u3000-\u303F\uFF00-\uFFEF]+/g }
];

function token(i) {
  return `${OPEN}${i}${CLOSE}`;
}

/**
 * @param {string} text
 * @returns {{text: string, slots: string[]}}
 */
export function protect(text) {
  const slots = [];
  let out = text;

  for (const { re } of PATTERNS) {
    out = out.replace(re, (match, ...rest) => {
      // Patterns with a leading-context group re-emit it so surrounding
      // newlines/indentation are preserved.
      if (re.source.startsWith('(^|\\n)')) {
        const lead = rest[0] ?? '';
        const indent = rest[1] ?? '';
        const body = match.slice(lead.length + indent.length);
        slots.push(indent + body);
        return lead + token(slots.length - 1);
      }
      slots.push(match);
      return token(slots.length - 1);
    });
  }

  return { text: out, slots };
}

/**
 * Put the protected spans back.
 *
 * Runs to a fixed point: a later pattern can enclose an earlier token (an
 * href inside an HTML tag, for instance), so a single pass would leave the
 * inner token as literal text.
 */
export function restore(text, slots) {
  const re = new RegExp(`${OPEN}(\\d+)${CLOSE}`, 'g');
  let out = text;
  for (let pass = 0; pass < 10; pass++) {
    const next = out.replace(re, (m, i) => (slots[Number(i)] !== undefined ? slots[Number(i)] : m));
    if (next === out) return out;
    out = next;
  }
  return out;
}

/**
 * Confirm the model returned every token exactly once. Returns a list of
 * problems; an empty list means the round trip is safe to restore.
 */
export function verify(original, translated, slots) {
  const problems = [];
  const count = s => {
    const map = new Map();
    for (const m of s.matchAll(new RegExp(`${OPEN}(\\d+)${CLOSE}`, 'g'))) {
      const k = Number(m[1]);
      map.set(k, (map.get(k) || 0) + 1);
    }
    return map;
  };

  const before = count(original);
  const after = count(translated);

  for (const [k, n] of before) {
    const m = after.get(k) || 0;
    if (m === 0) problems.push(`placeholder ${k} was dropped (${preview(slots[k])})`);
    else if (m !== n) problems.push(`placeholder ${k} appears ${m}x, expected ${n}x`);
  }
  for (const k of after.keys()) {
    if (!before.has(k)) problems.push(`placeholder ${k} was invented by the model`);
  }
  return problems;
}

function preview(s) {
  if (!s) return '?';
  const one = String(s).replace(/\s+/g, ' ').trim();
  return one.length > 48 ? one.slice(0, 45) + '…' : one;
}

export const TOKEN_RE = new RegExp(`${OPEN}\\d+${CLOSE}`, 'g');
