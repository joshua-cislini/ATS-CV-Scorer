// @ts-check

import { animateNumber, prefersReducedMotion, setDetailsOpenSmooth } from '../ui/motion.js';

/**
 * Accessible SVG Radial Score Gauge with 48-tick optical dial,
 * animated arc draw, count-up tweening, and interactive pillar jump bar.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Renders the Overall Score Gauge + ATS framing & pillar jump buttons.
 * @param {HTMLElement} container
 * @param {import('../types.js').DiagnosticReport} report
 */
export function renderScoreGauge(container, report) {
  container.textContent = '';

  const size = 152;
  const centerCoord = size / 2;
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, report.overallScore));
  const targetOffset = circumference - (clamped / 100) * circumference;

  const colorMap = {
    pass: 'var(--pass)',
    warn: 'var(--warn)',
    fail: 'var(--fail)',
  };
  const labelMap = {
    pass: 'Strong parseability',
    warn: 'Needs formatting cleanup',
    fail: 'High parse risk',
  };
  const tagClassMap = {
    pass: 'status-tag tag-pass caption-3',
    warn: 'status-tag tag-warn caption-3',
    fail: 'status-tag tag-fail caption-3',
  };

  const svgWrap = document.createElement('div');
  svgWrap.className = 'gauge-svg-wrap';

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('role', 'img');
  svg.setAttribute(
    'aria-label',
    `ATS Parseability and Alignment Diagnostic score: ${clamped} out of 100 (${labelMap[report.overallStatus]})`
  );

  // Outer 48-tick optical instrument dial
  const ticksGroup = document.createElementNS(SVG_NS, 'g');
  ticksGroup.setAttribute('class', 'gauge-ticks');
  const tickCount = 48;
  for (let i = 0; i < tickCount; i += 1) {
    const angle = (i / tickCount) * Math.PI * 2 - Math.PI / 2;
    const isMajor = i % 4 === 0;
    const innerR = isMajor ? 69 : 71;
    const outerR = 74;
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', (centerCoord + Math.cos(angle) * innerR).toFixed(2));
    line.setAttribute('y1', (centerCoord + Math.sin(angle) * innerR).toFixed(2));
    line.setAttribute('x2', (centerCoord + Math.cos(angle) * outerR).toFixed(2));
    line.setAttribute('y2', (centerCoord + Math.sin(angle) * outerR).toFixed(2));
    if (isMajor) line.setAttribute('class', 'is-major');
    ticksGroup.append(line);
  }

  const track = document.createElementNS(SVG_NS, 'circle');
  track.setAttribute('cx', String(centerCoord));
  track.setAttribute('cy', String(centerCoord));
  track.setAttribute('r', String(radius));
  track.setAttribute('class', 'gauge-track');

  const arc = document.createElementNS(SVG_NS, 'circle');
  arc.setAttribute('cx', String(centerCoord));
  arc.setAttribute('cy', String(centerCoord));
  arc.setAttribute('r', String(radius));
  arc.setAttribute('class', 'gauge-arc');
  arc.setAttribute('stroke', colorMap[report.overallStatus]);
  arc.setAttribute('stroke-dasharray', String(circumference));
  arc.setAttribute('stroke-dashoffset', prefersReducedMotion() ? String(targetOffset) : String(circumference));

  svg.append(ticksGroup, track, arc);

  const center = document.createElement('div');
  center.className = 'gauge-center';

  const num = document.createElement('span');
  num.className = 'heading-4 tabular';
  num.textContent = prefersReducedMotion() ? String(clamped) : '0';

  const denom = document.createElement('span');
  denom.className = 'caption-4 text-muted tabular mono';
  denom.textContent = '/ 100';

  center.append(num, denom);
  svgWrap.append(svg, center);

  const info = document.createElement('div');
  info.className = 'gauge-info';

  const headingRow = document.createElement('div');
  headingRow.className = 'gauge-heading-row';

  const title = document.createElement('h2');
  title.className = 'title-2';
  title.textContent = 'ATS Parseability & Alignment Diagnostic';

  const statusTag = document.createElement('span');
  statusTag.className = tagClassMap[report.overallStatus];
  statusTag.textContent = labelMap[report.overallStatus];

  const modeTag = document.createElement('span');
  modeTag.className = 'status-tag tag-info caption-3';
  modeTag.textContent =
    report.scoringMode === 'full'
      ? 'Full 100 point mode'
      : `Structural mode (${report.structuralRawScore}/${report.structuralMaxScore} scaled)`;

  headingRow.append(title, statusTag, modeTag);

  const disclaimer = document.createElement('p');
  disclaimer.className = 'caption-2 text-secondary';
  disclaimer.textContent =
    'Different employers configure different ATS parsers and screening rules. This diagnostic measures text extractability, coordinate reading order, entity detection, and deterministic keyword overlap.';

  // Interactive quick-jump bar to category breakdown cards
  const jumpBar = document.createElement('div');
  jumpBar.className = 'gauge-pillar-jumps';

  const shortNames = {
    extractability: 'Extractability',
    layout: 'Layout',
    structure: 'Structure',
    alignment: 'Alignment',
  };

  for (const cat of report.categories) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pillar-jump-btn caption-4';
    const dot = document.createElement('span');
    dot.className = `pillar-dot is-${cat.status}`;
    dot.setAttribute('aria-hidden', 'true');
    const lbl = document.createElement('span');
    lbl.textContent = shortNames[cat.id] || cat.title;
    const score = document.createElement('span');
    score.className = 'mono tabular text-muted';
    score.textContent = cat.skipped ? `—/${cat.maxScore}` : `${cat.score}/${cat.maxScore}`;
    btn.append(dot, lbl, score);

    btn.addEventListener('click', () => {
      const targetCard = /** @type {HTMLDetailsElement | null} */ (
        document.querySelector(`details[data-category-id="${cat.id}"]`)
      );
      if (targetCard) {
        setDetailsOpenSmooth(targetCard, true);
        targetCard.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
      }
    });

    jumpBar.append(btn);
  }

  info.append(headingRow, disclaimer, jumpBar);
  container.append(svgWrap, info);

  if (!prefersReducedMotion()) {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        arc.setAttribute('stroke-dashoffset', String(targetOffset));
      });
    });
    animateNumber(num, 0, clamped, 680);
  }
}

/**
 * Renders quick telemetry highlights next to the gauge.
 * @param {HTMLElement} container
 * @param {import('../types.js').DiagnosticReport} report
 */
export function renderQuickHighlights(container, report) {
  container.textContent = '';

  const title = document.createElement('div');
  title.className = 'title-4';
  title.textContent = 'Diagnostic telemetry';

  const grid = document.createElement('div');
  grid.className = 'quick-stats-grid';

  const jumpsCount = report.readingOrderAnomalies.length;
  const glyphCount = report.encodingAnomalies.length;
  const secCount = report.entities.sections.length;
  const jdProvided = report.keywordAnalysis.jdProvided;
  const kwMatched = report.keywordAnalysis.matched.length;
  const kwTotal = report.keywordAnalysis.totalJdKeywords;
  const skillsCount = report.entities.skillsFound.length;

  /** @type {Array<{ label: string, num: number, suffix: string, status: 'pass' | 'warn' | 'fail' | 'info' }>} */
  const stats = [
    {
      label: 'Reading order jumps',
      num: jumpsCount,
      suffix: '',
      status: jumpsCount === 0 ? 'pass' : jumpsCount <= 2 ? 'warn' : 'fail',
    },
    {
      label: 'Glyph issues',
      num: glyphCount,
      suffix: '',
      status: glyphCount === 0 ? 'pass' : 'fail',
    },
    {
      label: 'Sections detected',
      num: secCount,
      suffix: '',
      status: secCount >= 3 ? 'pass' : 'warn',
    },
    {
      label: jdProvided ? 'Keywords matched' : 'Skills detected',
      num: jdProvided ? kwMatched : skillsCount,
      suffix: jdProvided ? ` / ${kwTotal}` : '',
      status: jdProvided ? (kwMatched >= Math.ceil(kwTotal * 0.5) ? 'pass' : 'warn') : 'info',
    },
  ];

  for (const s of stats) {
    const box = document.createElement('div');
    box.className = 'stat-mini';

    const head = document.createElement('div');
    head.className = 'stat-mini-head';
    const lbl = document.createElement('div');
    lbl.className = 'caption-5 text-muted';
    lbl.textContent = s.label;
    const dot = document.createElement('span');
    dot.className = `pillar-dot is-${s.status}`;
    dot.setAttribute('aria-hidden', 'true');
    head.append(lbl, dot);

    const val = document.createElement('div');
    val.className = 'body-4 tabular mono';
    val.textContent = `${s.num}${s.suffix}`;

    box.append(head, val);
    grid.append(box);

    if (!prefersReducedMotion() && s.num > 0) {
      animateNumber(val, 0, s.num, 520, (v) => `${Math.round(v)}${s.suffix}`);
    }
  }

  container.append(title, grid);
}
