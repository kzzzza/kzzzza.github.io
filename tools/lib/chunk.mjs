/**
 * Split a protected Markdown document into translation chunks.
 *
 * Chunking on section boundaries (H1/H2) gives the model enough context to
 * keep terminology and register consistent within a section, while keeping
 * each cached unit small enough that editing one paragraph does not
 * invalidate the whole document.
 *
 * Chunks larger than `maxChars` are split further on blank lines, never
 * mid-paragraph, so a chunk boundary can never land inside a sentence.
 */

const HEADING = /^(#{1,2})\s+\S/;

export function chunk(text, { maxChars = 3500 } = {}) {
  const lines = text.split('\n');
  const sections = [];
  let current = [];
  let inFence = false;

  for (const line of lines) {
    // Fenced code is already protected, but a stray fence in prose would
    // otherwise let a heading inside it start a bogus section.
    if (/^\s*(`{3,}|~{3,})/.test(line)) inFence = !inFence;
    if (!inFence && HEADING.test(line) && current.some(l => l.trim())) {
      sections.push(current.join('\n'));
      current = [line];
    } else {
      current.push(line);
    }
  }
  if (current.length) sections.push(current.join('\n'));

  const out = [];
  for (const section of sections) {
    if (section.length <= maxChars) {
      out.push(section);
      continue;
    }
    // Too big: break on blank lines, accumulating up to the cap.
    let buf = [];
    let size = 0;
    for (const para of section.split(/\n{2,}/)) {
      if (size && size + para.length > maxChars) {
        out.push(buf.join('\n\n'));
        buf = [];
        size = 0;
      }
      buf.push(para);
      size += para.length + 2;
    }
    if (buf.length) out.push(buf.join('\n\n'));
  }

  return out.filter(c => c.trim().length > 0);
}
