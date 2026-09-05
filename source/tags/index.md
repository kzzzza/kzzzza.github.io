---
title: 标签
layout: page
# 这一页只是旧地址的路牌：它不进终端的虚拟文件系统。
redirect: /notes/
---

标签已并入 [笔记](/notes/)：侧栏列出全部标签及篇数，点一个就地筛选，也可以多选取交集。

<script>
// Guard the rewrite: if the path does not actually change (a
// /tags/index.html URL, say) replacing it would reload forever.
(function () {
  var to = location.pathname.replace(/tags\/(index\.html)?$/, 'notes/');
  if (to !== location.pathname) location.replace(to + location.hash);
})();
</script>
