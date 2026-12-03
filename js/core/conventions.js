// What the numbers on the page mean, for the study being looked at: for a power flow, the voltage and power bases, the sign of a
// flow and the angle reference; for a short circuit, the fault, the phase and sequence voltages and what the currents are.
// Sections of lines for the conventions panel, with what comes from the case (its base, its voltage levels, its reference bus,
// its fault) filled in. Never touches the page.

import { study } from './studies.js?v=036d00b';

// "132, 33 and 11"
const list = items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

// the fault, as the first line of a sentence; the phase is as the exporter writes the fault (a single line to ground is on phase a)
const FAULTS = { '3LG': 'A three-phase fault to ground', SLG: 'A single line-to-ground fault on phase a' };

// network is network.json; set the study being looked at; powerFlow the case's power flow set (for the reference bus's angle)
export function conventions(network, set, powerFlow) {
  const base = network.base ?? {};
  const levels = [...new Set(network.buses.map(b => b.kV))].sort((a, b) => b - a);
  const dc = (network.dcBuses ?? []).length > 0;
  const voltageBase = `pu is on each bus's rated line-to-neutral voltage, its rated kV ÷ √3. Rated here: ${list(levels)} kV.`;
  const way = "Positive flow runs from a branch's first bus to its second (Line 1-2: bus 1 to bus 2).";

  const kind = study(set.kind);
  if (kind.conventions === 'fault') {
    const { type, bus } = set.fault;
    return [
      { title: 'The fault', lines: [
        `${FAULTS[type] ?? type}, at bus ${bus.replace(/^bus/, '')}.`,
        kind.faultText,
        "The machine reactance and zero sequence assumed are in the study's notes.",
      ] },
      { title: 'Voltage', lines: [
        'kV is line-to-line: the voltage between two phases.',
        voltageBase,
        "A phase's kV is its phase-to-neutral voltage × √3, the line-to-line base, not the voltage between two phases.",
        'Lowest phase is the lowest of the three phase voltages (a, b, c). V0, V1 and V2 are the zero, positive and negative sequence voltages.',
        ...(dc ? ['DC voltage is per pole, in pu of its rated pole voltage.'] : []),
      ] },
      { title: 'Current', lines: [
        'Currents are rms, in kA, for each phase (a, b, c). Largest phase is the largest of the three.',
        'Into the from end and into the to end are the currents at a branch\'s two ends.',
        'Infeed is the current each branch feeds into the faulted bus.',
        'A line is as wide as the branch current shown is large.',
        `${way} The arrow shows the way the fault current flows; the number is its size.`,
      ] },
    ];
  }

  if (kind.conventions === 'pscad') {
    const references = (base.reference ?? []).map(id => `bus ${id.replace(/^bus/, '')}`);
    return [
      { title: 'PSCAD run', lines: [
        `The run is ${set.scenario === 'fault' ? 'a fault run: values are over the end of the fault' : 'a power flow run: values are settled values'}, averaged over the last 100 ms (6 cycles at 60 Hz).`,
        'Bus voltage and angle are the phase A phasor at the bus. Angles are in degrees, from ' + (references.length ? list(references) : 'the reference bus') + '.',
        voltageBase,
        'P and Q are the converter controller\'s, referred to its bus, in MW and MVAr; positive is into the AC network.',
        ...(dc ? ['DC voltage is per pole, to ground.'] : []),
      ] },
      { title: 'Waveforms', lines: [
        'Voltages are phase to neutral, peak, in kV; currents are in kA, a, b and c. Bands show the lowest and highest value in each bin; zoom to a second or less for the samples.',
      ] },
    ];
  }

  // a power flow
  const references = (base.reference ?? []).map(id => `bus ${id.replace(/^bus/, '')}`);
  const angles = (base.reference ?? []).map(id => powerFlow?.values[id]?.angle).filter(a => a !== undefined);
  return [
    { title: 'Voltage', lines: [
      'kV is line-to-line: the voltage between two phases.',
      voltageBase,
      ...(dc ? ['DC voltage is per pole, in pu of its rated pole voltage.'] : []),
    ] },
    { title: 'Power and current', lines: [
      base.MVA ? `Power is three-phase, in MW and MVAr; pu is on ${base.MVA} MVA.` : 'Power is three-phase, in MW and MVAr.',
      'Voltages and currents are rms.',
      base.MVA ? `Current is in kA; its pu base is ${base.MVA} MVA ÷ (√3 × the kV of the bus at the line's first end).` : 'Current is in kA.',
    ] },
    { title: 'Worked out', lines: [
      'P loss is the power lost in a branch: the P into it at its first end plus the P into it at its second.',
      "Net injection is what a bus sends into its branches: its generation less its load. The data gives no load values, so each load is worked out as the bus's generation (and converters) less its net injection; together they equal the total load in the summary.",
      'A line is as wide as the branch quantity shown is large.',
    ] },
    { title: 'Direction and angle', lines: [
      `${way} The arrow shows the way; the number is its size.`,
      references.length
        ? `Angles are in degrees. The reference ${references.length > 1 ? 'buses are' : 'bus is'} ${list(references.map((r, k) => (angles[k] === undefined ? r : `${r}, at ${angles[k].toFixed(2)}°`)))}.`
        : 'Angles are in degrees.',
    ] },
  ];
}
