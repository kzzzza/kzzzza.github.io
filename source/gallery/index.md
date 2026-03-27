---
title: Gallery
layout: page
banner_img: /img/gallery/wallpaper002.jpg
banner_img_height: 60
banner_mask_alpha: 0.3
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

<script>
// ========================================
// Gallery Data — edit albums and photos here
// ========================================
// Each album: { name, cover, description, photos[] }
// Each photo: { src, caption, watermark: true/false }
var galleryAlbums = [
  {
    name: "Wallpapers",
    cover: "/img/wallpaper01.png",
    description: "Blog 使用的背景图片",
    photos: [
      { src: "/img/wallpaper01.png", caption: "Wallpaper 1", watermark: false },
      { src: "/img/wallpaper02.png", caption: "Wallpaper 2", watermark: false },
      { src: "/img/wallpaper03.png", caption: "Wallpaper 3", watermark: false },
      { src: "/img/wallpaper04.png", caption: "Wallpaper 4", watermark: false },
      { src: "/img/wallpaper05.png", caption: "Wallpaper 5", watermark: false },
      { src: "/img/wallpaper1.png", caption: "Wallpaper 6", watermark: false },
      { src: "/img/wallpaper2.png", caption: "Wallpaper 7", watermark: false },
      { src: "/img/wallpaper3.png", caption: "Wallpaper 8", watermark: false },
    ]
  },
  {
    name: "Reflections in NJU",
    cover: "/img/gallery/wallpaper001.jpg",
    description: "关于我在NJU的四年/About my 4 years in NJU",
    photos: [
      { src: "/img/gallery/ds1.jpg", caption: "电子设计竞赛护身符", watermark: true },
      { src: "/img/gallery/ds2.jpg", caption: "C4(伪造版)", watermark: true },
      { src: "/img/gallery/ds3.jpg", caption: "2025年F题国二现场测评图存留", watermark: true },
      { src: "/img/gallery/ds4.jpg", caption: "最满意的一张频谱图：模数混合发射接收系统", watermark: true },
      { src: "/img/gallery/food.jpg", caption: "taste", watermark: true },
      { src: "/img/gallery/wallpaper001.jpg", caption: "2025夏天，南京最漂亮的云，图一", watermark: true },
      { src: "/img/gallery/wallpaper002.jpg", caption: "2025夏天，南京最漂亮的云，图二", watermark: true },
      { src: "/img/gallery/wallpaper003.jpg", caption: "仙林校区西门的柏油马路", watermark: true },
      { src: "/img/gallery/wallpaper004.jpg", caption: "晚饭后，回实验室的路上", watermark: true },
      { src: "/img/gallery/rx1.jpg", caption: "从学校的课程展示图片发现的大一实验课记录", watermark: true },
      { src: "/img/gallery/sy_26328_1.jpg", caption: "2026.3.28鸡鸣寺樱花1", watermark: true },
      { src: "/img/gallery/sy_26328_2.jpg", caption: "2026.3.28鸡鸣寺樱花2", watermark: true },
      { src: "/img/gallery/sy_26328_3.jpg", caption: "2026.3.28鸡鸣寺樱花3", watermark: true },
      { src: "/img/gallery/sy_26328_4.jpg", caption: "玄武湖", watermark: true },
      { src: "/img/gallery/sy_26328_5.jpg", caption: "2026.3.28,回仙林在方肇周体育馆外抓拍", watermark: true },
      
    ]
  },
];

// Watermark config — matches _config.fluid.yml gallery.watermark
var watermarkConfig = {
  text: "Kzzzza",
  fontSize: "18px",
  color: "rgba(255, 255, 255, 0.3)",
  rotate: -25,
  gap: 120
};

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
      img.src = album.cover;
      img.alt = album.name;
      img.loading = 'lazy';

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
      img.src = photo.src;
      img.alt = photo.caption;
      img.loading = 'lazy';
      item.appendChild(img);

      if (photo.watermark) {
        addWatermarkOverlay(item);
      }

      var cap = document.createElement('div');
      cap.className = 'gallery-caption';
      cap.textContent = photo.caption;
      item.appendChild(cap);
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

  function showLightboxPhoto() {
    var photo = currentAlbum[currentIndex];
    lightboxImg.src = photo.src;
    lightboxCaption.textContent = photo.caption;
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
    if (card) openAlbum(parseInt(card.getAttribute('data-album')));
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

  // --- Init ---
  renderAlbumList();
})();
</script>
