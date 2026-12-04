// netview shows the values in data.json on the drawing; it solves and converts nothing. See schema.md.
// This file is the page's glue: the state, what follows a change, opening a case, the address, reset and (on a local server) edit mode.
// Everything else is in a module of js/views/ (controls, panels, notes, shell, wavesPage) or js/diagram/ (viewport), which this file mounts.
import { loadCases, loadCase } from './core/data.js?v=31f966f';
import { study } from './core/studies.js?v=31f966f';
import { draw, drawText } from './diagram/draw.js?v=31f966f';
import { encode, decode } from './core/persist.js?v=31f966f';
import { createStore } from './core/store.js?v=31f966f';
import { resolveStudy } from './core/selection.js?v=31f966f';
import { createViewport } from './diagram/viewport.js?v=31f966f';
import { mountPanels } from './views/panels.js?v=31f966f';
import { mountControls } from './views/controls.js?v=31f966f';
import { mountNotes } from './views/notes.js?v=31f966f';
import { mountShell } from './views/shell.js?v=31f966f';
import { mountWavesPage } from './views/wavesPage.js?v=31f966f';
import { mountSweep } from './views/sweep.js?v=31f966f';
import { mountCompare } from './views/compare.js?v=31f966f';
import { mountPanelTabs } from './views/panelTabs.js?v=31f966f';
import { mountHelpMenu } from './views/helpMenu.js?v=31f966f';

const $ = id => document.getElementById(id);
const svg = $('net');
const small = matchMedia('(max-width: 900px)');       // the layout for a phone or a small tablet (netview.css, "small screens")

// study: which study is chosen ({ kind, run, faultType, faultOrder, faultBus }, core/selection.js); the boxes of the controls show it
const store = createStore({ model: null, set: null, study: {}, busField: '', branchField: '', units: 'pu', selected: null, pinned: new Set(), scale: 1, opening: 1, tab: 'map', wavesScope: 'all', compare: null });
const state = store.state;
const update = patch => store.set(patch);
store.on(render);

// everything on the page that follows the state, redrawn after a change
function render(patch) {
  if (!state.model) return;
  if (patch.set) notes.refresh();       // a new study has its own conventions
  draw(svg, state, pick);
  if (state.editing) editor.drawHandles(svg, state.scale);
  panels.legend();
  panels.details();
  shell.where();
  wavesPage.render();
  sweep.sync();
  compare.sync();
  panelTabs.sync();
  save();
}

// clicking an element lists its values; a bus is also pinned, keeping its label on the diagram until clicked again
function pick(selected) {
  if (state.editing) return;       // a click in edit mode is for the handles
  if (state.model.isBus(selected) && !state.pinned.delete(selected)) state.pinned.add(selected);
  update({ selected });
}

// ---- the views, each in js/views/ or js/diagram/; what one needs of another it is given here, as a function called when wanted ----
const panels = mountPanels({ svg, state, update, faultAt: bus => controls.faultAt(bus) });
const controls = mountControls({ state, update, summary: panels.summary, fail: e => shell.fail(e) });
const wavesPage = mountWavesPage({ state, update });
const sweep = mountSweep({ state, update });
const compare = mountCompare({ state, update });
const panelTabs = mountPanelTabs({ state });
mountHelpMenu();
const notes = mountNotes({ state, closeDoors: () => shell.closeDoors() });
const viewport = createViewport({
  svg, state,
  isSmall: () => small.matches,
  // the room the boxes take on the left, which a small screen has none of: its cards are shut until asked for
  covered: () => (small.matches ? 0 : Math.max($('info').getBoundingClientRect().right, $('legend').getBoundingClientRect().right) - svg.getBoundingClientRect().left),
  relabel: () => drawText(svg, state),
  scaled: scale => { if (state.editing) editor.drawHandles(svg, scale); },
  changed: () => save(),
  edit: {
    // a press on a handle in edit mode moves what it holds, and the view stays
    grab: (e, p) => {
      const handle = state.editing && e.target.closest?.('[data-handle]');
      if (handle) editor.startDrag(handle, p);
      return Boolean(handle);
    },
    // a double click in edit mode: on a bend takes it out, on a line puts one there, on a handle nothing; elsewhere the view goes home
    dblclick: (e, p) => {
      if (!state.editing) return false;
      if (editor.doubleClick(e.target, p)) redrawEdit();
      else if (!e.target.closest?.('[data-handle]')) return false;
      return true;
    },
  },
});
const shell = mountShell({ svg, state, small, notes, home: () => viewport.home() });


// ---- the address keeps what is being looked at, so a refresh comes back to it ----
// written a moment after the last change: a drag or a wheel turn changes it many times, and opening a case passes through
// half-set states
let saving;
function save() {
  clearTimeout(saving);
  saving = setTimeout(() => {
    if (!state.model || !viewport.view()) return;
    const [x, y, w, h] = viewport.view();
    const here = encode({
      case: $('case').value, study: state.study.kind, run: study(state.study.kind).runs ? state.study.run : undefined, fault: state.study.faultType, at: state.study.faultBus, order: state.study.faultOrder,
      bus: state.busField, branch: state.branchField, units: state.units, pin: [...state.pinned], sel: state.selected ?? undefined,
      tab: state.tab === 'waves' ? 'waves' : undefined, scope: state.wavesScope === 'element' ? 'element' : undefined,
      zoom: [state.opening / state.scale, x + w / 2, y + h / 2],
    });
    history.replaceState(null, '', `#${here}`);
  }, 200);
}

// ---- reset: back to what a first visit shows, in the theme too ----
let caseIds = [];
$('reset').addEventListener('click', () => {
  $('units').value = 'pu';
  notes.show('latest');       // what is new, once the page is back to its first look
  const sameCase = $('case').value === caseIds[0];       // the view then glides back rather than jumping
  $('case').value = caseIds[0];
  shell.paint('light', true);
  openCase(caseIds[0], {}, sameCase).catch(shell.fail);
});

// ---- loading: "saved" is what the address held; each part is used only if this case has it, and otherwise the defaults stand ----
async function openCase(id, saved = {}, glide = false) {
  const model = await loadCase(id);
  if (state.editing) await setEditing(false, true);       // another case is not edited with this one's layout
  controls.forget();
  state.study = resolveStudy(model, { kind: saved.study, run: saved.run, faultType: saved.fault, faultOrder: saved.order, faultBus: saved.at });
  controls.sync(model);
  await model.fetchSet(model.setFor(state.study));
  const chosen = controls.restore(saved, controls.read(model));
  update({
    model, ...chosen, selected: model.has(saved.sel) ? saved.sel : null, tab: saved.tab === 'waves' ? 'waves' : 'map', wavesScope: saved.scope === 'element' ? 'element' : 'all',
    pinned: new Set((saved.pin ?? []).filter(model.isBus)),
  });
  viewport.home(glide);
  if (saved.zoom) viewport.zoomTo(saved.zoom);
}

$('case').addEventListener('change', () => openCase($('case').value).catch(shell.fail));
// labels are drawn in their font, so it is waited for
document.fonts.load("11px 'Departure Mono'").catch(() => {}).then(loadCases).then(cases => {
  caseIds = cases.map(c => c.id);
  controls.options($('case'), cases.map(c => [c.id, c.name]));
  $('caseBox').hidden = cases.length < 2;
  const saved = decode(location.hash);
  const id = cases.some(c => c.id === saved.case) ? saved.case : cases[0].id;
  $('case').value = id;
  return openCase(id, saved);
}).catch(shell.fail);
