---
source: source/tags/index.md
source_hash: 0c1af0bd32720b74f84b129577b3a8ab8ccacc931912e90497ce185bda33f751
title: Tags
lang: en
translator: deepseek/deepseek-v4-pro + hand-edited
translated_at: '2026-09-06'
reviewed: true
---

Tags have been folded into [notes](/en/notes/): the rail lists every field with its count, clicking one filters in place, and picking several intersects them.

<script>
// Guard the rewrite: if the path does not actually change (a
// /tags/index.html URL, say) replacing it would reload forever.
(function () {
  var to = location.pathname.replace(/tags\/(index\.html)?$/, 'notes/');
  if (to !== location.pathname) location.replace(to + location.hash);
})();
</script>
