// The panels over the lower right: the symbol reference, the help on pinning, the conventions of the study being looked at, the
// changelog, and the note of what is new that a reset shows. Shut until asked for, one at a time, and shut again by Esc or a reset.
//
// mountNotes({ state, closeDoors }) -> { show, refresh }
//   state       the page's state (core/store.js): reads model and set
//   closeDoors  puts away the cards of a small screen, which a panel replaces
//   show(name)  opens the panel (reference, help, notes, history or latest), or none with null
//   refresh()   writes the conventions again, for the study now chosen: its bases, reference bus and fault come from its data
import { buildReference } from '../diagram/reference.js?v=82916d3';
import { conventions } from '../core/conventions.js?v=82916d3';
import { CHANGELOG } from '../core/changelog.js?v=82916d3';
import { studyName } from '../core/studies.js?v=82916d3';
import { make, heading } from './dom.js?v=82916d3';

const $ = id => document.getElementById(id);

// each panel, and the button that shows it; "latest", the note of what is new, has none and is shown by a reset
const PANELS = { reference: 'symbols', help: 'interactivity', notes: 'conventions', history: 'changelog', latest: null };

export function mountNotes({ state, closeDoors }) {
  buildReference($('reference'));

  function show(name) {
    if (name) closeDoors();
    for (const [panel, button] of Object.entries(PANELS)) {
      $(panel).hidden = panel !== name;
      if (button) $(button).setAttribute('aria-expanded', String(panel === name));
    }
  }

  // the changelog: the latest version alone, for the note a reset shows, and every version for the changelog button
  function buildChangelog() {
    const latest = $('latest'), [now] = CHANGELOG;
    heading(latest, `What's new in version ${now.version}`);
    make('div', latest, 'when', now.date);
    const items = make('ul', latest);
    for (const change of now.changes) make('li', items, '', change);
    const close = make('button', latest, '', 'Close');
    close.type = 'button';
    close.addEventListener('click', () => show(null));
    const history = $('history');
    heading(history, 'Changelog');
    for (const { version, date, changes } of CHANGELOG) {
      make('h3', history, '', `Version ${version}, ${date}`);
      const entries = make('ul', history);
      for (const change of changes) make('li', entries, '', change);
    }
  }
  buildChangelog();

  function refresh() {
    const { model, set } = state;
    const host = $('notes');
    host.replaceChildren();
    heading(host, `Conventions: ${studyName(set.kind)}`);
    for (const { title, lines } of conventions(model.network, set, model.setFor({ kind: 'powerflow' }))) {
      make('h3', host, '', title);
      const list = make('ul', host);
      for (const line of lines) make('li', list, '', line);
    }
  }

  for (const [panel, button] of Object.entries(PANELS)) if (button) $(button).addEventListener('click', () => show($(panel).hidden ? panel : null));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { show(null); closeDoors(); } });

  return { show, refresh };
}
