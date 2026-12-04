// The tabs of the panel at the top left of a larger screen: Summary, Selected and Legend, one showing at a time (netview.css reads the body's
// data-panel). Clicking an element opens Selected by itself; clearing the selection leaves it for the Summary. A small screen has its own cards.
//
// mountPanelTabs({ state }) -> { sync }     sync() follows the state: call it after any change
const $ = id => document.getElementById(id);
const TABS = { summary: 'panelSummary', selected: 'panelSelected', legend: 'panelLegend' };

export function mountPanelTabs({ state }) {
  let panel = 'summary', last = null;
  const show = name => {
    panel = name;
    document.body.dataset.panel = name;
    for (const [tab, id] of Object.entries(TABS)) $(id).setAttribute('aria-pressed', String(tab === name));
  };
  for (const [tab, id] of Object.entries(TABS)) $(id).addEventListener('click', () => show(tab));
  show(panel);

  return {
    sync() {
      if (state.selected === last) return;
      last = state.selected;
      if (state.selected) show('selected');
      else if (panel === 'selected') show('summary');
    },
  };
}
