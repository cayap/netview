// What the quantities of one element say, as the tables of the selected-element panel and of the tooltip. Never touches the page.
//
// A table is { header?, rows }, a row a list of [text, class] cells, the class being how the cell is set: "name" (left), "number"
// (right), "unit" (left) or "head" (a column heading).
//
//   - a quantity with one value comes as a row: its name, its value and unit, then, if the field has an "also", the same quantity
//     in the other unit system beside it
//   - quantities that come as phases (X.a, X.b, X.c) or sequences (X0, X1, X2) are gathered into a table with the letters as
//     column headings, a row for each unit

const NAME = 'name', NUMBER = 'number', UNIT = 'unit', HEAD = 'head';

// the ways a quantity comes in parts: the columns, and how to read a field's name as [whole, base, part]
const FAMILIES = [
  { columns: ['a', 'b', 'c'], read: field => /^(.+)\.([abc])$/.exec(field) },
  { columns: ['0', '1', '2'], read: field => /^([A-Za-z]+)([012])$/.exec(field) },
];

// a field's label without the part it is for: "Voltage, phase a" is "Voltage", "Sequence voltage V0" is "Sequence voltage"
const wholeLabel = label => label.replace(/,? phase [abc]$/, '').replace(/ [A-Za-z]+[012]$/, '');

export function valueTables(set, element) {
  const { fields } = set;
  const values = set.values[element] ?? {};
  // fields offered only through another (the other unit's), stacks and picks of other fields are left out: their members are listed
  const others = new Set(Object.values(fields).map(f => f.also).filter(Boolean));
  const singles = [];
  const parts = FAMILIES.map(() => new Map());        // for each family, base -> { part: field }
  for (const [field, f] of Object.entries(fields)) {
    if (f.stack || f.choice || others.has(field) || values[field] === undefined) continue;
    const k = FAMILIES.findIndex(family => family.read(field));
    if (k < 0) {
      singles.push(field);
      continue;
    }
    const [, base, part] = FAMILIES[k].read(field);
    if (!parts[k].has(base)) parts[k].set(base, {});
    parts[k].get(base)[part] = field;
  }

  const tables = [];
  const forms = field => [field, fields[field].also].filter(Boolean);

  if (singles.length) {
    tables.push({
      rows: singles.map(field => [
        [fields[field].label, NAME],
        ...forms(field).filter(name => values[name] !== undefined)
          .flatMap(name => [[values[name].toFixed(fields[name].digits), NUMBER], [fields[name].unit, UNIT]]),
      ]),
    });
  }

  FAMILIES.forEach(({ columns }, k) => {
    if (!parts[k].size) return;
    const rows = [];
    for (const members of parts[k].values()) {
      const first = Object.values(members)[0];
      forms(first).forEach((_, form) => {
        const unitField = forms(first)[form];
        rows.push([
          [form ? '' : wholeLabel(fields[first].label), NAME],
          ...columns.map(part => {
            const field = members[part];
            const name = field && forms(field)[form];
            const value = name && values[name];
            return value === undefined || !name ? ['-', NUMBER] : [value.toFixed(fields[name].digits), NUMBER];
          }),
          [fields[unitField].unit, UNIT],
        ]);
      });
    }
    tables.push({ header: [['', NAME], ...columns.map(part => [part, HEAD]), ['', UNIT]], rows });
  });
  return tables;
}
