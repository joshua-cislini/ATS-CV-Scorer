// @ts-check

import { enhanceAccordionDetails, prefersReducedMotion } from '../ui/motion.js';

/**
 * Expandable Sub-Score Cards (<details>/<summary>) with smooth height animations,
 * GPU-composited progress bars, itemized fixes, and interactive keyword focus chips.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Creates a 16px line chevron icon with 1.5 stroke.
 * @returns {SVGElement}
 */
function createChevron() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('class', 'chevron-icon');
  svg.setAttribute('aria-hidden', 'true');
  const poly = document.createElementNS(SVG_NS, 'polyline');
  poly.setAttribute('points', '9 18 15 12 9 6');
  svg.append(poly);
  return svg;
}

/**
 * Renders the four expandable Sub-Score Cards.
 * @param {HTMLElement} container
 * @param {import('../types.js').DiagnosticReport} report
 */
export function renderSubScoreCards(container, report) {
  container.textContent = '';

  const tagClass = {
    pass: 'status-tag tag-pass caption-3',
    warn: 'status-tag tag-warn caption-3',
    fail: 'status-tag tag-fail caption-3',
    info: 'status-tag tag-info caption-3',
  };

  const statusLabel = {
    pass: 'Pass',
    warn: 'Warning',
    fail: 'Fail',
    info: 'Optional',
  };

  /** @type {Array<{ fill: HTMLElement, target: number, delay: number }>} */
  const barTargets = [];

  report.categories.forEach((cat, idx) => {
    const details = document.createElement('details');
    details.className = 'subscore-card glass-card glass-interactive';
    details.dataset.categoryId = cat.id;
    if (cat.status === 'fail' || cat.status === 'warn' || cat.id === 'alignment') {
      details.open = true;
    }

    const summary = document.createElement('summary');
    summary.className = 'subscore-summary';

    const topRow = document.createElement('div');
    topRow.className = 'subscore-top';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'subscore-title-wrap title-3';
    titleWrap.append(createChevron());
    const titleText = document.createElement('span');
    titleText.textContent = cat.title;
    titleWrap.append(titleText);

    const scoreWrap = document.createElement('div');
    scoreWrap.className = 'subscore-score-wrap';

    const pts = document.createElement('span');
    pts.className = 'body-4 tabular mono';
    pts.textContent = cat.skipped ? `— / ${cat.maxScore}` : `${cat.score} / ${cat.maxScore}`;

    const badge = document.createElement('span');
    badge.className = tagClass[cat.status];
    badge.textContent = statusLabel[cat.status];

    scoreWrap.append(pts, badge);
    topRow.append(titleWrap, scoreWrap);

    const bar = document.createElement('div');
    bar.className = 'progress-bar';
    const fill = document.createElement('div');
    fill.className = `progress-fill is-${cat.status}`;
    const ratio = cat.skipped ? 0 : Math.max(0, Math.min(1, cat.score / cat.maxScore));
    if (prefersReducedMotion()) {
      fill.style.setProperty('--pct', String(ratio));
    } else {
      fill.style.setProperty('--pct', '0');
      barTargets.push({ fill, target: ratio, delay: idx * 55 });
    }
    bar.append(fill);

    const desc = document.createElement('p');
    desc.className = 'caption-2 text-secondary';
    desc.textContent = cat.summary;

    summary.append(topRow, bar, desc);

    const body = document.createElement('div');
    body.className = 'subscore-body';

    for (const chk of cat.checks) {
      const item = document.createElement('div');
      item.className = 'check-item';

      const chkHeader = document.createElement('div');
      chkHeader.className = 'check-header';

      const chkTitle = document.createElement('div');
      chkTitle.className = 'body-4';
      chkTitle.textContent = chk.title;

      const chkRight = document.createElement('div');
      chkRight.className = 'subscore-score-wrap';

      const chkPts = document.createElement('span');
      chkPts.className = 'caption-3 tabular mono';
      chkPts.textContent =
        cat.skipped && chk.id === 'jd-keyword-overlap'
          ? `— / ${chk.maxScore}`
          : `${chk.score} / ${chk.maxScore}`;

      const chkTag = document.createElement('span');
      chkTag.className = tagClass[chk.status];
      chkTag.textContent = statusLabel[chk.status];

      chkRight.append(chkPts, chkTag);
      chkHeader.append(chkTitle, chkRight);

      const chkSummary = document.createElement('p');
      chkSummary.className = 'caption-2 text-secondary';
      chkSummary.textContent = chk.summary;

      item.append(chkHeader, chkSummary);

      if (chk.details && chk.details.length > 0) {
        const ul = document.createElement('ul');
        ul.className = 'check-details caption-5';
        for (const d of chk.details) {
          const li = document.createElement('li');
          li.textContent = d;
          ul.append(li);
        }
        item.append(ul);
      }

      if (chk.fix) {
        const fixBox = document.createElement('div');
        fixBox.className = 'check-fix caption-2';
        const strong = document.createElement('strong');
        strong.className = 'caption-3';
        strong.textContent = 'Suggested fix: ';
        fixBox.append(strong, document.createTextNode(chk.fix));
        item.append(fixBox);
      }

      body.append(item);
    }

    if (cat.id === 'alignment' && report.keywordAnalysis.jdProvided) {
      const kwBox = document.createElement('div');
      kwBox.className = 'check-item';

      const matchedLabel = document.createElement('div');
      matchedLabel.className = 'caption-3 text-secondary';
      matchedLabel.textContent = `Matched keywords (${report.keywordAnalysis.matched.length}) — click to locate in raw stream`;
      kwBox.append(matchedLabel);

      const matchedChips = document.createElement('div');
      matchedChips.className = 'chip-list';
      if (report.keywordAnalysis.matched.length === 0) {
        const empty = document.createElement('span');
        empty.className = 'caption-2 text-secondary';
        empty.textContent = 'No target job keywords matched yet';
        matchedChips.append(empty);
      } else {
        for (const m of report.keywordAnalysis.matched) {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'kw-chip kw-chip-matched is-clickable caption-4';
          chip.textContent = m.cvCount > 1 ? `${m.display} (${m.cvCount}x)` : m.display;
          chip.title = `Locate in raw stream (matched as: ${m.matchedAs.join(', ')})`;
          chip.addEventListener('click', () => {
            window.dispatchEvent(
              new CustomEvent('ats:focus-keyword', {
                detail: { label: m.display, matchedAs: m.matchedAs },
              })
            );
          });
          matchedChips.append(chip);
        }
      }
      kwBox.append(matchedChips);

      const missingLabel = document.createElement('div');
      missingLabel.className = 'caption-3 text-secondary mt-sm';
      missingLabel.textContent = `Missing job keywords (${report.keywordAnalysis.missing.length})`;
      kwBox.append(missingLabel);

      const missingChips = document.createElement('div');
      missingChips.className = 'chip-list';
      if (report.keywordAnalysis.missing.length === 0) {
        const none = document.createElement('span');
        none.className = 'caption-2 text-secondary';
        none.textContent = 'All extracted job keywords were found in your resume';
        missingChips.append(none);
      } else {
        for (const ms of report.keywordAnalysis.missing) {
          const chip = document.createElement('span');
          chip.className = 'kw-chip kw-chip-missing caption-4';
          chip.textContent = ms.display;
          missingChips.append(chip);
        }
      }
      kwBox.append(missingChips);
      body.append(kwBox);
    }

    details.append(summary, body);
    enhanceAccordionDetails(details);
    container.append(details);
  });

  if (barTargets.length > 0) {
    window.requestAnimationFrame(() => {
      for (const item of barTargets) {
        window.setTimeout(() => {
          item.fill.style.setProperty('--pct', String(item.target));
        }, item.delay);
      }
    });
  }
}
