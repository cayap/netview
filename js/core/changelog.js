// How the site has changed, newest first, for the changelog panel and the "what's new" note. One entry for each release, in
// words for a reader of the site, not for the code. Add an entry at the top, with a new version, before a release; the first
// entry is "the latest version".

export const CHANGELOG = [
  {
    version: '0.9', date: '4 Dec 2026', changes: [
      'PSCAD runs of the IEEE 30-bus case are on the site, chosen with the Scenario and Run boxes: two power flows and 33 faults at a fault resistance of 1 ohm (three-phase at every bus, single line to ground at three). The waveforms are shown as bands; the Time sweep needs the samples, which are not published, so it is greyed.',
      'Compare with puts a power flow or fault of sct beside each PSCAD value, as PSCAD | sct. It picks the sct case of the same fault type, bus and resistance by itself and says whether they match; buses at another rated voltage in the two models are matched on the same resistance per unit.',
      'Error against sct, a choice in the Bus box, colours each bus by how far its voltage is from sct: green under 1 %, amber under 5 %, red beyond.',
      'The small waveform previews of a PSCAD fault shade the time the fault is on.',
    ],
  },
  {
    version: '0.8', date: '4 Dec 2026', changes: [
      'The controls are in rows: what is looked at (case, study, fault), and how it is shown (bus, branch, units). The title line keeps just the name and the pages.',
      'The summary, the selected element and the legend are tabs of one panel at the top left, one showing at a time; clicking an element opens its tab. The notes under the summary are shut, and the legend lists only what the colours and marks mean.',
      'A Help menu at the foot holds Conventions, Interactivity, Symbols and Changelog.',
      'A short circuit gives the angle of the phase a voltage at each bus, from the slack bus of its island, and it can be shown on the buses.',
      'The small previews of the waveforms write their top and bottom values at the left.',
    ],
  },
  {
    version: '0.7', date: '3 Dec 2026', changes: [
      'A new study, Short circuit, time grid: a fault solved with the time-grid controller on every converter, beside the level 1 study of the same fault. The card of a converter shows how close its loop outputs come to their limits, against what level 1 tests, and whether the voltage clamp acts.',
      'The study "Short circuit" is now called Short circuit, level 1. Links to it keep working.',
      'A page of waveforms beside the map, for studies that have them: the controller of each converter over one period, level 1 alongside.',
      'A Waveforms button on the card of a bus or converter opens the page on that element and what is connected to it (a bus has its own voltage and its converters); the page can also show every element, and the address keeps the choice.',
      'Small previews of the waveforms of an element, in its tooltip and its card; a click on one opens the page.',
      'Every chart on the page of waveforms has a key for its lines.',
      'Under Voltage level, DC buses and cables take the colour of their DC voltage (per pole), and the legend lists the DC levels and each DC grid with its size and the converter that holds its voltage.',
      'An arrow on the lead of a converter for the way its active power runs, in the power flow and the time-grid study: toward the AC bus when it feeds the network, toward the DC bus when it takes power from it. A level 1 fault has them where a time-grid run of the same fault gave level 1 its direction.',
      'The arrows on lines, cables and converter leads are about twice as large.',
      'A converter that holds the DC voltage of its grid (the DC slack) has a second square round its symbol, listed in the symbols.',
      'Converters are shaded where their current limiter acts (in a level 1 fault, where their current is at 99 % of the limit or more) and outlined where their voltage clamp acts.',
    ],
  },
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
