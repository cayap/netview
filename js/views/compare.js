// "Compare with": a PSCAD run's labels show the value of a power flow or fault of sct beside their own ("PSCAD | sct"), wherever the other has the
// same quantity (a fault set has phase a for V and I). The other set is chosen for the run by core/pair.js (the box says "Automatic"), or by hand;
// a hand choice lasts until another run is chosen.
//
// mountCompare({ state, update }) -> { sync }     sync() follows the state: call it after any change
import { pairOf } from '../core/pair.js?v=3127a3e';

const $ = id => document.getElementById(id);

export function mountCompare({ state, update }) {
  let model = null, lastSet = null, sets = [];
  const select = $('compare');

  function fill() {
    sets = state.model.comparable();
    select.replaceChildren(new Option('Automatic', 'auto'), new Option('None', 'none'),
      ...sets.map((set, k) => new Option(set.kind === 'powerflow' ? set.name : `${set.name} (sct)`, String(k))));
    select.value = 'auto';
  }

  // makes the compared set the one the box says, and the note under it
  async function choose() {
    const pscad = state.study?.kind === 'pscad';
    let target = null, text = '', verdict = '';
    if (pscad && select.value === 'auto') {
      const pair = pairOf(state.set, sets, { kV: bus => state.model.network.buses.find(b => b.id === bus)?.kV, MVA: state.model.network.base?.MVA });
      target = pair?.set ?? null;
      [verdict, text] = !pair ? ['none', 'No match: no sct case to pair with']
        : pair.notes.length ? ['part', `Partial match, ${pair.set.name}: ${pair.notes.join('; ')}`]
        : ['full', `Matched: ${pair.set.name}${pair.info ? ` (${pair.info})` : ''}`];
    } else if (pscad && select.value !== 'none') {
      target = sets[Number(select.value)];
      [verdict, text] = ['manual', `Chosen by hand: ${target.name}`];
    }
    $('compareNote').textContent = text;
    $('compareNote').dataset.match = verdict;
    if (target) await state.model.fetchSet(target);
    if (target !== state.compare) update({ compare: target });
  }

  select.addEventListener('change', () => choose());

  return {
    sync() {
      if (model !== state.model) { model = state.model; lastSet = null; fill(); }
      const pscad = state.study?.kind === 'pscad';
      $('compareBox').hidden = $('compareNote').hidden = !pscad;
      if (state.set !== lastSet) {                            // another study: a run goes back to its pair
        lastSet = state.set;
        select.value = 'auto';
        choose();
      }
    },
  };
}
