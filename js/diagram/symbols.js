// The IEC symbols. Each draws into a group g from its entry in drawing.json (and network.json for injections).
export function node(tag, parent, attributes, text) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  parent.appendChild(e);
  return e;
}

export function bus(g, { bar: [x1, y1, x2, y2] }) {
  node('line', g, { class: 'hit', x1, y1, x2, y2 });
  node('line', g, { class: 'bar', x1, y1, x2, y2 });
}

// a line or transformer along its route
export function branch(g, { points, symbol }) {
  node('polyline', g, { class: 'hit', points });
  node('polyline', g, { class: 'wire', points });
  if (!symbol) return;
  const [x, y, ux, uy] = symbol;
  for (const s of [-3.84, 3.84]) node('circle', g, { class: 'symbol', cx: x + s * ux, cy: y + s * uy, r: 6, style: 'fill-opacity: 0.6' });
}

// a DC bus or cable: netlib draws both as double lines
export function dcBus(g, { bar: [x1, y1, x2, y2] }) {
  node('line', g, { class: 'hit', x1, y1, x2, y2 });
  node('line', g, { class: 'bar dc', x1, y1, x2, y2 });
  node('line', g, { class: 'gap', x1, y1, x2, y2 });
}

export function dcBranch(g, { points }) {
  node('polyline', g, { class: 'hit', points });
  node('polyline', g, { class: 'wire dc', points });
  node('polyline', g, { class: 'gap', points });
}

// a converter: its broken lead from the AC bus to the DC bus, and a square cut by a diagonal, ~ on the AC half and = on
// the DC half. The converter that holds the DC voltage of its grid (dcMode "slack") has a second square round the first, as a
// synchronous condenser has a second circle.
export function conv(g, { path, box: [x, y], dcMode }) {
  node('path', g, { class: 'hit', d: path });
  node('path', g, { class: 'wire lead', d: path });
  if (dcMode === 'slack') node('rect', g, { class: 'symbol slack', x: x - 11, y: y - 11, width: 22, height: 22 });
  node('rect', g, { class: 'symbol', x: x - 8, y: y - 8, width: 16, height: 16 });
  node('path', g, { class: 'wire', d: `M${x - 8},${y + 8} L${x + 8},${y - 8}` });
  node('path', g, { class: 'wire', d: `M${x - 6},${y - 3.5} q1.5,-2.5 3,0 t3,0` });
  node('path', g, { class: 'wire', d: `M${x + 0.5},${y + 3} h5.5 M${x + 0.5},${y + 5.5} h5.5` });
}

// a synchronous machine: lead, circle (double for a condenser), "~" and, where there is room, its letters ("G" or "SC") over it
export function gen(g, { lead, at: [x, y], r, letters }) {
  node('path', g, { class: 'wire', d: `M${lead.join(' L')}` });
  node('circle', g, { class: 'symbol', cx: x, cy: y, r });
  // a synchronous condenser has a second circle inside the first
  if (letters === 'SC') node('circle', g, { class: 'symbol', cx: x, cy: y, r: r - 2.5 });
  const small = r < 11;       // a crowded drawing's circles are too small to letter
  if (!small) node('text', g, { x, y: y + 1, style: `font: bold ${r * 0.75}px Arial, sans-serif` }, letters);
  node('path', g, { class: 'wire', d: `M${x - r / 2},${small ? y : y + r / 2} q${r / 4},${-r / 3} ${r / 2},0 t${r / 2},0` });
}

// a lead from the bar ("from") ending in a filled arrowhead at "tip"
export function load(g, { from, tip }) {
  const size = Math.hypot(tip[0] - from[0], tip[1] - from[1]);
  const dx = (tip[0] - from[0]) / size, dy = (tip[1] - from[1]) / size;
  const base = [tip[0] - 5 * dx, tip[1] - 5 * dy];
  node('path', g, { class: 'hit', d: `M${from} L${tip}` });
  node('path', g, { class: 'wire', d: `M${from} L${base}` });
  node('polygon', g, { class: 'solid', points: `${tip} ${base[0] - 3 * dy},${base[1] + 3 * dx} ${base[0] + 3 * dy},${base[1] - 3 * dx}` });
}

// to earth from its bar towards "tip": a capacitor (two plates) or a reactor (a coil)
export function shunt(g, { from: [x, y], tip, element }) {
  const turn = Math.atan2(tip[1] - y, tip[0] - x) * 180 / Math.PI - 90;
  // drawn to 33 long and shown at two thirds, about the point on the bar; the earth lines are spread so as not to read as
  // an arrowhead
  const own = node('g', g, { transform: `translate(${x} ${y}) rotate(${turn}) scale(${2 / 3}) translate(${-x} ${-y})` });
  const earth = y + 24;
  node('path', own, { class: 'hit', d: `M${x},${y} V${earth + 9}` });
  const body = element === 'reactor'
    ? `M${x},${y} v5 a2.5,2.5 0 0 1 0,5 a2.5,2.5 0 0 1 0,5 a2.5,2.5 0 0 1 0,5 v4`
    : `M${x},${y} v10 m-6,0 h12 m-12,4 h12 m-6,0 v10`;
  node('path', own, { class: 'wire', d: body });
  node('path', own, { class: 'wire', d: `M${x - 6},${earth} h12 M${x - 4},${earth + 4.5} h8 M${x - 2},${earth + 9} h4` });
}

// an open chevron on a line at (x, y), pointing along the unit vector (ux, uy); ARROW times its first size, which was easy to miss
const ARROW = 1.9;
export function flow(g, [x, y], [ux, uy]) {
  const point = (along, across) => `${x + along * ARROW * ux - across * ARROW * uy},${y + along * ARROW * uy + across * ARROW * ux}`;
  node('polyline', g, { class: 'flow', points: `${point(-2, 3)} ${point(2, 0)} ${point(-2, -3)}` });
}

// a fault at (x, y): a blinking point with rings spreading from it, like a radar return (animated in netview.css)
export function fault(g, [x, y]) {
  for (const k of [0, 1, 2]) node('circle', g, { class: 'ring', cx: x, cy: y, r: 24, style: `animation-delay: ${-k * 0.6}s` });
  node('circle', g, { class: 'blip', cx: x, cy: y, r: 5 });
}
