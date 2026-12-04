// Small waveform previews of an element, for its tooltip and card: one sparkline for each series of the element and of what is
// connected to it (js/core/attach.js), each with a short name. A series is drawn as the page of waveforms has it: lines from `values` on
// the time axis set.t (time-grid sets), or a band from min and max (PSCAD runs). Plain SVG. Never reads the page except the
// element it is given.
import { attached } from '../core/attach.js?v=31f966f';
import { colourOf, el, html } from './waves.js?v=31f966f';

const W = 150, H = 34, MAX = 6;

// the part of a long title before its first comma or bracket: "Bus voltage, phase to neutral, peak" is "Bus voltage"
const short = title => title.split(/[,(]/)[0].trim();

// the range, to three figures, for the ends of a sparkline
const figure = v => (Math.abs(v) >= 100 ? v.toFixed(0) : Number(v.toPrecision(3)).toString());

// one sparkline: the series scaled to its own range, with the range written at its ends. For a series over a run (bins), marks says where in the
// run to draw the fault ({ fault: { tOn, tOff } }, shaded) and the time sweep's moment ({ cursor }, a line).
export function sparkline(series, t, marks = {}) {
  const svg = el('svg', { class: 'sparkline', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': series.title });
  const colour = colourOf(series.signals);
  // a 60 Hz series of bins is drawn as its peak amplitude in each bin: lines, from zero
  const signals = series.ac && series.signals[0].values === undefined
    ? series.signals.map(s => ({ label: s.label, values: s.max.map((m, k) => (m - s.min[k]) / 2) })) : series.signals;
  const lines = signals[0].values !== undefined;
  let lo = series.ac ? 0 : Infinity, hi = -Infinity;
  for (const s of signals) for (const v of (lines ? s.values : [...s.min, ...s.max])) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!(hi > lo)) { lo -= 1; hi += 1; }
  const n = lines ? signals[0].values.length : signals[0].min.length;
  const timed = series.bin !== undefined && series.t0 !== undefined && series.t1 > series.t0;           // a run, in bins: the time of a point is known
  const at = time => 1 + ((time - series.t0) / (series.t1 - series.t0)) * (W - 2);
  const x = k => (timed ? at(series.t0 + (k + 0.5) * series.bin) : 1 + (k / Math.max(1, n - 1)) * (W - 2));
  const y = v => H - 2 - ((v - lo) / (hi - lo)) * (H - 4);
  const { fault, cursor } = marks;
  if (timed && fault?.tOn !== undefined && fault?.tOff !== undefined) {
    const from = Math.max(1, at(fault.tOn)), to = Math.min(W - 1, at(fault.tOff));
    if (to > from) el('rect', { class: 'faultwin', x: from.toFixed(1), y: 0, width: (to - from).toFixed(1), height: H }, svg);
  }
  for (const s of signals) {
    if (lines && (s.ref || /^limit/.test(s.label))) continue;
    const stroke = colour(s.label);
    const path = (values, back) => values.map((v, k) => `${k ? 'L' : 'M'}${x(back ? n - 1 - k : k).toFixed(1)} ${y(v).toFixed(1)}`).join('');
    if (lines) el('path', { class: 'line', d: path(s.values), style: `stroke:${stroke}` }, svg);
    else el('path', { class: 'band', d: `${path(s.max)}${path([...s.min].reverse(), true).replace('M', 'L')}Z`, style: `stroke:${stroke};fill:${stroke}` }, svg);
  }
  if (timed && cursor !== undefined && cursor >= series.t0 && cursor <= series.t1) {
    el('line', { class: 'cursor', x1: at(cursor).toFixed(1), x2: at(cursor).toFixed(1), y1: 0, y2: H }, svg);
  }
  el('text', { class: 'range', x: 2, y: 7 }, svg).textContent = figure(hi);
  el('text', { class: 'range', x: 2, y: H - 3 }, svg).textContent = figure(lo);
  return svg;
}

// the previews of an element into host; returns how many there are. click(), if given, is called when one is clicked; cursor, if given, is the time
// sweep's moment (s), drawn as a line on each series over a run.
export function strip(host, set, model, element, click, cursor) {
  const items = [];
  for (const { id } of attached(set, model.network, element)) {
    for (const series of Object.values(set.series[id])) items.push({ id, series });
  }
  if (!items.length) return 0;
  const box = html('div', 'sparks', undefined, host);
  for (const { id, series } of items.slice(0, MAX)) {
    const cell = html('div', 'spark', undefined, box);
    html('span', 'cap', `${id === 'fault' ? 'Fault' : id === element ? '' : `${model.nameOf(id).split(' (')[0].replace('Converter at bus ', 'Conv ').replace(/^Bus (\d+)$/, 'Bus $1')}: `}${short(series.title)} (${series.unit})`, cell);
    cell.appendChild(sparkline(series, set.t, { fault: set.fault, cursor }));
    if (click) cell.addEventListener('click', click);
  }
  if (items.length > MAX) html('span', 'cap', `and ${items.length - MAX} more on the Waveforms page`, box);
  return items.length;
}
