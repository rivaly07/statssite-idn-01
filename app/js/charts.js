// app/js/charts.js — the site's two chart builders: an SVG line chart and an SVG bar chart, both
// drawn from scratch (no library, no canvas), both redrawn when their box changes width, and both
// with a hover/tap read-out that names the year and prints the value through the caller's formatter.
//
// A chart is built from a controller: buildLineChart(host, options) returns
// { update(points), setDomain([from, to]), destroy() }. Every visual constant lives here; pages pass
// data, a formatter and a colour tone, never pixels.

const SVG_NS = 'http://www.w3.org/2000/svg';

// One SVG element with attributes; `text` sets textContent.
function svgEl(name, attrs = {}, text) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

// A plain element, for the tooltip that floats above the SVG.
function htmlEl(name, className, text) {
  const node = document.createElement(name);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Round tick steps to 1, 2, 5 or 10 times a power of ten, so a y-axis reads 0, 500, 1,000 rather
// than 0, 437, 874. Steps of 2.5 are deliberately absent: a quarter-step prints as "0.3" and "0.8"
// under one decimal place, so every label would sit slightly away from its own gridline.
function niceScale(min, max, target = 5) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1, ticks: [0, 1] };
  if (min === max) {
    const bump = Math.abs(min) * 0.1 || 1;
    min -= bump;
    max += bump;
  }
  const span = max - min;
  const rough = span / Math.max(2, target);
  const magnitude = Math.pow(10, Math.floor(Math.log10(rough)));
  const normalised = rough / magnitude;
  const step = (normalised <= 1 ? 1 : normalised <= 2 ? 2 : normalised <= 5 ? 5 : 10) * magnitude;
  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const ticks = [];
  for (let value = start; value <= end + step / 2; value += step) ticks.push(Number(value.toPrecision(12)));
  // The step goes back to the caller so a tick formatter can match its precision to it: a 0.2 step
  // needs one decimal everywhere, a 20 step needs none.
  return { min: start, max: end, ticks, step };
}

// Space a chart's contents. The left margin fits y labels, the bottom margin the year labels.
function layoutFor(width, height, { left = 58, right = 16, top = 18, bottom = 30 } = {}) {
  return { width, height, left, right, top, bottom, innerWidth: Math.max(10, width - left - right), innerHeight: Math.max(10, height - top - bottom) };
}

// The tooltip box: a title line (year) and a value line, positioned over the hovered point and
// kept inside the chart's own box.
function makeTooltip(host) {
  const tip = htmlEl('div', 'chart-tip');
  tip.hidden = true;
  host.append(tip);
  return {
    node: tip,
    show(x, y, title, value) {
      tip.replaceChildren(htmlEl('span', 'chart-tip-year', title), htmlEl('strong', 'chart-tip-value', value));
      tip.hidden = false;
      const box = host.getBoundingClientRect();
      const tipWidth = tip.offsetWidth || 120;
      const left = Math.min(Math.max(8, x - tipWidth / 2), box.width - tipWidth - 8);
      const top = Math.max(4, y - tip.offsetHeight - 10);
      tip.style.left = `${left}px`;
      tip.style.top = `${top}px`;
    },
    hide() {
      tip.hidden = true;
    },
  };
}

// A line chart for one series of [year, value] pairs. Options:
//   format       (value) => string, used in the tooltip and on the y axis when tickFormat is absent
//   tickFormat   (value, step) => string, optional, for short y-axis labels; step is the tick spacing
//   tone         'accent' | 'teal', which CSS variable paints the line
//   label        what the series is, for the aria description and the tooltip title
//   area         fill under the line (default true)
// Line charts read trend, not magnitude: the y axis hugs the data (see render()). Bars are the
// exception and always hang from zero, because a bar's length *is* the quantity.
//   dashed       draw a dashed line, for a series with survey gaps
//   height       pixel height, or a function of the chart's width
export function buildLineChart(host, options) {
  const state = {
    points: [],
    domain: null,
    destroyed: false,
  };
  const tip = makeTooltip(host);
  const svg = svgEl('svg', { class: 'chart-svg', role: 'img' });
  host.prepend(svg);
  const gradientId = `area-${Math.random().toString(36).slice(2, 9)}`;

  function heightFor(width) {
    const asked = typeof options.height === 'function' ? options.height(width) : options.height;
    return Math.round(asked || (width < 560 ? 210 : 268));
  }

  function visiblePoints() {
    const [from, to] = state.domain ?? [-Infinity, Infinity];
    return state.points.filter(([year]) => year >= from && year <= to);
  }

  function render() {
    if (state.destroyed) return;
    const width = Math.round(host.clientWidth || host.getBoundingClientRect().width);
    if (width < 40) return;
    const height = heightFor(width);
    const chart = layoutFor(width, height);
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.replaceChildren(svgEl('title', {}, `${options.label}, ${visiblePoints().length} yearly observations`));

    const points = visiblePoints();
    if (points.length === 0) return;
    const values = points.map(([, value]) => value);
    // Every tick is printed, so a padded axis cannot hide the value: it stops a series that moves
    // 12% inside a 300M range from rendering as a flat line, which is what a zero-based axis does
    // to population, GDP and any other large level series.
    const valuesLow = Math.min(...values);
    const valuesHigh = Math.max(...values);
    const pad = (valuesHigh - valuesLow) * 0.12 || Math.abs(valuesHigh) * 0.1 || 1;
    const low = valuesLow - pad;
    const high = valuesHigh + pad;
    const scale = niceScale(low, high, width < 480 ? 4 : 5);
    const years = points.map(([year]) => year);
    const xMin = Math.min(...years);
    const xMax = Math.max(...years);
    // The series is inset by the dot radius, so the first and last markers sit wholly inside the
    // plot instead of hanging over its edge and crowding the y-axis labels.
    const inset = 5;
    const xFor = (year) =>
      xMax === xMin
        ? chart.left + chart.innerWidth / 2
        : chart.left + inset + ((year - xMin) / (xMax - xMin)) * (chart.innerWidth - inset * 2);
    const yFor = (value) => chart.top + chart.innerHeight - ((value - scale.min) / (scale.max - scale.min || 1)) * chart.innerHeight;

    const grid = svgEl('g', { class: 'chart-grid' });
    const tickFormat = options.tickFormat ?? options.format;
    for (const tick of scale.ticks) {
      const y = yFor(tick);
      if (y < chart.top - 0.5 || y > chart.top + chart.innerHeight + 0.5) continue;
      grid.append(
        svgEl('line', { x1: chart.left, x2: chart.left + chart.innerWidth, y1: y, y2: y, class: 'grid-line' }),
        svgEl('text', { x: chart.left - 10, y: y + 4, class: 'axis-label axis-label-y', 'text-anchor': 'end' }, tickFormat(tick, scale.step)),
      );
    }
    svg.append(grid);

    // A zero line for values that cross it, drawn a little stronger than the grid.
    if (scale.min < 0 && scale.max > 0) {
      svg.append(svgEl('line', { x1: chart.left, x2: chart.left + chart.innerWidth, y1: yFor(0), y2: yFor(0), class: 'zero-line' }));
    }

    // The series' own mean, dashed across the plot with a small label: it turns "is this year high?"
    // into a glance instead of mental arithmetic, and it moves with the visible range like the line
    // does. Its label moves along the line until it finds a spot no marker covers.
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const meanY = yFor(mean);
    if (meanY >= chart.top && meanY <= chart.top + chart.innerHeight) {
      svg.append(
        svgEl('line', {
          x1: chart.left,
          x2: chart.left + chart.innerWidth,
          y1: meanY,
          y2: meanY,
          class: 'mean-line',
          stroke: 'currentColor',
          'stroke-opacity': '0.4',
          'stroke-width': '1.2',
          'stroke-dasharray': '4 4',
        }),
      );
      // The label walks nine positions along the line, above it first and then below, and takes the
      // first one no marker covers: "mean" is about 28px wide and 11px tall, and a marker's centre
      // has to stay outside that box plus a few pixels. A dense series is why one fixed end is not
      // enough; a sparse one simply lands at the first position.
      const labelHalfWidth = 19;
      const covers = (cx, baseY) =>
        points.some(([year, value]) => Math.abs(xFor(year) - cx) < labelHalfWidth && yFor(value) > baseY - 13 && yFor(value) < baseY + 5);
      const spots = [];
      for (const fraction of [0.08, 0.2, 0.32, 0.44, 0.5, 0.56, 0.68, 0.8, 0.92]) {
        const cx = chart.left + 6 + fraction * (chart.innerWidth - 12);
        for (const baseY of [meanY - 7, meanY + 18]) {
          if (baseY < chart.top + 12 || baseY > chart.top + chart.innerHeight - 2) continue;
          spots.push({ cx, baseY });
        }
      }
      const spot = spots.find(({ cx, baseY }) => !covers(cx, baseY)) ?? spots[0] ?? { cx: chart.left + 6, baseY: meanY - 7 };
      svg.append(
        svgEl(
          'text',
          {
            x: spot.cx,
            y: spot.baseY,
            class: 'mean-label',
            'text-anchor': 'middle',
            fill: 'currentColor',
            'fill-opacity': '0.6',
            'font-size': '10.5',
            'letter-spacing': '0.04em',
          },
          'mean',
        ),
      );
    }

    // Year labels: every year when there is room, otherwise every second or third.
    const labelEvery = chart.innerWidth / Math.max(1, points.length - 1) < 34 ? 3 : chart.innerWidth / Math.max(1, points.length - 1) < 52 ? 2 : 1;
    const xAxis = svgEl('g', { class: 'chart-xaxis' });
    points.forEach(([year], index) => {
      if (index % labelEvery !== 0 && index !== points.length - 1) return;
      xAxis.append(svgEl('text', { x: xFor(year), y: chart.top + chart.innerHeight + 20, class: 'axis-label axis-label-x', 'text-anchor': 'middle' }, String(year)));
    });
    svg.append(xAxis);

    const linePath = points.map(([year, value], index) => `${index === 0 ? 'M' : 'L'}${xFor(year).toFixed(2)} ${yFor(value).toFixed(2)}`).join(' ');

    if (options.area !== false && points.length > 1) {
      const defs = svgEl('defs');
      const gradient = svgEl('linearGradient', { id: gradientId, x1: 0, y1: 0, x2: 0, y2: 1, class: `area-gradient tone-${options.tone ?? 'accent'}` });
      gradient.append(svgEl('stop', { offset: '0%', class: 'area-stop-top' }), svgEl('stop', { offset: '100%', class: 'area-stop-bottom' }));
      defs.append(gradient);
      svg.append(defs);
      const base = yFor(scale.min);
      const areaPath = `${linePath} L${xFor(points[points.length - 1][0]).toFixed(2)} ${base.toFixed(2)} L${xFor(points[0][0]).toFixed(2)} ${base.toFixed(2)} Z`;
      svg.append(svgEl('path', { d: areaPath, fill: `url(#${gradientId})`, class: 'chart-area' }));
      // The stops take their colour from the gradient's tone class, which sets `color`, so an
      // amber chart fills amber and a teal one teal without the builder knowing either colour.
    }

    svg.append(
      svgEl('path', {
        d: linePath,
        class: `chart-line tone-${options.tone ?? 'accent'}`,
        'stroke-dasharray': options.dashed ? '5 5' : 'none',
      }),
    );

    const dots = svgEl('g', { class: 'chart-dots' });
    for (const [year, value] of points) {
      dots.append(svgEl('circle', { cx: xFor(year), cy: yFor(value), r: width < 480 ? 2.6 : 3.2, class: `chart-dot tone-${options.tone ?? 'accent'}` }));
    }
    svg.append(dots);

    // Pointer read-out: a crosshair at the nearest year, the tooltip above it.
    const crosshair = svgEl('line', { class: 'chart-crosshair', y1: chart.top, y2: chart.top + chart.innerHeight, x1: 0, x2: 0, visibility: 'hidden' });
    svg.append(crosshair);
    const focus = svgEl('circle', { r: 5, class: `chart-focus tone-${options.tone ?? 'accent'}`, visibility: 'hidden' });
    svg.append(focus);

    function nearest(clientX) {
      const box = svg.getBoundingClientRect();
      const local = ((clientX - box.left) / box.width) * width;
      let best = points[0];
      let bestDistance = Infinity;
      for (const point of points) {
        const distance = Math.abs(xFor(point[0]) - local);
        if (distance < bestDistance) {
          best = point;
          bestDistance = distance;
        }
      }
      return best;
    }

    svg.onpointermove = (event) => {
      const [year, value] = nearest(event.clientX);
      const x = xFor(year);
      const y = yFor(value);
      crosshair.setAttribute('x1', x);
      crosshair.setAttribute('x2', x);
      crosshair.setAttribute('visibility', 'visible');
      focus.setAttribute('cx', x);
      focus.setAttribute('cy', y);
      focus.setAttribute('visibility', 'visible');
      // The title names the series and the year, so a tapped point still says what it is when the
      // heading has scrolled away.
      tip.show(x, y, `${year} \u00b7 ${options.label}`, options.format(value));
    };
    svg.onpointerleave = () => {
      crosshair.setAttribute('visibility', 'hidden');
      focus.setAttribute('visibility', 'hidden');
      tip.hide();
    };
  }

  let frame = 0;
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(render);
  });
  observer.observe(host);

  return {
    update(points) {
      state.points = points;
      render();
    },
    setDomain(domain) {
      state.domain = domain;
      render();
    },
    destroy() {
      state.destroyed = true;
      observer.disconnect();
      tip.node.remove();
      svg.remove();
    },
  };
}

// A bar chart for one series of [year, value] pairs, signed: bars below zero hang from the zero
// line, which is what a growth rate or an inflation rate needs. Options: format, tickFormat, tone,
// label, height, valueLabels (print the value over each bar when the bars are wide enough).
export function buildBarChart(host, options) {
  const state = { points: [], domain: null, destroyed: false };
  const tip = makeTooltip(host);
  const svg = svgEl('svg', { class: 'chart-svg', role: 'img' });
  host.prepend(svg);

  function render() {
    if (state.destroyed) return;
    const width = Math.round(host.clientWidth || host.getBoundingClientRect().width);
    if (width < 40) return;
    const height = Math.round(typeof options.height === 'function' ? options.height(width) : options.height || (width < 560 ? 200 : 240));
    const chart = layoutFor(width, height, { top: 24, bottom: 30, right: 14 });
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.replaceChildren(svgEl('title', {}, `${options.label} by year`));

    const [from, to] = state.domain ?? [-Infinity, Infinity];
    const points = state.points.filter(([year]) => year >= from && year <= to);
    if (points.length === 0) return;
    const values = points.map(([, value]) => value);
    const scale = niceScale(Math.min(0, ...values), Math.max(0, ...values), width < 480 ? 4 : 5);
    const yFor = (value) => chart.top + chart.innerHeight - ((value - scale.min) / (scale.max - scale.min || 1)) * chart.innerHeight;

    const tickFormat = options.tickFormat ?? options.format;
    const grid = svgEl('g', { class: 'chart-grid' });
    for (const tick of scale.ticks) {
      const y = yFor(tick);
      grid.append(
        svgEl('line', { x1: chart.left, x2: chart.left + chart.innerWidth, y1: y, y2: y, class: tick === 0 ? 'zero-line' : 'grid-line' }),
        svgEl('text', { x: chart.left - 10, y: y + 4, class: 'axis-label axis-label-y', 'text-anchor': 'end' }, tickFormat(tick, scale.step)),
      );
    }
    svg.append(grid);

    const slot = chart.innerWidth / points.length;
    const barWidth = Math.max(6, Math.min(52, slot * 0.62));
    const zeroY = yFor(0);
    const labelEvery = slot < 26 ? 2 : 1;
    points.forEach(([year, value], index) => {
      const cx = chart.left + slot * (index + 0.5);
      const y = yFor(value);
      const top = Math.min(y, zeroY);
      const barHeight = Math.max(1.5, Math.abs(zeroY - y));
      const bar = svgEl('rect', {
        x: cx - barWidth / 2,
        y: top,
        width: barWidth,
        height: barHeight,
        rx: Math.min(4, barWidth / 3),
        class: `chart-bar tone-${options.tone ?? 'teal'}${value < 0 ? ' is-negative' : ''}`,
      });
      bar.addEventListener('pointerenter', () => tip.show(cx, top, String(year), options.format(value)));
      bar.addEventListener('pointerleave', () => tip.hide());
      svg.append(bar);
      if (index % labelEvery === 0 || points.length < 8) {
        svg.append(svgEl('text', { x: cx, y: chart.top + chart.innerHeight + 20, class: 'axis-label axis-label-x', 'text-anchor': 'middle' }, String(year)));
      }
      if (options.valueLabels !== false && barWidth >= 22) {
        const labelY = value < 0 ? top + barHeight + 12 : top - 6;
        svg.append(svgEl('text', { x: cx, y: labelY, class: 'bar-value', 'text-anchor': 'middle' }, options.format(value)));
      }
    });
  }

  let frame = 0;
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(render);
  });
  observer.observe(host);

  return {
    update(points) {
      state.points = points;
      render();
    },
    setDomain(domain) {
      state.domain = domain;
      render();
    },
    destroy() {
      state.destroyed = true;
      observer.disconnect();
      tip.node.remove();
      svg.remove();
    },
  };
}
