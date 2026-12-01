// @ts-check

/**
 * Local report exporter (.json and .txt) using Blob + URL.createObjectURL.
 * Zero network calls.
 */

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

  const jsonBtn = document.createElement('button');
  jsonBtn.type = 'button';
  jsonBtn.id = 'export-json-btn';
  jsonBtn.className = 'btn button-sm';
  jsonBtn.textContent = 'Download .json';
  jsonBtn.addEventListener('click', () => {
    downloadLocalBlob(
      `ats-diagnostic-${baseName}.json`,
      JSON.stringify(report, null, 2),
      'application/json;charset=utf-8'
    );
  });

  const txtBtn = document.createElement('button');
  txtBtn.type = 'button';
  txtBtn.id = 'export-txt-btn';
  txtBtn.className = 'btn button-sm';
  txtBtn.textContent = 'Download .txt';
  txtBtn.addEventListener('click', () => {
    downloadLocalBlob(
      `ats-diagnostic-${baseName}.txt`,
      formatReportAsText(report),
      'text/plain;charset=utf-8'
    );
  });

  row.append(jsonBtn, txtBtn);
  container.append(title, hint, row);
}
