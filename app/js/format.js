// app/js/format.js — every number the site prints is formatted here, once, so a figure looks the
// same in a KPI card, a chart tooltip and a table cell.
//
// The rules: counts use thousands separators, percentages carry one decimal, money is shown in
// full where there is room ("US$1,445.6 billion") and short where there is not ("$1.45T"), and a
// value whose indicator publishes two decimals keeps them. Nothing here rounds a figure into a
// different number: each formatter says what precision it uses.

const NUMBER = new Intl.NumberFormat('en-US');
const NUMBER_1 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const NUMBER_2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// 285,721,236 -> "285,721,236"
export function formatInt(value) {
  return NUMBER.format(Math.round(value));
}

// 285721236 -> "285.7M"; 29868769 -> "29.9M"; 2489064 -> "2.5M". KPI cards and delta strips use
// this short scale so a nine-digit count still reads at a glance, with the exact figure beneath.
export function formatCountShort(value) {
  const abs = Math.abs(value);
  // Trim a trailing ".0" so a round axis tick reads "250M", not "250.0M".
  const trim = (text) => text.replace(/\.0+$/, '');
  if (abs >= 1e9) return `${trim((value / 1e9).toFixed(2))}B`;
  if (abs >= 1e6) return `${trim((value / 1e6).toFixed(1))}M`;
  if (abs >= 1e4) return `${trim((value / 1e3).toFixed(1))}K`;
  return NUMBER.format(Math.round(value));
}

// 59.3929 -> "59.4" (one decimal, the precision percentages are printed at)
export function formatDecimal(value, decimals = 1) {
  if (decimals === 1) return NUMBER_1.format(value);
  if (decimals === 2) return NUMBER_2.format(value);
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
}

// A percent axis tick, at the precision its own step needs: a 0.2 step prints "50.4%" and a 20 step
// "40%", so a chart's labels stay uniform and a half-unit step never repeats a label twice.
export function formatTickPercent(value, step = 1) {
  const decimals = step > 0 && step < 1 ? (step < 0.1 ? 2 : 1) : 0;
  return `${value.toFixed(decimals)}%`;
}

// 59.3929 -> "59.4%"
export function formatPercent(value, decimals = 1) {
  return `${formatDecimal(value, decimals)}%`;
}

// 5.1081 -> "+5.1%" / -2.066 -> "−2.1%" (a real minus sign reads better in a bar label)
export function formatSignedPercent(value, decimals = 1) {
  const sign = value > 0 ? '+' : value < 0 ? '\u2212' : '';
  return `${sign}${formatDecimal(Math.abs(value), decimals)}%`;
}

// 1445642584163.81 -> "$1.45T"; 912.5e9 -> "$913B"; 5_400_000 -> "$5.4M"
export function formatUsdShort(value) {
  const abs = Math.abs(value);
  if (abs >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `$${(value / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  return `$${NUMBER.format(Math.round(value))}`;
}

// 1445642584163.81 -> "US$1.45 trillion"; 890814755533.537 -> "US$890.8 billion"
export function formatUsdLong(value) {
  const abs = Math.abs(value);
  if (abs >= 1e12) return `US$${NUMBER_2.format(value / 1e12)} trillion`;
  if (abs >= 1e9) return `US$${NUMBER_1.format(value / 1e9)} billion`;
  if (abs >= 1e6) return `US$${NUMBER_1.format(value / 1e6)} million`;
  return `US$${NUMBER.format(Math.round(value))}`;
}

// 5059.626 -> "$5,060" (per-capita money is small enough to print in full)
export function formatUsd(value) {
  return `$${NUMBER.format(Math.round(value))}`;
}

// 71.288 -> "71.3 years"
export function formatYears(value) {
  return `${NUMBER_1.format(value)} years`;
}

// 1611.1233 -> "1,611 kWh"
export function formatKwh(value) {
  return `${NUMBER.format(Math.round(value))} kWh`;
}

// The right formatter for an indicator's `kind`, as tools/gen-data.ts recorded it.
export function formatByKind(kind, value, decimals = 1) {
  switch (kind) {
    case 'count':
      return NUMBER.format(Math.round(value));
    case 'usd':
      return formatUsdShort(value);
    case 'usdPerCapita':
      return formatUsd(value);
    case 'percent':
      return formatPercent(value, decimals);
    case 'years':
      return formatYears(value);
    case 'kwh':
      return formatKwh(value);
    default:
      return formatDecimal(value, decimals);
  }
}

// The latest observation of a series as { year, value }, used by every "latest available" label.
export function lastPoint(series) {
  return series[series.length - 1];
}

// "(latest available, 2024)" when the newest year is behind the site's headline year, else "".
export function latestLabel(year, headlineYear = 2025) {
  return year < headlineYear ? `(latest available, ${year})` : '';
}

// The change between two observations, ready to print: "+32.2%" of a percentage-point gap is wrong,
// so `pp` picks points for percentage-of-population style indicators.
export function formatChange(from, to) {
  return formatSignedPercent(((to - from) / from) * 100, 1);
}

// A delta in percentage points, for two values that are themselves percentages.
export function formatPointChange(from, to) {
  const delta = to - from;
  const sign = delta > 0 ? '+' : delta < 0 ? '\u2212' : '';
  return `${sign}${NUMBER_1.format(Math.abs(delta))} pts`;
}
