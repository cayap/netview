// What is being looked at, kept in the address (the part after #), so that a refresh, or a copied link, comes back to it.
// Never touches the page. The values are only strings and numbers read from a link anyone may have edited, so main.js checks
// each against the case before using it.
//
//   #case=ieee30&study=shortcircuit&fault=3LG&at=bus12&bus=V&branch=I.max&units=pu&pin=bus5,bus12&sel=bus5&zoom=2.5,310,220
//
// tab is the page, map (left out) or waves.
//
// zoom is how far in from the opening view, then the centre in drawing units; it holds up when the window is another size.

// the fields in the order they are written
const TEXT = ['case', 'study', 'run', 'fault', 'at', 'order', 'bus', 'branch', 'units', 'sel', 'tab', 'scope'];

// state: the same names, with pin a list and zoom [z, x, y]; a field that is undefined is left out
export function encode(state) {
  const params = new URLSearchParams();
  for (const name of TEXT) if (state[name] !== undefined) params.set(name, state[name]);
  if (state.pin?.length) params.set('pin', state.pin.join(','));
  if (state.zoom) params.set('zoom', [state.zoom[0].toFixed(3), state.zoom[1].toFixed(1), state.zoom[2].toFixed(1)].join(','));
  return params.toString();
}

// the same fields from an address's hash, "#..." or not; a field that is missing is left out, a zoom that is not three
// numbers is dropped
export function decode(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const state = {};
  for (const name of TEXT) if (params.has(name)) state[name] = params.get(name);
  if (params.has('pin')) state.pin = params.get('pin').split(',').filter(Boolean);
  const zoom = params.get('zoom')?.split(',').map(Number);
  if (zoom?.length === 3 && zoom.every(Number.isFinite) && zoom[0] > 0) state.zoom = zoom;
  return state;
}
