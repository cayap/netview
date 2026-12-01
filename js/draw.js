// Draws the whole diagram for what is being looked at: the network, its colours, the labels and the fault, bottom to
// top. Everything is redrawn on any change, which is quick enough for networks of this size.
import { busNumber } from './data.js';
import { node, bus, branch, dcBus, dcBranch, conv, gen, load, shunt, fault, flow } from './symbols.js';

const INJECTIONS = { gen, load, shunt, conv };
// the bus choice that colours by rated voltage in place of a study's values
export const LEVEL = '@level';
const SIZE = { number: 12, value: 10 };         // screen pixels in the opening view
// zooming in grows the text as zoom to the power "rate" (1 would keep pace with the diagram), up to "most" times SIZE
const GROWTH = { rate: 0.75, most: 2.2 };
const GAP = 3;                                  // screen pixels between an element and its value

// the elements, each a clickable group with its data-id
function drawNetwork(group, state, pick) {
  const { model, selected, pinned } = state;
  const { network, drawing } = model;
  const colour = busColour(state);
  const element = id => {
    const g = node('g', group, { class: id === selected && !model.isBus(id) || pinned.has(id) ? 'el on' : 'el', tabindex: 0, role: 'button', 'aria-label': model.nameOf(id), 'data-id': id });
    g.addEventListener('click', () => pick(id));
    g.addEventListener('keydown', e => { if (e.key === 'Enter') pick(id); });
    return g;
  };
  // bars last, so they lie over the ends of everything that joins them
  for (const b of network.dcBranches ?? []) dcBranch(element(b.id), drawing.dcBranches[b.id]);
  for (const b of network.branches) {
    const g = element(b.id);
    branch(g, drawing.branches[b.id]);
    // by voltage level, a line takes its buses' colour; a transformer, which joins two levels, keeps its own
    if (state.busField === LEVEL && b.kind === 'line') g.querySelector('.wire').style.stroke = model.levelColour(b.from);
  }
  for (const i of network.injections) INJECTIONS[i.kind](element(i.id), { ...i, ...drawing.injections[i.id] });
  for (const b of network.buses) {
    const g = element(b.id);
    bus(g, drawing.buses[b.id]);
    const stroke = colour(b.id);
    if (stroke) g.querySelector('.bar').style.stroke = stroke;
  }
  for (const b of network.dcBuses ?? []) dcBus(element(b.id), drawing.dcBuses[b.id]);
}

// bus bars run cyan through blue and violet to magenta (as the legend in netview.css); a missing value stays uncoloured
const ramp = t => `hsl(${185 + 135 * t} ${95 - 5 * t}% ${t < 0.5 ? 55 - 30 * t : 34 + 12 * (t - 0.5)}%)`;

// the colour of each bus for the chosen quantity, or undefined to leave it
function busColour({ model, set, busField }) {
  if (!busField) return () => undefined;
  if (busField === LEVEL) return model.levelColour;
  const [low, high] = model.range(set, busField);
  return id => {
    const v = set.values[id]?.[busField];
    return v === undefined ? undefined : ramp(high > low ? (v - low) / (high - low) : 1);
  };
}

// a bus's value goes left of a flat bar and above an upright or slanted one
function busSpot([x1, y1, x2, y2], gap) {
  if (Math.abs(y2 - y1) < 1) return { x: Math.min(x1, x2) - gap, y: y1, anchor: 'end', baseline: 'central' };
  return { x: (x1 + x2) / 2, y: Math.min(y1, y2) - gap, anchor: 'middle', baseline: 'auto' };
}

// a route's longest stretch, as its two ends in the route's direction
function longest(points) {
  const p = points.trim().split(/\s+/).map(q => q.split(',').map(Number));
  const long = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  return p.slice(1).map((q, k) => [p[k], q]).reduce((best, s) => (long(s) > long(best) ? s : best));
}

// a line's value goes at the middle of its longest stretch: above it, or to its right if it is nearer upright
function lineSpot(points, gap) {
  const [[x1, y1], [x2, y2]] = longest(points);
  const x = (x1 + x2) / 2, y = (y1 + y2) / 2;
  if (Math.abs(x2 - x1) >= Math.abs(y2 - y1)) return { x, y: y - gap, anchor: 'middle', baseline: 'auto' };
  return { x: x + gap, y, anchor: 'start', baseline: 'central' };
}

// an arrow along the same stretch the way a positive value flows, or the other way for a negative one; a transformer's
// stands clear of its symbol
function drawArrow(group, { points, symbol }, value) {
  const [[x1, y1], [x2, y2]] = longest(points);
  const t = symbol ? 0.82 : 0.5, size = Math.hypot(x2 - x1, y2 - y1), sign = Math.sign(value);
  flow(group, [x1 + t * (x2 - x1), y1 + t * (y2 - y1)], [sign * (x2 - x1) / size, sign * (y2 - y1) / size]);
}

// a stacked field writes its members one under another, each led by its name (a phase, or V0, V1, V2)
const stacked = (model, set, id, members, units, plain) => members.map(f => `${plain ? '' : `${f.split('.').pop()} `}${model.label(set, id, f, units)}`);

// Text sizes are in screen pixels, except that a view further out than FAR (drawing units per pixel) shrinks them with
// the drawing: only a crowded network opens that far out, and its labels are read by zooming in.
const FAR = 1.3;
function textScale(viewed, opening) {
  const scale = Math.min(viewed, FAR);
  return { scale, grown: Math.min(GROWTH.most, Math.max(1, (Math.min(opening, FAR) / scale) ** GROWTH.rate)) };
}

// A network with more than LARGE buses shows no values until zoomed in by DETAIL from the opening view, and then labels
// only what is on screen; so its overview is colour alone.
export const LARGE = 50;
const DETAIL = 2.5;

// says whether a point is on screen, with a margin so that a label does not vanish at the edge
function onScreen(svg) {
  const { x, y, width, height } = svg.viewBox.baseVal;
  const mx = 0.05 * width, my = 0.05 * height;
  return ([px, py]) => px > x - mx && px < x + width + mx && py > y - my && py < y + height + my;
}
const middle = ([x1, y1, x2, y2]) => [(x1 + x2) / 2, (y1 + y2) / 2];
const along = points => { const [[x1, y1], [x2, y2]] = longest(points); return [(x1 + x2) / 2, (y1 + y2) / 2]; };

// bus numbers and values; each has one spot and may overlap its neighbours when zoomed out
function drawLabels(group, { model, set, busField, branchField, units, scale: viewed, opening, pinned, pinField }, seen) {
  const { network, drawing } = model;
  const { scale, grown } = textScale(viewed, opening);
  // several lines are stacked about the spot: centred on it, or ending on it where the text sits above something
  const write = (lines, kind, { x, y, anchor, baseline }, size = SIZE[kind] * grown * scale) => {
    const text = node('text', group,
      { class: kind, x, y, 'dominant-baseline': baseline, style: `font-size: ${size}px; text-anchor: ${anchor}` });
    const all = [lines].flat();
    const up = (all.length - 1) * (baseline === 'central' ? 0.5 : 1);
    all.forEach((line, k) => node('tspan', text, { x, dy: `${k ? 1 : -up}em` }, line));
  };
  const gap = GAP * scale;

  for (const b of network.buses) {
    const { bar, label } = drawing.buses[b.id];
    if (!seen(middle(bar))) continue;
    const [x, y] = label.length ? label : [(bar[0] + bar[2]) / 2, bar[1] - 6];
    write(busNumber(b.id), 'number', { x, y, anchor: 'middle', baseline: 'auto' });
    // a pinned bus shows its value at any zoom, at full size on screen however far out the view is
    const held = pinned.has(b.id);
    const field = held ? pinField : busField;
    if (!field) continue;
    const { stack, plain } = set.fields[field];
    const lines = stack ? stacked(model, set, b.id, stack, units, plain) : model.label(set, b.id, field, units);
    if (lines !== undefined) write(lines, 'value', busSpot(bar, gap), held ? SIZE.value * Math.max(grown * scale, viewed) : undefined);
  }

  // DC buses show their voltage whenever the AC buses show a voltage
  for (const b of network.dcBuses ?? []) {
    const { bar } = drawing.dcBuses[b.id];
    if (!seen(middle(bar))) continue;
    write(`DC${b.id.slice(5)}`, 'number', { x: Math.max(bar[0], bar[2]) + 18, y: bar[1] - 3, anchor: 'middle', baseline: 'auto' });
    const held = pinned.has(b.id);
    const value = (held || busField && busField !== 'angle') && set.fields.Vdc ? model.label(set, b.id, 'Vdc', units) : undefined;
    if (value !== undefined) write(value, 'value', busSpot(bar, gap), held ? SIZE.value * Math.max(grown * scale, viewed) : undefined);
  }

  if (!branchField) return;
  for (const b of network.dcBranches ?? []) {
    // a cable has no phases and no reactive power: it shows what it has of the chosen quantity
    if (set.fields[branchField].stack || set.values[b.id]?.[branchField] === undefined || !seen(along(drawing.dcBranches[b.id].points))) continue;
    let text = model.label(set, b.id, branchField, units);
    const { arrow } = set.fields[branchField];
    const { points } = drawing.dcBranches[b.id];
    if (arrow) {
      text = text.replace('-', '');
      if (parseFloat(text) !== 0) drawArrow(group, drawing.dcBranches[b.id], set.values[b.id][arrow === true ? branchField : arrow]);
    }
    write(text, 'value', lineSpot(points, gap + 4));
  }
  for (const b of network.branches) {
    const { points, symbol } = drawing.branches[b.id];
    if (!seen(along(points))) continue;
    const { stack: members } = set.fields[branchField];
    let text = members ? stacked(model, set, b.id, members, units) : model.label(set, b.id, branchField, units);
    // a field with a direction is shown as a size, with an arrow for the way; nothing flowing has no arrow
    // "arrow" may instead name the field whose sign gives the way
    const { arrow } = set.fields[branchField];
    if (arrow) {
      text = text.replace('-', '');
      const way = set.values[b.id][arrow === true ? branchField : arrow];
      if (parseFloat(text) !== 0) drawArrow(group, drawing.branches[b.id], way);
    }
    // a transformer's value also clears its symbol
    write(text, 'value', lineSpot(points, gap + (symbol ? 6 : 4)));
  }
}

// the middle of the faulted bar, where the fault mark sits
function faultSpot({ drawing }, bus) {
  const [x1, y1, x2, y2] = drawing.buses[bus].bar;
  return [(x1 + x2) / 2, (y1 + y2) / 2];
}

// the fault current beside the mark
function drawFaultCurrent(group, { model, set, scale: viewed, opening }, bus) {
  const { scale, grown } = textScale(viewed, opening);
  const at = faultSpot(model, bus);
  const lines = ['a', 'b', 'c'].filter(p => set.values[bus]?.[`If.${p}`] !== undefined)
    .map(p => `If ${p} ${model.texts(set, bus, `If.${p}`)[0]}`);
  const text = node('text', group, { class: 'fault', x: at[0] + 16, y: at[1] - 18, style: `font-size: ${SIZE.value * grown * scale}px; text-anchor: start` });
  lines.forEach((line, k) => node('tspan', text, { x: at[0] + 16, dy: `${k ? 1 : 1 - lines.length}em` }, line));
}

// Draws every piece of text: all that depends on the zoom, so that zooming redraws only this. The rest of the diagram is
// scaled by the browser.
export function drawText(svg, state) {
  const group = svg.querySelector('.layer-labels');
  if (!group) return;
  group.replaceChildren();
  // a case with no solution shows its bus numbers only, as does the overview of a large network
  const { failed, fault: where } = state.set;
  const large = state.model.network.buses.length > LARGE;
  const bare = failed || (large && state.opening / state.scale < DETAIL);
  // voltage levels are told by colour alone
  const shown = state.busField === LEVEL ? { ...state, busField: '' } : state;
  // a pinned bus shows the chosen quantity, or the study's first where the choice has no value to show
  const pinField = failed ? '' : shown.busField || state.model.busFields(state.set)[0];
  drawLabels(group, { ...(bare ? { ...state, busField: '', branchField: '' } : shown), pinField }, large ? onScreen(svg) : () => true);
  if (where && !failed) drawFaultCurrent(group, state, where.bus);
}

export function draw(svg, state, pick) {
  const focused = svg.contains(document.activeElement) ? document.activeElement.dataset.id : null;
  svg.replaceChildren();
  const layer = name => node('g', svg, { class: `layer-${name}` });
  drawNetwork(layer('network'), state.set.failed ? { ...state, busField: '' } : state, pick);
  layer('labels');
  drawText(svg, state);
  const faulted = state.set.fault?.bus;
  if (faulted) fault(layer('annotations'), faultSpot(state.model, faulted));
  if (focused) svg.querySelector(`[data-id="${focused}"]`)?.focus();
}
