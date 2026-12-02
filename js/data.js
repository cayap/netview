// Loads a case and answers questions about it. Never touches the page.
import { derive, deriveFault } from './derived.js?v=f488460';
import { factTables } from './facts.js?v=f488460';

async function load(file) {
  const r = await fetch(`${file}?v=f488460`);
  if (!r.ok) throw new Error(`${file}: ${r.status}`);
  return r.json();
}

export const loadCases = () => load('data/cases.json');
export const busNumber = id => id.replace(/^bus/, '');

// the colour range of bus voltages in pu in a fault: zero to nominal, where a sag is what to see (a power flow's voltage has a
// scale of its own, in colours.js)
const STANDARD_RANGE = { shortcircuit: [0, 1] };

// A set is stored as columns, naming each quantity once (see schema.md); this gives values[element][field]. A group of
// one element may hold plain numbers in place of lists.
function expand(set) {
  if (!set.columns) return;
  set.values = {};
  for (const { ids, fields } of [set.columns].flat()) {
    ids.forEach((element, k) => {
      set.values[element] = Object.fromEntries(Object.entries(fields).map(([name, list]) => [name, [list].flat()[k]]));
    });
  }
  // a power flow also offers voltage and angle together, coloured by the voltage; "plain" lines need no names, as their
  // units tell them apart, and its members stay choices of their own
  if (set.kind === 'powerflow' && set.fields.V && set.fields.angle) {
    const { label, unit, digits } = set.fields.V;
    set.fields['V+angle'] = { label, unit, digits, choice: 'Voltage and angle', stack: ['V', 'angle'], plain: true };
    for (const values of Object.values(set.values)) {
      if ('angle' in values) values['V+angle'] = values.V;
    }
  }
}

export async function loadCase(id) {
  const [network, drawing, data] = await Promise.all(['network', 'drawing', 'data'].map(f => load(`data/${id}/${f}.json`)));
  network.islands = [network.islands ?? []].flat();       // the exporter writes a list of one as the one
  const byId = list => new Map(list.map(e => [e.id, e]));
  const buses = byId(network.buses), branches = byId(network.branches), injections = byId(network.injections);
  const dcBuses = byId(network.dcBuses ?? []), dcBranches = byId(network.dcBranches ?? []);
  const { sets } = data;
  for (const set of sets) expand(set);
  for (const set of sets) if (set.kind === 'powerflow') derive(set, network, nameOf);
  const faults = sets.filter(s => s.fault && !s.failed);      // a fault with no solution is not offered

  function nameOf(element) {
    if (dcBuses.has(element)) return `DC bus ${element.slice(5)} (${dcBuses.get(element).kV} kV per pole)`;
    const cable = dcBranches.get(element);
    if (cable) return `DC cable ${cable.from.slice(5)}-${cable.to.slice(5)}`;
    const branch = branches.get(element);
    if (branch) return `${branch.kind === 'xfmr' ? 'Transformer' : 'Line'} ${busNumber(branch.from)}-${busNumber(branch.to)}`;
    const injection = injections.get(element);
    if (injection) {
      const type = injection.kind === 'conv' ? 'Converter' : injection.kind === 'load' ? 'Load' : injection.kind === 'shunt' ? `Shunt ${injection.element}`
        : injection.letters === 'SC' ? 'Synchronous condenser' : 'Generator';
      return `${type} at bus ${busNumber(injection.bus)}`;
    }
    const bus = buses.get(element);
    return `Bus ${busNumber(element)} (${bus.name}, ${bus.kV} kV)`;
  }

  // a value with its unit, then its other form where the field names one ("also"), or [] where the set has none
  const texts = (set, element, name) => {
    const { unit, digits, also } = set.fields[name];
    const value = set.values[element]?.[name];
    if (value === undefined) return [];
    const first = `${value.toFixed(digits)}${unit === 'deg' ? '\u00b0' : ` ${unit}`}`;
    return also ? [first, ...texts(set, element, also)] : [first];
  };
  // the field a label takes its number from: the form in the units asked for (pu or SI), or the only one there is
  function shownField(set, name, units) {
    const { also } = set.fields[name];
    return also && (set.fields[name].unit === 'pu') !== (units === 'pu') ? also : name;
  }
  // a label is that one value with its unit, or undefined where the set has none
  const label = (set, element, name, units) => texts(set, element, shownField(set, name, units))[0];
  // fields offered only through another: its other form ("also"), or one line of its stack
  const seconds = set => new Set(Object.values(set.fields).flatMap(f => [f.also, ...(f.plain ? [] : f.stack ?? [])]));

  // a fault's values are in its own file, fetched the first time it is looked at
  const fetchSet = async set => {
    if (set.file && !set.values) {
      expand(Object.assign(set, await load(`data/${id}/${set.file}`)));
      deriveFault(set, network);
    }
  };

  // the rated voltages, highest first, each with its colour
  const PALETTE = [0, 1, 2, 3, 4, 5].map(k => `var(--level-${k})`);     // set by the theme in netview.css
  const levels = new Map([...new Set(network.buses.map(b => b.kV))].sort((a, b) => b - a)
    .map((kV, k) => [kV, PALETTE[k % PALETTE.length]]));
  const levelColour = element => levels.get(buses.get(element)?.kV);

  // the AC islands and DC grids, each with a colour of its own, for colouring a network by the part it belongs to
  const islandIds = [...new Set(network.buses.map(b => b.island).filter(i => i !== undefined))].sort((a, b) => a - b);
  const gridIds = [...new Set((network.dcBuses ?? []).map(b => b.grid).filter(g => g !== undefined))].sort((a, b) => a - b);
  const groups = new Map([
    ...islandIds.map(i => [`ac${i}`, { label: `AC island ${i}`, detail: network.islands.find(x => x.id === i)?.f0 ? `${network.islands.find(x => x.id === i).f0} Hz` : '' }]),
    ...gridIds.map(g => [`dc${g}`, { label: `DC grid ${g}`, detail: '' }]),
  ]);
  [...groups.values()].forEach((group, k) => { group.colour = PALETTE[(k + 1) % PALETTE.length]; });       // from the second colour: the first is the red of an alarm
  const groupOf = element => {
    if (buses.has(element)) return `ac${buses.get(element).island}`;
    if (dcBuses.has(element)) return `dc${dcBuses.get(element).grid}`;
    if (dcBranches.has(element)) return `dc${dcBuses.get(dcBranches.get(element).from)?.grid}`;
    const branch = branches.get(element);
    return branch && buses.has(branch.from) ? `ac${buses.get(branch.from).island}` : undefined;
  };
  const groupColour = element => groups.get(groupOf(element))?.colour;

  return {
    levels, levelColour, groups, groupColour, hasGroups: islandIds.length > 1 || gridIds.length > 0,
    isBus: element => buses.has(element) || dcBuses.has(element),
    has: element => [buses, branches, injections, dcBuses, dcBranches].some(m => m.has(element)),
    network, drawing, nameOf, facts: element => factTables(network, element), fetchSet, texts, label, shownField, seconds,
    // the values at the two ends of the colour scale: the field's own "range" if it has one; else, for a bus voltage in pu, the
    // standard range of its kind of study, so that a colour means the same in every study; else the lowest and highest value
    range(set, field) {
      const { range, unit } = set.fields[field];
      if (range) return range;
      if (unit === 'pu' && STANDARD_RANGE[set.kind]) return STANDARD_RANGE[set.kind];
      const values = network.buses.map(b => set.values[b.id]?.[field]).filter(v => v !== undefined);
      return [Math.min(...values), Math.max(...values)];
    },
    kinds: [...new Set(sets.filter(s => !s.failed).map(s => s.kind))],
    faultTypes: [...new Set(faults.map(s => s.fault.type))],
    // the buses with a solution for this type of fault, by bus number or, as "severity", the largest fault current first
    faultBuses: (type, order = 'bus') => {
      const same = faults.filter(s => s.fault.type === type);
      if (order === 'severity') same.sort((a, b) => (b.current ?? 0) - (a.current ?? 0));
      return [...new Set(same.map(s => s.fault.bus))];
    },
    // a fault's largest phase current in kA, or undefined where the data does not give it
    faultCurrent: (type, bus) => faults.find(s => s.fault.type === type && s.fault.bus === bus)?.current,
    setFor: ({ kind, faultType, faultBus }) => sets.find(s => s.kind === kind &&
      (kind !== 'shortcircuit' || (s.fault.type === faultType && s.fault.bus === faultBus))),
    // the fields every bus, or every branch, has in a set; a branch's "to" end is left to the details line
    busFields: set => Object.keys(set.fields).filter(f => !seconds(set).has(f) && network.buses.every(b => set.values[b.id]?.[f] !== undefined)),
    branchFields: set => Object.keys(set.fields).filter(f => !seconds(set).has(f) && !/\.to\b|^Ito/.test(f) &&
      network.branches.every(b => set.values[b.id]?.[f] !== undefined)),
  };
}
