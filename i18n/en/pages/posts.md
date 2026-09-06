---
source: source/posts/index.md
source_hash: 0438d5cfcaa460b459d09e781d4e39ad50b64efd6a6e3609c20d8c87817e265e
title: Posts
lang: en
translator: deepseek/deepseek-v4-pro + hand-edited
translated_at: '2026-09-06'
reviewed: true
---

Writing has been split in two: [notes](/en/notes/) for the technical kind, [thoughts](/en/thoughts/) for everything else.

<script>
// Guard the rewrite: if the path does not actually change (a
// /posts/index.html URL, say) replacing it would reload forever.
(function () {
  var to = location.pathname.replace(/posts\/(index\.html)?$/, 'notes/');
  if (to !== location.pathname) location.replace(to + location.hash);
})();
</script>
