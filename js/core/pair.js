// Which power flow or fault of sct a PSCAD run is compared with. Pure: no page, no loading.
//
// A power flow run pairs with the case's power flow. A fault run pairs with the sct fault of the same type and bus whose resistance is the same *per unit*: a
// resistance in ohm is a different per-unit value where the two tools have a bus at another rated kV (ieee30: buses 9, 11 and 13 are 1, 11 and 11 kV in sct
// and 33 in the PSCAD project, so 1 ohm is 100 pu in one and 0.09 pu in the other), so the sct fault is exported at the ohms that make it equal. Per unit
// needs the base: base = { kV: bus => sct's rated kV, MVA }, and the run's own kV (phasors.baseKV); without them the ohms are compared (an sct fault that
// does not say has sct's default). Where there is none at that resistance, the one of the same type and bus nearest to it, and the note says the resistance
// differs. A run with no such fault (a type sct does not export, a bus it has no solution for) has no pair. The note also says where the two are not on the
// same data: a run whose settings are not `matched` was not made with sct's machine and line data.
//
// pairOf(run, sets, base) -> { set, notes: [text], info } or null.   run: a PSCAD set; sets: the sets to choose from (model.comparable()); info says when the
// match is per unit and the ohms differ
export const DEFAULT_RF = 0.01;                  // sct's, ohm (sct.solve.buildFaultStamp)

const perUnit = (rf, kV, MVA) => (kV && MVA ? rf * MVA / (kV * kV) : undefined);

export function pairOf(run, sets, base = {}) {
  if (!run || run.kind !== 'pscad') return null;
  const notes = [];
  let info = '';
  if ((run.config ?? 'base') !== 'matched') notes.push(`the run's settings are "${run.config ?? 'base'}", not matched to sct`);
  let set;
  if (run.scenario === 'fault' && run.fault) {
    const { type, bus, rf = DEFAULT_RF } = run.fault;
    const kVrun = run.phasors?.baseKV?.[bus], kVsct = base.kV?.(bus);
    const pu = { run: perUnit(rf, kVrun, base.MVA) };
    const sctRf = s => s.fault.rf ?? DEFAULT_RF;
    // how far an sct fault's resistance is from the run's, in per unit where both bases are known, else in ohm
    const off = s => (pu.run === undefined || !kVsct ? Math.abs(sctRf(s) - rf) / rf : Math.abs(perUnit(sctRf(s), kVsct, base.MVA) - pu.run) / pu.run);
    const same = sets.filter(s => s.kind === 'shortcircuit' && s.fault?.type === type && s.fault?.bus === bus);
    set = [...same].sort((a, b) => off(a) - off(b))[0];
    if (set && off(set) > 1e-6) {
      const got = pu.run === undefined || !kVsct ? `${sctRf(set)} ohm in sct, ${rf} ohm` : `${Number(perUnit(sctRf(set), kVsct, base.MVA).toPrecision(3))} pu in sct, ${Number(pu.run.toPrecision(3))} pu`;
      notes.unshift(`Rf differs: ${got} in the run`);
    } else if (set && Math.abs(sctRf(set) - rf) > 1e-9) {
      info = `the same Rf per unit: ${Number(sctRf(set).toPrecision(3))} ohm at ${kVsct} kV in sct, ${rf} ohm at ${kVrun} kV in the run`;
    }
  } else {
    set = sets.find(s => s.kind === 'powerflow');
  }
  return set ? { set, notes, info } : null;
}
