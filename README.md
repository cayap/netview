# netview

A static viewer for a power network and its power flow and short circuit results, drawn as a single-line diagram.
It solves nothing: it shows the values in its data files.

## Cases

| Case | Power flow | Faults (3LG and SLG at every AC bus) |
| --- | --- | --- |
| IEEE 30-bus | yes | all solved |
| IEEE 30-bus AC/DC | yes | 45 of 60 solved; the rest show "No solution" |
| IEEE 118-bus | yes | all solved |

## Read the results with care

These are illustrations, not design values.

- The faults come from a quasi-static phasor model, during the fault, in rms. There are no waveforms or peak currents.
- Where a case has no machine data, every machine is assumed to have X1 = X2 = X0 = 0.2 pu.
- Branches with no zero-sequence data use Z0 = Z1.
- DC voltages and currents during a fault are steady values: no DC ripple is modelled.
- The results have not been checked against another tool.
- Case data are used as given. For example, bus 9 of the 30-bus case is rated 1 kV, so its currents are large.

## Open it

Browsers do not load JSON from a file path, so serve the folder:

    python -m http.server 8000

then open <http://localhost:8000>. Any static host, such as GitHub Pages, works.

## Data

The format is described in [schema.md](schema.md). The tools that write the files are not part of this repository.

The networks are the IEEE 30 and 118 bus test cases; the diagram layouts follow the classic published single-line
diagrams of those cases. The DC grids of the AC/DC case are study additions.

## Licence

The code is under the [MIT licence](LICENSE).
