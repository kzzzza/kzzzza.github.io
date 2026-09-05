---
title: 文章
layout: page
# 这一页只是旧地址的路牌：它不进终端的虚拟文件系统。
redirect: /notes/
---

文章分成了两处：[笔记](/notes/) 收技术内容，[随想](/thoughts/) 收其他。

<script>
// Guard the rewrite: if the path does not actually change (a
// /posts/index.html URL, say) replacing it would reload forever.
(function () {
  var to = location.pathname.replace(/posts\/(index\.html)?$/, 'notes/');
  if (to !== location.pathname) location.replace(to + location.hash);
})();
</script>
