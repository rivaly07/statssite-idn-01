// app/js/page-population.js — the Population page: total population, urban share, year-on-year
// growth bars, a sortable year table and the density note. One range control at the top of the page
// sets the domain of all three charts at once; the table always lists every year in the extract.

import { DATASET, indicator, latest } from './data.js';
import {
  formatCountShort,
  formatInt,
  formatPercent,
  formatPointChange,
  formatSignedPercent,
  formatTickPercent,
} from './format.js';
import { buildBarChart, buildLineChart } from './charts.js';
import { buildDataTable, buildRangeControl } from './table.js';
import { initTheme } from './theme.js';

const CHARTS = [];

// Year-on-year change of a series, as [[year, percent], ...]; the first year has no predecessor
// in the extract and is left out.
function growthSeries(series) {
  const rows = [];
  for (let index = 1; index < series.length; index += 1) {
    const [year, value] = series[index];
    const previous = series[index - 1][1];
    rows.push([year, ((value - previous) / previous) * 100]);
  }
  return rows;
}

function renderFacts() {
  const host = document.getElementById('population-facts');
  if (!host) return;
  const population = latest('SP.POP.TOTL');
  const urban = latest('SP.URB.TOTL.IN.ZS');
  const growth = growthSeries(indicator('SP.POP.TOTL').series);
  const lastGrowth = growth[growth.length - 1];
  const density = population.value / DATASET.country.landAreaKm2;
  const facts = [
    { label: `Population, ${population.year}`, value: formatCountShort(population.value), note: formatInt(population.value) },
    { label: `Urban share, ${urban.year}`, value: formatPercent(urban.value), note: `${formatPercent(100 - urban.value)} rural` },
    { label: `Growth, ${lastGrowth[0]}`, value: formatSignedPercent(lastGrowth[1], 2), note: 'year on year' },
    { label: 'Density, latest year', value: `${formatInt(density)} / km\u00b2`, note: 'over 1,904,569 km\u00b2 of land' },
  ];
  host.replaceChildren(
    ...facts.map((fact) => {
      const cell = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = fact.value;
      const label = document.createElement('span');
      label.textContent = `${fact.label} \u00b7 ${fact.note}`;
      cell.append(strong, label);
      return cell;
    }),
  );
}

function renderCharts() {
  const populationHost = document.getElementById('population-chart');
  const urbanHost = document.getElementById('urban-chart');
  const growthHost = document.getElementById('growth-chart');
  if (!populationHost || !urbanHost || !growthHost) return;

  const populationChart = buildLineChart(populationHost, {
    label: 'Population, total',
    tone: 'teal',
    format: formatInt,
    tickFormat: formatCountShort,
    height: (width) => (width < 560 ? 220 : 300),
  });
  const urbanChart = buildLineChart(urbanHost, {
    label: 'Urban population share',
    tone: 'accent',
    format: (value) => formatPercent(value),
    tickFormat: formatTickPercent,
    height: (width) => (width < 560 ? 200 : 240),
  });
  const growthChart = buildBarChart(growthHost, {
    label: 'Population growth, year on year',
    tone: 'teal',
    format: (value) => formatSignedPercent(value, 2),
    tickFormat: (value) => `${value.toFixed(1)}%`,
    valueLabels: false,
    height: (width) => (width < 560 ? 200 : 240),
  });

  populationChart.update(indicator('SP.POP.TOTL').series);
  urbanChart.update(indicator('SP.URB.TOTL.IN.ZS').series);
  growthChart.update(growthSeries(indicator('SP.POP.TOTL').series));
  CHARTS.push(populationChart, urbanChart, growthChart);

  const rangeHost = document.getElementById('page-range');
  if (rangeHost) {
    buildRangeControl(rangeHost, ({ from, to }) => {
      for (const chart of CHARTS) chart.setDomain([from, to]);
    });
  }
}

function renderTable() {
  const host = document.getElementById('population-table');
  if (!host) return;
  const series = indicator('SP.POP.TOTL').series;
  const rows = series.map(([year, value], index) => ({
    year,
    population: value,
    change: index === 0 ? null : value - series[index - 1][1],
    source: 'World Bank, WDI',
  }));
  buildDataTable(host, {
    columns: [
      { key: 'year', label: 'Year', numeric: true, format: (value) => String(value) },
      {
        key: 'population',
        label: 'Population',
        numeric: true,
        format: (value) => formatInt(value),
      },
      {
        key: 'change',
        label: 'Change on year before',
        numeric: true,
        format: (value) => (value === null ? 'first year' : `+${formatInt(value)}`),
      },
      { key: 'source', label: 'Source' },
    ],
    rows,
    initialSort: { key: 'year', direction: 'desc' },
  });
}

function renderDensity() {
  const host = document.getElementById('density-note');
  if (!host) return;
  const population = latest('SP.POP.TOTL');
  const area = DATASET.country.landAreaKm2;
  const density = population.value / area;
  const urban = latest('SP.URB.TOTL.IN.ZS');
  const urbanPeople = (population.value * urban.value) / 100;
  host.textContent =
    `${formatInt(Math.round(density))} people per km\u00b2: ${formatInt(population.value)} people over ` +
    `${formatInt(area)} km\u00b2 of land in ${population.year} (World Bank, World Development Indicators). ` +
    `Of those, ${formatCountShort(urbanPeople)} (${formatPercent(urban.value)}) live in urban areas, ` +
    `${formatPointChange(indicator('SP.URB.TOTL.IN.ZS').series[0][1], urban.value)} more than in 2013.`;
}

export function renderPopulationPage() {
  initTheme();
  renderFacts();
  renderCharts();
  renderTable();
  renderDensity();
  // The heat's smoke test frames a page once __shotReady is set, so say when the charts are actually in
  // rather than leaving it to guess at load.
  window.__shotReady = true;
}
