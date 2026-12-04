// Draws the whole diagram for what is being looked at: the network, its colours, the labels and the fault, bottom to
// top. Everything is redrawn on any change, which is quick enough for networks of this size. What the text says is
// labels.js and where it goes is place.js; this file writes it.
import { errorMaker } from '../core/error.js?v=82916d3';
import { node, bus, branch, dcBus, dcBranch, conv, gen, load, shunt, fault, flow } from './symbols.js?v=82916d3';
import { labels, faultCurrent } from './labels.js?v=82916d3';
import { scaleFor, colourAt } from './colours.js?v=82916d3';
import { place, faultSpot } from './place.js?v=82916d3';

const INJECTIONS = { gen, load, shunt, conv };
// A converter at its current limit: the time-grid study says so (limiter 1); a level 1 fault gives its current as a share of the
// limit (loading), where 99 % or more is at it. A converter's voltage clamp is only in the time-grid study.
export const AT_LIMIT = 99;
export const limiting = x => x?.limiter === 1 || (x?.limiter === undefined && x?.loading >= AT_LIMIT);
export const clamped = x => x?.clamp === 1;
// the bus choice that colours by rated voltage in place of a study's values
export const LEVEL = '@level';
export const ERROR = '@error';          // a PSCAD run's buses coloured by their voltage's error against the compared sct set
export const ISLAND = '@island';       // the same, by AC island and DC grid

// A branch's line is as wide as the quantity shown on the branches is large, from LEAST to MOST pixels, so that the heavy corridors
// stand out. The square root keeps the small ones visible. A stacked quantity (the phase currents) is taken at its largest member.
const WIDTH = { least: 1.5, most: 5 };
function branchWidth({ model, set, branchField }) {
  if (!branchField || set.failed) return () => undefined;
  const { stack } = set.fields[branchField];
  const size = id => {
    const x = set.values[id];
    const v = x?.[branchField] ?? (stack && Math.max(...stack.map(m => Math.abs(x?.[m] ?? 0))));
    return v === undefined ? undefined : Math.abs(v);
  };
  const peak = Math.max(0, ...model.network.branches.map(b => size(b.id) ?? 0));
  return id => {
    const s = size(id);
    return s === undefined || peak === 0 ? undefined : WIDTH.least + (WIDTH.most - WIDTH.least) * Math.sqrt(s / peak);
  };
}

// the elements, each a clickable group with its data-id. A bus whose colour changes from what it was in the last drawing starts
// at that colour and is put in "fades", to be set to its new one, which the stylesheet fades to; the colours now are returned.
function drawNetwork(group, state, pick, previous, fades) {
  const { model, selected, pinned } = state;
  const { network, drawing } = model;
  const colour = busColour(state);
  const width = branchWidth(state);
  const element = id => {
    const g = node('g', group, { class: id === selected && !model.isBus(id) || pinned.has(id) ? 'el on' : 'el', tabindex: 0, role: 'button', 'aria-label': model.nameOf(id), 'data-id': id });
    g.addEventListener('click', () => pick(id));
    g.addEventListener('keydown', e => { if (e.key === 'Enter') pick(id); });
    return g;
  };
  // bars last, so they lie over the ends of everything that joins them
  for (const b of network.dcBranches ?? []) {
    const g = element(b.id);
    dcBranch(g, drawing.dcBranches[b.id]);
    if (state.busField === LEVEL) g.querySelector('.wire').style.setProperty('--level', model.dcLevelColour(b.id));
    if (state.busField === ISLAND) g.querySelector('.wire').style.setProperty('--level', model.groupColour(b.id));
  }
  for (const b of network.branches) {
    const g = element(b.id);
    branch(g, drawing.branches[b.id]);
    const w = width(b.id);
    if (w) g.querySelector('.wire').style.strokeWidth = `${w}px`;
    // by voltage level, a line takes its buses' colour; a transformer, which joins two levels, keeps its own
    if (state.busField === LEVEL && b.kind === 'line') g.querySelector('.wire').style.setProperty('--level', model.levelColour(b.from));
    if (state.busField === ISLAND) g.querySelector('.wire').style.setProperty('--level', model.groupColour(b.id));
  }
  for (const i of network.injections) {
    const g = element(i.id);
    INJECTIONS[i.kind](g, { ...i, ...drawing.injections[i.id] });
    // a converter is shaded where its current limiter acts, and outlined where its voltage clamp does
    if (i.kind === 'conv' && !state.set.failed) {
      const x = state.set.values?.[i.id];
      if (limiting(x)) g.classList.add('limiting');
      if (clamped(x)) g.classList.add('clamped');
    }
  }
  const colours = new Map();
  for (const b of network.buses) {
    const g = element(b.id);
    bus(g, drawing.buses[b.id]);
    const stroke = colour(b.id);
    if (!stroke) continue;
    const bar = g.querySelector('.bar'), before = previous.get(b.id);
    colours.set(b.id, stroke);
    if (before && before !== stroke) {
      bar.style.setProperty('--level', before);
      fades.push([bar, stroke]);
    } else bar.style.setProperty('--level', stroke);
  }
  for (const b of network.dcBuses ?? []) {
    const g = element(b.id);
    dcBus(g, drawing.dcBuses[b.id]);
    if (state.busField === LEVEL) g.querySelector('.bar').style.setProperty('--level', model.dcLevelColour(b.id));
    if (state.busField === ISLAND) g.querySelector('.bar').style.setProperty('--level', model.groupColour(b.id));
  }
  return colours;
}

// the colour of each bus for the chosen quantity, on the scale the legend shows; a missing value stays uncoloured
const LEVEL_COLOUR = { ok: 'var(--ok)', warn: 'var(--warn)', bad: 'var(--under-1)' };
function busColour({ model, set, busField, compare }) {
  if (!busField) return () => undefined;
  if (busField === ERROR) {
    const err = errorMaker(set, compare);
    return id => LEVEL_COLOUR[err(id, 'V')?.level];
  }
  if (busField === LEVEL) return model.levelColour;
  if (busField === ISLAND) return model.groupColour;
  const scale = scaleFor(model, set, busField);
  return id => {
    const v = set.values[id]?.[busField];
    return v === undefined ? undefined : colourAt(scale, v);
  };
}

// writes one placed piece of text: several lines are stacked about the spot, centred on it, or ending on it where the text
// sits above something
function write(group, { role, lines, x, y, anchor, baseline, size }) {
  const text = node('text', group,
    { class: role, x, y, ...(baseline && { 'dominant-baseline': baseline }), style: `font-size: ${size}px; text-anchor: ${anchor}` });
  const all = [lines].flat();
  const up = (all.length - 1) * (baseline === 'central' ? 0.5 : 1);
  all.forEach((line, k) => node('tspan', text, { x, dy: `${k ? 1 : -up}em` }, line));
}

// the error of a compared label: its symbol and signed number, beside it, in the colour of its level
function errorMark(group, { text, level, size, x, y, anchor, baseline }) {
  node('text', group, { class: `err err-${level}`, x, y, ...(baseline === 'central' && { 'dominant-baseline': 'central' }), style: `font-size: ${size}px; text-anchor: ${anchor}` }, text);
}

// Draws every piece of text: all that depends on the zoom, so that zooming redraws only this. The rest of the diagram is
// scaled by the browser. Gives how many values were left out for want of room.
export function drawText(svg, state) {
  const group = svg.querySelector('.layer-labels');
  if (!group) return 0;
  group.replaceChildren();
  const { failed, fault: where } = state.set;
  // voltage levels, islands and grids are told by colour alone
  const shown = state.busField === LEVEL || state.busField === ISLAND || state.busField === ERROR ? { ...state, busField: '' } : state;
  // a pinned bus shows the chosen quantity, or the study's first where the choice has no value to show
  const pinField = failed ? '' : shown.busField || state.model.busFields(state.set)[0];
  // a case with no solution shows its bus numbers only
  const chosen = failed || state.editing ? { ...state, busField: '', branchField: '' } : shown;       // editing shows the bus numbers only
  const items = labels({ ...chosen, pinField, compare: state.study?.kind === 'pscad' ? state.compare : null });
  if (where && !failed) items.push(faultCurrent(state, where.bus));
  const { placed, hidden } = place(items, state);
  for (const p of placed) {
    if (p.kind === 'arrow') flow(group, p.at, p.dir);
    else if (p.kind === 'mark') errorMark(group, p);
    else write(group, p);
  }
  return hidden;
}

// what the last drawing was of, so that the next can fade from it and leave the fault mark be
let drawn = { model: null, fault: null, colours: new Map() };

// gives how many values were left out for want of room
export function draw(svg, state, pick) {
  const focused = svg.contains(document.activeElement) ? document.activeElement.dataset.id : null;
  const same = drawn.model === state.model;
  const faulted = state.set.fault?.bus;
  // the fault mark stays while the fault does, so that its pulse does not start over with every change; the layers drawn now
  // go before it
  const keep = same && faulted && faulted === drawn.fault ? svg.querySelector('.layer-annotations') : null;
  for (const child of [...svg.children]) if (child !== keep) child.remove();
  const layer = name => {
    const g = node('g', svg, { class: `layer-${name}` });
    if (keep) svg.insertBefore(g, keep);
    return g;
  };
  const fades = [];
  const colours = drawNetwork(layer('network'), state.set.failed ? { ...state, busField: '' } : state, pick, same ? drawn.colours : new Map(), fades);
  layer('labels');
  const hidden = drawText(svg, state);
  if (faulted && !keep) fault(layer('annotations'), faultSpot(state.model, faulted));
  // the bars were drawn in their old colours; once that is on screen, setting the new ones starts the fade
  if (fades.length) {
    void svg.getBoundingClientRect();
    for (const [bar, to] of fades) bar.style.setProperty('--level', to);
  }
  drawn = { model: state.model, fault: faulted, colours };
  if (focused) svg.querySelector(`[data-id="${focused}"]`)?.focus();
  return hidden;
}
