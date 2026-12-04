// Which study is chosen: its kind, the run (for a study of runs), and the fault (type, order and faulted bus; for a fault study).
// Pure: given what is wanted and a case, it says what is offered and picks the nearest valid choice, the way a box of options does
// (the wanted value where the case has it, otherwise the first; for a run, the newest). No page.
import { isFaultKind } from './studies.js?v=31f966f';

// the kind of fault study whose faults are listed: the kind chosen if it is a fault study, otherwise level 1 (so that a fault can be
// chosen from a power flow too)
export const faultKindOf = kind => (isFaultKind(kind) ? kind : 'shortcircuit');

const pick = (list, wanted) => (list.includes(wanted) ? wanted : list[0] ?? '');

// wanted: any of { kind, run, faultType, faultOrder, faultBus }; model: a loaded case (data.js)
export function resolveStudy(model, wanted = {}) {
  const kind = pick(model.kinds, wanted.kind);
  // a run not asked for is the newest (the list is in time order), where any other choice is the first
  const runs = model.runs(kind).map(s => s.run);
  const run = runs.includes(wanted.run) ? wanted.run : runs.at(-1) ?? '';
  const fault = faultKindOf(kind);
  const faultType = pick(model.faultTypes(fault), wanted.faultType);
  const faultOrder = wanted.faultOrder === 'severity' ? 'severity' : 'bus';
  const faultBus = pick(model.faultBuses(fault, faultType, faultOrder), wanted.faultBus);
  return { kind, run, faultType, faultOrder, faultBus };
}
