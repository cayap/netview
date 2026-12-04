// The detailed waveforms on a canvas: every sample of a series at the plot step, with a window the charts share (wheel zooms about the
// pointer, drag pans, double click shows the whole run) and a cursor that reads the samples of every chart on view.
//   hub = createHub(full, win, onWindow)       the shared state: the whole run [from, to] and the window [from, to], both in s;
//                                              onWindow(win) is called when a chart changes the window
//   mountCanvas(box, hub, { samples, unit })   replaces the chart in box (heading kept) with a canvas, key and note;
//                                              samples = { t0, dt, signals: [ { label, values } ] }; unit is written above the y axis
// Zoomed out, each pixel column shows the lowest and highest sample under it, so no peak is lost; zoomed in (two samples a pixel or
// fewer) the line itself. A chart draws only while it is on screen. Colours are the page's variables, read when it draws, so a theme
// change shows at the next draw. Plain canvas, no library. Never reads the page except the box it is given.
import { niceTicks, tickText, yRange, colourOf } from './axis.js?v=31f966f';

const M = { left: 52, right: 12, top: 18, bottom: 26 };
const MIN_SAMPLES = 20;                      // the window never gets shorter than this many samples
let current = null;                          // the newest hub, redrawn when the theme changes
let watching = false;                        // the theme is watched from the first hub on, so that importing this module touches nothing

export function createHub(full, win, onWindow) {
  const hub = { full, win, cursor: null, charts: [], dt: 0, frame: 0 };
  const clamp = ([a, b]) => {
    const span = full[1] - full[0], len = Math.min(Math.max(b - a, hub.dt * MIN_SAMPLES), span);
    a = Math.max(full[0], Math.min(a, full[1] - len));
    return [a, a + len];
  };
  hub.setWindow = w => { hub.win = clamp(w); onWindow?.(hub.win); hub.redraw(); };
  hub.redraw = () => {
    if (hub.frame) return;
    hub.frame = requestAnimationFrame(() => { hub.frame = 0; for (const c of hub.charts) if (c.visible) c.draw(); });
  };
  current = hub;
  if (!watching) {
    watching = true;
    new MutationObserver(() => current?.redraw()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }
  return hub;
}


const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const resolved = c => (c.startsWith('var(') ? css(c.slice(4, -1)) : c);
const make = (tag, className, parent, text) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  parent?.appendChild(e);
  return e;
};

export function mountCanvas(box, hub, { samples, unit = '' }) {
  box.querySelectorAll('svg, .legend, .note, canvas').forEach(n => n.remove());
  const { t0, dt, signals } = samples;
  hub.dt = dt;
  const canvas = make('canvas', '', box);
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', box.querySelector('h3')?.textContent ?? 'waveform');
  const legend = make('div', 'legend', box);
  const colour = colourOf(signals);
  const keys = signals.map(s => {
    const key = make('span', 'key', legend), swatch = make('i', '', key);
    swatch.style.borderColor = colour(s.label);
    const text = document.createTextNode(s.label);
    key.append(text);
    return { text, label: s.label };
  });
  make('p', 'note', box, 'Samples at the plot step: the lowest and highest in each pixel column when zoomed out. Wheel zooms, drag pans, double click shows the whole run.');
  const last = signals[0].values.length - 1;
  const chart = { visible: typeof IntersectionObserver === 'undefined' };

  chart.draw = () => {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const w = r.width, h = r.height;
    if (!w || !h) return;
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const [a, b] = hub.win;
    const i0 = Math.max(0, Math.floor((a - t0) / dt)), i1 = Math.min(last, Math.ceil((b - t0) / dt));
    const pw = w - M.left - M.right, ph = h - M.top - M.bottom;
    let lo = Infinity, hi = -Infinity;
    for (const s of signals) for (let i = i0; i <= i1; i++) { const v = s.values[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
    const [y0, y1] = yRange(lo, hi);
    const X = t => M.left + (t - a) / (b - a) * pw, Y = v => M.top + ph - (v - y0) / (y1 - y0) * ph;

    ctx.clearRect(0, 0, w, h);
    ctx.font = `11px ${getComputedStyle(document.body).fontFamily}`;
    const edge = css('--edge'), ink = css('--ink');
    const yt = niceTicks(y0, y1, 4), xt = niceTicks(a, b, 6);
    ctx.lineWidth = 1; ctx.strokeStyle = edge; ctx.globalAlpha = 0.3; ctx.beginPath();
    for (const v of yt.ticks) { ctx.moveTo(M.left, Math.round(Y(v)) + 0.5); ctx.lineTo(w - M.right, Math.round(Y(v)) + 0.5); }
    for (const v of xt.ticks) { ctx.moveTo(Math.round(X(v)) + 0.5, M.top); ctx.lineTo(Math.round(X(v)) + 0.5, M.top + ph); }
    ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = ink; ctx.textAlign = 'right';
    for (const v of yt.ticks) ctx.fillText(tickText(v, yt.step), M.left - 5, Y(v) + 4);
    ctx.textAlign = 'center';
    for (const v of xt.ticks) if (X(v) < w - M.right - 14) ctx.fillText(tickText(v, xt.step), X(v), h - 10);
    ctx.textAlign = 'right'; ctx.fillText('s', w - 2, h - 10);
    ctx.textAlign = 'left'; ctx.fillText(unit, M.left, 12);
    ctx.strokeStyle = edge; ctx.strokeRect(M.left + 0.5, M.top + 0.5, pw, ph);

    ctx.save();
    ctx.beginPath(); ctx.rect(M.left, M.top, pw, ph); ctx.clip();
    const perPixel = (i1 - i0 + 1) / pw;
    for (const s of signals) {
      ctx.strokeStyle = resolved(colour(s.label)); ctx.lineWidth = 1.25; ctx.beginPath();
      if (perPixel <= 2) {
        for (let i = i0; i <= i1; i++) { const x = X(t0 + i * dt), y = Y(s.values[i]); if (i === i0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      } else {
        let prev = null;
        for (let c = 0, n = Math.ceil(pw); c < n; c++) {
          const k0 = i0 + Math.floor(c * perPixel), k1 = Math.min(i1, i0 + Math.floor((c + 1) * perPixel));
          let mn = Infinity, mx = -Infinity;
          for (let i = k0; i <= k1; i++) { const v = s.values[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
          const x = M.left + c + 0.5;
          if (prev !== null && prev < mn) { ctx.moveTo(x - 1, Y(prev)); ctx.lineTo(x, Y(mn)); }       // join the columns
          else if (prev !== null && prev > mx) { ctx.moveTo(x - 1, Y(prev)); ctx.lineTo(x, Y(mx)); }
          ctx.moveTo(x, Y(mn)); ctx.lineTo(x, Y(mx));
          prev = (mn + mx) / 2;
        }
      }
      ctx.stroke();
    }
    ctx.restore();

    // the cursor, shared by every chart on view: a line, a dot on each signal, and the values in the key
    const c = hub.cursor;
    if (c !== null && X(c) >= M.left && X(c) <= w - M.right) {
      const k = Math.max(0, Math.min(last, Math.round((c - t0) / dt)));
      ctx.strokeStyle = css('--accent'); ctx.lineWidth = 1; ctx.beginPath();
      ctx.moveTo(Math.round(X(c)) + 0.5, M.top); ctx.lineTo(Math.round(X(c)) + 0.5, M.top + ph); ctx.stroke();
      signals.forEach((s, j) => {
        ctx.fillStyle = resolved(colour(s.label)); ctx.beginPath(); ctx.arc(X(t0 + k * dt), Y(s.values[k]), 3, 0, 7); ctx.fill();
        keys[j].text.textContent = `${s.label} ${s.values[k].toPrecision(4)}`;
      });
    } else keys.forEach(k => { k.text.textContent = k.label; });
  };

  // zoom, pan, cursor
  const timeAt = ev => {
    const r = canvas.getBoundingClientRect();
    return hub.win[0] + (ev.clientX - r.left - M.left) / (r.width - M.left - M.right) * (hub.win[1] - hub.win[0]);
  };
  let drag = null;
  canvas.addEventListener('wheel', ev => {
    ev.preventDefault();
    const t = timeAt(ev), [a, b] = hub.win, len = (b - a) * Math.exp(ev.deltaY * 0.0015), f = (t - a) / (b - a);
    hub.setWindow([t - f * len, t - f * len + len]);
  }, { passive: false });
  canvas.addEventListener('pointerdown', ev => { canvas.setPointerCapture(ev.pointerId); drag = { x: ev.clientX, win: [...hub.win] }; });
  canvas.addEventListener('pointermove', ev => {
    hub.cursor = timeAt(ev);
    if (drag) {
      const r = canvas.getBoundingClientRect(), dt0 = (ev.clientX - drag.x) * (drag.win[1] - drag.win[0]) / (r.width - M.left - M.right);
      hub.setWindow([drag.win[0] - dt0, drag.win[1] - dt0]);
    } else hub.redraw();
  });
  canvas.addEventListener('pointerup', () => { drag = null; });
  canvas.addEventListener('pointerleave', () => { if (!drag) { hub.cursor = null; hub.redraw(); } });
  canvas.addEventListener('dblclick', () => hub.setWindow([...hub.full]));

  hub.charts.push(chart);
  if (typeof IntersectionObserver !== 'undefined') {
    new IntersectionObserver(entries => { chart.visible = entries.some(e => e.isIntersecting); if (chart.visible) hub.redraw(); }).observe(canvas);
  }
  chart.draw();
  hub.redraw();
  return chart;
}
