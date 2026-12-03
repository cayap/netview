// The kinds of study, one entry for each: everything the page needs to know about a kind is here, so that a new kind (a set whose
// "kind" is the key) is one entry and no change elsewhere. No page, no data: only facts about the kinds.
//
// name            what the Study box calls it
// fault           a fault study: it has a fault type and a faulted bus, and a set for each fault (steps, order, "Fault here")
// runs            a study of runs, each a set of its own, chosen in the Run box
// voltageAngle    offers voltage and angle together, coloured by the voltage
// limitsScale     colours a bus voltage in pu against fixed limits (reddish below 0.9, purple above 1.1), as in a power flow
// derive          the set's branch losses, net injections and loads are worked out from its values (derived.js)
// standardRange   the colour range of a bus voltage in pu where a sag is what to see (zero to nominal in a fault)
// defaultBus      the bus field a new study of this kind starts on; none: its first field
// defaultBranch   the branch field it starts on; none: no display
// conventions     which text the conventions panel gives: "powerflow", "fault" or "pscad"
// faultText       for a fault study: what its values are
const DEFAULTS = { fault: false, runs: false, voltageAngle: false, limitsScale: false, derive: false, standardRange: null,
  defaultBus: undefined, defaultBranch: '', conventions: 'powerflow', faultText: '' };

export const STUDIES = {
  powerflow: { name: 'Power flow', voltageAngle: true, limitsScale: true, derive: true, defaultBus: 'V+angle', defaultBranch: 'P' },
  shortcircuit: { name: 'Short circuit, level 1', fault: true, standardRange: [0, 1], defaultBranch: 'I.max', conventions: 'fault',
    faultText: 'Values are from the locked quasi-static phasor model, during the fault, rms.' },
  timegrid: { name: 'Short circuit, time grid', fault: true, standardRange: [0, 1], defaultBranch: 'I.max', conventions: 'fault',
    faultText: 'Values are from the time-grid controller on every converter, during the fault, rms. The network is solved as fundamental phasors, as in level 1, so its voltages and currents are the same where the controller does not clamp; what differs is inside the controller.' },
  pscad: { name: 'PSCAD run', runs: true, voltageAngle: true, limitsScale: true, defaultBus: 'V+angle', conventions: 'pscad' },
};

// the entry of a kind, with a default for what it leaves out; a kind that is not listed is a plain study named by its key
export const study = kind => ({ ...DEFAULTS, name: kind, ...STUDIES[kind] });

export const studyName = kind => study(kind).name;
export const isFaultKind = kind => study(kind).fault;
export const faultKinds = () => Object.keys(STUDIES).filter(isFaultKind);
