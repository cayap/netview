// The two pages of the page, the map and the waveforms of the study where it has them, and the buttons that switch between them. The page
// of waveforms lies over the map, which keeps its size and is only hidden, so that it draws as before when it is back. The waveforms page
// shows every element the study has waveforms for, or the selected element and what is connected to it (js/core/attach.js).
//
// mountWavesPage({ state, update }) -> { render }   render() follows the state: call it after any change
import { renderWaves } from '../waves/waves.js?v=3127a3e';
import { attached, describe } from '../core/attach.js?v=3127a3e';
import { make } from './dom.js?v=3127a3e';

const $ = id => document.getElementById(id);

export function mountWavesPage({ state, update }) {
  $('tabMap').addEventListener('click', () => update({ tab: 'map' }));
  $('tabWaves').addEventListener('click', () => update({ tab: 'waves' }));

  function render() {
    document.body.dataset.tab = state.tab;
    $('waves').hidden = state.tab !== 'waves';
    $('tabMap').setAttribute('aria-pressed', String(state.tab === 'map'));
    $('tabWaves').setAttribute('aria-pressed', String(state.tab === 'waves'));
    if (state.tab !== 'waves') return;
    // the groups shown: every one the study has, or the selected element's and those connected to it
    const { set, model, selected } = state;
    const found = selected ? attached(set, model.network, selected) : [];
    const only = state.wavesScope === 'element' && selected ? found.map(f => f.id) : undefined;
    const bar = document.createElement('div');
    bar.className = 'wbar';
    const choice = (text, scope, title, disabled) => {
      const b = make('button', bar, '', text);
      b.type = 'button'; b.title = title; b.disabled = Boolean(disabled);
      b.setAttribute('aria-pressed', String((state.wavesScope === 'element' && selected ? 'element' : 'all') === scope));
      b.addEventListener('click', () => update({ wavesScope: scope }));
    };
    choice('All elements', 'all', 'Every element the study has waveforms for');
    choice('Selected element', 'element', selected ? `${model.nameOf(selected)} and what is connected to it` : 'Select an element on the map first', !selected);
    if (selected) make('span', bar, 'wsum', found.length ? `${model.nameOf(selected)}: ${describe(found)}` : `${model.nameOf(selected)} has no waveforms in this study`);
    const body = document.createElement('div');
    $('waves').replaceChildren(bar, body);
    renderWaves(body, { set, model, selected, only, select: id => update({ selected: id }) });
    body.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
  }

  return { render };
}
