// Which waveforms belong to an element. A study set may carry series for any element (set.series[id]: a bus, a branch, a generator or
// converter, a DC bus or cable); the series of a bus also count for what is connected to it, so that a bus shows its own voltage and
// the currents of the elements at it. The special group "fault" (a time-grid set) belongs to the faulted bus. Never touches the page.
//
// attached(set, network, element) -> [ { id, relation } ]: the keys of set.series for the element, its own first, then what is
// connected, each with a short phrase for the card ("this element", "converter at it", "branch at it").

export function attached(set, network, element) {
  const series = set?.series ?? {};
  const found = [];
  const add = (id, relation) => { if (series[id] && !found.some(f => f.id === id)) found.push({ id, relation }); };
  add(element, 'this element');
  if (set?.fault?.bus === element) add('fault', 'the fault');
  if (network.buses.some(b => b.id === element)) {
    for (const i of network.injections) if (i.bus === element) add(i.id, i.kind === 'conv' ? 'converter at it' : 'unit at it');
    for (const b of network.branches) if (b.from === element || b.to === element) add(b.id, 'branch at it');
  } else if ((network.dcBuses ?? []).some(b => b.id === element)) {
    for (const i of network.injections) if (i.dcbus === element) add(i.id, 'converter at it');
    for (const c of network.dcBranches ?? []) if (c.from === element || c.to === element) add(c.id, 'cable at it');
  }
  return found;
}

const plural = (word, n) => (n === 1 ? word : /(ch|s|x)$/.test(word) ? `${word}es` : `${word}s`);

// one line for the card: "this bus, 1 converter at it, 3 branches at it"
export function describe(found) {
  const counts = new Map();
  for (const { relation } of found) counts.set(relation, (counts.get(relation) ?? 0) + 1);
  return [...counts].map(([relation, n]) => (relation === 'this element' ? 'itself' : relation === 'the fault' ? 'the fault' : `${n} ${plural(relation.replace(/ at it$/, ''), n)}`)).join(', ');
}
