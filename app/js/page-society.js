// app/js/page-society.js — the Society page: life expectancy, internet use, poverty, forest area,
// health and education spending, and the five literacy survey years shown as their own table rather
// than smoothed into a line. One range control drives the six charts.

import { indicator, latest } from './data.js';
import { formatPercent, formatTickPercent, formatYears } from './format.js';
import { buildLineChart } from './charts.js';
import { buildDataTable, buildRangeControl } from './table.js';
import { initTheme } from './theme.js';

const CHARTS = [];
const HEADLINE_YEAR = 2025;

// Source lines name the indicator code and the exact years plotted, so a reader can tell a 2024 series
// from a 2023 one without hunting for a caption. "latest available" appears only when the series ends
// before the site's headline year.
function stampSource(id, code) {
  const node = document.getElementById(id);
  const record = indicator(code);
  if (!node || !record) return;
  const first = record.series[0][0];
  const last = record.series[record.series.length - 1][0];
  const note = last < HEADLINE_YEAR ? ' \u00b7 latest available' : '';
  node.textContent = `World Bank, WDI \u00b7 ${code} \u00b7 ${first}\u2013${last}${note}`;
}

function renderFacts() {
  const host = document.getElementById('society-facts');
  if (!host) return;
  const life = latest('SP.DYN.LE00.IN');
  const internet = latest('IT.NET.USER.ZS');
  const poverty = latest('SI.POV.DDAY');
  const literacy = latest('SE.ADT.LITR.ZS');
  const facts = [
    { value: formatYears(life.value), label: `Life expectancy, ${life.year} (latest available)` },
    { value: formatPercent(internet.value), label: `Using the internet, ${internet.year} (latest available)` },
    { value: formatPercent(poverty.value), label: `Below the poverty line, ${poverty.year}` },
    { value: formatPercent(literacy.value), label: `Adult literacy, ${literacy.year} (latest survey)` },
  ];
  host.replaceChildren(
    ...facts.map((fact) => {
      const cell = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = fact.value;
      const label = document.createElement('span');
      label.textContent = fact.label;
      cell.append(strong, label);
      return cell;
    }),
  );
}

function renderCharts() {
  const specs = [
    {
      id: 'life-chart',
      code: 'SP.DYN.LE00.IN',
      tone: 'teal',
      format: formatYears,
      tickFormat: (value) => `${value.toFixed(0)} yrs`,
      height: (width) => (width < 560 ? 220 : 290),
    },
    {
      id: 'internet-chart',
      code: 'IT.NET.USER.ZS',
      tone: 'accent',
      format: (value) => formatPercent(value),
      tickFormat: formatTickPercent,
    },
    {
      id: 'poverty-chart',
      code: 'SI.POV.DDAY',
      tone: 'teal',
      format: (value) => formatPercent(value),
      tickFormat: formatTickPercent,
    },
    {
      id: 'forest-chart',
      code: 'AG.LND.FRST.ZS',
      tone: 'teal',
      format: (value) => formatPercent(value),
      tickFormat: formatTickPercent,
    },
    {
      id: 'health-chart',
      code: 'SH.XPD.CHEX.GD.ZS',
      tone: 'accent',
      format: (value) => formatPercent(value, 2),
      tickFormat: (value) => `${value.toFixed(1)}%`,
    },
    {
      id: 'education-chart',
      code: 'SE.XPD.TOTL.GD.ZS',
      tone: 'accent',
      format: (value) => formatPercent(value, 2),
      tickFormat: (value) => `${value.toFixed(1)}%`,
      height: (width) => (width < 560 ? 200 : 240),
    },
  ];

  for (const spec of specs) {
    const host = document.getElementById(spec.id);
    if (!host) continue;
    const chart = buildLineChart(host, {
      label: indicator(spec.code).name,
      tone: spec.tone,
      format: spec.format,
      tickFormat: spec.tickFormat,
      height: spec.height,
    });
    chart.update(indicator(spec.code).series);
    CHARTS.push(chart);
  }

  stampSource('life-source', 'SP.DYN.LE00.IN');
  stampSource('internet-source', 'IT.NET.USER.ZS');
  stampSource('poverty-source', 'SI.POV.DDAY');
  stampSource('forest-source', 'AG.LND.FRST.ZS');
  stampSource('health-source', 'SH.XPD.CHEX.GD.ZS');
  stampSource('education-source', 'SE.XPD.TOTL.GD.ZS');

  const rangeHost = document.getElementById('page-range');
  if (rangeHost) {
    buildRangeControl(rangeHost, ({ from, to }) => {
      for (const chart of CHARTS) chart.setDomain([from, to]);
    });
  }
}

// The literacy block: the latest survey as a headline stat, then every survey year in a sortable table.
function renderLiteracy() {
  const statHost = document.getElementById('literacy-stat');
  const tableHost = document.getElementById('literacy-table');
  const record = indicator('SE.ADT.LITR.ZS');
  const point = latest('SE.ADT.LITR.ZS');
  if (statHost) {
    const strong = document.createElement('strong');
    strong.textContent = formatPercent(point.value);
    const label = document.createElement('span');
    label.textContent = `Adults who can read and write, survey year ${point.year} (latest available) \u00b7 ${record.series.length} survey years in the extract`;
    const cell = document.createElement('div');
    cell.append(strong, label);
    statHost.replaceChildren(cell);
  }
  if (tableHost) {
    buildDataTable(tableHost, {
      columns: [
        { key: 'year', label: 'Survey year', numeric: true, format: (value) => String(value) },
        { key: 'literacy', label: 'Literacy rate', numeric: true, format: (value) => formatPercent(value) },
        { key: 'source', label: 'Source' },
      ],
      rows: record.series.map(([year, value]) => ({
        year,
        literacy: value,
        source: 'World Bank, WDI',
      })),
      initialSort: { key: 'year', direction: 'asc' },
    });
  }
}

export function renderSocietyPage() {
  initTheme();
  renderFacts();
  renderCharts();
  renderLiteracy();
  // The heat's smoke test frames a page once __shotReady is set, so say when the charts are actually in
  // rather than leaving it to guess at load.
  window.__shotReady = true;
}
