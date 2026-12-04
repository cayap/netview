# netview: the data format

`netview` shows a network and the values it is given. It solves nothing and converts nothing. The files are written by a separate exporter, and each carries its name and major version in "format".

`data/cases.json` lists the cases as `[{ "id", "name" }]`, with `"pscad": true` on a case that has PSCAD runs (local only: `tools/addPscadRun.py` sets it, and a release is written without it). Each case has the files below in `data/<id>/`.

| File | Holds | Written by |
| --- | --- | --- |
| `network.json` | what the elements are and how they connect | the exporter |
| `drawing.json` | where everything is | the exporter, then a placement step |
| `data.json` | the values of each study | the exporter |
| `layout.json` | positions set by hand | the page's edit mode (local server), or you |
| `faults/*.tg.json`, `faults/*.wave.json` | time-grid fault sets and their waveforms | sct's `sct.export.timeGrid` |
| `pscad/runs.json`, `pscad/<run>.json`, `pscad/<run>.wave.json`, `pscad/<run>/<id>.json` | PSCAD runs, local only | `pscad/scripts/exportWaveforms.py`, copied in by `tools/addPscadRun.py` |

## Ids

| Element | Id |
| --- | --- |
| bus | `bus5` |
| line, transformer | `line4-5.1`, `xfmr2-7.1` (from, to, circuit) |
| generator, load, shunt, converter | `gen3.1`, `load5.1`, `shunt10.1`, `conv5.1` (bus, count at that bus) |
| DC bus, DC cable | `dcbus1`, `dcline1-2.1` |

## network.json

- `name`
- `buses`: `id`, `name`, `kV` (rated, line-to-line); optional, from sct's `acBus`: `island` (the AC island number), `type` (`slack`, `PV`, `PQ` or `isolated`),
  `Vmin` and `Vmax` (limits in pu of `kV`), `area`.
- `branches`: `id`, `kind` (`line` or `xfmr`), `from`, `to`; optional `rateA`, the long-term rating in MVA (0 = unlimited or not given; sct gives none to a transformer).
  A line also has `Z1`, `Y1`, `Z0`, `Y0` (each `[re, im]`; ohm and S), and `z0Assumed` where the zero sequence is the positive (sct's fill). A transformer has
  `Z`, `Y` (`[re, im]`, referred to the to bus), `tap`, `shift` (deg), `connFrom`, `connTo` and, where grounded through an impedance, `ZgFrom`, `ZgTo`.
- `islands`: optional, `id` and `f0` (Hz) of each AC island.
- `dcBuses`: `id`, `kV` (rated, per pole), `grid`. `dcBranches`: `id`, `from`, `to`, `R` (ohm), `L` (H), `C` (F).
- `base`: `MVA`, the power base, and `reference`, a list of the bus ids that hold the angle. The conventions panel gives them.
- `injections`: `id`, `kind` (`gen`, `load`, `shunt` or `conv`), `bus`, a shunt's `element` (`capacitor` or `reactor`), a converter's `dcbus`, `Imax` (kA per phase), `dcMode` (`P`, `slack` or `droop`), `acMode` (`Q` or `Vac`) and `nsMode` (`blocked` or `NSI`), and for a `gen` its `letters` (`G` or `SC`).

## drawing.json

Page units, y downwards.

- `width`, `height`
- `buses.<id>`: `bar` `[x1, y1, x2, y2]`, `label` `[x, y]` of the bus number (may be empty).
- `branches.<id>`: `points` `"x,y x,y"` from `from` to `to`; a transformer has `symbol` `[x, y, ux, uy]`.
- `dcBuses.<id>` and `dcBranches.<id>` are as buses and branches; a converter has `path` (SVG) and `box` `[x, y]`.
- `injections.<id>`: a generator has `from`, `at`, `r` and `lead`; a load or shunt has `from` and `tip`.

## data.json and faults/

`data.json` is `{ "sets": [...] }`: the power flow set in full, and each fault listed by its `name`, `kind`, `fault` and
`file` only. That file holds the whole set and is fetched when the fault is looked at. A fault the solver could not do
also has `"failed": true` in the list, and the viewer does not offer it. Each solved fault has `"current"`, its largest phase
current into the fault in kA, which the viewer orders the faults by ("worst first") without loading their files.

```json
{ "name": "Power flow", "kind": "powerflow",
  "summary": { "sections": [ { "title": "", "rows": [["Load", "283.4", "MW"]] } ] },
  "fields": { "P": { "label": "P", "unit": "MW", "digits": 1, "arrow": true, "also": "P.pu" },
              "P.pu": { "label": "P", "unit": "pu", "digits": 3 } },
  "columns": [ { "ids": ["line1-2.1", "line1-3.1"], "fields": { "P": [173.23, 87.7], "P.pu": [1.7323, 0.877] } } ] }
```

The values are in `columns`, so that each quantity is named once: a group holds the elements that have the same fields,
and for each field one number per id, to 5 significant figures. A group of one id may hold a number in place of a list.

- `summary` is shown as terminal tables: `sections` of `{ title, rows }`, each row a list of cells (name, values, unit),
  and `notes`, one line each.
- `arrow: true` shows the size with a chevron, pointing from `from` to `to` when positive. A field name instead of
  `true` takes the direction from that value (which need not be a field; `arrowLabel` then names it for the legend).
- `also` names the same quantity in the other unit system; one of the two must have the unit `pu`.
- `stack` names fields shown one under another when this one is chosen (the phases, or the sequences); this one's own values colour
  the buses. `choice`, if given, is its name in the box.
- `range`, `[low, high]`, sets the values at the two ends of the colour scale; a value outside takes the colour of its end.
  Without it a bus voltage in `pu` is coloured against fixed limits: in a power flow reddish below 0.9, yellow at 0.9
  going into green at 1.0, green to 1.1 and purple above; in a fault from 0 to 1. Any other field runs from its own
  lowest to its highest value.
- A field every bus has can be chosen for buses; one every branch has, for branches. Names containing `.to` or starting
  `Ito` (the far end) are listed on click only.

## Time-grid sets

A set with `"kind": "timegrid"` is a fault solved with sct's time-grid controller on every converter. It has a `fault` as a
level 1 fault does, and the study box offers it as "Short circuit, time grid" with its own list of faults.
`sct.export.timeGrid` writes it from the results of `_sim/sct/examples/timeGridStudy.m`, when the study has a `netviewDir`
([format](../sct/docs/timeGridResults.md)).

- `extends`: the level 1 file of the same fault. The viewer loads both and uses the fields and values of the two, so the
  bus voltages and branch currents are not stored twice (the network is solved as fundamental phasors in both, so they agree
  where the controller does not clamp); this set's own `summary` replaces the other's.
- `fields`, `columns`: the converters' quantities (peak loop output over its limit, what level 1 tests, clamp and limiter flags, the
  difference of the outer integrators from level 1, the PLL angle offset), as for any set.
- `t`, `series`: the waveforms of one period, for the page of waveforms. `t` is the time in ms; `series` is `{ <element id>:
  { <series name>: { title, unit, signals: [ { label, values, ref } ] } } }`, as in the results file; a signal with `ref: true`
  is level 1's.
- `status`: `"converged"`. A run that did not converge is not offered.
- A converter has `I.max` (its largest phase current into the AC bus) and `I.way` (its positive-sequence active current, positive when it feeds the AC
  network). They make an arrow on its lead where the branches show a current: the lead runs from the AC bus to the DC bus, and the arrow points
  from the DC bus to the AC bus for a positive way. In a power flow a converter's `P` does the same (it is into the AC network).
  A level 1 fault file has no direction of its own; where a time-grid run of the same fault exists, `sct.export.timeGrid` adds the same two
  fields to the level 1 file, with the sign of level 1's own active-current reference (a column marked `"from": "importTimeGrid"`). A level 1
  fault with no run has no arrows on its converters.

## Waveforms of an element

Any set may carry `series` for any element id (bus, branch, generator or converter, DC bus or cable), as the time-grid and PSCAD sets do.
The series of a bus also count for what is connected to it (the injections at it and the branches touching it; for a DC bus, its
converters and cables), and the group `fault` of a time-grid set belongs to the faulted bus. The element's card has a Waveforms button
where there are any, which opens the Waveforms page on that element and what is connected to it (`js/core/attach.js`); the page can also
show every element. A branch's series are for the branch as a whole, until a set gives the two ends (none does yet).

## PSCAD runs

A set with `"kind": "pscad"` is a run of the PSCAD model of the case. `pscad/runs.json` is `{ "sets": [ { name, kind, scenario, run, file } ] }`,
read in addition to `data.json` (a case without it has no PSCAD study; the release has none). The study box offers it as "PSCAD run",
with a Run box for the run.

- `scenario`: `powerflow`, or `fault` where the run's project holds a fault (untested: no fault run has been imported).
- `fields`, `columns`, `summary`: as a power flow, so the map shows them as it does: bus `V`, `angle`, `V.kV`; a converter's `P` and `Q`
  (the controller's, referred to the bus); a DC bus's `Vdc`. They are means over the last 100 ms of the run, or of the fault.
- `waves`: `pscad/<run>.wave.json`, a `waveforms/1` file (bins) with the `series` and `detail` below; the page loads them with the set.
- `series` (in the waves file): `{ <element id>: { <name>: { title, unit, bin, t0, t1, ac, signals: [ { label, min, max } ] } } }`. Bin k covers `t0 + k * bin`
  to `t0 + (k + 1) * bin` (s) and holds the lowest and highest value in it. A 60 Hz quantity has bins of 50 ms (three cycles, so a bin
  holds the amplitude); a slow one (DC voltage, P, Q, PLL) of 6 ms. `ac` marks the 60 Hz kind, which the page draws over a long window as
  its peak amplitude in each bin (half the range), a line for each phase; a slow one is drawn as a band.
- `detail`: `{ <element id>: "pscad/<run>/<id>.json" }`, the same signals at the plot step, `{ t0, dt, series: { <name>: { signals:
  [ { label, values } ] } } }`. The page fetches one when a window of a second or less is shown and the element comes into view.
- Elements: each bus (`v`), each converter (`v_corner`, `i_line`, `i_conv`, `vdc`, `pq`, `pll`). Voltages are phase to neutral, peak, in kV;
  currents in kA.

## layout.json

The same shape as `drawing.json`, holding only what was moved: `buses` (`bar`, `label`), `branches` (`points`) and
`injections` (`at` for a generator; `from`, `tip` for a load or shunt; `path`, `box` for a converter), `dcBuses` (`bar`, `label`) and
`dcBranches` (`points`).
