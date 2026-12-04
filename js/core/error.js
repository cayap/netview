// The error of a PSCAD value against the same quantity in an sct set, for the mark beside a compared label and the bus colours of "Error against sct". Pure: no page.
//
// A quantity is compared as a percentage of sct's value: (PSCAD - sct) / |sct|, positive where PSCAD is the larger. Near zero a percentage means
// nothing (the P across an unloaded line), so the divisor is never less than `floor`, which labels.js sets to 1 % of the field's largest value.
// An angle is not a percentage: it is the difference in degrees. The level is the error as a fraction of a cap (5 % or 2 degrees): ok under a fifth of it (1 %, 0.4 degrees), warn under the cap, bad at the cap or beyond;
// `frac`, clipped to -1..1, is that fraction. The mark beside a label is a symbol and the signed number, `text`, in the colour of the level.
export const CAP = { percent: 5, degrees: 2 };

// The mark beside a compared label (a symbol and the signed error) is switched off here: set this to true to show it again. The bus colours of
// "Error against sct" do not depend on it.
export const MARKS = false;

// The field of the compared set that answers a PSCAD field: the same name, or the phase a of a fault (a fault set has no single V or I)
const ALIAS = { V: 'V.a', I: 'I.a' };
export const counterpart = (other, field) => (other.fields[field] ? field : ALIAS[field] && other.fields[ALIAS[field]] ? ALIAS[field] : undefined);

// The error of an element's quantity in `set` against `compare`: (id, field) -> errorOf(...), or undefined where there is none. The first member of a
// stacked field (the voltage of "voltage and angle") is the one compared.
export function errorMaker(set, compare) {
  const floors = new Map();
  const floorOf = name => {
    if (!floors.has(name)) floors.set(name, 0.01 * Math.max(0, ...Object.values(compare.values).map(v => Math.abs(v?.[name] ?? 0))));
    return floors.get(name);
  };
  return (id, field) => {
    if (!compare?.values || !field) return undefined;
    const first = set.fields[field]?.stack?.[0] ?? field, name = counterpart(compare, first);
    return name ? errorOf(set.values[id]?.[first], compare.values[id]?.[name], { angle: set.fields[first]?.unit === 'deg', floor: floorOf(name) }) : undefined;
  };
}

// own, other: the numbers; options: { angle, floor }. Gives { frac, level, text }, or undefined where either is not a number.
export function errorOf(own, other, { angle = false, floor = 0 } = {}) {
  if (!Number.isFinite(own) || !Number.isFinite(other)) return undefined;
  const size = angle ? own - other : (own - other) / Math.max(Math.abs(other), floor, Number.MIN_VALUE) * 100;
  const cap = angle ? CAP.degrees : CAP.percent;
  const raw = size / cap, frac = Math.max(-1, Math.min(1, raw));
  const level = Math.abs(raw) < 0.2 ? 'ok' : Math.abs(raw) < 1 ? 'warn' : 'bad';
  const sign = size > 0 ? '+' : size < 0 ? '−' : '';
  const shown = Math.abs(size) < 100 ? Math.abs(size).toFixed(1) : Math.abs(size).toFixed(0), zero = Number(shown) === 0;
  // ▲ where PSCAD is the larger, ▼ where it is smaller, = where they are the same to a tenth: `▲+0.3%`, `▼−1.2%`, `=0.0%`
  return { frac, level, text: `${zero ? '=' : size > 0 ? '▲' : '▼'}${zero ? '' : sign}${shown}${angle ? '°' : '%'}` };
}
