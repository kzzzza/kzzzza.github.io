---
title: Gallery
layout: page
---

<div class="gallery-container">
  <!-- 相册列表视图 -->
  <div class="album-grid" id="album-grid"></div>

  <!-- 相册详情视图 -->
  <div class="album-detail" id="album-detail" style="display:none;">
    <div class="album-detail-header">
      <button class="album-back-btn" id="album-back">&#10094; Back</button>
      <h2 class="album-detail-title" id="album-detail-title"></h2>
      <p class="album-detail-desc" id="album-detail-desc"></p>
    </div>
    <div class="gallery-grid" id="gallery-grid"></div>
  </div>
</div>

<!-- Lightbox overlay -->
<div class="lightbox" id="lightbox">
  <span class="lightbox-close" id="lightbox-close">&times;</span>
  <span class="lightbox-prev" id="lightbox-prev">&#10094;</span>
  <span class="lightbox-next" id="lightbox-next">&#10095;</span>
  <div class="lightbox-img-wrapper" id="lightbox-img-wrapper">
    <img class="lightbox-img" id="lightbox-img" src="" alt="">
    <div class="watermark-overlay" id="lightbox-watermark"></div>
  </div>
  <div class="lightbox-caption" id="lightbox-caption"></div>
</div>

{% gallery_data %}

<script>
// Album names, descriptions and photo captions live in source/_data/gallery.yml
// and are translated into i18n/en/data/gallery.yml by `npm run translate`.
// The tag above emits every language as JSON; we pick ours from the html lang
// attribute. Do not name that tag in Hexo tag syntax anywhere in this file —
// Hexo expands it wherever it appears, comments included, which would inject a
// second script element into the middle of this one and break the page.
var kzGallery = (function () {
  var el = document.getElementById("kz-gallery");
  var all = {};
  try { all = el ? JSON.parse(el.textContent) : {}; } catch (e) {}
  var keys = Object.keys(all);
  var set = all[document.documentElement.getAttribute("lang")] || all[keys[0]] || {};
  return {
    albums: set.albums || [],
    watermark: set.watermark || { text: "", fontSize: "18px", color: "rgba(255,255,255,0.3)", rotate: -25, gap: 120 }
  };
})();

var galleryAlbums = kzGallery.albums;
var watermarkConfig = kzGallery.watermark;

// ========================================
// Gallery Logic
// ========================================
(function() {
  // --- Watermark ---
  function createWatermarkBg(cfg) {
    var canvas = document.createElement('canvas');
    var size = cfg.gap + parseInt(cfg.fontSize) * cfg.text.length;
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    ctx.translate(size / 2, size / 2);
    ctx.rotate(cfg.rotate * Math.PI / 180);
    ctx.font = cfg.fontSize + ' sans-serif';
    ctx.fillStyle = cfg.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cfg.text, 0, 0);
    return canvas.toDataURL();
  }

  var watermarkBgUrl = createWatermarkBg(watermarkConfig);

  function addWatermarkOverlay(parent) {
    var overlay = document.createElement('div');
    overlay.className = 'watermark-overlay';
    overlay.style.backgroundImage = 'url(' + watermarkBgUrl + ')';
    parent.appendChild(overlay);
  }

  // --- DOM refs ---
  var albumGrid = document.getElementById('album-grid');
  var albumDetail = document.getElementById('album-detail');
  var albumDetailTitle = document.getElementById('album-detail-title');
  var albumDetailDesc = document.getElementById('album-detail-desc');
  var photoGrid = document.getElementById('gallery-grid');
  var lightbox = document.getElementById('lightbox');
  var lightboxImg = document.getElementById('lightbox-img');
  var lightboxCaption = document.getElementById('lightbox-caption');
  var lightboxWatermark = document.getElementById('lightbox-watermark');

  var currentAlbum = null;  // photos array of current album
  var currentIndex = 0;

  // --- Render album list ---
  function renderAlbumList() {
    albumGrid.innerHTML = '';
    galleryAlbums.forEach(function(album, idx) {
      var card = document.createElement('div');
      card.className = 'album-card';
      card.setAttribute('data-album', idx);

      var img = document.createElement('img');
      // `cover_thumb` is injected by the gallery data tag from the build-time
      // manifest. Absent means no thumbnail was generated, so fall back to the
      // original — slow, but never a broken image.
      img.src = album.cover_thumb || album.cover;
      img.alt = album.name;
      img.loading = 'lazy';
      img.decoding = 'async';

      var info = document.createElement('div');
      info.className = 'album-card-info';

      var title = document.createElement('div');
      title.className = 'album-card-title';
      title.textContent = album.name;

      var count = document.createElement('div');
      count.className = 'album-card-count';
      count.textContent = album.photos.length + ' photos';

      info.appendChild(title);
      info.appendChild(count);
      card.appendChild(img);
      card.appendChild(info);
      albumGrid.appendChild(card);
    });
  }

  // --- Render photo grid for an album ---
  function renderPhotoGrid(album) {
    photoGrid.innerHTML = '';
    album.photos.forEach(function(photo, idx) {
      var item = document.createElement('div');
      item.className = 'gallery-item';
      item.setAttribute('data-index', idx);

      var img = document.createElement('img');
      // The cell is 250-400px wide and CSS-cropped by object-fit, so the
      // original is 50-100x more image than it can show. No width/height
      // attributes: the cell's box is fixed by CSS, so it cannot shift.
      img.src = photo.thumb || photo.src;
      img.alt = photo.caption || album.name + ' · ' + (idx + 1);
      img.loading = 'lazy';
      img.decoding = 'async';
      item.appendChild(img);

      if (photo.watermark) {
        addWatermarkOverlay(item);
      }

      if (photo.caption) {
        var cap = document.createElement('div');
        cap.className = 'gallery-caption';
        cap.textContent = photo.caption;
        item.appendChild(cap);
      }
      photoGrid.appendChild(item);
    });
  }

  // --- Open album ---
  function openAlbum(idx) {
    var album = galleryAlbums[idx];
    currentAlbum = album.photos;
    albumDetailTitle.textContent = album.name;
    albumDetailDesc.textContent = album.description || '';
    renderPhotoGrid(album);
    albumGrid.style.display = 'none';
    albumDetail.style.display = 'block';
  }

  // --- Back to album list ---
  function backToAlbums() {
    currentAlbum = null;
    albumDetail.style.display = 'none';
    albumGrid.style.display = 'grid';
    if (window.location.hash.indexOf('#album=') === 0) {
      history.pushState(null, '', window.location.pathname + window.location.search);
    }
  }

  // --- Lightbox ---
  function openLightbox(idx) {
    currentIndex = idx;
    showLightboxPhoto();
    lightbox.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    lightbox.classList.remove('active');
    document.body.style.overflow = '';
  }

  // Give the lightbox its final box before the photo arrives.
  //
  // The CSS sizes it with `max-width: 90vw; max-height: 80vh` and
  // `object-fit: contain`, which is correct once the image has loaded and
  // useless before: the element has no intrinsic size yet, so it is 0x0 and
  // the layout jumps when the file lands. Width/height attributes do not fix
  // it either — they map to presentational hints on `width`/`height`, and two
  // independent max-* caps then produce a box of the wrong shape with the
  // photo letterboxed inside it.
  //
  // So do the fit arithmetic here. The manifest already carries the source
  // dimensions, which is the only thing that was missing.
  function sizeLightbox(photo) {
    if (!photo.w || !photo.h) {
      lightboxImg.style.width = '';
      lightboxImg.style.height = '';
      return;
    }
    // Never scale up: a photo smaller than the viewport is shown at its own
    // size, which is what max-width/max-height did.
    var scale = Math.min(
      window.innerWidth * 0.9 / photo.w,
      window.innerHeight * 0.8 / photo.h,
      1
    );
    lightboxImg.style.width = Math.round(photo.w * scale) + 'px';
    lightboxImg.style.height = Math.round(photo.h * scale) + 'px';
  }

  function showLightboxPhoto() {
    var photo = currentAlbum[currentIndex];
    sizeLightbox(photo);
    // The thumbnail is already decoded and in cache from the grid, so painting
    // it underneath turns a blank frame into an instant preview that sharpens
    // when the full file lands. Only useful because sizeLightbox() gave the
    // element a box first — an <img> with no loaded image is 0x0, and a
    // background on a 0x0 box shows nothing.
    lightboxImg.style.backgroundImage = photo.thumb ? 'url(' + photo.thumb + ')' : '';
    lightboxImg.src = photo.src;
    lightboxCaption.textContent = photo.caption || '';
    lightboxImg.alt = photo.caption || albumDetailTitle.textContent + ' · ' + (currentIndex + 1);
    if (photo.watermark) {
      lightboxWatermark.style.backgroundImage = 'url(' + watermarkBgUrl + ')';
      lightboxWatermark.style.display = 'block';
    } else {
      lightboxWatermark.style.display = 'none';
    }
  }

  function navigate(dir) {
    currentIndex = (currentIndex + dir + currentAlbum.length) % currentAlbum.length;
    showLightboxPhoto();
  }

  // --- Events ---
  albumGrid.addEventListener('click', function(e) {
    var card = e.target.closest('.album-card');
    if (card) {
      var idx = parseInt(card.getAttribute('data-album'), 10);
      window.location.hash = 'album=' + encodeURIComponent(galleryAlbums[idx].id || galleryAlbums[idx].cover);
    }
  });

  document.getElementById('album-back').addEventListener('click', backToAlbums);

  photoGrid.addEventListener('click', function(e) {
    var item = e.target.closest('.gallery-item');
    if (item) openLightbox(parseInt(item.getAttribute('data-index')));
  });

  document.getElementById('lightbox-close').addEventListener('click', closeLightbox);
  document.getElementById('lightbox-prev').addEventListener('click', function() { navigate(-1); });
  document.getElementById('lightbox-next').addEventListener('click', function() { navigate(1); });

  lightbox.addEventListener('click', function(e) {
    if (e.target === lightbox) closeLightbox();
  });

  // The fitted size is in pixels, so it has to be recomputed when the
  // viewport changes — rotating a phone, otherwise.
  window.addEventListener('resize', function() {
    if (currentAlbum && lightbox.classList.contains('active')) {
      sizeLightbox(currentAlbum[currentIndex]);
    }
  });

  document.addEventListener('keydown', function(e) {
    if (lightbox.classList.contains('active')) {
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') navigate(-1);
      if (e.key === 'ArrowRight') navigate(1);
      return;
    }
    if (albumDetail.style.display !== 'none' && e.key === 'Escape') {
      backToAlbums();
    }
  });

  // Stable album links work in both languages and survive album reordering.
  function restoreAlbumFromHash() {
    closeLightbox();
    var key = '';
    try {
      if (window.location.hash.indexOf('#album=') === 0) {
        key = decodeURIComponent(window.location.hash.slice(7));
      }
    } catch (e) { /* A malformed bookmark falls back to the album list. */ }
    var idx = galleryAlbums.findIndex(function(album) {
      return (album.id || album.cover) === key;
    });
    if (idx >= 0) openAlbum(idx);
    else {
      currentAlbum = null;
      albumDetail.style.display = 'none';
      albumGrid.style.display = 'grid';
    }
  }
  window.addEventListener('hashchange', restoreAlbumFromHash);

  // --- Init ---
  renderAlbumList();
  restoreAlbumFromHash();
})();
</script>
