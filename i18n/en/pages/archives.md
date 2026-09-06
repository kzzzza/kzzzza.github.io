---
source: source/archives/index.md
source_hash: ac760d6fad9041a2cdb6e183077910de1557fb07fddc82dbe45667bccc47f600
title: Archives
lang: en
translator: deepseek/deepseek-v4-pro + hand-edited
translated_at: '2026-09-06'
reviewed: true
---

The archive has been folded into [notes](/en/notes/): that page groups by year and month, and the switch at the top goes between compact and summary.

<script>
// Guard the rewrite: if the path does not actually change (a
// /archives/index.html URL, say) replacing it would reload forever.
(function () {
  var to = location.pathname.replace(/archives\/(index\.html)?$/, 'notes/');
  if (to !== location.pathname) location.replace(to + location.hash);
})();
</script>
