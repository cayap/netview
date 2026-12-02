// How the site has changed, newest first, for the changelog panel and the "what's new" note. One entry for each release, in
// words for a reader of the site, not for the code. Add an entry at the top, with a new version, before a release; the first
// entry is "the latest version".

export const CHANGELOG = [
  {
    version: '0.6', date: '2 Dec 2026', changes: [
      'More of the network in the selected element\'s card: a bus\'s type, AC island, voltage limits and area; a line\'s series and shunt impedance, zero sequence marked where it is assumed; a transformer\'s tap, phase shift, windings and neutral grounding; a converter\'s control modes and current limit; a DC cable\'s resistance, inductance and capacitance.',
      'A fault shows a converter\'s current as a share of its limit.',
      'The power flow summary lists the buses outside their voltage limits, and the AC islands with their sizes.',
      'Bus colouring by AC island and DC grid, beside voltage level.',
      'A new light theme in blueprint colours.',
    ],
  },
  {
    version: '0.5', date: '2 Dec 2026', changes: [
      'Works on a tablet or a phone: the map has the whole screen, and Controls, Summary, Legend and Menu open as cards over it.',
      'Pinch to zoom and drag with two fingers; buttons and dropdowns are larger on a touch screen.',
      'The summary, selected element and legend sit in boxes in the panel colour, so the map no longer runs through their text.',
    ],
  },
  {
    version: '0.4', date: '2 Dec 2026', changes: [
      'Step between faults with the ‹ › buttons or the left and right arrow keys, in order of bus number or worst fault current first.',
      'Fault here: select a bus and set the fault there, from a power flow too.',
      'The Interactivity panel replaces Pins, and covers pinning and moving between faults.',
      'Power flow: a line is as wide as the quantity shown, P loss and net injection can be shown, loads are worked out, and the summary lists the largest flows and losses.',
      'The IEEE 118-bus AC/DC case, with its full short circuit sweep.',
      'This changelog, and a note of what is new when you press Reset.',
    ],
  },
  {
    version: '0.3', date: '2 Dec 2026', changes: [
      'A new look: the Departure Mono font, a whiter light theme and a retro green theme, with text buttons for Conventions, Pins, Symbols, Reset and Theme.',
      'A symbol reference and a conventions panel on what the numbers mean: bases, line-to-line voltage, signs and the angle reference, for the study being looked at.',
      'A power flow opens on voltage and angle. Bus voltage is judged against its limits: reddish below 0.9, yellow to green by 1.0, purple above 1.1; a fault\'s voltage runs from 0 to 1.',
      'Numbers are shown by importance, so none overlap, and have a halo to read over lines.',
      'A selected element\'s values take fewer rows, with phases and sequences in columns.',
      'The legend says what the colours, numbers and arrows mean.',
      'The address keeps what you are looking at: case, study, fault, display, units, pins, selection and zoom. A refresh or a copied link returns to it.',
      'A Reset button, and faults with no solution are no longer offered.',
      'Small animations: colours fade between studies, the view glides home, and the fault mark pulses and rests. All are off for reduced motion.',
      'Releases are stamped, so a browser no longer runs new pages with old files.',
    ],
  },
  {
    version: '0.2', date: '2 Dec 2026', changes: [
      'Point at an element to see its values.',
      'Large networks open as colour alone, and show numbers as you zoom in.',
      'Bus views by voltage level and by voltage and angle; synchronous condensers are drawn as double circles.',
      'Click a bus to keep its value on screen at any zoom.',
    ],
  },
  {
    version: '0.1', date: '1 Dec 2026', changes: [
      'The first release: power flow and short circuit (three-phase and single line to ground at every bus) on the IEEE 30-bus, IEEE 30-bus AC/DC and IEEE 118-bus networks.',
      'Buses coloured by a chosen quantity, values for a clicked element, arrows for the way power or fault current flows, a summary, and per-unit or SI units.',
      'IEC symbols and a retro blue-on-grey look.',
    ],
  },
];
