// The small things the views build the page's text from: an element made and added in one call, and the terminal-style tables.
// Plain DOM, no state.

// an element of tag with a class and text, added to parent
export const make = (tag, parent, className, text) => {
  const e = parent.appendChild(document.createElement(tag));
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
};

// a table of rows of cells; the first column holds names, the rest are set right, but a final unit is set left
export function table(parent, rows) {
  const body = make('table', parent);
  for (const cells of rows) {
    const tr = body.insertRow();
    cells.forEach((text, k) => make('td', tr, k === 0 ? 'name' : k === cells.length - 1 ? 'unit' : 'number', text));
  }
  return body;
}

export const heading = (parent, text) => make('h2', parent, '', text);

// the tables of values.js: rows of [text, class] cells, under a heading row of letters where there is one
export function tablesOf(parent, tables) {
  for (const { header, rows } of tables) {
    const body = make('table', parent);
    for (const cells of header ? [header, ...rows] : rows) {
      const tr = body.insertRow();
      for (const [text, className] of cells) make('td', tr, className, text);
    }
  }
}
