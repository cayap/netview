// netview shows the values in data.json on the drawing; it solves and converts nothing. See schema.md.
// This file holds what is being looked at and everything around the diagram: controls, legend, details, zoom and pan.
import { loadCases, loadCase, busNumber } from './data.js?v=f488460';
import { draw, drawText, LEVEL, ISLAND } from './draw.js?v=f488460';
import { encode, decode } from './persist.js?v=f488460';
import { scaleFor, gradient, along } from './colours.js?v=f488460';
import { buildReference } from './reference.js?v=f488460';
import { valueTables } from './values.js?v=f488460';
import { conventions } from './conventions.js?v=f488460';
import { CHANGELOG } from './changelog.js?v=f488460';

const $ = id => document.getElementById(id);
const svg = $('net');
const small = matchMedia('(max-width: 900px)');       // the layout for a phone or a small tablet (netview.css, "small screens")
const state = { model: null, set: null, busField: '', branchField: '', units: 'pu', selected: null, pinned: new Set(), scale: 1, opening: 1 };

function update(patch) {
  Object.assign(state, patch);
  if (!state.model) return;
  if (patch.set) buildNotes();       // a new study has its own conventions
  draw(svg, state, pick);
  if (state.editing) editor.drawHandles(svg, state.scale);
  legend();
  details();
  where();
  save();
}

// where the page is, in one line for the top bar of a small screen: the case, the study and the fault
function where() {
  const text = id => $(id).selectedOptions[0]?.textContent ?? '';
  // a fault is a short circuit, so it is named by its type and bus alone
  const study = $('kind').value === 'shortcircuit' ? `${$('faultType').value} at ${text('faultBus').split('  ')[0]}` : text('kind');
  $('where').textContent = `${text('case')} \u00b7 ${study}`;
}

// ---- legend and details ----
// clicking an element lists its values; a bus is also pinned, keeping its label on the diagram until clicked again
function pick(selected) {
  if (state.editing) return;       // a click in edit mode is for the handles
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
  return body;
}
const heading = (parent, text) => make('h2', parent, '', text);

// the tables of values.js: rows of [text, class] cells, under a heading row of letters where there is one
function tablesOf(parent, tables) {
  for (const { header, rows } of tables) {
    const body = make('table', parent);
    for (const cells of header ? [header, ...rows] : rows) {
      const tr = body.insertRow();
      for (const [text, className] of cells) make('td', tr, className, text);
    }
  }
}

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

// the selected element: its quantities, as values.js sets them out
const HINT = $('details').textContent;      // what the panel says while nothing is selected
function details() {
  const { model, set, selected } = state;
  const host = $('details');
  document.body.dataset.selection = selected ? 'some' : 'none';       // a small screen shows the card only when there is one
  if (!selected) {
    host.textContent = HINT;
    return;
  }
  host.replaceChildren();
  heading(host, model.nameOf(selected));
  tablesOf(host, [...valueTables(set, selected), ...model.facts(selected)]);
  // a bus that can be faulted, and is not the faulted one, has a button for the fault there, from a power flow too
  const type = $('faultType').value;
  if (model.faultBuses(type).includes(selected) && set.fault?.bus !== selected) {
    const button = make('button', host, '', 'Fault here');
    button.type = 'button';
    button.title = `Show the ${type} fault at this bus`;
    button.addEventListener('click', () => faultAt(selected));
  }
  const dismiss = make('button', host, 'dismiss', 'Close');       // for a small screen, where the card covers the map
  dismiss.type = 'button';
  dismiss.addEventListener('click', () => update({ selected: null }));
}

// ---- the values of the element under the pointer ----
function hover(e) {
  const tip = $('tip');
  if (state.editing) { tip.hidden = true; return; }
  const id = e.buttons ? undefined : e.target.closest?.('[data-id]')?.dataset.id;     // not while dragging
  tip.hidden = !id;
  if (!id) return;
  if (tip.dataset.of !== `${id} ${state.set.name}`) {
    tip.dataset.of = `${id} ${state.set.name}`;
    tip.replaceChildren();
    heading(tip, state.model.nameOf(id));
    tablesOf(tip, valueTables(state.set, id));
  }
  // beside the pointer, turned back from the window's right and bottom edges
  const { offsetWidth: w, offsetHeight: h } = tip;
  tip.style.left = `${e.clientX + 14 + w > innerWidth ? e.clientX - 14 - w : e.clientX + 14}px`;
  tip.style.top = `${e.clientY + 14 + h > innerHeight ? e.clientY - 14 - h : e.clientY + 14}px`;
}
svg.addEventListener('pointermove', hover);
svg.addEventListener('pointerleave', () => { $('tip').hidden = true; });

// What the colours, numbers, arrows and fault mark on the diagram mean, and nothing about how to use the page.
function legend() {
  const { model, set, busField, branchField, units } = state;
  const host = $('legend');
  host.replaceChildren();
  const names = members => members.map(f => f.split('.').pop()).join(', ');
  const rows = [];
  if (busField === LEVEL || busField === ISLAND) {
    table(host, busField === LEVEL ? [...state.model.levels].map(([kV, colour]) => ['Level', `${kV} kV`, colour])
      : [...state.model.groups.values()].map(g => [g.label, g.detail, g.colour]));
    // the third cell is the swatch
    for (const cell of host.querySelectorAll('td.unit')) {
      cell.style.background = cell.textContent;
      cell.textContent = '';
    }
  } else if (busField) {
    const scale = scaleFor(state.model, set, busField);
    const { label, unit, digits } = set.fields[busField];
    table(host, [['Bus colour', label, unit]]);
    const bar = make('div', host, scale.ticks ? 'scale ticked' : 'scale');
    make('span', bar, '', scale.low.toFixed(digits));
    const ramp = make('span', bar, 'ramp');
    ramp.style.background = gradient(scale);
    // the values that matter, marked under the bar
    for (const value of scale.ticks ?? []) {
      const tick = make('span', ramp, 'tick', value.toFixed(1));
      tick.style.left = `${along(scale, value)}%`;
    }
    make('span', bar, '', scale.high.toFixed(digits));
    make('div', host, 'note', scale.note);
    // the numbers beside the buses are in the unit asked for, which may not be the scale's
    const shown = set.fields[model.shownField(set, busField, units)].unit;
    if (shown !== unit) make('div', host, 'note', `The numbers beside the buses are in ${shown}`);
  }
  if (branchField) {
    const { label, arrow, arrowLabel, stack } = set.fields[branchField];
    rows.push(['Branch', stack ? `Current, ${names(stack)}` : label, set.fields[model.shownField(set, branchField, units)].unit]);
    if (arrow) rows.push(['Arrows', `Direction of ${arrowLabel ?? set.fields[arrow === true ? branchField : arrow].label}`]);
    rows.push(['Width', 'Size of the quantity']);
  }
  if (busField === 'inj') rows.push(['Symbols', 'P at generators, loads']);
  if (set.fault) rows.push(['Fault', 'Faulted bus and its current']);
  const body = table(host, rows);
  // the fault's current is written in the colour of its row
  if (set.fault) body.rows[rows.length - 1].classList.add('fault-row');
}

// ---- controls ----
const KIND_NAMES = { powerflow: 'Power flow', shortcircuit: 'Short circuit' };

function options(select, list) {
  const before = select.value;
  select.replaceChildren(...list.map(([value, text]) => new Option(text, value)));
  if (list.some(([value]) => value === before)) select.value = before;
}

// "No display" or one of the study's fields on the buses or branches. A new study starts with its defaults: a power flow shows
// voltage and angle on the buses and P on the branches; a fault the lowest phase voltage (its first field) and the largest phase
// current.
const DEFAULT_BRANCH = { powerflow: 'P', shortcircuit: 'I.max' };
const DEFAULT_BUS = { powerflow: 'V+angle' };       // a study not listed starts on its first field
let shown = null;           // the study the two boxes were filled for

function showOptions(select, set, fields, wanted, model) {
  const extra = select.id === 'busShow' ? [new Option('Voltage level', LEVEL), ...(model?.hasGroups ? [new Option('AC island and DC grid', ISLAND)] : [])] : [];
  select.replaceChildren(new Option('No display', ''), ...fields.map(f => new Option(set.fields[f].choice ?? set.fields[f].label, f)), ...extra);
  select.value = wanted;
}

// the study the controls point at
function readStudy(model) {
  const kind = $('kind').value;
  $('faultTypeBox').hidden = $('faultBusBox').hidden = $('faultStep').hidden = $('barStep').hidden = kind !== 'shortcircuit';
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
  const buses = model.busFields(set), first = buses.includes(DEFAULT_BUS[kind]) ? DEFAULT_BUS[kind] : buses[0];
  showOptions($('busShow'), set, buses, same ? $('busShow').value : first, model);
  showOptions($('branchShow'), set, model.branchFields(set), same ? $('branchShow').value : DEFAULT_BRANCH[kind] ?? '', model);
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
// the buses offered are those with a solution for the type of fault, in the order asked for; in order of severity each is
// given with its fault current
function faultBuses(model) {
  const type = $('faultType').value, order = $('faultOrder').value;
  options($('faultBus'), model.faultBuses(type, order).map(bus => {
    const current = model.faultCurrent(type, bus);
    return [bus, `bus ${busNumber(bus)}${order === 'severity' && current !== undefined ? `  ${current.toFixed(1)} kA` : ''}`];
  }));
}
for (const id of ['kind', 'faultType', 'faultOrder', 'faultBus']) {
  $(id).addEventListener('change', () => {
    if (id === 'faultType' || id === 'faultOrder') faultBuses(state.model);
    chooseStudy().catch(fail);
  });
}

// the fault at this bus, at the type of fault chosen; from a power flow too
function faultAt(bus) {
  $('kind').value = 'shortcircuit';
  faultBuses(state.model);
  $('faultBus').value = bus;
  chooseStudy().catch(fail);
}

// to the previous or next fault in the order the list is in, round the end
function stepFault(way) {
  const buses = [...$('faultBus').options].map(o => o.value);
  if (buses.length < 2) return;
  $('faultBus').value = buses[(buses.indexOf($('faultBus').value) + way + buses.length) % buses.length];
  chooseStudy().catch(fail);
}
$('faultPrev').addEventListener('click', () => stepFault(-1));
$('faultNext').addEventListener('click', () => stepFault(1));
document.addEventListener('keydown', e => {
  const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName);
  if ($('kind').value !== 'shortcircuit' || typing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  stepFault(e.key === 'ArrowRight' ? 1 : -1);
});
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
    if (state.editing) editor.drawHandles(svg, scale);
  }
  save();
};
const atXY = (x, y) => new DOMPoint(x, y).matrixTransform(svg.getScreenCTM().inverse());
const at = e => atXY(e.clientX, e.clientY);

// the whole diagram, centred in the room to the right of the summary and legend, at its natural size if that is larger
function home(glide = false) {
  // the margin is more on a small screen, where the labels beyond the drawing would otherwise be cut off at the edge
  const box = svg.querySelector('.layer-network').getBBox(), margin = small.matches ? 90 : 30;
  // the room the boxes take on the left, which a small screen has none of: its cards are shut until asked for
  const covered = small.matches ? 0 : Math.max($('info').getBoundingClientRect().right, $('legend').getBoundingClientRect().right)
    - svg.getBoundingClientRect().left;
  const free = svg.clientWidth - covered;
  const width = box.width + 2 * margin, height = box.height + 2 * margin;
  const scale = Math.max(width / free, height / svg.clientHeight, 1);       // drawing units per screen pixel
  const w = svg.clientWidth * scale, h = svg.clientHeight * scale;
  const target = [box.x - margin - covered * scale - (free * scale - width) / 2, box.y - margin - (h - height) / 2, w, h];
  state.opening = +scale.toFixed(3);       // what zooming is measured from
  if (glide && !calm()) return glideTo(target);
  glides++;
  view = target;
  svg.setAttribute('viewBox', view.join(' '));
  relabel();
  apply();
}

// Moves the view to "target" over a quarter of a second, easing out; any wheel turn, drag or other move of the view ends it.
// Not at all for readers who ask for less motion.
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let glides = 0;
function glideTo(target) {
  const start = view, began = performance.now(), mine = ++glides;
  const step = now => {
    if (mine !== glides) return;
    const t = Math.min(1, (now - began) / 250), eased = 1 - (1 - t) ** 3;
    view = t < 1 ? start.map((v, k) => v + (target[k] - v) * eased) : target;
    apply();
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

svg.addEventListener('wheel', e => {
  e.preventDefault();
  // in proportion to the scroll, about 13 % for one notch of a mouse wheel; a touchpad's small steps zoom gently
  const pixels = e.deltaMode === 1 ? 33 * e.deltaY : e.deltaY;      // some browsers count lines
  const p = at(e), s = Math.exp(0.0012 * Math.max(-100, Math.min(100, pixels)));
  glides++;
  view = [p.x - (p.x - view[0]) * s, p.y - (p.y - view[1]) * s, view[2] * s, view[3] * s];
  apply();
}, { passive: false });
// Fingers: one drags the view, two pinch it, zooming about their centre and following it as they move. The pointers down are
// kept in "fingers"; "pinch" is the distance and centre of two of them at the last move.
const fingers = new Map();
let pinch = null;
const measure = () => {
  const [[x1, y1], [x2, y2]] = [...fingers.values()];
  return { distance: Math.hypot(x2 - x1, y2 - y1), x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
};
function pinchMove() {
  const now = measure();
  if (now.distance < 1 || pinch.distance < 1) return;
  const ratio = pinch.distance / now.distance, before = atXY(pinch.x, pinch.y);       // fingers apart, view smaller
  view = [before.x - (before.x - view[0]) * ratio, before.y - (before.y - view[1]) * ratio, view[2] * ratio, view[3] * ratio];
  apply();
  const after = atXY(now.x, now.y);       // where the old centre of the fingers has gone: bring it under the new one
  view = [view[0] + before.x - after.x, view[1] + before.y - after.y, view[2], view[3]];
  apply();
  pinch = now;
}
svg.addEventListener('pointerdown', e => {
  const handle = state.editing && e.target.closest?.('[data-handle]');
  if (handle) {       // a handle is taken: edit mode moves what it holds, and the view stays
    glides++;
    editor.startDrag(handle, at(e));
    return;
  }
  glides++;
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size === 2) {
    pinch = measure();
    from = null;
    moved = true;       // what follows is not a tap
    return;
  }
  from = { p: at(e), x: e.clientX, y: e.clientY };
  moved = false;
});
// a finger up: if one is left it carries on dragging from where it is, rather than jumping
const release = e => {
  fingers.delete(e.pointerId);
  pinch = null;
  const [rest] = [...fingers.values()];
  from = rest ? { p: atXY(rest[0], rest[1]), x: rest[0], y: rest[1] } : null;
  if (rest) moved = true;
};
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);
svg.addEventListener('pointermove', e => {
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinch && fingers.size === 2) {
    pinchMove();
    return;
  }
  if (!from || (!moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 4)) return;
  moved = true;
  const p = at(e);
  view = [view[0] - (p.x - from.p.x), view[1] - (p.y - from.p.y), view[2], view[3]];
  apply();
});
svg.addEventListener('click', e => { if (moved) e.stopPropagation(); }, true);     // a drag is not a click
svg.addEventListener('dblclick', e => {
  if (state.editing) {       // on a bend, takes it out; on a line, puts one there; on a handle, nothing; elsewhere, home
    if (editor.doubleClick(e.target, at(e))) redrawEdit();
    else if (!e.target.closest?.('[data-handle]')) home(true);
    return;
  }
  home(true);
});

// a saved zoom: how far in from the opening view, about a centre; so it suits a window of another size
function zoomTo([z, x, y]) {
  const scale = state.opening / z, w = svg.clientWidth * scale, h = svg.clientHeight * scale;
  glides++;
  view = [x - w / 2, y - h / 2, w, h];
  apply();
}

// ---- theme: only the colours in netview.css change, so nothing is redrawn, and they fade; the choice is remembered ----
// the themes the button goes round, in order. netview.css still holds "gruvbox" and "rosepine"; to bring them back, add
// gruvbox: 'Gruvbox light' and rosepine: 'Rosé Pine' here. A saved choice not listed falls back to light.
const THEMES = { light: 'light', green: 'retro green' };
const following = theme => Object.keys(THEMES)[(Object.keys(THEMES).indexOf(theme) + 1) % Object.keys(THEMES).length];
let fading;
function paint(theme, fade = false) {
  if (fade && !calm()) {
    // the stylesheet fades colours only while this is on, so that hovering and drawing stay instant
    document.documentElement.classList.add('fading');
    clearTimeout(fading);
    fading = setTimeout(() => document.documentElement.classList.remove('fading'), 300);
  }
  document.documentElement.dataset.theme = theme;
  $('theme').title = `Switch to the ${THEMES[following(theme)]} theme`;
  localStorage.setItem('netview.theme', theme);
}
$('theme').addEventListener('click', () => paint(following(document.documentElement.dataset.theme), true));
const kept = localStorage.getItem('netview.theme');
paint(Object.hasOwn(THEMES, kept) ? kept : 'light');


// ---- the address keeps what is being looked at, so a refresh comes back to it ----
// written a moment after the last change: a drag or a wheel turn changes it many times, and opening a case passes through
// half-set states
let saving;
function save() {
  clearTimeout(saving);
  saving = setTimeout(() => {
    if (!state.model || !view) return;
    const [x, y, w, h] = view;
    const here = encode({
      case: $('case').value, study: $('kind').value, fault: $('faultType').value, at: $('faultBus').value, order: $('faultOrder').value,
      bus: state.busField, branch: state.branchField, units: state.units, pin: [...state.pinned], sel: state.selected ?? undefined,
      zoom: [state.opening / state.scale, x + w / 2, y + h / 2],
    });
    history.replaceState(null, '', `#${here}`);
  }, 200);
}

// ---- the panels over the lower right, the symbol reference and the help on pinning: shut until asked for, one at a time, and
// shut again by Esc or a reset ----
buildReference($('reference'));
// each panel, and the button that shows it; "latest", the note of what is new, has none and is shown by a reset
const PANELS = { reference: 'symbols', help: 'interactivity', notes: 'conventions', history: 'changelog', latest: null };

// the changelog: the latest version alone, for the note a reset shows, and every version for the changelog button
function buildChangelog() {
  const latest = $('latest'), [now] = CHANGELOG;
  heading(latest, `What's new in version ${now.version}`);
  make('div', latest, 'when', now.date);
  const items = make('ul', latest);
  for (const change of now.changes) make('li', items, '', change);
  const close = make('button', latest, '', 'Close');
  close.type = 'button';
  close.addEventListener('click', () => showPanel(null));
  const history = $('history');
  heading(history, 'Changelog');
  for (const { version, date, changes } of CHANGELOG) {
    make('h3', history, '', `Version ${version}, ${date}`);
    const entries = make('ul', history);
    for (const change of changes) make('li', entries, '', change);
  }
}
buildChangelog();

// the conventions of the study being looked at: its bases, reference bus and fault come from its data
function buildNotes() {
  const { model, set } = state;
  const host = $('notes');
  host.replaceChildren();
  heading(host, `Conventions: ${KIND_NAMES[set.kind] ?? set.kind}`);
  for (const { title, lines } of conventions(model.network, set, model.setFor({ kind: 'powerflow' }))) {
    make('h3', host, '', title);
    const list = make('ul', host);
    for (const line of lines) make('li', list, '', line);
  }
}

function showPanel(name) {
  if (name) closeDoors();
  for (const [panel, button] of Object.entries(PANELS)) {
    $(panel).hidden = panel !== name;
    if (button) $(button).setAttribute('aria-expanded', String(panel === name));
  }
}
for (const [panel, button] of Object.entries(PANELS)) if (button) $(button).addEventListener('click', () => showPanel($(panel).hidden ? panel : null));
document.addEventListener('keydown', e => { if (e.key === 'Escape') { showPanel(null); closeDoors(); } });

// ---- small screens: the diagram has the whole screen, and one door at a time opens a card over it ----
// Controls (on the top bar) lists the dropdowns; Summary and Legend show their box; Menu lists the buttons.
const DOORS = ['controlsToggle', 'chipSummary', 'chipLegend', 'chipMenu'];
function closeDoors() {
  for (const flag of ['controls', 'card', 'menu']) delete document.body.dataset[flag];
  for (const id of DOORS) $(id).setAttribute('aria-expanded', 'false');
}
function door(flag, value, button) {
  const wasOpen = document.body.dataset[flag] === value;
  closeDoors();
  showPanel(null);
  if (wasOpen) return;
  document.body.dataset[flag] = value;
  $(button).setAttribute('aria-expanded', 'true');
}
$('controlsToggle').addEventListener('click', () => door('controls', 'open', 'controlsToggle'));
$('chipSummary').addEventListener('click', () => door('card', 'summary', 'chipSummary'));
$('chipLegend').addEventListener('click', () => door('card', 'legend', 'chipLegend'));
$('chipMenu').addEventListener('click', () => door('menu', 'open', 'chipMenu'));
$('barPrev').addEventListener('click', () => stepFault(-1));
$('barNext').addEventListener('click', () => stepFault(1));
// a tap on the map, not a drag, puts the cards away
svg.addEventListener('click', () => { if (small.matches) { closeDoors(); showPanel(null); } });
small.addEventListener('change', () => { closeDoors(); if (state.model) home(); });

// ---- reset: back to what a first visit shows, in the theme too ----
let caseIds = [];
$('reset').addEventListener('click', () => {
  for (const id of ['kind', 'faultType', 'faultOrder', 'faultBus']) $(id).selectedIndex = 0;
  $('units').value = 'pu';
  showPanel('latest');       // what is new, once the page is back to its first look
  const sameCase = $('case').value === caseIds[0];       // the view then glides back rather than jumping
  $('case').value = caseIds[0];
  paint('light', true);
  openCase(caseIds[0], {}, sameCase).catch(fail);
});

// ---- loading ----
const fail = e => { $('status').textContent = `Could not load: ${e.message}. Serve this folder over http (see README.md).`; };

// "saved" is what the address held: each part is used only if this case has it, and otherwise the defaults stand
async function openCase(id, saved = {}, glide = false) {
  const model = await loadCase(id);
  if (state.editing) await setEditing(false, true);       // another case is not edited with this one's layout
  shown = null;
  const choose = (select, value) => {
    if (value !== undefined && [...select.options].some(o => o.value === value)) select.value = value;
  };
  options($('kind'), model.kinds.map(k => [k, KIND_NAMES[k] ?? k]));
  options($('faultType'), model.faultTypes.map(t => [t, t]));
  choose($('kind'), saved.study);
  choose($('faultType'), saved.fault);
  choose($('faultOrder'), saved.order);
  faultBuses(model);
  choose($('faultBus'), saved.at);
  await model.fetchSet(model.setFor({ kind: $('kind').value, faultType: $('faultType').value, faultBus: $('faultBus').value }));
  const study = readStudy(model);
  // a case with no solution has no boxes to set
  if (!study.set.failed) {
    choose($('busShow'), saved.bus);
    choose($('branchShow'), saved.branch);
    Object.assign(study, { busField: $('busShow').value, branchField: $('branchShow').value });
  }
  choose($('units'), saved.units);
  update({
    model, ...study, units: $('units').value, selected: model.has(saved.sel) ? saved.sel : null,
    pinned: new Set((saved.pin ?? []).filter(model.isBus)),
  });
  home(glide);
  if (saved.zoom) zoomTo(saved.zoom);
}

$('case').addEventListener('change', () => openCase($('case').value).catch(fail));
// labels are drawn in their font, so it is waited for
document.fonts.load("11px 'Departure Mono'").catch(() => {}).then(loadCases).then(cases => {
  caseIds = cases.map(c => c.id);
  options($('case'), cases.map(c => [c.id, c.name]));
  $('caseBox').hidden = cases.length < 2;
  const saved = decode(location.hash);
  const id = cases.some(c => c.id === saved.case) ? saved.case : cases[0].id;
  $('case').value = id;
  return openCase(id, saved);
}).catch(fail);
