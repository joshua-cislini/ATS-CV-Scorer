// @ts-check

/**
 * Accessible SVG Radial Score Gauge and quick diagnostic telemetry summary.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Renders the Overall Score Gauge + ATS framing & mode badge.
 * @param {HTMLElement} container
 * @param {import('../types.js').DiagnosticReport} report
 */
export function renderScoreGauge(container, report) {
  container.textContent = '';

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, report.overallScore));
  const offset = circumference - (clamped / 100) * circumference;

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
  svg.setAttribute('viewBox', '0 0 128 128');
  svg.setAttribute('width', '128');
  svg.setAttribute('height', '128');
  svg.setAttribute('role', 'img');
  svg.setAttribute(
    'aria-label',
    `ATS Parseability and Alignment Diagnostic score: ${clamped} out of 100 (${labelMap[report.overallStatus]})`
  );

  const track = document.createElementNS(SVG_NS, 'circle');
  track.setAttribute('cx', '64');
  track.setAttribute('cy', '64');
  track.setAttribute('r', String(radius));
  track.setAttribute('class', 'gauge-track');

  const arc = document.createElementNS(SVG_NS, 'circle');
  arc.setAttribute('cx', '64');
  arc.setAttribute('cy', '64');
  arc.setAttribute('r', String(radius));
  arc.setAttribute('class', 'gauge-arc');
  arc.setAttribute('stroke', colorMap[report.overallStatus]);
  arc.setAttribute('stroke-dasharray', String(circumference));
  arc.setAttribute('stroke-dashoffset', String(offset));

  svg.append(track, arc);

  const center = document.createElement('div');
  center.className = 'gauge-center';

  const num = document.createElement('span');
  num.className = 'heading-4 tabular';
  num.textContent = String(clamped);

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

  info.append(headingRow, disclaimer);
  container.append(svgWrap, info);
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

  const stats = [
    {
      label: 'Reading order jumps',
      val: String(report.readingOrderAnomalies.length),
    },
    {
      label: 'Glyph issues',
      val: String(report.encodingAnomalies.length),
    },
    {
      label: 'Sections detected',
      val: String(report.entities.sections.length),
    },
    {
      label: report.keywordAnalysis.jdProvided ? 'Keywords matched' : 'Skills detected',
      val: report.keywordAnalysis.jdProvided
        ? `${report.keywordAnalysis.matched.length} / ${report.keywordAnalysis.totalJdKeywords}`
        : String(report.entities.skillsFound.length),
    },
  ];

  for (const s of stats) {
    const box = document.createElement('div');
    box.className = 'stat-mini';
    const lbl = document.createElement('div');
    lbl.className = 'caption-5 text-muted';
    lbl.textContent = s.label;
    const val = document.createElement('div');
    val.className = 'body-4 tabular mono';
    val.textContent = s.val;
    box.append(lbl, val);
    grid.append(box);
  }

  container.append(title, grid);
}
