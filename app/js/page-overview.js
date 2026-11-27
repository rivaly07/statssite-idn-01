// app/js/page-overview.js — the Overview page: four KPI cards, the population line chart with its
// year-range switch, the three "what changed since 2013" deltas, and the stat line on each theme
// card. Everything on the page is computed from app/js/data.js at load time, so a regenerated
// dataset moves the page with it.

import { DATASET, indicator, latest } from './data.js';
import {
  formatChange,
  formatCountShort,
  formatInt,
  formatPercent,
  formatUsd,
  formatUsdLong,
  formatUsdShort,
  formatYears,
  latestLabel,
} from './format.js';
import { buildLineChart } from './charts.js';
import { buildRangeControl } from './table.js';
import { initTheme } from './theme.js';

const HEADLINE_YEAR = 2025;

// The indicator record plus its latest observation, which is what most blocks on this page need.
function reading(code) {
  const record = indicator(code);
  const point = latest(code);
  return { record, point, name: record.name, unit: record.unit };
}

// One KPI card: label, big value, the year it belongs to, and the indicator code as its source line.
function buildKpi({ label, value, year, note }) {
  const card = document.createElement('article');
  card.className = 'kpi';
  const heading = document.createElement('span');
  heading.className = 'kpi-label';
  heading.textContent = label;
  const big = document.createElement('span');
  big.className = 'kpi-value';
  big.textContent = value;
  const stamp = document.createElement('span');
  stamp.className = 'kpi-year';
  stamp.textContent = year;
  const source = document.createElement('span');
  source.className = 'kpi-note';
  source.textContent = note;
  card.append(heading, big, stamp, source);
  return card;
}

function renderKpis() {
  const host = document.getElementById('kpi-grid');
  if (!host) return;
  const population = reading('SP.POP.TOTL');
  const gdp = reading('NY.GDP.MKTP.CD');
  const gdpPerCapita = reading('NY.GDP.PCAP.CD');
  const life = reading('SP.DYN.LE00.IN');

  host.replaceChildren(
    buildKpi({
      label: 'Population',
      value: formatCountShort(population.point.value),
      year: String(population.point.year),
      note: `${formatInt(population.point.value)} people \u00b7 ${population.record.code}`,
    }),
    buildKpi({
      label: 'GDP',
      value: formatUsdShort(gdp.point.value),
      year: String(gdp.point.year),
      note: `${formatUsdLong(gdp.point.value)} \u00b7 ${gdp.record.code}`,
    }),
    buildKpi({
      label: 'GDP per person',
      value: formatUsd(gdpPerCapita.point.value),
      year: String(gdpPerCapita.point.year),
      note: `Current US$ per person \u00b7 ${gdpPerCapita.record.code}`,
    }),
    buildKpi({
      label: 'Life expectancy',
      value: formatYears(life.point.value),
      year: `at birth \u00b7 ${latestLabel(life.point.year, HEADLINE_YEAR)}`,
      note: `${life.record.code} \u00b7 World Bank, WDI`,
    }),
  );
}

function renderPopulationChart() {
  const host = document.getElementById('population-chart');
  const rangeHost = document.getElementById('population-range');
  if (!host) return;
  const population = indicator('SP.POP.TOTL');
  const chart = buildLineChart(host, {
    label: 'Population, total',
    tone: 'teal',
    format: (value) => formatInt(value),
    tickFormat: (value) => formatCountShort(value),
    height: (width) => (width < 560 ? 220 : 300),
  });
  chart.update(population.series);
  if (rangeHost) {
    buildRangeControl(rangeHost, ({ from, to }) => {
      chart.setDomain([from, to]);
    });
  }
}

// Three end-to-end changes, each computed from the first and last year of its own series.
function renderChangeStrip() {
  const host = document.getElementById('change-strip');
  if (!host) return;
  const entries = [
    {
      code: 'SP.POP.TOTL',
      label: 'Population',
      format: (value) => formatCountShort(value),
    },
    {
      code: 'NY.GDP.MKTP.CD',
      label: 'GDP in US dollars',
      format: (value) => formatUsdShort(value),
    },
    {
      code: 'NY.GDP.PCAP.CD',
      label: 'GDP per person',
      format: (value) => formatUsd(value),
    },
  ];
  host.replaceChildren(
    ...entries.map((entry) => {
      const record = indicator(entry.code);
      const first = record.series[0];
      const last = record.series[record.series.length - 1];
      const card = document.createElement('article');
      card.className = 'delta';
      const value = document.createElement('div');
      value.className = 'delta-value';
      value.textContent = formatChange(first[1], last[1]);
      const label = document.createElement('div');
      label.className = 'delta-label';
      label.textContent = `${entry.label}, ${first[0]} to ${last[0]}`;
      const basis = document.createElement('div');
      basis.className = 'delta-basis';
      basis.textContent = `${entry.format(first[1])} \u2192 ${entry.format(last[1])}`;
      card.append(value, label, basis);
      return card;
    }),
  );
}

// The one-line statistic printed on each "explore by theme" card.
function renderThemeStats() {
  const stats = {
    population: `${formatCountShort(latest('SP.POP.TOTL').value)} people \u00b7 ${formatPercent(
      latest('SP.URB.TOTL.IN.ZS').value,
    )} urban`,
    economy: `${formatUsdShort(latest('NY.GDP.MKTP.CD').value)} \u00b7 ${formatPercent(
      latest('NY.GDP.MKTP.KD.ZG').value,
    )} growth in ${latest('NY.GDP.MKTP.KD.ZG').year}`,
    society: `${formatYears(latest('SP.DYN.LE00.IN').value)} \u00b7 ${formatPercent(
      latest('IT.NET.USER.ZS').value,
    )} online`,
    sources: `${DATASET.order.length} indicators \u00b7 ${DATASET.order.reduce(
      (total, code) => total + DATASET.indicators[code].series.length,
      0,
    )} observations`,
  };
  for (const node of document.querySelectorAll('[data-theme-stat]')) {
    const text = stats[node.dataset.themeStat];
    if (text) node.textContent = text;
  }
}

// The sentence under "Population, 2013-2025" quotes two computed numbers: the gain across the
// series and the yearly average, so the prose cannot drift from the chart beside it.
function renderPopulationSentence() {
  const node = document.getElementById('population-sentence');
  if (!node) return;
  const series = indicator('SP.POP.TOTL').series;
  const first = series[0];
  const last = series[series.length - 1];
  const gain = last[1] - first[1];
  const yearly = gain / (last[0] - first[0]);
  node.textContent =
    `Indonesia added ${formatCountShort(gain)} people between ${first[0]} and ${last[0]}, ` +
    `an average of ${formatCountShort(yearly)} a year. Hover or tap the line for any year's figure.`;
}

export function renderOverviewPage() {
  initTheme();
  renderKpis();
  renderPopulationSentence();
  renderPopulationChart();
  renderChangeStrip();
  renderThemeStats();
  // The heat's smoke test frames a page once __shotReady is set, so say when the charts are actually in
  // rather than leaving it to guess at load.
  window.__shotReady = true;
}

// Unused on this page but kept explicit for readers: these are the WDI codes the Overview quotes.
export const OVERVIEW_CODES = ['SP.POP.TOTL', 'NY.GDP.MKTP.CD', 'NY.GDP.PCAP.CD', 'SP.DYN.LE00.IN', 'SP.URB.TOTL.IN.ZS'];
