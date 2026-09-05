---
title: 归档
layout: page
# 这一页只是旧地址的路牌：它不进终端的虚拟文件系统。
redirect: /notes/
---

归档已并入 [笔记](/notes/)：那一页现在按年、月分组，顶部可以在紧凑与摘要之间切换。

<script>
// Guard the rewrite: if the path does not actually change (a
// /archives/index.html URL, say) replacing it would reload forever.
(function () {
  var to = location.pathname.replace(/archives\/(index\.html)?$/, 'notes/');
  if (to !== location.pathname) location.replace(to + location.hash);
})();
</script>
