// Small waveform previews of an element, for its tooltip and card: one sparkline for each series of the element and of what is
// connected to it (js/core/attach.js), each with a short name. A series is drawn as the page of waveforms has it: lines from `values` on
// the time axis set.t (time-grid sets), or a band from min and max (PSCAD runs). Plain SVG. Never reads the page except the
// element it is given.
import { attached } from '../core/attach.js?v=036d00b';
import { colourOf, el, html } from './waves.js?v=036d00b';

const W = 150, H = 34, MAX = 6;

// the part of a long title before its first comma or bracket: "Bus voltage, phase to neutral, peak" is "Bus voltage"
const short = title => title.split(/[,(]/)[0].trim();

// one sparkline: the series scaled to its own range, with the range written at its ends
export function sparkline(series, t) {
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
  const x = k => 1 + (k / Math.max(1, n - 1)) * (W - 2);
  const y = v => H - 2 - ((v - lo) / (hi - lo)) * (H - 4);
  for (const s of signals) {
    if (lines && (s.ref || /^limit/.test(s.label))) continue;
    const stroke = colour(s.label);
    const path = (values, back) => values.map((v, k) => `${k ? 'L' : 'M'}${x(back ? n - 1 - k : k).toFixed(1)} ${y(v).toFixed(1)}`).join('');
    if (lines) el('path', { class: 'line', d: path(s.values), style: `stroke:${stroke}` }, svg);
    else el('path', { class: 'band', d: `${path(s.max)}${path([...s.min].reverse(), true).replace('M', 'L')}Z`, style: `stroke:${stroke};fill:${stroke}` }, svg);
  }
  return svg;
}

// the previews of an element into host; returns how many there are. click(), if given, is called when one is clicked.
export function strip(host, set, model, element, click) {
  const items = [];
  for (const { id } of attached(set, model.network, element)) {
    for (const series of Object.values(set.series[id])) items.push({ id, series });
  }
  if (!items.length) return 0;
  const box = html('div', 'sparks', undefined, host);
  for (const { id, series } of items.slice(0, MAX)) {
    const cell = html('div', 'spark', undefined, box);
    html('span', 'cap', `${id === 'fault' ? 'Fault' : id === element ? '' : `${model.nameOf(id).split(' (')[0].replace('Converter at bus ', 'Conv ').replace(/^Bus (\d+)$/, 'Bus $1')}: `}${short(series.title)} (${series.unit})`, cell);
    cell.appendChild(sparkline(series, set.t));
    if (click) cell.addEventListener('click', click);
  }
  if (items.length > MAX) html('span', 'cap', `and ${items.length - MAX} more on the Waveforms page`, box);
  return items.length;
}
