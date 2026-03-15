document.addEventListener('DOMContentLoaded', function () {
  var zhBlocks = document.querySelectorAll('.lang-content[data-lang="zh"]');
  var enBlocks = document.querySelectorAll('.lang-content[data-lang="en"]');

  if (zhBlocks.length === 0 && enBlocks.length === 0) return;

  var currentLang = 'zh';

  // Collect heading IDs per language for TOC filtering
  function getHeadingIds(blocks) {
    var ids = [];
    blocks.forEach(function (el) {
      el.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach(function (h) {
        if (h.id) ids.push(h.id);
      });
    });
    return ids;
  }

  var zhIds = getHeadingIds(zhBlocks);
  var enIds = getHeadingIds(enBlocks);

  function switchContent(lang) {
    zhBlocks.forEach(function (el) {
      el.style.display = lang === 'zh' ? 'block' : 'none';
    });
    enBlocks.forEach(function (el) {
      el.style.display = lang === 'en' ? 'block' : 'none';
    });

    // Filter TOC: hide links pointing to headings in the hidden language
    var hideIds = lang === 'zh' ? enIds : zhIds;
    document.querySelectorAll('#toc-body a').forEach(function (link) {
      var href = link.getAttribute('href');
      if (!href) return;
      var targetId = decodeURIComponent(href.replace(/^#/, ''));
      var listItem = link.closest('.toc-list-item');
      if (!listItem) return;
      listItem.style.display = hideIds.indexOf(targetId) !== -1 ? 'none' : '';
    });
  }

  // Initial state: hide English content immediately
  switchContent('zh');

  // Filter TOC entries once tocbot has built the TOC
  var observer = new MutationObserver(function (mutations, obs) {
    var tocLinks = document.querySelectorAll('#toc-body a');
    if (tocLinks.length > 0) {
      switchContent(currentLang);
      obs.disconnect();
    }
  });
  var tocBody = document.getElementById('toc-body');
  if (tocBody) {
    observer.observe(tocBody, { childList: true, subtree: true });
  }

  var btn = document.createElement('button');
  btn.className = 'lang-toggle-btn';
  btn.textContent = 'EN';
  btn.title = 'Switch to English';
  document.body.appendChild(btn);

  btn.addEventListener('click', function () {
    if (currentLang === 'zh') {
      currentLang = 'en';
      btn.textContent = '中文';
      btn.title = 'Switch to Chinese';
    } else {
      currentLang = 'zh';
      btn.textContent = 'EN';
      btn.title = 'Switch to English';
    }
    switchContent(currentLang);
  });
});
