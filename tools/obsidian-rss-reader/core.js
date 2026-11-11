"use strict";
const { createHash } = require("crypto");
function webURL(value, base) {
  try { const u = new URL(value, base); return /^https?:$/.test(u.protocol) && !u.username && !u.password ? u.href : ""; } catch { return ""; }
}
function key(feed, id) { return createHash("sha256").update(feed + "\n" + id).digest("hex"); }
function filename(title) { return String(title).replace(/[\x00-\x1f<>:"/\\|?*#^[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100).replace(/[. ]+$/, "") || "未命名文章"; }
function mergeArticles(old, incoming, states, limit = 200) {
  const map = new Map(old.map(a => [a.key, a]));
  for (const a of incoming) map.set(a.key, { ...map.get(a.key), ...a });
  const sorted = [...map.values()].sort((a,b) => (b.date || "").localeCompare(a.date || ""));
  return sorted.filter((a, i) => i < limit || states[a.key]?.star);
}
function xmlEscape(value) { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c])); }
function exportOPML(feeds) { return '<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0"><head><title>RSS subscriptions</title></head><body>' + feeds.map(f => `<outline type="rss" text="${xmlEscape(f.title)}" xmlUrl="${xmlEscape(f.url)}" category="${xmlEscape(f.group || "")}"/>`).join("") + '</body></opml>'; }
// Imported text must never become executable Dataview/Templater content in a saved note.
function inertMarkdown(text) {
  let fenced=false;
  return String(text).replace(/<%/g, "&lt;%").replace(/(^|\n)([ \t]*)(`{3,}|~{3,})[^\n]*/g, (_,before,indent) => { fenced=!fenced; return before+indent+(fenced?"```text":"```"); }).replace(/`{1,2}(?:\$=|=)/g, "` ").replace(/\[\[/g,"\\[\\[");
}
module.exports = { webURL, key, filename, mergeArticles, exportOPML, inertMarkdown };
