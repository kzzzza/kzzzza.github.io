/**
 * Bilingual post toggle.
 *
 * Posts wrap each language in <div class="lang-content" data-lang="zh|en">.
 * This shows one at a time, keeps the table of contents in sync, and
 * remembers the choice.
 *
 * The control mounts into the site header next to the colour-scheme
 * toggle, so it sits with the other global control instead of floating
 * over the text. If there is no header it falls back to a docked
 * button in the bottom-right.
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'kz-lang';
  var DEFAULT_LANG = 'zh';

  var LABEL = {
    // Shown on the button: the language you would switch *to*.
    zh: { text: 'EN', title: 'Switch to English' },
    en: { text: '中', title: '切换到中文' }
  };

  document.addEventListener('DOMContentLoaded', function () {
    var zhBlocks = Array.prototype.slice.call(
      document.querySelectorAll('.lang-content[data-lang="zh"]'));
    var enBlocks = Array.prototype.slice.call(
      document.querySelectorAll('.lang-content[data-lang="en"]'));

    // Nothing bilingual on this page: no control, no cost.
    if (!zhBlocks.length || !enBlocks.length) return;

    var headingIds = {
      zh: collectHeadingIds(zhBlocks),
      en: collectHeadingIds(enBlocks)
    };

    var current = readStored() || DEFAULT_LANG;

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lang-toggle';
    mount(btn);

    btn.addEventListener('click', function () {
      apply(current === 'zh' ? 'en' : 'zh');
    });

    apply(current);

    /* ---------------------------------------------------------- */

    function apply(lang) {
      current = lang;

      zhBlocks.forEach(function (el) {
        el.style.display = lang === 'zh' ? '' : 'none';
      });
      enBlocks.forEach(function (el) {
        el.style.display = lang === 'en' ? '' : 'none';
      });

      syncToc(lang);

      btn.textContent = LABEL[lang].text;
      btn.title = LABEL[lang].title;
      btn.setAttribute('aria-label', LABEL[lang].title);
      btn.setAttribute('lang', lang === 'zh' ? 'en' : 'zh');

      try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) { /* private mode */ }
    }

    /**
     * Hide the entries that point at headings in the language that is
     * currently hidden. Matches this theme's TOC markup: a .toc-body
     * wrapper of nested <li> items produced by Hexo's toc() helper.
     */
    function syncToc(lang) {
      var hidden = headingIds[lang === 'zh' ? 'en' : 'zh'];
      if (!hidden.length) return;

      var links = document.querySelectorAll('.toc-body a[href^="#"]');
      Array.prototype.forEach.call(links, function (link) {
        var id = decodeURIComponent(link.getAttribute('href').slice(1));
        var item = link.closest('li');
        if (!item) return;
        item.hidden = hidden.indexOf(id) !== -1;
      });
    }

    function collectHeadingIds(blocks) {
      var ids = [];
      blocks.forEach(function (el) {
        Array.prototype.forEach.call(
          el.querySelectorAll('h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]'),
          function (h) { ids.push(h.id); }
        );
      });
      return ids;
    }

    function mount(el) {
      var header = document.querySelector('.header-inner');
      var scheme = document.getElementById('scheme-toggle');
      if (header && scheme) {
        header.insertBefore(el, scheme);
        return;
      }
      if (header) {
        header.appendChild(el);
        return;
      }
      el.classList.add('is-floating');
      document.body.appendChild(el);
    }

    function readStored() {
      try {
        var v = localStorage.getItem(STORAGE_KEY);
        return v === 'zh' || v === 'en' ? v : null;
      } catch (e) {
        return null;
      }
    }
  });
})();
