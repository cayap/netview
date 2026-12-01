// netview shows the values in data.json on the drawing; it solves and converts nothing. See schema.md.
// This file holds what is being looked at and everything around the diagram: controls, legend, details, zoom and pan.
import { loadCases, loadCase, busNumber } from './data.js';
import { draw, drawText, LARGE, LEVEL } from './draw.js';

const $ = id => document.getElementById(id);
const svg = $('net');
const state = { model: null, set: null, busField: '', branchField: '', units: 'pu', selected: null, pinned: new Set(), scale: 1, opening: 1 };

function update(patch) {
  Object.assign(state, patch);
  if (!state.model) return;
  draw(svg, state, pick);
  legend();
  details();
}

// ---- legend and details ----
// clicking an element lists its values; a bus is also pinned, keeping its label on the diagram until clicked again
function pick(selected) {
  if (state.model.isBus(selected) && !state.pinned.delete(selected)) state.pinned.add(selected);
  update({ selected });
}

// ---- terminal tables ----
const make = (tag, parent, className, text) => {
  const e = parent.appendChild(document.createElement(tag));
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
};
// a table of rows of cells; the first column holds names, the rest are set right, but a final unit is set left
function table(parent, rows) {
  const body = make('table', parent);
  for (const cells of rows) {
    const tr = body.insertRow();
    cells.forEach((text, k) => make('td', tr, k === 0 ? 'name' : k === cells.length - 1 ? 'unit' : 'number', text));
  }
}
const heading = (parent, text) => make('h2', parent, '', text);

// the study's title, its sections of rows and the notes under them
function summary(set) {
  const host = $('status');
  host.replaceChildren();
  heading(host, set.name);
  for (const { title, rows } of set.summary?.sections ?? []) {
    if (title) make('h3', host, '', title);
    table(host, rows);
  }
  for (const note of set.summary?.notes ?? []) make('div', host, 'note', note);
}

// the selected element: each quantity with its value and unit, and under it the other unit's
function details() {
  const { model, set, selected } = state;
  if (!selected) return;
  const host = $('details');
  host.replaceChildren();
  heading(host, model.nameOf(selected));
  table(host, valueRows(set, selected));
}

// an element's quantities as rows of name, value and unit, each followed by its other unit
function valueRows(set, element) {
  const { model } = state;
  const rows = [];
  for (const [field, f] of Object.entries(set.fields)) {
    // stacks and picks of other fields are left out: their members are listed
    if (f.stack || f.choice || Object.values(set.fields).some(g => g.also === field)) continue;
    [field, f.also].filter(Boolean).forEach((name, k) => {
      const value = set.values[element]?.[name];
      if (value !== undefined) rows.push([k ? '' : f.label, value.toFixed(set.fields[name].digits), set.fields[name].unit]);
    });
  }
  return rows;
}

// ---- the values of the element under the pointer ----
function hover(e) {
  const tip = $('tip');
  const id = e.buttons ? undefined : e.target.closest?.('[data-id]')?.dataset.id;     // not while dragging
  tip.hidden = !id;
  if (!id) return;
  if (tip.dataset.of !== `${id} ${state.set.name}`) {
    tip.dataset.of = `${id} ${state.set.name}`;
    tip.replaceChildren();
    heading(tip, state.model.nameOf(id));
    table(tip, valueRows(state.set, id));
  }
  // beside the pointer, turned back from the window's right and bottom edges
  const { offsetWidth: w, offsetHeight: h } = tip;
  tip.style.left = `${e.clientX + 14 + w > innerWidth ? e.clientX - 14 - w : e.clientX + 14}px`;
  tip.style.top = `${e.clientY + 14 + h > innerHeight ? e.clientY - 14 - h : e.clientY + 14}px`;
}
svg.addEventListener('pointermove', hover);
svg.addEventListener('pointerleave', () => { $('tip').hidden = true; });

// what the colours, labels, arrows and fault mark show
function legend() {
  const { set, busField, branchField } = state;
  const host = $('legend');
  host.replaceChildren();
  const names = members => members.map(f => f.split('.').pop()).join(', ');
  const rows = [];
  if (busField === LEVEL) {
    table(host, [...state.model.levels].map(([kV, colour]) => ['Level', `${kV} kV`, colour]));
    // the third cell is the swatch
    for (const cell of host.querySelectorAll('td.unit')) {
      cell.style.background = cell.textContent;
      cell.textContent = '';
    }
  } else if (busField) {
    const [low, high] = state.model.range(set, busField);
    const { label, unit, digits } = set.fields[busField];
    table(host, [['Bus', label, unit]]);
    const scale = make('div', host, 'scale');
    make('span', scale, '', low.toFixed(digits));
    make('span', scale, 'ramp');
    make('span', scale, '', high.toFixed(digits));
  }
  if (branchField) {
    const { label, arrow, arrowLabel, stack } = set.fields[branchField];
    rows.push(['Branch', stack ? `Current, ${names(stack)}` : label]);
    if (arrow) rows.push(['Arrows', `Flow of ${arrowLabel ?? set.fields[arrow === true ? branchField : arrow].label}`]);
  }
  if (state.model.network.buses.length > LARGE && (busField || branchField)) rows.push(['Values', 'Zoom in, or point at an element']);
  rows.push(['Click a bus', 'Pin or unpin its value']);
  if (state.model.network.injections.some(i => i.letters === 'SC')) rows.push(['Double circle', 'Synchronous condenser']);
  if (set.fault) rows.push(['Pulse', set.failed ? 'The fault' : 'The fault; If in magenta']);
  table(host, rows);
}

// ---- controls ----
const KIND_NAMES = { powerflow: 'Power flow', shortcircuit: 'Short circuit' };

function options(select, list) {
  const before = select.value;
  select.replaceChildren(...list.map(([value, text]) => new Option(text, value)));
  if (list.some(([value]) => value === before)) select.value = before;
}

// "No display" or one of the study's fields on the buses or branches. A new study starts with its defaults: buses show
// their first field (voltage), branches P or the largest phase current.
const DEFAULT_BRANCH = { powerflow: 'P', shortcircuit: 'I.max' };
let shown = null;           // the study the two boxes were filled for

function showOptions(select, set, fields, wanted) {
  const extra = select.id === 'busShow' ? [new Option('Voltage level', LEVEL)] : [];
  select.replaceChildren(new Option('No display', ''), ...fields.map(f => new Option(set.fields[f].choice ?? set.fields[f].label, f)), ...extra);
  select.value = wanted;
}

// the study the controls point at
function readStudy(model) {
  const kind = $('kind').value;
  $('faultTypeBox').hidden = $('faultBusBox').hidden = kind !== 'shortcircuit';
  const set = model.setFor({ kind, faultType: $('faultType').value, faultBus: $('faultBus').value });
  // a case with no solution has nothing to show, and leaves the boxes as they were for the next one
  $('nosolution').hidden = !set.failed;
  for (const e of [$('busShow'), $('branchShow')]) e.parentElement.hidden = Boolean(set.failed);
  if (set.failed) {
    $('units').parentElement.hidden = true;
    summary(set);
    return { set, busField: '', branchField: '' };
  }
  const same = kind === shown;          // another fault of the same study keeps what is shown
  showOptions($('busShow'), set, model.busFields(set), same ? $('busShow').value : model.busFields(set)[0]);
  showOptions($('branchShow'), set, model.branchFields(set), same ? $('branchShow').value : DEFAULT_BRANCH[kind] ?? '');
  shown = kind;
  // only a study that gives its values in both pu and SI has a choice of units
  $('units').parentElement.hidden = !Object.values(set.fields).some(f => f.also);
  summary(set);
  return { set, busField: $('busShow').value, branchField: $('branchShow').value };
}

// fetches the study the controls point at, then shows it
async function chooseStudy() {
  const { model } = state;
  await model.fetchSet(model.setFor({ kind: $('kind').value, faultType: $('faultType').value, faultBus: $('faultBus').value }));
  update(readStudy(model));
}
for (const id of ['kind', 'faultType', 'faultBus']) $(id).addEventListener('change', () => chooseStudy().catch(fail));
$('busShow').addEventListener('change', () => update({ busField: $('busShow').value }));
$('branchShow').addEventListener('change', () => update({ branchField: $('branchShow').value }));
$('units').addEventListener('change', () => update({ units: $('units').value }));

// ---- zoom and pan: only the viewBox changes, but label sizes depend on the zoom, so a new zoom redraws the text ----
// at most once a frame, however many wheel events arrive in it
let waiting = false;
function relabel() {
  if (waiting || !state.model) return;
  waiting = true;
  requestAnimationFrame(() => {
    waiting = false;
    drawText(svg, state);
  });
}
let view = null, from = null, moved = false;
const apply = () => {
  svg.setAttribute('viewBox', view.join(' '));
  const scale = +(1 / svg.getScreenCTM().a).toFixed(3);       // drawing units per screen pixel
  if (scale !== state.scale) {
    state.scale = scale;
    relabel();
  }
};
const at = e => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());

// the whole diagram, centred in the room to the right of the summary and legend, at its natural size if that is larger
function home() {
  const box = svg.querySelector('.layer-network').getBBox(), margin = 30;
  const covered = Math.max($('info').getBoundingClientRect().right, $('legend').getBoundingClientRect().right)
    - svg.getBoundingClientRect().left;
  const free = svg.clientWidth - covered;
  const width = box.width + 2 * margin, height = box.height + 2 * margin;
  const scale = Math.max(width / free, height / svg.clientHeight, 1);       // drawing units per screen pixel
  const w = svg.clientWidth * scale, h = svg.clientHeight * scale;
  view = [box.x - margin - covered * scale - (free * scale - width) / 2, box.y - margin - (h - height) / 2, w, h];
  svg.setAttribute('viewBox', view.join(' '));
  state.opening = +(1 / svg.getScreenCTM().a).toFixed(3);       // what zooming is measured from
  relabel();
  apply();
}

svg.addEventListener('wheel', e => {
  e.preventDefault();
  // in proportion to the scroll, about 13 % for one notch of a mouse wheel; a touchpad's small steps zoom gently
  const pixels = e.deltaMode === 1 ? 33 * e.deltaY : e.deltaY;      // some browsers count lines
  const p = at(e), s = Math.exp(0.0012 * Math.max(-100, Math.min(100, pixels)));
  view = [p.x - (p.x - view[0]) * s, p.y - (p.y - view[1]) * s, view[2] * s, view[3] * s];
  apply();
}, { passive: false });
svg.addEventListener('pointerdown', e => { from = { p: at(e), x: e.clientX, y: e.clientY }; moved = false; });
window.addEventListener('pointerup', () => { from = null; });
svg.addEventListener('pointermove', e => {
  if (!from || (!moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 4)) return;
  moved = true;
  const p = at(e);
  view = [view[0] - (p.x - from.p.x), view[1] - (p.y - from.p.y), view[2], view[3]];
  apply();
  if (state.model.network.buses.length > LARGE) relabel();
});
svg.addEventListener('click', e => { if (moved) e.stopPropagation(); }, true);     // a drag is not a click
svg.addEventListener('dblclick', home);

// ---- loading ----
const fail = e => { $('status').textContent = `Could not load: ${e.message}. Serve this folder over http (see README.md).`; };

async function openCase(id) {
  const model = await loadCase(id);
  shown = null;
  options($('kind'), model.kinds.map(k => [k, KIND_NAMES[k] ?? k]));
  options($('faultType'), model.faultTypes.map(t => [t, t]));
  options($('faultBus'), model.faultBuses.map(b => [b, `bus ${busNumber(b)}`]));
  update({ model, selected: null, pinned: new Set(), ...readStudy(model) });
  home();
}

$('case').addEventListener('change', () => openCase($('case').value).catch(fail));
// labels are drawn in their font, so it is waited for
document.fonts.load('12px Workbench').catch(() => {}).then(loadCases).then(cases => {
  options($('case'), cases.map(c => [c.id, c.name]));
  $('caseBox').hidden = cases.length < 2;
  return openCase(cases[0].id);
}).catch(fail);
