// The colour scale of the buses for a chosen quantity: a list of stops, each a value and a colour, mixed in HSL between one
// stop and the next, and the end colours beyond the first and last. The colours are the theme's CSS variables (netview.css),
// so the diagram and the legend change with it. Never touches the page.

import { study } from '../core/studies.js?v=036d00b';

const RAMP = [0, 1, 2, 3, 4].map(k => `var(--ramp-${k})`);

// A power flow voltage in pu is judged against its limits: reddish below 0.9, yellow at 0.9 going into green by 1.0, green to
// 1.1 and purple above. The steps at the limits are made over 0.0001 pu, the least a value is given to, so a value on a limit
// counts as inside it.
const POWER_FLOW_VOLTAGE = {
  stops: [[0.8, 'var(--under-1)'], [0.8999, 'var(--under-0)'], [0.9, 'var(--warn)'], [1.0, 'var(--ok)'],
    [1.1, 'var(--ok)'], [1.1001, 'var(--over-0)'], [1.2, 'var(--over-1)']],
  ticks: [0.9, 1.0, 1.1],        // the values the legend marks
  note: 'Under-voltage < 0.9, over-voltage > 1.1',
};

// the scale for a bus field: a power flow's voltage has its own; any other runs its range (the field's own, or the study's
// standard or lowest to highest, as model.range says) over the theme's five ramp colours. "note" says what the scale means.
export function scaleFor(model, set, field) {
  if (study(set.kind).limitsScale && set.fields[field].unit === 'pu' && !set.fields[field].range) {
    return { ...POWER_FLOW_VOLTAGE, low: POWER_FLOW_VOLTAGE.stops[0][0], high: POWER_FLOW_VOLTAGE.stops.at(-1)[0] };
  }
  const [low, high] = model.range(set, field);
  const fixed = set.fields[field].range || (set.fields[field].unit === 'pu' && study(set.kind).fault);
  const note = set.fields[field].note ?? (fixed ? 'Fixed scale; beyond it, the end colour' : "This study's lowest to highest");
  return { stops: RAMP.map((colour, k) => [low + (high - low) * k / 4, colour]), low, high, note };
}

// the colour of a value on a scale
export function colourAt({ stops }, value) {
  if (value <= stops[0][0]) return stops[0][1];
  if (value >= stops.at(-1)[0]) return stops.at(-1)[1];
  const k = stops.findIndex(([at], i) => value >= at && value < stops[i + 1][0]);
  const [from, before] = stops[k], [to, after] = stops[k + 1];
  return `color-mix(in hsl, ${after} ${100 * (value - from) / (to - from)}%, ${before})`;
}

// the same scale as a CSS gradient, left to right, for the legend
export const gradient = ({ stops, low, high }) =>
  `linear-gradient(90deg in hsl, ${stops.map(([at, colour]) => `${colour} ${(100 * (at - low) / (high - low)).toFixed(2)}%`).join(', ')})`;

// where a value lies along the legend, in percent
export const along = ({ low, high }, value) => 100 * (value - low) / (high - low);
