// app/js/page-sources.js — the Sources page: the count of what is in the extract, every indicator with
// its code, unit, years and latest value in one sortable table, then the caveats. The caveats are
// generated from the dataset so their years and values cannot drift away from the charts.

import { DATASET, indicator } from './data.js';
import { formatByKind, formatCountShort, formatInt, formatPercent } from './format.js';
import { buildDataTable } from './table.js';
import { initTheme } from './theme.js';

function records() {
  return DATASET.order.map((code) => indicator(code)).filter(Boolean);
}

function renderFacts() {
  const host = document.getElementById('sources-facts');
  if (!host) return;
  const all = records();
  const observations = all.reduce((total, record) => total + record.series.length, 0);
  const years = all.flatMap((record) => record.series.map(([year]) => year));
  const newest = Math.max(...years);
  const oldest = Math.min(...years);
  const facts = [
    { value: String(all.length), label: 'Indicators in the extract' },
    { value: String(observations), label: `Observations, ${oldest}\u2013${newest}` },
    { value: DATASET.source.retrieved, label: 'Retrieved from the WDI API (v2)' },
    { value: formatCountShort(DATASET.country.landAreaKm2), label: 'km\u00b2 of land area, the density denominator' },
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

function renderTable() {
  const host = document.getElementById('indicator-table');
  if (!host) return;
  const rows = records().map((record) => {
    const first = record.series[0][0];
    const last = record.series[record.series.length - 1];
    return {
      code: record.code,
      name: record.name,
      unit: record.unit,
      latest: last[1],
      latestYear: last[0],
      years: `${first}\u2013${last[0]} (${record.series.length})`,
      source: 'World Bank, WDI',
      record,
    };
  });
  buildDataTable(host, {
    columns: [
      { key: 'code', label: 'Code', format: (value) => value },
      { key: 'name', label: 'Indicator' },
      { key: 'unit', label: 'Unit' },
      {
        key: 'latest',
        label: 'Latest value',
        numeric: true,
        format: (value, row) => formatByKind(row.record.kind, value, row.record.decimals),
      },
      { key: 'latestYear', label: 'Year', numeric: true, format: (value) => String(value) },
      { key: 'years', label: 'Years in extract' },
      { key: 'source', label: 'Source' },
    ],
    rows,
    initialSort: { key: 'code', direction: 'asc' },
  });
}

function renderCaveats() {
  const host = document.getElementById('caveats');
  if (!host) return;
  const all = records();
  const byYear = new Map();
  for (const record of all) {
    const year = record.series[record.series.length - 1][0];
    if (!byYear.has(year)) byYear.set(year, []);
    byYear.get(year).push(record.name.replace(/\s*\(.*\)$/, ''));
  }
  const spread = [...byYear.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, names]) => `${year}: ${names.join(', ')}`)
    .join('. ');

  const literacy = indicator('SE.ADT.LITR.ZS');
  const poverty = indicator('SI.POV.DDAY');
  const education = indicator('SE.XPD.TOTL.GD.ZS');
  const breakIndex = education.series.findIndex(([, value]) => value < 2);
  const beforeBreak = education.series[breakIndex - 1];
  const afterBreak = education.series[breakIndex];

  const caveats = [
    `Latest year differs by indicator, and the site says so wherever it matters. ${spread}.`,
    `Literacy is a survey series: ${literacy.series.length} observations (${literacy.series
      .map(([year]) => year)
      .join(', ')}), none since ${literacy.series[literacy.series.length - 1][0]}. The gaps are years without a survey, not zeroes.`,
    `The poverty indicator's title says ${poverty.name.match(/\$[\d.]+/)?.[0] ?? '$2.15'} a day while the World Bank's own unit note for the same code says ${poverty.unitNote.match(/\$[\d.]+/)?.[0] ?? '$3.00'} a day, both in 2021 PPP. The page plots the published series and labels the series, not the headline.`,
    `Education spending breaks between ${beforeBreak[0]} (${formatPercent(beforeBreak[1], 2)}) and ${afterBreak[0]} (${formatPercent(
      afterBreak[1],
      2,
    )}): a change in what the series covers, not a halving of spending in one year.`,
    `Density divides the latest population by land area, ${formatInt(DATASET.country.landAreaKm2)} km\u00b2. Total area including water is larger, and there is no provincial breakdown anywhere in this extract: Indonesia's provinces differ enormously in density.`,
    `Figures are a snapshot: the extract was pulled from the WDI API on ${DATASET.source.retrieved} and the World Bank revises historical values. Re-running tools/gen-data.ts is how this site would pick up a newer pull.`,
  ];

  host.replaceChildren(
    ...caveats.map((text) => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }),
  );
  host.dataset.count = String(caveats.length);
}

export function renderSourcesPage() {
  initTheme();
  renderFacts();
  renderTable();
  renderCaveats();
  // The heat's smoke test frames a page once __shotReady is set, so say when the charts are actually in
  // rather than leaving it to guess at load.
  window.__shotReady = true;
}
