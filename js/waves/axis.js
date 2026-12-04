// The axis and colour helpers of the waveform charts, shared by the SVG charts (waves.js) and the canvas charts (canvas.js). No DOM.

const COLOURS = ['--level-1', '--level-0', '--level-2', '--level-3', '--level-4', '--level-5'];

// round tick values spanning [lo, hi]: about n of them, at 1, 2, 2.5 or 5 times a power of ten
export function niceTicks(lo, hi, n = 4) {
  const span = hi - lo;
  if (!(span > 0)) return { ticks: [lo], step: 1 };
  const raw = span / n, power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * power).find(s => s >= raw);
  const ticks = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return { ticks, step };
}
// a tick as text, with as many decimals as its step needs (a step of 2.5 times a power of ten needs one more than its power says)
export const tickText = (v, step) => {
  const power = Math.floor(Math.log10(step) + 1e-9);
  return v.toFixed(Math.max(0, -power + (Math.abs(step / 10 ** power - 2.5) < 1e-6 ? 1 : 0)));
};

// the range of the values on the y axis, a little wider than the data, and never empty
export function yRange(lo, hi) {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1];
  if (hi - lo < 1e-12 * Math.max(1, Math.abs(hi))) { const d = Math.max(Math.abs(hi) * 0.1, 1e-3); return [lo - d, hi + d]; }
  const pad = (hi - lo) * 0.06;
  return [lo - pad, hi + pad];
}

// the colour of each label, in the order the labels first appear; "limit..." signals are drawn dashed in the accent colour instead
export function colourOf(signals) {
  const colours = new Map();
  for (const { label } of signals) {
    if (/^limit/.test(label) || colours.has(label)) continue;
    colours.set(label, `var(${COLOURS[colours.size % COLOURS.length]})`);
  }
  return label => (/^limit/.test(label) ? 'var(--accent)' : colours.get(label));
}
