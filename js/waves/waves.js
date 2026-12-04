// The page of waveforms: for a study whose set has series, one group for each element that has them, each series drawn as an SVG chart.
// Plain SVG, no library. Never reads the page except the element it is given.
//
// Two kinds of series share one chart (schema.md has the format):
//   - on a grid: { title, unit, signals: [ { label, values, ref } ] } on the time axis set.t (ms), one period (the time-grid study). A
//     signal with ref true is level 1's: open markers in the colour of the signal of the same label; a label "limit..." is dashed.
//   - in bins: { title, unit, bin, t0, t1, ac, signals: [ { label, min, max } ] } over a run (s) (a PSCAD run). The page has a window of
//     the run: a 60 Hz series is its peak amplitude in each bin and any other the lowest and highest value in each, drawn at once as
//     SVG; then, when an element's group comes into view, its samples at the plot step are fetched and drawn on a canvas in place of
//     the envelope (canvas.js), where zoom, pan and a cursor work on every sample.
// Each is turned into a plot (layers of lines, bands and markers on an axis), and one function draws a plot.

import { niceTicks, tickText, yRange, colourOf } from './axis.js?v=3127a3e';
export { niceTicks, tickText, yRange, colourOf };
import { createHub, mountCanvas } from './canvas.js?v=3127a3e';

const NS = 'http://www.w3.org/2000/svg';
const W = 440, H = 230, LEFT = 52, RIGHT = 12, TOP = 28, BOTTOM = 34;
const PRESETS = [['Full run', null], ['Last 0.5 s', 0.5], ['Last 100 ms', 0.1]];
const windows = new Map();               // run -> [from, to] in s; none for the whole run

export const el = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent?.appendChild(e);
  return e;
};
export const html = (tag, className, text, parent) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  parent?.appendChild(e);
  return e;
};

// ---- plots: what a chart draws ----
// { title, unit, axis (the unit of the time axis), x: [from, to], zero (the y axis starts at 0), note, layers, labels }
// layer: { label, line: [[t, v]...] } | { label, band: [top, bottom] (each [[t, v]...], bottom left to right) } | { label, marks: [[t, v]...], ref: true } | { label, limit: true, line }

// a series on a grid, over one period
export function gridPlot(series, t) {
  const layers = series.signals.map(s => {
    const pts = s.values.map((v, k) => [t[k], v]);
    return s.ref ? { label: s.label, marks: pts, ref: true } : { label: s.label, line: pts, limit: /^limit/.test(s.label) };
  });
  return { title: series.title, unit: series.unit, axis: 'ms', x: [t[0], t.at(-1)], layers, note: series.note };
}

// a series in bins over the window win (s): from the samples where they are given ({ t0, dt, signals: [ { label, values } ] })
export function binPlot(series, win, samples) {
  const [from, to] = win;
  const base = { title: series.title, unit: series.unit, axis: 's', x: win };
  if (samples) {
    const i0 = Math.max(0, Math.floor((from - samples.t0) / samples.dt));
    const i1 = Math.min(samples.signals[0].values.length, Math.ceil((to - samples.t0) / samples.dt) + 1);
    const layers = samples.signals.map(s => ({ label: s.label, line: s.values.slice(i0, i1).map((v, k) => [samples.t0 + (i0 + k) * samples.dt, v]) }));
    return { ...base, layers, note: 'Samples at the plot step.' };
  }
  const first = Math.max(0, Math.floor((from - series.t0) / series.bin)), last = Math.ceil((to - series.t0) / series.bin);
  const ms = Math.round(series.bin * 1000);
  const at = k => series.t0 + (k + 0.5) * series.bin;
  const layers = series.signals.map(s => {
    const ks = [...Array(Math.max(0, Math.min(last, s.min.length) - first)).keys()].map(k => k + first);
    if (series.ac) return { label: s.label, line: ks.map(k => [at(k), (s.max[k] - s.min[k]) / 2]) };         // the peak amplitude
    return { label: s.label, band: [ks.map(k => [at(k), s.max[k]]), ks.map(k => [at(k), s.min[k]])] };
  });
  return { ...base, layers, zero: Boolean(series.ac),
    note: series.ac ? `Peak amplitude in each ${ms} ms (half the range).` : `Lowest and highest value in each ${ms} ms.` };
}

// ---- one chart ----
// the points of a layer
const pointsOf = l => l.line ?? l.marks ?? l.band.flat();

// (re)draws a plot into box, which holds the heading: the axes with their grid, the layers, the key, and the note
function paint(box, plot) {
  box.querySelectorAll('svg, .legend, .note').forEach(n => n.remove());
  const [t0, t1] = plot.x;
  let lo = plot.zero ? 0 : Infinity, hi = -Infinity;
  for (const l of plot.layers) for (const [, v] of pointsOf(l)) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const [y0, y1] = plot.zero ? [0, (hi > 0 ? hi : 1) * 1.1] : yRange(lo, hi);
  const x = v => LEFT + (v - t0) / (t1 - t0) * (W - LEFT - RIGHT);
  const y = v => H - BOTTOM - (v - y0) / (y1 - y0) * (H - TOP - BOTTOM);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': plot.title }, box);
  const yt = niceTicks(y0, y1), xt = niceTicks(t0, t1);
  for (const v of yt.ticks) {
    el('line', { class: 'grid', x1: LEFT, x2: W - RIGHT, y1: y(v), y2: y(v) }, svg);
    el('text', { x: LEFT - 5, y: y(v) + 3, 'text-anchor': 'end' }, svg).textContent = tickText(v, yt.step);
  }
  for (const v of xt.ticks) {
    el('line', { class: 'grid', x1: x(v), x2: x(v), y1: TOP, y2: H - BOTTOM }, svg);
    el('text', { x: x(v), y: H - BOTTOM + 14, 'text-anchor': 'middle' }, svg).textContent = tickText(v, xt.step);
  }
  el('text', { x: LEFT, y: TOP - 10 }, svg).textContent = plot.unit;
  el('text', { x: W - RIGHT, y: H - 6, 'text-anchor': 'end' }, svg).textContent = plot.axis;
  el('rect', { class: 'frame', x: LEFT, y: TOP, width: W - LEFT - RIGHT, height: H - TOP - BOTTOM }, svg);

  const colour = colourOf(plot.layers);
  const path = pts => pts.map(([t, v], k) => `${k ? 'L' : 'M'}${x(t).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const legend = html('div', 'legend', undefined, box);
  const named = new Set();
  let level1 = false;
  for (const l of plot.layers) {
    const stroke = colour(l.label);
    if (l.marks) {
      // open markers, about sixteen of them
      const every = Math.max(1, Math.round(l.marks.length / 16));
      l.marks.forEach(([t, v], k) => { if (k % every === 0) el('circle', { class: 'ref', cx: x(t), cy: y(v), r: 3, style: `stroke:${stroke}` }, svg); });
      level1 = true;
      continue;
    }
    const drawn = l.band
      ? el('path', { class: 'band', d: `${path(l.band[0])}${path([...l.band[1]].reverse()).replace('M', 'L')}Z`, style: `stroke:${stroke};fill:${stroke}` }, svg)
      : el('path', { class: l.limit ? 'limit' : 'line', d: path(l.line), style: `stroke:${stroke}` }, svg);
    el('title', {}, drawn).textContent = l.label;
    if (!named.has(l.label)) {
      named.add(l.label);
      const item = html('span', 'key', undefined, legend);
      const swatch = html('i', l.limit ? 'dash' : '', undefined, item);
      swatch.style.background = l.limit ? 'none' : stroke;
      swatch.style.borderColor = stroke;
      item.append(l.label);
    }
  }
  if (level1) html('span', 'key', 'o  level 1', legend);
  if (plot.note) html('p', 'note', plot.note, box);
}

// ---- the page ----
// the order of the groups: converters by bus number, then the fault, then the buses
function ordered(ids) {
  const number = id => Number((/^(?:conv|bus)(\d+)/.exec(id) ?? [])[1] ?? Infinity);
  const rank = id => (id.startsWith('conv') ? 0 : id === 'fault' ? 1 : 2);
  return [...ids].sort((a, b) => rank(a) - rank(b) || number(a) - number(b));
}

// the line under a group's heading: what its summary numbers say
function summaryLine(set, id) {
  const v = set.values?.[id];
  if (!v || v.loopPeakP === undefined) return '';
  const one = (what, peak, test) => `${what} ${peak.toFixed(2)}${test === undefined ? '' : ` (level 1 tests ${test.toFixed(2)})`}`;
  const text = [one('positive loop peak', v.loopPeakP, v.loopTestP), one('negative loop peak', v.loopPeakN, v.loopTestN)].join(', ');
  return `${text}, of the voltage limit${v.clamp ? '; clamp active' : ''}${v.limiter ? '; current limiter active' : ''}`;
}

// the buttons and boxes that set the window of a run (s), with a line saying what is drawn; -> { show(win) }, which sets the boxes
// when a chart changes the window
function windowBar(host, full, win, redraw) {
  const bar = html('div', 'wbar', undefined, host);
  for (const [text, last] of PRESETS) {
    const b = html('button', '', text, bar);
    b.type = 'button';
    b.addEventListener('click', () => redraw(last === null ? full : [Math.max(full[0], full[1] - last), full[1]]));
  }
  const input = (label, value) => {
    const l = html('label', '', `${label} `, bar), i = html('input', '', undefined, l);
    i.type = 'number'; i.step = '0.01'; i.min = full[0]; i.max = full[1]; i.value = Number(value.toFixed(4));
    return i;
  };
  const from = input('from', win[0]), to = input('to', win[1]);
  const go = html('button', '', 'Show', bar);
  go.type = 'button';
  go.addEventListener('click', () => {
    const a = Math.max(full[0], Number(from.value)), b = Math.min(full[1], Number(to.value));
    if (b > a) redraw([a, b]);
  });
  const sum = html('span', 'wsum', undefined, bar);
  const show = w => {
    from.value = Number(w[0].toFixed(4)); to.value = Number(w[1].toFixed(4));
    sum.textContent = `${(w[1] - w[0]).toFixed(w[1] - w[0] < 1 ? 3 : 2)} s: envelopes first, then every sample of an element as it comes into view`;
  };
  show(win);
  return { show };
}

// draws the page into host: set is the study set (expanded, with its series), model the case, selected the element selected on the map,
// only a list of the groups to show (all of them where it is not given), and select(id) is called for a click on a group's heading
export function renderWaves(host, { set, model, selected, only, select }) {
  host.replaceChildren();
  if (!set?.series) {
    html('p', 'empty', `No waveforms in this study (${set?.name ?? 'none chosen'}). Choose "Short circuit, time grid" or "PSCAD run" in the Study box.`, host);
    return;
  }
  const first = Object.values(Object.values(set.series)[0])[0];
  const binned = first.bin !== undefined;
  const full = binned ? [first.t0, first.t1] : null;
  const win = binned ? windows.get(set.run) ?? full : null;
  const again = w => { windows.set(set.run, w); renderWaves(host, { set, model, selected, only, select }); };

  html('h2', 'title', binned ? `${set.name}, ${set.scenario === 'fault' ? 'fault run' : 'power flow run'}` : set.name, host);
  const bar = binned ? windowBar(host, full, win, again) : null;
  // the charts of the run share one window, which a zoom or a pan in any of them sets
  const hub = binned ? createHub(full, win, w => { windows.set(set.run, w); bar.show(w); }) : null;

  for (const id of only ? only.filter(i => set.series[i]) : ordered(Object.keys(set.series))) {
    const group = html('section', 'wgroup', undefined, host);
    group.dataset.id = id;
    if (id === selected) group.classList.add('selected');
    const known = model.has(id);
    const name = id === 'fault' ? `Fault at bus ${set.fault.bus.replace(/^bus/, '')}` : known ? model.nameOf(id) : id;
    const head = html('h2', known ? 'pick' : '', name, group);
    if (known) head.addEventListener('click', () => select(id));
    const line = summaryLine(set, id);
    if (line) html('div', 'wsum', line, group);
    const charts = html('div', 'charts', undefined, group);
    const boxes = Object.entries(set.series[id]).map(([key, series]) => {
      const box = html('div', 'chart', undefined, charts);
      html('h3', '', series.title, box);
      paint(box, binned ? binPlot(series, win) : gridPlot(series, set.t));
      return [key, series, box];
    });
    if (!set.detail?.[id]) continue;
    // the samples of the element, when its group comes into view: every sample on a canvas, in place of the envelope
    const load = () => model.fetchDetail(set, id).then(d => {
      if (d) for (const [key, series, box] of boxes) if (d.series[key]) mountCanvas(box, hub, { unit: series.unit, samples: { t0: d.t0, dt: d.dt, signals: d.series[key].signals } });
    });
    if (typeof IntersectionObserver === 'undefined') load();
    else {
      const seen = new IntersectionObserver(entries => {
        if (entries.some(e => e.isIntersecting)) { seen.disconnect(); load(); }
      }, { rootMargin: '300px' });
      seen.observe(group);
    }
  }
  host.querySelector('.selected')?.scrollIntoView?.({ block: 'nearest' });
}
