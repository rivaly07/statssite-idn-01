// app/js/table.js — one sortable table builder, shared by the year tables and the sources table.
// Clicking a column header sorts by that column (numbers numerically, text alphabetically), clicking
// it again reverses the order, and the header carries aria-sort so the state is not colour-only.
//
// buildDataTable(host, { columns, rows, initialSort }) returns { update(rows) }.
// A column is { key, label, align, numeric, format? }; a row is a plain object, and format(value,
// row) turns a cell's value into its text.

export function buildDataTable(host, options) {
  const state = {
    rows: [],
    sortKey: options.initialSort?.key ?? options.columns[0].key,
    direction: options.initialSort?.direction ?? 'asc',
  };

  const table = document.createElement('table');
  table.className = 'data-table';
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  const tbody = document.createElement('tbody');
  table.append(thead, tbody);
  thead.append(headRow);

  const buttons = new Map();
  for (const column of options.columns) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    if (column.numeric) cell.classList.add('is-numeric');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sort-button';
    button.dataset.key = column.key;
    button.append(document.createTextNode(column.label));
    const mark = document.createElement('span');
    mark.className = 'sort-mark';
    mark.setAttribute('aria-hidden', 'true');
    button.append(mark);
    button.addEventListener('click', () => {
      if (state.sortKey === column.key) {
        state.direction = state.direction === 'asc' ? 'desc' : 'asc';
      } else {
        state.sortKey = column.key;
        state.direction = column.numeric ? 'desc' : 'asc';
      }
      render();
    });
    cell.append(button);
    headRow.append(cell);
    buttons.set(column.key, { cell, mark });
  }

  function compare(a, b) {
    const column = options.columns.find((candidate) => candidate.key === state.sortKey);
    const left = a[state.sortKey];
    const right = b[state.sortKey];
    if (column?.numeric) return (Number(left) || 0) - (Number(right) || 0);
    return String(left ?? '').localeCompare(String(right ?? ''), 'en');
  }

  function render() {
    const column = options.columns.find((candidate) => candidate.key === state.sortKey);
    for (const [key, { cell, mark }] of buttons) {
      const active = key === state.sortKey;
      cell.setAttribute('aria-sort', active ? (state.direction === 'asc' ? 'ascending' : 'descending') : 'none');
      mark.textContent = active ? (state.direction === 'asc' ? '\u2191' : '\u2193') : '';
    }
    const sorted = [...state.rows].sort((a, b) => (state.direction === 'asc' ? compare(a, b) : compare(b, a)));
    tbody.replaceChildren(
      ...sorted.map((row) => {
        const tr = document.createElement('tr');
        for (const col of options.columns) {
          const cell = document.createElement('td');
          if (col.numeric) cell.className = 'is-numeric';
          const value = row[col.key];
          cell.textContent = col.format ? col.format(value, row) : value === undefined || value === null ? '\u2014' : String(value);
          tr.append(cell);
        }
        return tr;
      }),
    );
    table.dataset.sortedBy = `${state.sortKey}:${state.direction}`;
    table.dataset.sortLabel = `${column?.label ?? state.sortKey} ${state.direction === 'asc' ? 'ascending' : 'descending'}`;
  }

  host.replaceChildren(table);
  state.rows = options.rows;
  render();

  return {
    update(rows) {
      state.rows = rows;
      render();
    },
    setSort(key, direction = 'asc') {
      state.sortKey = key;
      state.direction = direction;
      render();
    },
  };
}

// A range control: build the two-button segmented switch every chart page carries and call back with
// the chosen window of years. Years outside 2013-2025 are not offered, because the extract has none.
export function buildRangeControl(host, onChange) {
  const RANGES = [
    { id: 'all', label: '2013\u20132025', from: 2013, to: 2025 },
    { id: 'recent', label: 'Last 10 years', from: 2016, to: 2025 },
  ];
  const group = document.createElement('div');
  group.className = 'range-control';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Chart year range');
  let current = RANGES[0];
  for (const range of RANGES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'range-button';
    button.dataset.range = range.id;
    button.textContent = range.label;
    button.setAttribute('aria-pressed', String(range.id === current.id));
    button.addEventListener('click', () => {
      if (current.id === range.id) return;
      current = range;
      for (const other of group.querySelectorAll('.range-button')) {
        other.setAttribute('aria-pressed', String(other.dataset.range === range.id));
        other.classList.toggle('is-active', other.dataset.range === range.id);
      }
      onChange({ from: range.from, to: range.to });
    });
    group.append(button);
  }
  group.querySelector('.range-button').classList.add('is-active');
  host.append(group);
  return {
    get domain() {
      return [current.from, current.to];
    },
  };
}
