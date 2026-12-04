// Loads a case and answers questions about it. Never touches the page.
import { derive, deriveFault } from './derived.js?v=3127a3e';
import { factTables } from './facts.js?v=3127a3e';
import { study, isFaultKind } from './studies.js?v=3127a3e';

// The contract a file is written to (_sim/contracts/, "name/major"). netview reads one major of each.
const MAJOR = 1;

// Gives the data back when its format is the contract netview reads; otherwise throws, saying what is wrong with the file.
export function checkFormat(file, data, name) {
  const format = data?.format;
  if (format === undefined) throw new Error(`${file} has no "format" field, so it cannot be read as ${name}/${MAJOR}. Write it again with the current tools.`);
  const [, found, major] = /^([a-z]+)\/(\d+)$/.exec(String(format)) ?? [];
  if (found !== name || Number(major) !== MAJOR) {
    const newer = found === name && Number(major) > MAJOR ? ', a newer contract: update netview' : '';
    throw new Error(`${file} is ${format}; netview reads ${name}/${MAJOR}${newer}.`);
  }
  return data;
}

async function load(file, name) {
  const r = await fetch(`${file}?v=3127a3e`);
  if (!r.ok) throw Object.assign(new Error(`${file}: ${r.status}`), { status: r.status });
  const data = await r.json();
  return name ? checkFormat(file, data, name) : data;
}

let casesList;
export const loadCases = () => (casesList ??= load('data/cases.json'));
export const busNumber = id => id.replace(/^bus/, '');

// A set is stored as columns, naming each quantity once (see schema.md); this gives values[element][field]. A group of
// one element may hold plain numbers in place of lists.
function expand(set) {
  if (!set.columns) return;
  set.values = {};
  for (const { ids, fields } of [set.columns].flat()) {
    ids.forEach((element, k) => {
      set.values[element] = { ...set.values[element], ...Object.fromEntries(Object.entries(fields).map(([name, list]) => [name, [list].flat()[k]])) };
    });
  }
  // a power flow also offers voltage and angle together, coloured by the voltage; "plain" lines need no names, as their
  // units tell them apart, and its members stay choices of their own
  if (study(set.kind).voltageAngle && set.fields.V && set.fields.angle) {
    const { label, unit, digits } = set.fields.V;
    set.fields['V+angle'] = { label, unit, digits, choice: 'Voltage and angle', stack: ['V', 'angle'], plain: true };
    for (const values of Object.values(set.values)) {
      if ('angle' in values) values['V+angle'] = values.V;
    }
  }
}

export async function loadCase(id) {
  const [network, drawing, data] = await Promise.all([load(`data/${id}/network.json`, 'network'), load(`data/${id}/drawing.json`, 'drawing'),
    load(`data/${id}/data.json`, 'studies')]);
  network.islands = [network.islands ?? []].flat();       // the exporter writes a list of one as the one
  const byId = list => new Map(list.map(e => [e.id, e]));
  const buses = byId(network.buses), branches = byId(network.branches), injections = byId(network.injections);
  const dcBuses = byId(network.dcBuses ?? []), dcBranches = byId(network.dcBranches ?? []);
  // PSCAD runs are listed in a file of their own, which a released site does not have
  // (a case says in cases.json whether it has any, so that a case without does not ask for a file that is not there)
  const entry = (await loadCases()).find(c => c.id === id);
  const runs = entry?.pscad ? await load(`data/${id}/pscad/runs.json`, 'studies').catch(e => { if (e.status === 404) return { sets: [] }; throw e; }) : { sets: [] };
  const sets = [...data.sets, ...runs.sets];
  for (const set of sets) expand(set);
  for (const set of sets) if (study(set.kind).derive) derive(set, network, nameOf);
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

  // a fault's values are in its own file, fetched the first time it is looked at; a file that "extends" another (a time-grid
  // fault extends the level 1 one) has that file's fields and values as well as its own; a time grid's series are in a file
  // of their own (waves), fetched with it
  const fetchSet = async set => {
    if (set.file && !set.values) {
      const own = await load(`data/${id}/${set.file}`, 'studies');
      if (own.waves) {
        const wave = await load(`data/${id}/${own.waves}`, 'waveforms');
        own.t = wave.t;
        own.series = wave.series;
        if (wave.detail) own.detail = wave.detail;
      }
      if (own.extends) {
        const base = await load(`data/${id}/${own.extends}`, 'studies');
        own.fields = { ...base.fields, ...own.fields };
        own.columns = [base.columns, own.columns].filter(Boolean).flat();
        own.summary ??= base.summary;
      }
      expand(Object.assign(set, own));
      deriveFault(set, network);
    }
  };
  // a PSCAD run's waveforms of one element at the plot step, fetched the first time they are asked for
  const details = new Map();
  const fetchDetail = (set, element) => {
    const file = set.detail?.[element];
    if (!file) return Promise.resolve(null);
    if (!details.has(file)) details.set(file, load(`data/${id}/${file}`).catch(() => null));
    return details.get(file);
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

  // the DC voltage levels (per pole), highest first, with colours that follow the AC levels' in the palette; a DC bus or cable
  // takes its level's colour. And, for the legend, each DC grid: its size and the converter that holds its voltage.
  const dcLevels = new Map([...new Set((network.dcBuses ?? []).map(b => b.kV))].sort((a, b) => b - a)
    .map((kV, k) => [kV, PALETTE[(levels.size + k) % PALETTE.length]]));
  const dcLevelColour = element => dcLevels.get((dcBuses.get(element) ?? dcBuses.get(dcBranches.get(element)?.from))?.kV);
  const dcGrids = gridIds.map(grid => {
    const members = new Set((network.dcBuses ?? []).filter(b => b.grid === grid).map(b => b.id));
    const converters = network.injections.filter(i => i.kind === 'conv' && members.has(i.dcbus));
    const slack = converters.find(i => i.dcMode === 'slack');
    return {
      grid, buses: members.size, cables: (network.dcBranches ?? []).filter(c => members.has(c.from)).length, converters: converters.length,
      slack: slack ? busNumber(slack.bus) : undefined,
    };
  });

  return {
    levels, levelColour, dcLevels, dcLevelColour, dcGrids, groups, groupColour, hasGroups: islandIds.length > 1 || gridIds.length > 0,
    isBus: element => buses.has(element) || dcBuses.has(element),
    has: element => [buses, branches, injections, dcBuses, dcBranches].some(m => m.has(element)),
    network, drawing, nameOf, facts: element => factTables(network, element), fetchSet, fetchDetail, texts, label, shownField, seconds,
    // the values at the two ends of the colour scale: the field's own "range" if it has one; else, for a bus voltage in pu, the
    // standard range of its kind of study, so that a colour means the same in every study; else the lowest and highest value
    range(set, field) {
      const { range, unit } = set.fields[field];
      if (range) return range;
      if (unit === 'pu' && study(set.kind).standardRange) return study(set.kind).standardRange;
      const values = network.buses.map(b => set.values[b.id]?.[field]).filter(v => v !== undefined);
      return [Math.min(...values), Math.max(...values)];
    },
    kinds: [...new Set(sets.filter(s => !s.failed).map(s => s.kind))],
    faultTypes: (kind = 'shortcircuit') => [...new Set(faults.filter(s => s.kind === kind).map(s => s.fault.type))],
    // the buses with a solution for this type of fault in this kind of study, by bus number or, as "severity", the largest fault
    // current first
    faultBuses: (kind, type, order = 'bus') => {
      const same = faults.filter(s => s.kind === kind && s.fault.type === type);
      if (order === 'severity') same.sort((a, b) => (b.current ?? 0) - (a.current ?? 0));
      return [...new Set(same.map(s => s.fault.bus))];
    },
    // a fault's largest phase current in kA, or undefined where the data does not give it
    faultCurrent: (kind, type, bus) => faults.find(s => s.kind === kind && s.fault.type === type && s.fault.bus === bus)?.current,
    setFor: ({ kind, faultType, faultBus, run }) => sets.find(s => s.kind === kind &&
      (!isFaultKind(kind) || (s.fault.type === faultType && s.fault.bus === faultBus)) && (!study(kind).runs || !run || s.run === run)),
    // the PSCAD runs of the case
    // the sets a PSCAD run can be compared with: the power flow and each fault that has a solution, in the order of the file
    comparable: () => sets.filter(s => (s.kind === 'powerflow' || s.kind === 'shortcircuit') && !s.failed),
    runs: kind => sets.filter(s => s.kind === kind && study(kind).runs),       // the runs of a kind of study of runs
    // the fields every bus, or every branch, has in a set; a branch's "to" end is left to the details line
    busFields: set => Object.keys(set.fields).filter(f => !seconds(set).has(f) && network.buses.every(b => set.values[b.id]?.[f] !== undefined)),
    branchFields: set => Object.keys(set.fields).filter(f => !seconds(set).has(f) && !/\.to\b|^Ito/.test(f) &&
      network.branches.every(b => set.values[b.id]?.[f] !== undefined)),
  };
}
