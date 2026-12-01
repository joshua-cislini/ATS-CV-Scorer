// @ts-check

/**
 * Local report exporter (.json and .txt) using Blob + URL.createObjectURL.
 * Zero network calls.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Creates a 16px download SVG icon (1.5 stroke).
 * @returns {SVGElement}
 */
function createDownloadIcon() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '15');
  svg.setAttribute('height', '15');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4');
  const poly = document.createElementNS(SVG_NS, 'polyline');
  poly.setAttribute('points', '7 10 12 15 17 10');
  const line = document.createElementNS(SVG_NS, 'line');
  line.setAttribute('x1', '12');
  line.setAttribute('y1', '15');
  line.setAttribute('x2', '12');
  line.setAttribute('y2', '3');

  svg.append(path, poly, line);
  return svg;
}

/**
 * Triggers a local file download in the browser.
 * @param {string} filename
 * @param {string} content
 * @param {string} mimeType
 */
function downloadLocalBlob(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Formats a DiagnosticReport as a clean human-readable plain-text diagnostic.
 * @param {import('../types.js').DiagnosticReport} report
 * @returns {string}
 */
export function formatReportAsText(report) {
  const lines = [
    '====================================================================',
    'ATS PARSEABILITY & ALIGNMENT DIAGNOSTIC REPORT (100% LOCAL)',
    '====================================================================',
    `File: ${report.fileName} (${report.fileType.toUpperCase()})`,
    `Generated: ${report.generatedAt}`,
    `Overall Score: ${report.overallScore} / 100 (${report.overallStatus.toUpperCase()})`,
    `Scoring Mode: ${
      report.scoringMode === 'full'
        ? 'Full 100-pt Mode (with Job Description)'
        : `Structural Only (${report.structuralRawScore}/${report.structuralMaxScore} auto-scaled to 100)`
    }`,
    '',
    'Note: Different employers configure different ATS parsers and rules.',
    '',
    '--- RUBRIC BREAKDOWN ---',
  ];

  for (const cat of report.categories) {
    lines.push(
      `\n[${cat.status.toUpperCase()}] ${cat.title}: ${cat.skipped ? 'SKIPPED' : `${cat.score}/${cat.maxScore}`}`
    );
    lines.push(`  ${cat.summary}`);
    for (const chk of cat.checks) {
      lines.push(`  * ${chk.title} (${chk.score}/${chk.maxScore}, ${chk.status.toUpperCase()}): ${chk.summary}`);
      if (chk.fix) lines.push(`    Fix: ${chk.fix}`);
    }
  }

  if (report.keywordAnalysis.jdProvided) {
    lines.push('\n--- JD KEYWORD ALIGNMENT ---');
    lines.push(
      `Matched (${report.keywordAnalysis.matched.length}): ${report.keywordAnalysis.matched.map((m) => m.display).join(', ') || 'None'}`
    );
    lines.push(
      `Missing (${report.keywordAnalysis.missing.length}): ${report.keywordAnalysis.missing.map((m) => m.display).join(', ') || 'None'}`
    );
  }

  lines.push('\n--- EXTRACTED ENTITIES ---');
  lines.push(`Emails: ${report.entities.emails.join(', ') || 'None'}`);
  lines.push(`Phones: ${report.entities.phones.join(', ') || 'None'}`);
  lines.push(`Header/Footer-Only Traps: ${report.entities.headerOnlyContacts.map((c) => `${c.type}: ${c.value}`).join(', ') || 'None'}`);
  lines.push(`Sections: ${report.entities.sections.map((s) => `${s.category} ("${s.heading}" @ line ${s.lineNumber})`).join('; ') || 'None'}`);
  lines.push(`Date Ranges: ${report.entities.dateRanges.map((d) => d.raw).join('; ') || 'None'}`);

  lines.push('\n--- EXACT RAW EXTRACTED TEXT STREAM ---');
  lines.push(report.rawText || '[Empty]');

  return lines.join('\n');
}

/**
 * Renders Export JSON and Export TXT buttons.
 * @param {HTMLElement} container
 * @param {import('../types.js').DiagnosticReport} report
 */
export function renderReportExporter(container, report) {
  container.textContent = '';

  const title = document.createElement('div');
  title.className = 'title-4';
  title.textContent = 'Export local report';

  const hint = document.createElement('p');
  hint.className = 'caption-2 text-muted';
  hint.textContent = 'Download the rubric breakdown and raw stream';

  const row = document.createElement('div');
  row.className = 'btn-row';

  const baseName = (report.fileName || 'resume').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_');

  /**
   * @param {HTMLButtonElement} btn
   * @param {string} defaultText
   * @param {string} feedbackText
   */
  function flashExportState(btn, defaultText, feedbackText) {
    const labelSpan = btn.querySelector('span');
    if (!labelSpan) return;
    labelSpan.textContent = feedbackText;
    window.setTimeout(() => {
      labelSpan.textContent = defaultText;
    }, 1500);
  }

  const jsonBtn = document.createElement('button');
  jsonBtn.type = 'button';
  jsonBtn.id = 'export-json-btn';
  jsonBtn.className = 'btn btn-glass button-sm';
  const jsonLabel = document.createElement('span');
  jsonLabel.textContent = 'Download .json';
  jsonBtn.append(createDownloadIcon(), jsonLabel);
  jsonBtn.addEventListener('click', () => {
    downloadLocalBlob(
      `ats-diagnostic-${baseName}.json`,
      JSON.stringify(report, null, 2),
      'application/json;charset=utf-8'
    );
    flashExportState(jsonBtn, 'Download .json', 'Saved .json');
  });

  const txtBtn = document.createElement('button');
  txtBtn.type = 'button';
  txtBtn.id = 'export-txt-btn';
  txtBtn.className = 'btn btn-glass button-sm';
  const txtLabel = document.createElement('span');
  txtLabel.textContent = 'Download .txt';
  txtBtn.append(createDownloadIcon(), txtLabel);
  txtBtn.addEventListener('click', () => {
    downloadLocalBlob(
      `ats-diagnostic-${baseName}.txt`,
      formatReportAsText(report),
      'text/plain;charset=utf-8'
    );
    flashExportState(txtBtn, 'Download .txt', 'Saved .txt');
  });

  row.append(jsonBtn, txtBtn);
  container.append(title, hint, row);
}
