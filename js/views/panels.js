// The panels that say what is on the page: the study's summary, the selected element's card, the tooltip of the element under the
// pointer, and the legend. Each is written from the state and redrawn after a change; they touch only their own parts of the page.
//
// mountPanels({ svg, state, update, faultAt }) -> { summary, details, legend }
//   svg       the diagram, whose pointer moves raise the tooltip
//   state     the page's state (core/store.js)
//   update    changes the state and redraws the page
//   faultAt   shows the fault at a bus ("Fault here" on the card)
import { valueTables } from '../core/values.js?v=036d00b';
import { attached, describe } from '../core/attach.js?v=036d00b';
import { strip } from '../waves/spark.js?v=036d00b';
import { scaleFor, gradient, along } from '../diagram/colours.js?v=036d00b';
import { LEVEL, ISLAND, AT_LIMIT } from '../diagram/draw.js?v=036d00b';
import { make, table, heading, tablesOf } from './dom.js?v=036d00b';

const $ = id => document.getElementById(id);

export function mountPanels({ svg, state, update, faultAt }) {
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
    const type = state.study.faultType;
    if (model.faultBuses('shortcircuit', type).includes(selected) && set.fault?.bus !== selected) {
      const button = make('button', host, '', 'Fault here');
      button.type = 'button';
      button.title = `Show the ${type} fault at this bus`;
      button.addEventListener('click', () => faultAt(selected));
    }
    // the waveforms of this element in the study, and of what is connected to it
    const found = attached(set, model.network, selected);
    if (found.length) {
      const button = make('button', host, '', 'Waveforms');
      button.type = 'button';
      button.title = `${describe(found)}: shown on the Waveforms page`;
      button.addEventListener('click', () => update({ tab: 'waves', wavesScope: 'element' }));
      strip(host, set, model, selected, () => update({ tab: 'waves', wavesScope: 'element' }));       // a click on one opens the page too
    }
    const dismiss = make('button', host, 'dismiss', 'Close');       // for a small screen, where the card covers the map
    dismiss.type = 'button';
    dismiss.addEventListener('click', () => update({ selected: null }));
  }

  // the values of the element under the pointer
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
      strip(tip, state.set, state.model, id);       // the waveforms of the element, small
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
      // by voltage level: the AC levels, then the DC ones (per pole), then each DC grid with its size and the converter that holds its voltage
      const levelRows = [...model.levels].map(([kV, colour]) => ['Level', `${kV} kV`, colour]);
      const dcRows = [...model.dcLevels].map(([kV, colour]) => ['DC level', `${kV} kV per pole`, colour]);
      const gridRows = model.dcGrids.map(g => [`DC grid ${g.grid}`,
        `${g.buses} buses, ${g.cables} cables, ${g.converters} converters${g.slack ? `, slack at bus ${g.slack}` : ''}`, '']);
      table(host, busField === LEVEL ? [...levelRows, ...dcRows, ...gridRows]
        : [...model.groups.values()].map(g => [g.label, g.detail, g.colour]));
      // the third cell is the swatch
      for (const cell of host.querySelectorAll('td.unit')) {
        cell.style.background = cell.textContent;
        cell.textContent = '';
      }
    } else if (busField) {
      const scale = scaleFor(model, set, busField);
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
    // the converters' shading, where the study says anything about their limits
    const convValues = model.network.injections.filter(i => i.kind === 'conv').map(i => set.values?.[i.id]);
    if (convValues.some(x => x?.limiter !== undefined || x?.loading !== undefined)) {
      rows.push(['Converters', convValues.some(x => x?.limiter !== undefined) ? 'Shaded: current limiter active' : `Shaded: current at ${AT_LIMIT} % of its limit or more`]);
    }
    if (convValues.some(x => x?.clamp !== undefined)) rows.push(['', 'Outlined: voltage clamp active']);
    const body = table(host, rows);
    // the fault's current is written in the colour of its row
    if (set.fault) body.rows[rows.length - 1].classList.add('fault-row');
  }

  return { summary, details, legend };
}
