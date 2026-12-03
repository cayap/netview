// What surrounds the diagram: the theme, the small screen's cards ("doors"), the line of where the page is, and the message when
// something fails to load. Touches only its own parts of the page.
//
// mountShell({ svg, state, small, notes, home }) -> { where, paint, closeDoors, fail }
//   small   the media query for a small screen (netview.css, "small screens")
//   notes   the panels (views/notes.js): a door puts them away
//   home    returns the view to the whole diagram (diagram/viewport.js)
import { studyName, isFaultKind } from '../core/studies.js?v=036d00b';
import { busNumber } from '../core/data.js?v=036d00b';
import { calm } from '../core/motion.js?v=036d00b';

const $ = id => document.getElementById(id);

export function mountShell({ svg, state, small, notes, home }) {
  // ---- theme: only the colours in netview.css change, so nothing is redrawn, and they fade; the choice is remembered ----
  // the themes the button goes round, in order. netview.css still holds "gruvbox" and "rosepine"; to bring them back, add
  // gruvbox: 'Gruvbox light' and rosepine: 'Rosé Pine' here. A saved choice not listed falls back to light.
  const THEMES = { light: 'light', green: 'retro green' };
  const following = theme => Object.keys(THEMES)[(Object.keys(THEMES).indexOf(theme) + 1) % Object.keys(THEMES).length];
  let fading;
  function paint(theme, fade = false) {
    if (fade && !calm()) {
      // the stylesheet fades colours only while this is on, so that hovering and drawing stay instant
      document.documentElement.classList.add('fading');
      clearTimeout(fading);
      fading = setTimeout(() => document.documentElement.classList.remove('fading'), 300);
    }
    document.documentElement.dataset.theme = theme;
    $('theme').title = `Switch to the ${THEMES[following(theme)]} theme`;
    localStorage.setItem('netview.theme', theme);
  }
  $('theme').addEventListener('click', () => paint(following(document.documentElement.dataset.theme), true));
  const kept = localStorage.getItem('netview.theme');
  paint(Object.hasOwn(THEMES, kept) ? kept : 'light');

  // ---- small screens: the diagram has the whole screen, and one door at a time opens a card over it ----
  // Controls (on the top bar) lists the dropdowns; Summary and Legend show their box; Menu lists the buttons.
  const DOORS = ['controlsToggle', 'chipSummary', 'chipLegend', 'chipMenu'];
  function closeDoors() {
    for (const flag of ['controls', 'card', 'menu']) delete document.body.dataset[flag];
    for (const id of DOORS) $(id).setAttribute('aria-expanded', 'false');
  }
  function door(flag, value, button) {
    const wasOpen = document.body.dataset[flag] === value;
    closeDoors();
    notes.show(null);
    if (wasOpen) return;
    document.body.dataset[flag] = value;
    $(button).setAttribute('aria-expanded', 'true');
  }
  $('controlsToggle').addEventListener('click', () => door('controls', 'open', 'controlsToggle'));
  $('chipSummary').addEventListener('click', () => door('card', 'summary', 'chipSummary'));
  $('chipLegend').addEventListener('click', () => door('card', 'legend', 'chipLegend'));
  $('chipMenu').addEventListener('click', () => door('menu', 'open', 'chipMenu'));
  // a tap on the map, not a drag, puts the cards away
  svg.addEventListener('click', () => { if (small.matches) { closeDoors(); notes.show(null); } });
  small.addEventListener('change', () => { closeDoors(); if (state.model) home(); });

  // where the page is, in one line for the top bar of a small screen: the case, the study and the fault
  function where() {
    const text = id => $(id).selectedOptions[0]?.textContent ?? '';
    // a fault is a short circuit, so it is named by its type and bus alone
    const s = state.study, shown = isFaultKind(s.kind) ? `${s.faultType} at bus ${busNumber(s.faultBus)}` : studyName(s.kind);
    $('where').textContent = `${text('case')} \u00b7 ${shown}`;
  }

  const fail = e => { $('status').textContent = `Could not load: ${e.message}. Serve this folder over http (see README.md).`; };

  return { where, paint, closeDoors, fail };
}
