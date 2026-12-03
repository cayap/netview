// What a power flow set gives once it is worked out a little further: the loss in each branch, the net injection at each bus, the
// load at each load (which the data holds no values for), and the largest flows and losses for the summary. Adds them to the set as
// if they had been in the file, so that they can be chosen, coloured, labelled and clicked like the rest. Never touches the page.
//
//   loss   = P into a branch at its first end + P into it at its second
//   inj    = the P (and Q) a bus sends into its branches: generation less load
//   load   = what a bus is supplied (generators, and converters, whose P is taken as injected into the AC bus; shunts for Q) less inj
//
// Worked out this way the loads add up to the total load in the summary, on every case (checked).

const LARGEST = 3;       // how many the summary lists

// "232.4" to 240: the next round number with two significant figures, for the ends of a scale
const roundUp = x => {
  if (!(x > 0)) return 1;
  const step = 10 ** (Math.floor(Math.log10(x)) - 1);
  return Math.ceil(x / step) * step;
};

// set is a power flow with its values expanded; network is network.json; nameOf gives an element's name
export function derive(set, network, nameOf) {
  const S = network.base?.MVA ?? 100;
  const values = set.values;
  const sent = {};                 // bus id -> [P, Q] it sends into its branches
  const send = (bus, p, q) => {
    sent[bus] ??= [0, 0];
    sent[bus][0] += p;
    sent[bus][1] += q;
  };
  for (const b of network.branches) {
    const x = values[b.id];
    if (x?.P === undefined || x['P.to'] === undefined) continue;
    send(b.from, x.P, x.Q);
    send(b.to, x['P.to'], x['Q.to']);
    x.loss = x.P + x['P.to'];
    x['loss.pu'] = x.loss / S;
  }

  for (const b of network.buses) {
    const x = values[b.id];
    if (!x) continue;
    x.inj = (sent[b.id] ?? [0, 0])[0];
    x['inj.pu'] = x.inj / S;
  }

  // what each bus is supplied by its generators and converters (P and Q) and its shunts (Q)
  const supplied = {};
  for (const i of network.injections) {
    const x = values[i.id];
    if (!x) continue;
    supplied[i.bus] ??= [0, 0];
    if (i.kind === 'gen' || i.kind === 'conv') {
      supplied[i.bus][0] += x.P ?? 0;
      supplied[i.bus][1] += x.Q ?? 0;
    } else if (i.kind === 'shunt') supplied[i.bus][1] += x.Q ?? 0;
  }
  for (const i of network.injections) {
    if (i.kind !== 'load') continue;
    const [p, q] = [0, 1].map(k => (supplied[i.bus] ?? [0, 0])[k] - (sent[i.bus] ?? [0, 0])[k]);
    values[i.id] = { P: p, Q: q, 'P.pu': p / S, 'Q.pu': q / S };
  }

  const peak = Math.max(0, ...network.buses.map(b => Math.abs(values[b.id]?.inj ?? 0)));
  set.fields.loss = { label: 'P loss (3-phase)', unit: 'MW', digits: 3, also: 'loss.pu' };
  set.fields['loss.pu'] = { label: 'P loss (3-phase)', unit: 'pu', digits: 5 };
  set.fields.inj = { label: 'Net injection P', unit: 'MW', digits: 1, also: 'inj.pu', range: [-roundUp(peak), roundUp(peak)],
    note: 'Net load below zero, net generation above' };
  set.fields['inj.pu'] = { label: 'Net injection P', unit: 'pu', digits: 3 };

  // the largest few, for the summary
  const largest = (key, title, digits) => ({
    title,
    rows: network.branches.filter(b => values[b.id]?.[key] !== undefined)
      .map(b => [b.id, Math.abs(values[b.id][key])]).sort((a, b) => b[1] - a[1]).slice(0, LARGEST)
      .map(([id, x]) => [nameOf(id), x.toFixed(digits), 'MW']),
  });
  set.summary?.sections.push(largest('P', 'Largest flows', 1), largest('loss', 'Largest losses', 2));
  set.summary?.sections.push(...networkSections(network, values, nameOf));
}

// a bus has voltage limits where the case gives them: a case with none has them blank or zero
export const hasLimits = b => typeof b.Vmin === 'number' && b.Vmax > b.Vmin;

// the summary's sections on the network's own limits and islands, where the network gives them
function networkSections(network, values, nameOf) {
  const sections = [];
  const judged = network.buses.filter(b => hasLimits(b) && values[b.id]?.V !== undefined);
  if (judged.length) {
    const outside = judged.map(b => [b, values[b.id].V]).filter(([b, v]) => v < b.Vmin - 1e-9 || v > b.Vmax + 1e-9)
      .sort((a, b) => Math.max(b[0].Vmin - b[1], b[1] - b[0].Vmax) - Math.max(a[0].Vmin - a[1], a[1] - a[0].Vmax));
    sections.push({
      title: 'Voltage limits',
      rows: [['Buses outside', `${outside.length} of ${judged.length}`, ''],
        ...outside.slice(0, LARGEST).map(([b, v]) => [nameOf(b.id), v.toFixed(3), 'pu'])],
    });
  }
  if ((network.islands?.length ?? 0) > 1) {
    sections.push({
      title: 'AC islands',
      rows: network.islands.map(i => [`Island ${i.id}`, `${network.buses.filter(b => b.island === i.id).length} buses`, `${i.f0} Hz`]),
    });
  }
  return sections;
}

// A fault set's converter current as a share of the converter's limit (Imax, per phase), which is the one loading the data supports.
// set is a fault with its values expanded; network is network.json.
export function deriveFault(set, network) {
  let any = false;
  for (const i of network.injections) {
    const x = set.values[i.id];
    if (i.kind !== 'conv' || !(i.Imax > 0) || !x || x['I.a'] === undefined) continue;
    x.loading = 100 * Math.max(x['I.a'], x['I.b'], x['I.c']) / i.Imax;
    any = true;
  }
  if (any) set.fields.loading = { label: 'Converter current, share of its limit', unit: '%', digits: 0 };
}
