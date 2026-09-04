/**
 * Sa(x) scroll indicator.
 *
 *   x(y) = baseX - A · sinc((y - yc) / λ)
 *
 * where yc (the main lobe centre) tracks scroll position and A
 * (amplitude) tracks scroll velocity, ringing down to a resting
 * bulge when you stop. Side lobes are the tail of the impulse.
 *
 * The scroll listener only records target values; all DOM writes
 * happen inside one requestAnimationFrame loop, and the loop parks
 * itself when nothing is moving.
 */

const TICK = 11; // px, half-length of the thumb tick

export function mountSaScrollbar(root, reduceMotion) {
  const curve = root.querySelector('.sa-curve');
  const thumb = root.querySelector('.sa-thumb-tick');
  const readout = root.querySelector('.sa-readout');
  if (!curve || !thumb) return;

  const cfg = {
    lobe: num(root.dataset.lobe, 62),
    rest: num(root.dataset.rest, 3),
    max: num(root.dataset.max, 20),
    gain: num(root.dataset.gain, 0.55),
    decay: num(root.dataset.decay, 0.92),
    samples: num(root.dataset.samples, 140),
    draggable: root.dataset.draggable === '1'
  };

  const width = root.getBoundingClientRect().width || 48;
  const baseX = width - 10;

  let H = window.innerHeight;
  let scrollable = 0;

  let target = 0;   // scroll progress 0..1
  let current = 0;
  let amp = cfg.rest;
  let ampTarget = cfg.rest;
  let lastY = window.scrollY;
  // Velocity keeps its own clock. Sharing one timestamp with the rAF
  // loop makes dt collapse to ~0 and the amplitude spike wildly.
  let lastScrollT = performance.now();
  let running = false;
  let dragging = false;

  function measure() {
    H = window.innerHeight;
    scrollable = Math.max(0, document.documentElement.scrollHeight - H);
    root.style.setProperty('--sa-height', H + 'px');
    if (scrollable < 8) {
      root.classList.remove('is-ready');
      return false;
    }
    root.classList.add('is-ready');
    return true;
  }

  function sinc(t) {
    if (t === 0) return 1;
    const pt = Math.PI * t;
    return Math.sin(pt) / pt;
  }

  function buildPath(yc, a) {
    const n = cfg.samples;
    let d = '';
    for (let i = 0; i <= n; i++) {
      const y = (i / n) * H;
      const x = baseX - a * sinc((y - yc) / cfg.lobe);
      d += (i === 0 ? 'M' : 'L') + x.toFixed(2) + ' ' + y.toFixed(2);
    }
    return d;
  }

  function paint() {
    const yc = current * H;
    const x = baseX - amp;
    curve.setAttribute('d', buildPath(yc, amp));
    thumb.setAttribute('x1', (x - TICK).toFixed(2));
    thumb.setAttribute('x2', (x + TICK).toFixed(2));
    thumb.setAttribute('y1', yc.toFixed(2));
    thumb.setAttribute('y2', yc.toFixed(2));
    if (readout) {
      readout.textContent = Math.round(current * 100) + '%';
      readout.style.top = yc.toFixed(1) + 'px';
    }
  }

  function frame(now) {
    current += (target - current) * 0.16;
    amp += (ampTarget - amp) * 0.14;
    // Velocity contribution rings down; the resting bulge stays.
    ampTarget = cfg.rest + (ampTarget - cfg.rest) * cfg.decay;

    const settled =
      Math.abs(target - current) < 0.0004 &&
      Math.abs(amp - cfg.rest) < 0.05 &&
      !dragging;

    if (settled) {
      current = target;
      amp = cfg.rest;
      paint();
      running = false;
      root.classList.remove('is-live');
      return;
    }

    paint();
    requestAnimationFrame(frame);
  }

  function wake() {
    if (running) return;
    running = true;
    root.classList.add('is-live');
    requestAnimationFrame(frame);
  }

  function onScroll() {
    if (!scrollable) return;
    const y = window.scrollY;
    const now = performance.now();
    const dt = Math.max(1, now - lastScrollT);
    const v = Math.abs(y - lastY) / dt; // px per ms
    lastY = y;
    lastScrollT = now;

    target = Math.min(1, Math.max(0, y / scrollable));
    ampTarget = Math.min(cfg.max, cfg.rest + v * cfg.gain * 12);

    if (reduceMotion) {
      current = target;
      amp = cfg.rest;
      paint();
      return;
    }
    wake();
  }

  /* ---- Dragging: keep the indicator usable, not just pretty ---- */
  function bindDrag() {
    if (!cfg.draggable) return;

    const seek = clientY => {
      const p = Math.min(1, Math.max(0, clientY / H));
      window.scrollTo({ top: p * scrollable, behavior: 'auto' });
    };

    root.addEventListener('pointerdown', e => {
      if (!scrollable) return;
      dragging = true;
      root.classList.add('is-dragging');
      root.setPointerCapture(e.pointerId);
      seek(e.clientY);
      wake();
      e.preventDefault();
    });

    root.addEventListener('pointermove', e => {
      if (!dragging) return;
      seek(e.clientY);
    });

    const end = e => {
      if (!dragging) return;
      dragging = false;
      root.classList.remove('is-dragging');
      try { root.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
    };
    root.addEventListener('pointerup', end);
    root.addEventListener('pointercancel', end);
  }

  /* ---- Boot ---------------------------------------------------- */
  if (!measure()) {
    // Nothing to scroll on this page; re-check after images settle.
    window.addEventListener('load', () => {
      if (measure()) {
        onScroll();
        paint();
      }
    }, { once: true });
  }

  if (reduceMotion) {
    // Straight track, no ringing.
    cfg.rest = 0;
    cfg.max = 0;
    amp = 0;
    ampTarget = 0;
  }

  target = current = scrollable ? Math.min(1, window.scrollY / scrollable) : 0;
  paint();

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => {
    measure();
    onScroll();
    paint();
  }, { passive: true });

  bindDrag();
}

function num(v, fallback) {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
}
