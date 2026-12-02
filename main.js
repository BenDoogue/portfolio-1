(() => {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---- Wellington clock ---- */
  const clock = document.getElementById('clock');
  if (clock) {
    const fmt = new Intl.DateTimeFormat('en-NZ', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Pacific/Auckland' });
    const tick = () => { clock.textContent = fmt.format(new Date()); };
    tick(); setInterval(tick, 20000);
  }

  /* ---- Reveal on scroll ---- */
  const items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduce.matches) {
    const io = new IntersectionObserver((es) => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    items.forEach((el, i) => { el.style.transitionDelay = (i % 3) * 70 + 'ms'; io.observe(el); });
  } else items.forEach(el => el.classList.add('in'));

  /* ---- The field: a grid of small strokes that orient toward the cursor ---- */
  const canvas = document.getElementById('field');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, gap = 30, cols = 0, rows = 0;
  let px = null, py = null, tx = null, ty = null;   // pointer target + eased
  let running = false, visible = true, raf = 0;
  let ink = '#141413', accent = '#e0390f';

  const readColours = () => {
    const cs = getComputedStyle(document.documentElement);
    ink = cs.getPropertyValue('--ink').trim() || ink;
    accent = cs.getPropertyValue('--accent').trim() || accent;
  };

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gap = W < 600 ? 26 : 30;
    cols = Math.ceil(W / gap) + 1; rows = Math.ceil(H / gap) + 1;
    draw(performance.now());
  };

  // smooth pseudo-noise angle: a few slow overlapping waves
  const base = (x, y, t) =>
    Math.sin(x * 0.0061 + t * 0.00021) * 1.6 +
    Math.cos(y * 0.0077 - t * 0.00017) * 1.4 +
    Math.sin((x + y) * 0.0034 + t * 0.00012) * 1.2;

  const draw = (t) => {
    ctx.clearRect(0, 0, W, H);
    // rest focal point: where the eye settles when nobody is pointing
    const fx = px ?? W * 0.72, fy = py ?? H * 0.42;
    const reach = Math.max(260, Math.min(W, H) * 0.5);
    ctx.lineCap = 'round';
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = i * gap + (j % 2 ? gap / 2 : 0), y = j * gap;
        const dx = fx - x, dy = fy - y, d = Math.hypot(dx, dy);
        const toward = Math.atan2(dy, dx);
        const drift = base(x, y, t);
        // influence: 1 near the cursor, easing to 0 far away
        const k = (px === null) ? 0.0 : Math.max(0, 1 - d / (reach * 1.9));
        const w = k * k * (3 - 2 * k);
        let a = drift;
        if (w > 0) { // shortest-arc blend toward the pointer
          let diff = toward - drift; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          a = drift + diff * w;
        }
        const near = Math.max(0, 1 - d / (reach * 0.55));
        const len = 7 + w * 6 + near * 4;
        const cx = Math.cos(a) * len / 2, cy = Math.sin(a) * len / 2;
        ctx.globalAlpha = 0.28 + w * 0.5;
        ctx.strokeStyle = near > 0.35 ? accent : ink;
        ctx.lineWidth = near > 0.35 ? 1.6 : 1.1;
        ctx.beginPath(); ctx.moveTo(x - cx, y - cy); ctx.lineTo(x + cx, y + cy); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  };

  const frame = (t) => {
    raf = 0;
    if (!running || !visible) return;
    if (tx !== null) {
      px = px === null ? tx : px + (tx - px) * 0.14;
      py = py === null ? ty : py + (ty - py) * 0.14;
    }
    draw(t);
    raf = requestAnimationFrame(frame);
  };
  const start = () => { if (!running) running = true; if (!raf && visible) raf = requestAnimationFrame(frame); };

  const onMove = (e) => {
    const r = canvas.getBoundingClientRect();
    tx = e.clientX - r.left; ty = e.clientY - r.top;
  };

  const setup = () => {
    readColours();
    if (reduce.matches) {
      running = false; px = py = tx = ty = null; draw(0);   // one still frame
    } else {
      addEventListener('pointermove', onMove, { passive: true });
      start();
    }
  };

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); }).observe(canvas);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { readColours(); draw(performance.now()); });
  reduce.addEventListener('change', () => { removeEventListener('pointermove', onMove); setup(); });
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; if (visible) start(); });

  resize();
  setup();
})();
