// Where text goes, how big it is and whether it is shown. Takes the items labels.js lists and gives back what draw.js
// writes: text with a position, size and anchor, and the arrows that go with line values. Never touches the page.
//
// Text is placed in order of importance (an item's tier, then its weight) and one that would cover text already placed is
// left out, so the zoom decides how much is shown: zooming in gives room, and the most important text always has it. Tier 0
// (pinned and selected elements, the fault current) is always shown.

export const SIZE = { number: 12, value: 10 };         // screen pixels in the opening view
// zooming in grows the text as zoom to the power "rate" (1 would keep pace with the diagram), up to "most" times SIZE
const GROWTH = { rate: 0.75, most: 2.2 };
const GAP = 3;                                  // screen pixels between an element and its value
const PAD = 1;                                  // screen pixels kept clear around text

// Departure Mono's character width and the height of its digits above and below the baseline, in em (measured in a browser)
const ADVANCE = 7 / 11, ASCENT = 0.73, DESCENT = 0.19;

// Text sizes are in screen pixels, except that a view further out than FAR (drawing units per pixel) shrinks them with
// the drawing: only a crowded network opens that far out, and its labels are read by zooming in.
const FAR = 1.3;
function textScale(viewed, opening) {
  const scale = Math.min(viewed, FAR);
  return { scale, grown: Math.min(GROWTH.most, Math.max(1, (Math.min(opening, FAR) / scale) ** GROWTH.rate)) };
}

// ---- geometry ----
const middle = ([x1, y1, x2, y2]) => [(x1 + x2) / 2, (y1 + y2) / 2];

// a route's longest stretch, as its two ends in the route's direction
function longest(points) {
  const p = points.trim().split(/\s+/).map(q => q.split(',').map(Number));
  const long = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  return p.slice(1).map((q, k) => [p[k], q]).reduce((best, s) => (long(s) > long(best) ? s : best));
}

// a bus's value goes left of a flat bar and above an upright or slanted one
function busSpot([x1, y1, x2, y2], gap) {
  if (Math.abs(y2 - y1) < 1) return { x: Math.min(x1, x2) - gap, y: y1, anchor: 'end', baseline: 'central' };
  return { x: (x1 + x2) / 2, y: Math.min(y1, y2) - gap, anchor: 'middle', baseline: 'auto' };
}

// a line's value goes at the middle of its longest stretch: above it, or to its right if it is nearer upright
function lineSpot(points, gap) {
  const [[x1, y1], [x2, y2]] = longest(points);
  const x = (x1 + x2) / 2, y = (y1 + y2) / 2;
  if (Math.abs(x2 - x1) >= Math.abs(y2 - y1)) return { x, y: y - gap, anchor: 'middle', baseline: 'auto' };
  return { x: x + gap, y, anchor: 'start', baseline: 'central' };
}

// A converter's arrow stands clear of the converter symbol, which is drawn at the middle of its lead: it goes at the point of the
// route about CLEAR units from the symbol's centre, pointing the way the route runs there (or against it for a negative way).
const CLEAR = 22;
function clearSpot({ points, way, avoid: [bx, by] }) {
  const p = points.trim().split(/\s+/).map(q => q.split(',').map(Number));
  let best;
  for (let k = 1; k < p.length; k++) {
    const [a, b] = [p[k - 1], p[k]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len === 0) continue;
    for (let s = 0, n = Math.ceil(len / 2); s <= n; s++) {
      const x = a[0] + (b[0] - a[0]) * s / n, y = a[1] + (b[1] - a[1]) * s / n;
      const score = Math.abs(Math.hypot(x - bx, y - by) - CLEAR);
      if (!best || score < best.score) best = { score, at: [x, y], u: [(b[0] - a[0]) / len, (b[1] - a[1]) / len] };
    }
  }
  const sign = Math.sign(way);
  return { at: best.at, dir: [sign * best.u[0], sign * best.u[1]] };
}

// an arrow on the same stretch, pointing the way a positive value flows, or the other way for a negative one; a
// transformer's stands clear of its symbol
export function arrowSpot(arrow) {
  if (arrow.avoid) return clearSpot(arrow);
  const { points, symbol, way } = arrow;
  const [[x1, y1], [x2, y2]] = longest(points);
  const t = symbol ? 0.82 : 0.5, size = Math.hypot(x2 - x1, y2 - y1), sign = Math.sign(way);
  return { at: [x1 + t * (x2 - x1), y1 + t * (y2 - y1)], dir: [sign * (x2 - x1) / size, sign * (y2 - y1) / size] };
}

// the middle of the faulted bar, where the fault mark sits
export const faultSpot = ({ drawing }, bus) => middle(drawing.buses[bus].bar);

// ---- spots: where each kind of text goes; "gap" is the clearance in drawing units ----
const SPOTS = {
  busNumber: ({ bar, label }) => {
    const [x, y] = label.length ? label : [(bar[0] + bar[2]) / 2, bar[1] - 6];
    return { x, y, anchor: 'middle', baseline: 'auto' };
  },
  dcNumber: ({ bar }) => ({ x: Math.max(bar[0], bar[2]) + 18, y: bar[1] - 3, anchor: 'middle', baseline: 'auto' }),
  busValue: ({ bar }, gap) => busSpot(bar, gap),
  lineValue: ({ points, clear }, gap) => lineSpot(points, gap + clear),
  // a load's beyond the tip of its arrow; a generator's under its circle
  injectionValue: ({ injection, kind }, gap, size) => {
    if (kind === 'gen') return { x: injection.at[0], y: injection.at[1] + injection.r + gap + 0.8 * size, anchor: 'middle', baseline: 'auto' };
    const [x1, y1] = injection.from, [x2, y2] = injection.tip, length = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ux = (x2 - x1) / length, uy = (y2 - y1) / length;
    if (Math.abs(ux) > Math.abs(uy)) return { x: x2 + Math.sign(ux) * gap, y: y2, anchor: ux > 0 ? 'start' : 'end', baseline: 'central' };
    return { x: x2, y: uy > 0 ? y2 + gap + 0.8 * size : y2 - gap, anchor: 'middle', baseline: 'auto' };
  },
  faultCurrent: ({ onBar }) => { const [x, y] = middle(onBar); return { x: x + 16, y: y - 18, anchor: 'start' }; },
};

// the room the text takes, as [left, top, right, bottom] with "pad" around it; none for text with no lines
function room({ x, y, anchor, baseline }, size, lines, pad) {
  const all = [lines].flat();
  if (!all.length) return null;
  const width = Math.max(...all.map(line => line.length)) * ADVANCE * size;
  const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
  const central = baseline === 'central';
  const top = central ? y - all.length * size / 2 : y - (all.length - 1) * size - ASCENT * size;
  const bottom = central ? y + all.length * size / 2 : y + DESCENT * size;
  return [left - pad, top - pad, left + width + pad, bottom + pad];
}
const overlap = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

// What is shown, and where: { placed, hidden }, "hidden" being how many values were left out for want of room
export function place(items, { scale: viewed, opening }) {
  const { scale, grown } = textScale(viewed, opening);
  const gap = GAP * scale, pad = PAD * scale;
  const spots = items.map(item => {
    // a pinned value shows at any zoom, at full size on screen however far out the view is
    const size = item.held ? SIZE.value * Math.max(grown * scale, viewed) : SIZE[item.size] * grown * scale;
    const spot = SPOTS[item.spot](item, gap, size);
    const box = room(spot, size, item.lines, pad);
    // the error mark (a symbol and the signed number) goes beside the text, on its first line: on its right, or on its left where the text ends at its
    // element; the room it takes is kept clear too
    let mark = null;
    if (item.err && box) {
      const all = [item.lines].flat(), n = all.length, central = spot.baseline === 'central';
      const width = item.err.text.length * ADVANCE * size, away = 0.6 * size;
      const left = spot.anchor === 'end';
      const [l, , r] = room(spot, size, item.lines, 0);
      mark = { text: item.err.text, level: item.err.level, size, x: left ? l - away : r + away, anchor: left ? 'end' : 'start',
        y: spot.y - (n - 1) * (central ? 0.5 : 1) * size, baseline: spot.baseline };
      box[0] = Math.min(box[0], left ? l - away - width - pad : box[0]);
      box[2] = Math.max(box[2], left ? box[2] : r + away + width + pad);
    }
    return { size, ...spot, room: box, mark };
  });
  const order = items.map((_, k) => k).sort((a, b) => items[a].tier - items[b].tier || (items[b].weight ?? 0) - (items[a].weight ?? 0) || a - b);
  const shown = new Set(), taken = [];
  for (const k of order) {
    const { room } = spots[k];
    if (items[k].tier > 0 && room && taken.some(t => overlap(t, room))) continue;
    shown.add(k);
    if (room) taken.push(room);
  }
  const placed = [];
  items.forEach((item, k) => {
    if (!shown.has(k)) return;
    if (item.arrow) placed.push({ kind: 'arrow', ...arrowSpot(item.arrow) });
    const { size, x, y, anchor, baseline } = spots[k];
    placed.push({ kind: 'text', role: item.role, lines: item.lines, size, x, y, anchor, baseline });
    if (spots[k].mark) placed.push({ kind: 'mark', ...spots[k].mark });
  });
  return { placed, hidden: items.filter((item, k) => item.role === 'value' && !shown.has(k)).length };
}
