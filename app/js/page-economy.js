// app/js/page-economy.js — the Economy page: output at current prices, output per person, openness,
// growth bars, inflation and unemployment, each from its own WDI indicator, plus a five-year table of
// GDP and growth. The page's one range control drives every chart on it.

import { indicator, latest, valueIn } from './data.js';
import {
  formatPercent,
  formatSignedPercent,
  formatTickPercent,
  formatUsd,
  formatUsdLong,
  formatUsdShort,
} from './format.js';
import { buildBarChart, buildLineChart } from './charts.js';
import { buildDataTable, buildRangeControl } from './table.js';
import { initTheme } from './theme.js';

const CHARTS = [];

function renderFacts() {
  const host = document.getElementById('economy-facts');
  if (!host) return;
  const gdp = latest('NY.GDP.MKTP.CD');
  const perPerson = latest('NY.GDP.PCAP.CD');
  const growth = latest('NY.GDP.MKTP.KD.ZG');
  const inflation = latest('FP.CPI.TOTL.ZG');
  const facts = [
    { value: formatUsdShort(gdp.value), label: `GDP, ${gdp.year} \u00b7 ${formatUsdLong(gdp.value)}` },
    { value: formatUsd(perPerson.value), label: `GDP per person, ${perPerson.year}` },
    { value: formatSignedPercent(growth.value, 2), label: `Growth, ${growth.year} \u00b7 constant prices` },
    { value: formatPercent(inflation.value, 2), label: `Inflation, ${inflation.year} \u00b7 consumer prices` },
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
      id: 'gdp-chart',
      code: 'NY.GDP.MKTP.CD',
      kind: 'line',
      tone: 'teal',
      format: formatUsdShort,
      tickFormat: (value) => `$${(value / 1e12).toFixed(1)}T`,
      height: (width) => (width < 560 ? 220 : 300),
    },
    {
      id: 'gdp-pc-chart',
      code: 'NY.GDP.PCAP.CD',
      kind: 'line',
      tone: 'accent',
      format: formatUsd,
      tickFormat: (value) => `$${Math.round(value / 1000)}k`,
    },
    {
      id: 'exports-chart',
      code: 'NE.EXP.GNFS.ZS',
      kind: 'line',
      tone: 'teal',
      format: (value) => formatPercent(value),
      tickFormat: formatTickPercent,
    },
    {
      id: 'growth-chart',
      code: 'NY.GDP.MKTP.KD.ZG',
      kind: 'bar',
      tone: 'teal',
      format: (value) => formatSignedPercent(value, 2),
      tickFormat: formatTickPercent,
      height: (width) => (width < 560 ? 220 : 260),
    },
    {
      id: 'inflation-chart',
      code: 'FP.CPI.TOTL.ZG',
      kind: 'line',
      tone: 'accent',
      format: (value) => formatPercent(value, 2),
      tickFormat: formatTickPercent,
    },
    {
      id: 'unemployment-chart',
      code: 'SL.UEM.TOTL.ZS',
      kind: 'line',
      tone: 'teal',
      format: (value) => formatPercent(value),
      tickFormat: formatTickPercent,
    },
  ];

  for (const spec of specs) {
    const host = document.getElementById(spec.id);
    if (!host) continue;
    const options = {
      label: indicator(spec.code).name,
      tone: spec.tone,
      format: spec.format,
      tickFormat: spec.tickFormat,
      height: spec.height,
    };
    const chart = spec.kind === 'bar' ? buildBarChart(host, options) : buildLineChart(host, options);
    chart.update(indicator(spec.code).series);
    CHARTS.push(chart);
  }

  const rangeHost = document.getElementById('page-range');
  if (rangeHost) {
    buildRangeControl(rangeHost, ({ from, to }) => {
      for (const chart of CHARTS) chart.setDomain([from, to]);
    });
  }
}

function renderTable() {
  const host = document.getElementById('economy-table');
  if (!host) return;
  const gdp = indicator('NY.GDP.MKTP.CD');
  const growth = indicator('NY.GDP.MKTP.KD.ZG');
  const rows = gdp.series.slice(-5).map(([year, value]) => ({
    year,
    gdp: value,
    growth: valueIn('NY.GDP.MKTP.KD.ZG', year),
    perPerson: valueIn('NY.GDP.PCAP.CD', year),
    source: 'World Bank, WDI',
  }));
  buildDataTable(host, {
    columns: [
      { key: 'year', label: 'Year', numeric: true, format: (value) => String(value) },
      { key: 'gdp', label: 'GDP, current US$', numeric: true, format: (value) => formatUsdLong(value) },
      { key: 'growth', label: 'Growth, annual %', numeric: true, format: (value) => formatSignedPercent(value, 2) },
      { key: 'perPerson', label: 'GDP per person', numeric: true, format: (value) => formatUsd(value) },
      { key: 'source', label: 'Source' },
    ],
    rows,
    initialSort: { key: 'year', direction: 'desc' },
  });
  host.dataset.indicators = `${gdp.code} ${growth.code}`;
}

export function renderEconomyPage() {
  initTheme();
  renderFacts();
  renderCharts();
  renderTable();
  // The heat's smoke test frames a page once __shotReady is set, so say when the charts are actually in
  // rather than leaving it to guess at load.
  window.__shotReady = true;
}
