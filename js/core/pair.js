// Which power flow or fault of sct a PSCAD run is compared with. Pure: no page, no loading.
//
// A power flow run pairs with the case's power flow. A fault run pairs with the sct fault of the same type, bus and resistance (rf, ohm; an sct
// fault that does not say has sct's default); where there is none at that resistance, with the one of the same type and bus nearest to it, and
// the note says that the resistance differs. A run with no such fault (a type sct does not export, a bus it has no solution for) has no pair.
// The note also says where the two are not on the same data: a run whose settings are not `matched` was not made with sct's machine and line data.
//
// pairOf(run, sets) -> { set, notes: [text] } or null.   run: a PSCAD set; sets: the sets to choose from (model.comparable())
export const DEFAULT_RF = 0.01;                  // sct's, ohm (sct.solve.buildFaultStamp)

export function pairOf(run, sets) {
  if (!run || run.kind !== 'pscad') return null;
  const notes = [];
  if ((run.config ?? 'base') !== 'matched') notes.push(`the run's settings are "${run.config ?? 'base'}", not matched to sct`);
  let set;
  if (run.scenario === 'fault' && run.fault) {
    const { type, bus, rf = DEFAULT_RF } = run.fault;
    const same = sets.filter(s => s.kind === 'shortcircuit' && s.fault?.type === type && s.fault?.bus === bus);
    set = [...same].sort((a, b) => Math.abs((a.fault.rf ?? DEFAULT_RF) - rf) - Math.abs((b.fault.rf ?? DEFAULT_RF) - rf))[0];
    const got = set?.fault.rf ?? DEFAULT_RF;
    if (set && Math.abs(got - rf) > 1e-9) notes.unshift(`Rf differs: ${got} ohm in sct, ${rf} ohm in the run`);
  } else {
    set = sets.find(s => s.kind === 'powerflow');
  }
  return set ? { set, notes } : null;
}
