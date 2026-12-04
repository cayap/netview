// The time sweep of a PSCAD run: a button that turns the labels on the map from the run's settled values into its values at one moment, with a
// slider and a play button to move that moment through the run. The button is there for every PSCAD run, and works for one that has waveforms and
// the `phasors` the export writes (the contract, studies.md); for an older run it is greyed, with the reason in its tooltip. The values at a moment are worked out in the browser from the samples (core/frames.js); the stored values are kept
// and put back when the sweep is turned off, or another study is chosen.
//
// mountSweep({ state, update }) -> { sync }     sync() follows the state: call it after any change
import { frameValues, firstTime } from '../core/frames.js?v=82916d3';

const $ = id => document.getElementById(id);
const RATES = { slow: 0.02, normal: 0.1, fast: 0.5 };       // seconds of the run for each second of the page

export function mountSweep({ state, update }) {
  let on = false, set = null, details = null, t = 0, playing = false, tick = 0, from = 0, to = 0, loading = false;

  const available = () => Boolean(state.set?.phasors && state.set?.detail);
  const cycles = () => Number($('sweepWin').value);
  const say = text => { $('sweepRead').textContent = text; };

  // the labels at time t, and the readout
  function apply(next) {
    t = Math.min(to, Math.max(from, next));
    const frame = frameValues({ set, network: state.model.network, details, t, cycles: cycles() });
    for (const [id, values] of Object.entries(frame)) Object.assign((set.values[id] ??= {}), values);
    $('sweepT').value = t;
    const fault = set.fault;
    say(`t = ${t.toFixed(3)} s${fault?.tOn !== undefined ? (t >= fault.tOn && t <= fault.tOff ? '  fault on' : t < fault.tOn ? '  before the fault' : '  after the fault') : ''}`);
    update({ sweepT: t });
  }

  function stop() {
    playing = false;
    cancelAnimationFrame(tick);
    $('sweepPlay').textContent = 'Play';
  }

  function play() {
    if (t >= to - 1e-9) apply(from);
    playing = true;
    $('sweepPlay').textContent = 'Pause';
    let before = performance.now();
    const step = now => {
      if (!playing) return;
      const rate = RATES[$('sweepSpeed').value] ?? RATES.normal;
      apply(t + (now - before) / 1000 * rate);
      before = now;
      if (t >= to - 1e-9) stop(); else tick = requestAnimationFrame(step);
    };
    tick = requestAnimationFrame(step);
  }

  async function enable() {
    if (loading || !available()) return;
    loading = true;
    set = state.set;
    try {
      const ids = Object.keys(set.detail);
      let done = 0;
      say(`Loading the waveforms, 0 of ${ids.length}`);
      const loaded = await Promise.all(ids.map(id => state.model.fetchDetail(set, id).then(d => { say(`Loading the waveforms, ${++done} of ${ids.length}`); return [id, d]; })));
      details = new Map(loaded.filter(([, d]) => d));
      if (!details.size) { say('The run has no samples to sweep.'); return; }
      set.valuesBase ??= structuredClone(set.values);
      const any = [...details.values()][0];
      from = firstTime(details, set.phasors.f0, cycles());
      to = any.t0 + (any.series[Object.keys(any.series)[0]].signals[0].values.length - 1) * any.dt;
      $('sweepT').min = from; $('sweepT').max = to; $('sweepT').step = any.dt;
      on = true;
      $('sweepBar').hidden = false;
      $('sweepBtn').setAttribute('aria-pressed', 'true');
      apply(set.phasors.window?.[1] ?? from);                      // it opens where the stored values are
    } finally {
      loading = false;
    }
  }

  function disable(restore = true) {
    stop();
    if (restore && set?.valuesBase) set.values = structuredClone(set.valuesBase);
    on = false;
    set = details = null;
    $('sweepBar').hidden = true;
    $('sweepBtn').setAttribute('aria-pressed', 'false');
    if (restore) update({ sweepT: undefined });
  }

  $('sweepBtn').addEventListener('click', () => (on ? disable() : enable().catch(e => say(`Could not start: ${e.message}`))));
  $('sweepPlay').addEventListener('click', () => (playing ? stop() : play()));
  $('sweepT').addEventListener('input', () => { stop(); apply(Number($('sweepT').value)); });
  $('sweepWin').addEventListener('change', () => { if (on) { from = firstTime(details, set.phasors.f0, cycles()); $('sweepT').min = from; apply(t); } });

  return {
    sync() {
      // the button is there for every PSCAD run; a run exported before the time sweep (no `phasors`, or no samples) has it but cannot use it
      const pscad = state.study?.kind === 'pscad';
      $('sweepBtn').hidden = !pscad;
      $('sweepBtn').disabled = pscad && !available();
      $('sweepBtn').title = $('sweepBtn').disabled ? 'This run was exported before the time sweep: export it again with exportWaveforms.py (it needs no PSCAD)'
        : 'Step through the run: the labels show the values at one moment';
      if (on && state.set !== set) disable(false);              // another study: the old one is not touched again
    },
  };
}
