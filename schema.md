# netview: the data format

`netview` shows a network and the values it is given. It solves nothing and converts nothing. The files are written by a separate exporter.

`data/cases.json` lists the cases as `[{ "id", "name" }]`. Each case has the files below in `data/<id>/`.

| File | Holds | Written by |
| --- | --- | --- |
| `network.json` | what the elements are and how they connect | the exporter |
| `drawing.json` | where everything is | the exporter, then a placement step |
| `data.json` | the values of each study | the exporter |
| `layout.json` | positions set by hand | the page's edit mode (local server), or you |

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

## layout.json

The same shape as `drawing.json`, holding only what was moved: `buses` (`bar`, `label`), `branches` (`points`) and
`injections` (`at` for a generator; `from`, `tip` for a load or shunt; `path`, `box` for a converter), `dcBuses` (`bar`, `label`) and
`dcBranches` (`points`).
