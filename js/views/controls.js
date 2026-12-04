// The controls: the boxes that choose the study (kind, run, fault type, order and faulted bus), what is shown on the buses and branches,
// and the units, with the buttons and keys that step between faults. The state is the source of truth (state.study, busField,
// branchField, units); the boxes show it, and a change in one goes to the state through update(). Touches only the controls of the page.
//
// mountControls({ state, update, summary, fail }) -> { options, sync, read, forget, restore, faultAt, step }
//   state     the page's state (core/store.js): reads model, study, busField, branchField
//   update    changes the state and redraws the page
//   summary   shows a study's summary (the panel's)
//   fail      shows an error
import { busNumber } from '../core/data.js?v=31f966f';
import { study, studyName, isFaultKind } from '../core/studies.js?v=31f966f';
import { resolveStudy, faultKindOf } from '../core/selection.js?v=31f966f';
import { LEVEL, ISLAND, ERROR } from '../diagram/draw.js?v=31f966f';

const $ = id => document.getElementById(id);

// a box's list of [value, text], keeping its choice where the new list has it
export function options(select, list) {
  const before = select.value;
  select.replaceChildren(...list.map(([value, text]) => new Option(text, value)));
  if (list.some(([value]) => value === before)) select.value = before;
}

// "No display" or one of the study's fields on the buses or branches
function showOptions(select, set, fields, wanted, model) {
  const extra = select.id === 'busShow' ? [new Option('Voltage level', LEVEL), ...(model?.hasGroups ? [new Option('AC island and DC grid', ISLAND)] : []),
    ...(set.kind === 'pscad' ? [new Option('Error against sct', ERROR)] : [])] : [];
  select.replaceChildren(new Option('No display', ''), ...fields.map(f => new Option(set.fields[f].choice ?? set.fields[f].label, f)), ...extra);
  select.value = wanted;
}

// a PSCAD run's scenario (a run exported before it was written is a power flow), and what to call it in the Run box
const runScenario = r => (r?.scenario === 'fault' ? 'fault' : 'powerflow');
const runText = r => {
  const when = r.name.replace(/^PSCAD run /, ''), f = r.fault;
  return f ? `${f.type} at bus ${busNumber(f.bus)}${f.rf !== undefined ? `, ${f.rf} Ω` : ''}${r.config && r.config !== 'base' ? `, ${r.config}` : ''}  (${when})` : `${r.config && r.config !== 'base' ? `${r.config}  ` : ''}(${when})`;
};

export function mountControls({ state, update, summary, fail }) {
  // A new study starts with its defaults (core/studies.js): a power flow shows voltage and angle on the buses and P on the branches; a
  // fault the lowest phase voltage (its first field) and the largest phase current. Another fault of the same kind keeps what is shown.
  let shown = null;           // the kind of study the two boxes were filled for

  // the study boxes from the chosen study (state.study): what each offers, and its choice
  function sync(model) {
    const s = state.study;
    const fill = (id, list) => { options($(id), list); $(id).value = s[id]; };       // each box has the name of its choice
    fill('kind', model.kinds.map(k => [k, studyName(k)]));
    // a study of runs: the Scenario box (power flow or fault) says which runs the Run box lists; a run says what it is, not only when
    const all = model.runs(s.kind), scenario = runScenario(all.find(r => r.run === s.run));
    $('scenario').value = scenario;
    fill('run', all.filter(r => runScenario(r) === scenario).map(r => [r.run, runText(r)]));
    const fault = faultKindOf(s.kind);
    fill('faultType', model.faultTypes(fault).map(t => [t, t]));
    $('faultOrder').value = s.faultOrder;
    // the buses offered are those with a solution for the type of fault, in the order asked for; in order of severity each is given with its fault current
    fill('faultBus', model.faultBuses(fault, s.faultType, s.faultOrder).map(bus => {
      const current = model.faultCurrent(fault, s.faultType, bus);
      return [bus, `bus ${busNumber(bus)}${s.faultOrder === 'severity' && current !== undefined ? `  ${current.toFixed(1)} kA` : ''}`];
    }));
  }

  // the study the controls point at: which boxes are shown, what the bus and branch boxes offer, and the study's summary
  function read(model) {
    const kind = state.study.kind;
    $('faultTypeBox').hidden = $('faultBusBox').hidden = $('faultStep').hidden = $('barStep').hidden = !isFaultKind(kind);
    $('runBox').hidden = $('scenarioBox').hidden = $('rowPscad').hidden = !study(kind).runs;
    const set = model.setFor(state.study);
    // a case with no solution has nothing to show, and leaves the boxes as they were for the next one
    $('nosolution').hidden = !set.failed;
    for (const e of [$('busShow'), $('branchShow')]) e.parentElement.hidden = Boolean(set.failed);
    if (set.failed) {
      $('units').parentElement.hidden = true;
      summary(set);
      return { set, busField: '', branchField: '' };
    }
    const same = kind === shown;          // another fault of the same study keeps what is shown
    const buses = model.busFields(set), first = buses.includes(study(kind).defaultBus) ? study(kind).defaultBus : buses[0];
    showOptions($('busShow'), set, buses, same ? state.busField : first, model);
    showOptions($('branchShow'), set, model.branchFields(set), same ? state.branchField : study(kind).defaultBranch, model);
    shown = kind;
    // only a study that gives its values in both pu and SI has a choice of units
    $('units').parentElement.hidden = !Object.values(set.fields).some(f => f.also);
    summary(set);
    return { set, busField: $('busShow').value, branchField: $('branchShow').value };
  }

  // fetches the study the state points at, then shows it
  async function choose() {
    const { model } = state;
    await model.fetchSet(model.setFor(state.study));
    update(read(model));
  }

  // chooses another study (any of kind, run, faultType, faultOrder, faultBus), keeping the rest where the case has it, and shows it
  function setStudy(patch) {
    state.study = resolveStudy(state.model, { ...state.study, ...patch });
    sync(state.model);
    return choose();
  }

  // the fault at this bus, at the type of fault chosen; from a power flow too
  const faultAt = bus => setStudy({ kind: 'shortcircuit', faultBus: bus }).catch(fail);

  // to the previous or next fault in the order the list is in, round the end
  function step(way) {
    const s = state.study, buses = state.model.faultBuses(faultKindOf(s.kind), s.faultType, s.faultOrder);
    if (buses.length < 2) return;
    setStudy({ faultBus: buses[(buses.indexOf(s.faultBus) + way + buses.length) % buses.length] }).catch(fail);
  }

  // another scenario: its newest run
  $('scenario').addEventListener('change', () => {
    const run = state.model.runs(state.study.kind).filter(r => runScenario(r) === $('scenario').value).at(-1);
    if (run) setStudy({ run: run.run }).catch(fail); else sync(state.model);
  });
  for (const id of ['kind', 'run', 'faultType', 'faultOrder', 'faultBus']) {
    $(id).addEventListener('change', () => setStudy({ [id]: $(id).value }).catch(fail));
  }
  for (const [id, way] of [['faultPrev', -1], ['faultNext', 1], ['barPrev', -1], ['barNext', 1]]) $(id).addEventListener('click', () => step(way));
  document.addEventListener('keydown', e => {
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName);
    if (!isFaultKind(state.study.kind) || typing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    step(e.key === 'ArrowRight' ? 1 : -1);
  });
  $('busShow').addEventListener('change', () => update({ busField: $('busShow').value }));
  $('branchShow').addEventListener('change', () => update({ branchField: $('branchShow').value }));
  $('units').addEventListener('change', () => update({ units: $('units').value }));

  return {
    options, sync, read, faultAt, step,
    // another case: nothing is kept from the study before it
    forget() { shown = null; },
    // what the address held for the bus and branch boxes and the units, each used only if the box offers it; adds them to `chosen` (the
    // result of read) as busField, branchField and units
    restore(saved, chosen) {
      const pick = (select, value) => { if (value !== undefined && [...select.options].some(o => o.value === value)) select.value = value; };
      if (!chosen.set.failed) {
        pick($('busShow'), saved.bus);
        pick($('branchShow'), saved.branch);
        Object.assign(chosen, { busField: $('busShow').value, branchField: $('branchShow').value });
      }
      pick($('units'), saved.units);
      chosen.units = $('units').value;
      return chosen;
    },
  };
}
