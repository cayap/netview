// The symbol reference: each kind of element drawn with the same functions as the diagram, beside its name. Built once; the
// colours are the theme's, so it follows a change of theme.
import { node, bus, branch, dcBus, dcBranch, conv, gen, load, shunt, flow, fault } from './symbols.js?v=82916d3';

const WIDTH = 44, HEIGHT = 32;       // of each picture, in screen pixels; the symbols are drawn at their size in the opening view
const ACROSS = '4,16 40,16', DOWN = [22, 4, 22, 28];

// name, and how to draw it
const SYMBOLS = [
  ['Bus', g => bus(g, { bar: DOWN })],
  ['Line', g => branch(g, { points: ACROSS })],
  ['Transformer', g => branch(g, { points: ACROSS, symbol: [22, 16, 1, 0] })],
  ['Generator', g => gen(g, { lead: [[4, 16], [19, 16]], at: [30, 16], r: 11, letters: 'G' })],
  ['Synchronous condenser', g => gen(g, { lead: [[4, 16], [19, 16]], at: [30, 16], r: 11, letters: 'SC' })],
  ['Load', g => load(g, { from: [4, 16], tip: [40, 16] })],
  ['Shunt capacitor', g => shunt(g, { from: [22, 3], tip: [22, 29], element: 'capacitor' })],
  ['Shunt reactor', g => shunt(g, { from: [22, 3], tip: [22, 29], element: 'reactor' })],
  ['DC bus', g => dcBus(g, { bar: DOWN })],
  ['DC cable', g => dcBranch(g, { points: ACROSS })],
  ['Converter', g => conv(g, { path: 'M4,16 L14,16', box: [28, 16] })],
  ['DC slack converter', g => conv(g, { path: 'M4,16 L14,16', box: [28, 16], dcMode: 'slack' })],
  ['Flow, positive way', g => { branch(g, { points: ACROSS }); flow(g, [22, 16], [1, 0]); }],
  ['Fault', g => fault(g, [22, 16])],
];

export function buildReference(host) {
  host.replaceChildren();
  const title = host.appendChild(document.createElement('h2'));
  title.textContent = 'Symbols';
  const list = host.appendChild(document.createElement('div'));
  list.className = 'rows';
  for (const [name, draw] of SYMBOLS) {
    const row = list.appendChild(document.createElement('div'));
    const picture = node('svg', row, { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, width: WIDTH, height: HEIGHT, 'aria-hidden': 'true' });
    draw(node('g', picture, {}));
    row.appendChild(document.createElement('span')).textContent = name;
  }
}
