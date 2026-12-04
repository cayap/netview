// The values of a PSCAD run at one moment, worked out from its waveforms: what the map shows under "Time sweep". Pure: no page, no loading.
//
// The stored values of a run (set.values) are phasors over its settled window. At time t these are phasors over the one cycle (or more) that
// ends at t, from the samples at the plot step, in the same units and with the same conventions as the exporter's (pscad/scripts/exportWaveforms.py,
// "Conventions"): peak phasors with a cosine reference, phase a, voltage in kV peak to neutral, current in kA peak.
//   bus V (pu)      |V| / (baseKV sqrt(2/3)), baseKV from set.phasors.baseKV; V.kV is that per unit times the case's kV, which the stored values give
//   bus angle       the angle of phase a less the reference bus's, in degrees, wrapped to -180..180
//   branch I        |I| / sqrt(2), rms kA
//   branch P, Q     3/2 V conj(I), at the end where the current is metered (set.phasors.ends): the bus there, MW and MVAr; P.pu, Q.pu on the case's MVA
// A cycle is not a whole number of samples (66.67 at 250 us), so the window is the nearest whole number of samples and the phasor is the least
// squares fit of a cos(w t) + b sin(w t) to it, which gives a steady sinusoid its amplitude and phase exactly whatever the window; a decaying
// offset (the start of a fault) is not fitted, and shows as a ripple in the first cycle.

// the peak phasor [re, im] of values (samples from t0 at dt) over the `cycles` of f0 that end at t; t is held at the first full window
export function phasorAt(values, t0, dt, t, f0, cycles = 1) {
  const w = 2 * Math.PI * f0, n = Math.round(cycles / f0 / dt);
  const last = Math.min(values.length - 1, Math.max(n - 1, Math.floor((t - t0) / dt + 1e-9)));
  let cc = 0, ss = 0, cs = 0, xc = 0, xs = 0;
  for (let k = last - n + 1; k <= last; k++) {
    const a = w * (t0 + k * dt), c = Math.cos(a), s = Math.sin(a);
    cc += c * c; ss += s * s; cs += c * s; xc += values[k] * c; xs += values[k] * s;
  }
  const det = cc * ss - cs * cs, a = (xc * ss - xs * cs) / det, b = (xs * cc - xc * cs) / det;
  return [a, -b];
}

const mag = ([re, im]) => Math.hypot(re, im);
const wrap = deg => ((deg + 180) % 360 + 360) % 360 - 180;

// the first time a frame can be worked out for: one window after the start
export const firstTime = (details, f0, cycles = 1) => {
  const d = [...details.values()][0];
  return d.t0 + cycles / f0;
};

// the values at time t: { id: { field: value } } for each bus and branch that has waveforms. set: the run (its phasors and its stored values in
// set.valuesBase); network: network.json; details: Map of element id to its samples { t0, dt, series: { name: { signals: [ { values } ] } } }
export function frameValues({ set, network, details, t, cycles = 1 }) {
  const { f0, baseKV, ends } = set.phasors;
  const base = set.valuesBase;
  const out = {};
  const bus = {};                                              // bus id -> its voltage phasor [re, im], kV peak
  for (const b of network.buses) {
    const d = details.get(b.id);
    const s = d?.series.v?.signals[0];
    if (!s) continue;
    bus[b.id] = phasorAt(s.values, d.t0, d.dt, t, f0, cycles);
  }
  const ref = bus[network.base?.reference?.[0]];
  for (const [id, p] of Object.entries(bus)) {
    const pu = mag(p) / (baseKV[id] * Math.sqrt(2 / 3));
    const stored = base[id] ?? {};
    const kV = stored.V ? pu * stored['V.kV'] / stored.V : undefined;       // the case's kV, from the stored values
    const angle = ref ? wrap(Math.atan2(p[1], p[0]) * 180 / Math.PI - Math.atan2(ref[1], ref[0]) * 180 / Math.PI) : 0;
    out[id] = { V: pu, angle, 'V+angle': pu, ...(kV === undefined ? {} : { 'V.kV': kV }) };
  }
  const S = network.base?.MVA ?? 100;
  for (const b of network.branches) {
    const d = details.get(b.id);
    const s = d?.series.i?.signals[0];
    if (!s || !ends[b.id]) continue;
    const I = phasorAt(s.values, d.t0, d.dt, t, f0, cycles);
    const V = bus[ends[b.id] === 'from' ? b.from : b.to];
    const values = { I: mag(I) / Math.SQRT2 };
    if (V) {                                                   // S = 3/2 V conj(I)
      const P = 1.5 * (V[0] * I[0] + V[1] * I[1]), Q = 1.5 * (V[1] * I[0] - V[0] * I[1]);
      Object.assign(values, { P, Q, 'P.pu': P / S, 'Q.pu': Q / S });
    }
    out[b.id] = values;
  }
  return out;
}
