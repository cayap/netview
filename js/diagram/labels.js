// What the text on the diagram says: bus numbers and values, line values with their arrows, and the fault current. Lists
// items in the order they are drawn; where they go is place.js's to say. Never touches the page.
//
//   { kind: 'text', role, size, spot, lines, tier, weight, held?, ...geometry }
//     role is the CSS class; size and spot are keys of place.js; a line's value may carry arrow: { points, symbol, way }, way
//     being the signed value that gives the direction. tier says how soon it is placed (0 always shown, 1 numbers, 2 bus
//     values, 3 line values); weight, 0 to 1, orders a tier by how much the study's value stands out.
import { busNumber } from '../core/data.js?v=31f966f';
import { errorMaker, counterpart, MARKS } from '../core/error.js?v=31f966f';

// a stacked field writes its members one under another, each led by its name (a phase, or V0, V1, V2)

// the text of the buses and branches for what is chosen to be shown
// how much a value stands out among its field's: a bus's by its distance from the mean (the lowest and highest voltage first),
// a line's by its size (the largest flow first). A stacked field is taken at its largest member.
function standing(set, ids, field, centred) {
  const value = id => {
    const v = set.values[id]?.[field];
    if (v !== undefined) return v;
    const members = set.fields[field]?.stack?.map(f => set.values[id]?.[f]).filter(m => m !== undefined);
    return members?.length ? Math.max(...members.map(Math.abs)) : undefined;
  };
  const list = ids.map(value).filter(v => v !== undefined);
  const mean = centred && list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;
  const top = Math.max(0, ...list.map(v => Math.abs(v - mean)));
  return id => { const v = value(id); return v === undefined || top === 0 ? 0 : Math.abs(v - mean) / top; };
}

export function labels({ model, set, busField, branchField, units, pinned, pinField, selected, compare }) {
  const { network, drawing } = model;
  // a value with the same quantity of the compared set beside it ("PSCAD | other"); a set that has no value there gives the plain value
  const stacked = (id, members, plain) => members.map(f => `${plain ? '' : `${f.split('.').pop()} `}${both(id, f)}`);
  const both = (id, field) => {
    const own = model.label(set, id, field, units), name = compare?.values && counterpart(compare, field);
    const other = name && own !== undefined ? model.label(compare, id, name, units) : undefined;
    return other === undefined ? own : `${own} | ${other}`;
  };
  // the error mark beside a compared label: of the first quantity it shows (a stack's first), against the other set's
  const errFor = MARKS ? errorMaker(set, compare) : () => undefined;
  const items = [];
  const text = (role, size, spot, lines, geometry, tier, weight, held) => items.push({ kind: 'text', role, size, spot, lines, tier, weight, held, ...geometry });
  const busWeight = busField ? standing(set, network.buses.map(b => b.id), busField, true) : () => 0;

  for (const b of network.buses) {
    const { bar, label } = drawing.buses[b.id];
    const held = pinned.has(b.id);
    text('number', 'number', 'busNumber', busNumber(b.id), { bar, label }, held || b.id === selected ? 0 : 1);
    const field = held ? pinField : busField;
    if (!field) continue;
    const { stack, plain } = set.fields[field];
    const lines = stack ? stacked(b.id, stack, plain) : both(b.id, field);
    if (lines !== undefined) text('value', 'value', 'busValue', lines, { bar, err: errFor(b.id, field) }, held || b.id === selected ? 0 : 2, busWeight(b.id), held);
  }

  // DC buses show their voltage whenever the AC buses show a voltage
  for (const b of network.dcBuses ?? []) {
    const { bar } = drawing.dcBuses[b.id];
    const held = pinned.has(b.id);
    text('number', 'number', 'dcNumber', `DC${b.id.slice(5)}`, { bar }, held || b.id === selected ? 0 : 1);
    const value = (held || busField && busField !== 'angle') && set.fields.Vdc ? model.label(set, b.id, 'Vdc', units) : undefined;
    if (value !== undefined) text('value', 'value', 'busValue', value, { bar }, held || b.id === selected ? 0 : 2, 0, held);
  }

  // the net injection of a bus is what its generators supply less its load, so the numbers at them say where it comes from
  if (busField === 'inj' && set.fields.P) {
    const parts = network.injections.filter(i => (i.kind === 'gen' || i.kind === 'load') && set.values[i.id]?.P !== undefined);
    const weight = standing(set, parts.map(i => i.id), 'P', false);
    for (const i of parts) text('value', 'value', 'injectionValue', model.label(set, i.id, 'P', units), { injection: drawing.injections[i.id], kind: i.kind }, i.id === selected ? 0 : 3, weight(i.id));
  }

  if (!branchField) return items;
  // a field with a direction is shown as a size, with an arrow for the way; nothing flowing has no arrow. "arrow" may
  // instead name the field whose sign gives the way.
  const converters = network.injections.filter(i => i.kind === 'conv');
  const lineWeight = standing(set, [...(network.dcBranches ?? []), ...network.branches, ...converters].map(b => b.id), branchField, false);
  // direction is 1, or -1 where a positive value runs against the route's order
  const sized = (id, { points, symbol }, lines, clear, direction = 1, avoid) => {
    if (lines === undefined) return;      // nothing in the units asked for (a cable has its current in one only)
    const { arrow } = set.fields[branchField];
    let flow;
    if (arrow) {
      lines = lines.replace('-', '');
      if (parseFloat(lines) !== 0) flow = { points, symbol, way: direction * set.values[id][arrow === true ? branchField : arrow], avoid };
    }
    text('value', 'value', 'lineValue', lines, { points, clear, arrow: flow, err: errFor(id, branchField) }, id === selected ? 0 : 3, lineWeight(id));
  };
  for (const b of network.dcBranches ?? []) {
    // a cable has no phases and no reactive power: it shows what it has of the chosen quantity
    if (set.fields[branchField].stack || set.values[b.id]?.[branchField] === undefined) continue;
    sized(b.id, drawing.dcBranches[b.id], both(b.id, branchField), 4);
  }
  for (const b of network.branches) {
    const { symbol } = drawing.branches[b.id];
    const { stack: members } = set.fields[branchField];
    const lines = members ? stacked(b.id, members) : both(b.id, branchField);
    // a transformer's value also clears its symbol
    sized(b.id, drawing.branches[b.id], lines, symbol ? 6 : 4);
  }
  // a converter's lead runs from its AC bus to its DC bus, and its positive way is into the AC network, so against the route.
  // A study that gives a converter no value of the chosen quantity (a level 1 fault has no direction for it) draws nothing.
  for (const i of converters) {
    if (set.fields[branchField].stack || set.values[i.id]?.[branchField] === undefined) continue;
    const points = drawing.injections[i.id].path.replace(/[A-Za-z]/g, ' ').trim();
    sized(i.id, { points }, both(i.id, branchField), 4, -1, drawing.injections[i.id].box);
  }
  return items;
}

// the fault current beside the mark
export function faultCurrent({ model, set }, bus) {
  const lines = ['a', 'b', 'c'].filter(p => set.values[bus]?.[`If.${p}`] !== undefined)
    .map(p => `If ${p} ${model.texts(set, bus, `If.${p}`)[0]}`);
  return { kind: 'text', role: 'fault', size: 'value', spot: 'faultCurrent', lines, tier: 0, onBar: model.drawing.buses[bus].bar };
}
