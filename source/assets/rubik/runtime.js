/* Each fragment is isolated by the blog's existing iframe bridge. */
const RK = (() => {
  const root = document.documentElement;
  const themeKeys = {paper:'--paper',raised:'--paper-raised',ink:'--ink',muted:'--muted',line:'--line',accent:'--accent',active:'--bar',code:'--code-bg'};
  let colors = {}, redraw = () => {};
  function syncTheme() {
    // Same-origin embedding reads the site's actual tokens, including a
    // user-selected scheme that differs from the operating system.
    if (window.parent !== window) {
      try {
        const style = window.parent.getComputedStyle(window.parent.document.documentElement);
        for (const [key, token] of Object.entries(themeKeys)) {
          const value = style.getPropertyValue(token).trim();
          if (value) root.style.setProperty('--rk-'+key, value);
        }
      } catch (_) { /* Standalone/cross-origin uses the local CSS fallback. */ }
    }
    // Resolve colour expressions to concrete CSS colours for Canvas.
    const probe = document.createElement('span');
    probe.hidden = true;
    document.body.append(probe);
    for (const key of Object.keys(themeKeys)) {
      probe.style.color = `var(--rk-${key})`;
      colors[key] = getComputedStyle(probe).color;
    }
    probe.remove();
    root.style.backgroundColor = colors.paper;
    redraw();
  }
  function context(canvas) {
    const rect = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, rect.width), h = Math.max(1, rect.height);
    const pw = Math.round(w*dpr), ph = Math.round(h*dpr);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width=pw; canvas.height=ph; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,w,h);
    return {ctx,w,h};
  }
  // RAF exists only while playing and actually visible. The observer in a
  // child browsing context includes the containing iframe's clipping.
  class Timeline {
    constructor(total, draw, changed, duration=1050) {
      this.total=total; this.draw=draw; this.changed=changed; this.duration=duration;
      this.index=0; this.t=0; this.playing=false; this.single=false;
      this.visible=true; this.raf=0; this.last=0;
      this.frame=this.frame.bind(this);
      this.observer=new IntersectionObserver(entries=>{
        this.visible=entries[0].isIntersecting;
        this.schedule();
      });
      this.observer.observe(document.querySelector('.rubik-widget'));
      document.addEventListener('visibilitychange',()=>this.schedule());
    }
    schedule() {
      cancelAnimationFrame(this.raf); this.raf=0; this.last=0;
      if(this.playing&&this.visible&&!document.hidden) this.raf=requestAnimationFrame(this.frame);
    }
    frame(now) {
      const dt=this.last?Math.min(now-this.last,80):0; this.last=now;
      const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.t+=dt/(reduced?450:this.duration);
      if(this.t>=1){this.index++;this.t=0;if(this.single||this.index>=this.total)this.playing=false;this.changed();}
      this.draw(this.index,reduced?0:this.t*this.t*(3-2*this.t));
      if(this.playing&&this.visible&&!document.hidden)this.raf=requestAnimationFrame(this.frame);
      else {this.raf=0;this.last=0;}
    }
    play(single=false) {
      if(this.index>=this.total){this.index=0;this.t=0;}
      this.playing=true;this.single=single;this.changed();this.schedule();
    }
    pause(){this.playing=false;this.schedule();this.changed();}
    reset(total=this.total){this.playing=false;this.total=total;this.index=0;this.t=0;this.schedule();this.changed();this.draw(0,0);}
    paint(){this.draw(this.index,this.t*this.t*(3-2*this.t));}
  }
  const $=id=>document.getElementById(id);
  function mount(paint) {
    RubikLocale.localize(document.querySelector('.rubik-widget'));
    redraw=paint;
    window.addEventListener('resize',syncTheme);
    new ResizeObserver(paint).observe(document.querySelector('.rubik-widget'));
    syncTheme();
  }
  function bindPlayer(player) {
    $('play').onclick=()=>player.playing?player.pause():player.play();
    $('step').onclick=()=>player.play(true);
    $('reset').onclick=()=>player.reset();
  }
  function playerStatus(player) {
    $('play').textContent=RubikLocale.text(player.playing?'暂停':'播放');
    $('step').disabled=player.index>=player.total;
  }
  return {t:RubikLocale.text,get colors(){return colors;},context,Timeline,$,mount,bindPlayer,playerStatus};
})();
