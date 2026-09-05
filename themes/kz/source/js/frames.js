/**
 * Play a character-grid animation in the shell.
 *
 * The frames are generated ahead of time by tools/asciify.mjs and live in
 * their own module, which is imported only when the command runs: they are
 * tens of kilobytes of text that most visitors will never ask for, and the
 * shell is already lazy, so there is no reason to put them in its chunk.
 *
 * Same handle as the scope — { node, start, stop } — so the terminal's
 * animation registry needs to know nothing about which of the two it holds.
 */

export function createFramePlayer(options) {
  const opts = options || {};

  const node = document.createElement('pre');
  node.className = 'term-line term-frames';
  node.setAttribute('aria-label', opts.label || 'animation');

  // A scrolling character animation is what the reduced-motion preference is
  // about. The poster frame is a real frame of the clip, so nothing is lost
  // but the movement.
  const still = opts.still || (typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  let data = null;
  let raf = null;
  let index = 0;
  let shown = -1;
  let last = 0;
  let owed = 0;
  let wanted = false;

  opts.load().then(mod => {
    // The file stores one digit per cell to keep it a third of the size on
    // disk; the blocks it indexes are three UTF-8 bytes each. Expanding is a
    // single pass over each frame, done once here rather than per paint.
    data = {
      delays: mod.delays,
      frames: mod.levels.map(f => f.replace(/[0-9]/g, d => mod.ramp[d]))
    };
    index = still ? Math.min(opts.poster || 0, data.frames.length - 1) : 0;
    draw();
    if (wanted) start();
  }).catch(() => {
    node.textContent = '  frames failed to load';
    node.classList.add('is-err');
  });

  function draw() {
    if (!data || shown === index) return;
    node.textContent = data.frames[index];
    shown = index;
  }

  function tick(now) {
    if (!node.isConnected) return stop();

    // Advance by elapsed time rather than one frame per callback: the clip
    // has its own per-frame delays, and a display is not obliged to run at
    // the rate they were authored for. The cap stops a backgrounded tab from
    // fast-forwarding through the whole clip on the frame it comes back.
    owed += last ? Math.min(250, now - last) : 0;
    last = now;

    let guard = 0;
    while (owed >= data.delays[index] && guard++ < data.frames.length) {
      owed -= data.delays[index];
      index = (index + 1) % data.frames.length;
    }
    draw();

    raf = requestAnimationFrame(tick);
  }

  function start() {
    if (still) return;
    if (!data) { wanted = true; return; }
    if (raf) return;
    last = 0;
    raf = requestAnimationFrame(tick);
  }

  function stop() {
    wanted = false;
    if (raf) cancelAnimationFrame(raf);
    raf = null;
  }

  return { node, start, stop, still, text: () => node.textContent };
}
