// What the network itself says about an element, apart from any study: a bus's type, island, limits and area, a line's rating and
// impedances, a transformer's tap and windings, a converter's modes and limit, a DC cable's R, L and C. Gives tables for the
// selected-element panel, in the shape values.js does. Never touches the page.

import { hasLimits } from './derived.js?v=31f966f';

const NAME = 'name', NUMBER = 'number', UNIT = 'unit';

const TYPES = { slack: 'Slack (angle reference)', PV: 'PV (voltage held)', PQ: 'PQ (load)', isolated: 'Isolated' };
const DC_MODES = { P: 'Power', slack: 'DC voltage (slack)', droop: 'Droop' };
const AC_MODES = { Q: 'Reactive power', Vac: 'AC voltage' };
const NS_MODES = { blocked: 'Blocked', NSI: 'Injected (NSI)' };

// a complex [re, im] as "r + jx", to 3 significant figures, scaled by "scale"
const complex = ([re, im], scale = 1) => `${(re * scale).toPrecision(3)} ${im < 0 ? '-' : '+'} j${Math.abs(im * scale).toPrecision(3)}`;

// network is network.json; gives [] where it says nothing about the element
export function factTables(network, element) {
  const row = (name, value, unit = '') => [[name, NAME], [String(value), NUMBER], [unit, UNIT]];
  const rows = [];

  const bus = network.buses.find(b => b.id === element);
  if (bus) {
    if (bus.type) rows.push(row('Bus type', TYPES[bus.type] ?? bus.type));
    if (bus.island !== undefined) {
      const f0 = network.islands?.find(i => i.id === bus.island)?.f0;
      rows.push(row('AC island', bus.island, f0 ? `${f0} Hz` : ''));
    }
    if (hasLimits(bus)) rows.push(row('Voltage limits', `${bus.Vmin.toFixed(2)} to ${bus.Vmax.toFixed(2)}`, 'pu'));
    if (bus.area) rows.push(row('Area', bus.area));
  }

  const branch = network.branches.find(b => b.id === element);
  if (branch) {
    if (branch.rateA > 0) rows.push(row('Rating', branch.rateA, 'MVA'));
    if (branch.Z1) {
      rows.push(row('Z1, series', complex(branch.Z1), 'ohm'), row('Y1, shunt', complex(branch.Y1, 1e6), 'uS'));
      const assumed = branch.z0Assumed ? ' (assumed)' : '';
      rows.push(row(`Z0${assumed}`, complex(branch.Z0), 'ohm'), row(`Y0${assumed}`, complex(branch.Y0, 1e6), 'uS'));
    }
    if (branch.Z && branch.tap !== undefined) {
      rows.push(row('Z, leakage', complex(branch.Z), 'ohm'), row('Y, shunt', complex(branch.Y, 1e6), 'uS'),
        row('Tap', branch.tap.toFixed(4)), row('Phase shift', branch.shift, 'deg'), row('Windings', `${branch.connFrom} - ${branch.connTo}`));
      if (branch.ZgFrom) rows.push(row('Neutral Z, from', complex(branch.ZgFrom), 'ohm'));
      if (branch.ZgTo) rows.push(row('Neutral Z, to', complex(branch.ZgTo), 'ohm'));
    }
  }

  const injection = network.injections.find(i => i.id === element);
  if (injection?.kind === 'conv') {
    rows.push(row('DC control', DC_MODES[injection.dcMode] ?? injection.dcMode), row('AC control', AC_MODES[injection.acMode] ?? injection.acMode),
      row('Negative sequence', NS_MODES[injection.nsMode] ?? injection.nsMode));
    if (injection.Imax > 0) rows.push(row('Current limit', injection.Imax.toPrecision(3), 'kA per phase'));
  }

  const cable = (network.dcBranches ?? []).find(b => b.id === element);
  if (cable) rows.push(row('Resistance', cable.R, 'ohm'), row('Inductance', (cable.L * 1e3).toPrecision(3), 'mH'), row('Capacitance', (cable.C * 1e6).toPrecision(3), 'uF'));
  const dcBus = (network.dcBuses ?? []).find(b => b.id === element);
  if (dcBus?.grid !== undefined) rows.push(row('DC grid', dcBus.grid));

  return rows.length ? [{ rows }] : [];
}
