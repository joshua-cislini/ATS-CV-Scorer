// @ts-check

import { findMatchedKeywordSpans } from '../engine/keywords.js';

/**
 * Side by side "ATS Raw View" Inspector:
 * Left pane = Extracted entities & parser telemetry.
 * Right pane = Exact raw extracted text stream with interactive highlights.
 */

/**
 * Resolves overlapping highlight ranges cleanly so text slices never duplicate or collide.
 * Priority: encoding > jump > keyword.
 * @param {Array<{ startOffset: number, endOffset: number, kind: 'encoding' | 'jump' | 'keyword', tooltip: string, badge?: string }>} spans
 * @param {number} maxLen
 */
function resolveNonOverlappingSpans(spans, maxLen) {
  const priority = { encoding: 3, jump: 2, keyword: 1 };
  const valid = spans
    .map((s) => ({
      ...s,
      startOffset: Math.max(0, Math.min(maxLen, s.startOffset)),
      endOffset: Math.max(0, Math.min(maxLen, s.endOffset)),
    }))
    .filter((s) => s.endOffset > s.startOffset)
    .sort((a, b) => priority[b.kind] - priority[a.kind] || a.startOffset - b.startOffset);

  /** @type {typeof valid} */
  const accepted = [];

  for (const s of valid) {
    let fragments = [{ ...s }];
    for (const placed of accepted) {
      /** @type {typeof valid} */
      const nextFragments = [];
      for (const frag of fragments) {
        if (frag.endOffset <= placed.startOffset || frag.startOffset >= placed.endOffset) {
          nextFragments.push(frag);
        } else {
          if (frag.startOffset < placed.startOffset) {
            nextFragments.push({ ...frag, endOffset: placed.startOffset });
          }
          if (frag.endOffset > placed.endOffset) {
            nextFragments.push({ ...frag, startOffset: placed.endOffset });
          }
        }
      }
      fragments = nextFragments;
      if (fragments.length === 0) break;
    }
    accepted.push(...fragments);
  }

  return accepted.sort((a, b) => a.startOffset - b.startOffset);
}

/**
 * Renders the Side by side Raw View Inspector.
 * @param {HTMLElement} container
 * @param {import('../types.js').ParsedDocument} parsedDoc
 * @param {import('../types.js').DiagnosticReport} report
 */
export function renderRawViewInspector(container, parsedDoc, report) {
  container.textContent = '';

  const split = document.createElement('div');
  split.className = 'inspector-split';

  // =========================================================================
  // LEFT PANE: Structured Extraction Summary
  // =========================================================================
  const leftPane = document.createElement('div');
  leftPane.className = 'inspector-pane';

  const leftHeader = document.createElement('div');
  leftHeader.className = 'pane-header';
  const leftTitle = document.createElement('h3');
  leftTitle.className = 'title-4';
  leftTitle.textContent = 'Parser extraction summary';
  const leftTag = document.createElement('span');
  leftTag.className = 'caption-3 telemetry-tag';
  leftTag.textContent = parsedDoc.fileType.toUpperCase();
  leftHeader.append(leftTitle, leftTag);

  const leftBody = document.createElement('div');
  leftBody.className = 'pane-body-scroll';

  // 1. Contact Fields
  const contactBlock = document.createElement('div');
  contactBlock.className = 'entity-section';
  const contactTitle = document.createElement('div');
  contactTitle.className = 'title-5 text-secondary';
  contactTitle.textContent = 'Contact fields in main body';
  contactBlock.append(contactTitle);

  const contactList = document.createElement('div');
  contactList.className = 'entity-kv-list';

  const e = report.entities;
  const contactRows = [
    ['Email', e.emails.join(', ') || 'Not detected in body'],
    ['Phone', e.phones.join(', ') || 'Not detected in body'],
    ['LinkedIn', e.linkedin.join(', ') || 'Not detected'],
    ['GitHub', e.github.join(', ') || 'Not detected'],
    ['Portfolio', e.portfolios.join(', ') || 'Not detected'],
    ['Location', e.location || 'Not detected'],
  ];

  for (const [k, v] of contactRows) {
    const row = document.createElement('div');
    row.className = 'entity-kv-row caption-2';
    const keyEl = document.createElement('span');
    keyEl.className = 'entity-key caption-4';
    keyEl.textContent = k;
    const valEl = document.createElement('span');
    valEl.className = 'entity-val';
    valEl.textContent = v;
    row.append(keyEl, valEl);
    contactList.append(row);
  }

  for (const trapped of e.headerOnlyContacts) {
    const row = document.createElement('div');
    row.className = 'entity-kv-row caption-2';
    const keyEl = document.createElement('span');
    keyEl.className = 'entity-key caption-4';
    keyEl.textContent = `${trapped.type} (header or footer only)`;
    const valWrap = document.createElement('span');
    valWrap.className = 'entity-val';
    const warnTag = document.createElement('span');
    warnTag.className = 'status-tag tag-fail caption-3';
    warnTag.textContent = `Trapped: ${trapped.value}`;
    valWrap.append(warnTag);
    row.append(keyEl, valWrap);
    contactList.append(row);
  }
  contactBlock.append(contactList);

  // 2. Detected Sections
  const secBlock = document.createElement('div');
  secBlock.className = 'entity-section';
  const secTitle = document.createElement('div');
  secTitle.className = 'title-5 text-secondary';
  secTitle.textContent = `Detected sections (${e.sections.length})`;
  secBlock.append(secTitle);

  if (e.sections.length === 0) {
    const emptySec = document.createElement('p');
    emptySec.className = 'caption-2 text-muted';
    emptySec.textContent = 'No standard ATS section headings recognized';
    secBlock.append(emptySec);
  } else {
    const secList = document.createElement('div');
    secList.className = 'entity-kv-list';
    for (const s of e.sections) {
      const row = document.createElement('div');
      row.className = 'entity-kv-row caption-2';
      const k = document.createElement('span');
      k.className = 'entity-key caption-4';
      k.textContent = s.category;
      const v = document.createElement('span');
      v.className = 'entity-val tabular';
      v.textContent = `"${s.heading}" (line ${s.lineNumber})`;
      row.append(k, v);
      secList.append(row);
    }
    secBlock.append(secList);
  }

  // 3. Dates & Chronology
  const dateBlock = document.createElement('div');
  dateBlock.className = 'entity-section';
  const dateTitle = document.createElement('div');
  dateTitle.className = 'title-5 text-secondary';
  dateTitle.textContent = `Extracted date ranges (${e.dateRanges.length})`;
  dateBlock.append(dateTitle);

  if (e.dateRanges.length === 0) {
    const emptyDate = document.createElement('p');
    emptyDate.className = 'caption-2 text-muted';
    emptyDate.textContent = 'No date ranges extracted';
    dateBlock.append(emptyDate);
  } else {
    const dateChips = document.createElement('div');
    dateChips.className = 'chip-list';
    for (const d of e.dateRanges) {
      const chip = document.createElement('span');
      chip.className = 'kw-chip kw-chip-neutral caption-5 tabular';
      chip.textContent = `${d.raw} · ${d.format}`;
      dateChips.append(chip);
    }
    dateBlock.append(dateChips);
  }

  // 4. Skills & Impact Signals
  const skillsBlock = document.createElement('div');
  skillsBlock.className = 'entity-section';
  const skillsTitle = document.createElement('div');
  skillsTitle.className = 'title-5 text-secondary tabular';
  skillsTitle.textContent = `Skills (${e.skillsFound.length}) · Action verbs (${e.actionVerbs.length}) · Metrics (${e.metrics.length})`;
  skillsBlock.append(skillsTitle);

  const skillChips = document.createElement('div');
  skillChips.className = 'chip-list';
  for (const sk of e.skillsFound.slice(0, 24)) {
    const chip = document.createElement('span');
    chip.className = 'kw-chip kw-chip-neutral caption-5';
    chip.textContent = sk;
    skillChips.append(chip);
  }
  if (e.skillsFound.length === 0) {
    const emptySk = document.createElement('span');
    emptySk.className = 'caption-2 text-muted';
    emptySk.textContent = 'No recognized skill tokens extracted';
    skillChips.append(emptySk);
  }
  skillsBlock.append(skillChips);

  // 5. Layout Telemetry
  const layoutBlock = document.createElement('div');
  layoutBlock.className = 'entity-section';
  const layoutTitle = document.createElement('div');
  layoutTitle.className = 'title-5 text-secondary';
  layoutTitle.textContent = 'Layout and parser telemetry';
  layoutBlock.append(layoutTitle);

  const layoutList = document.createElement('div');
  layoutList.className = 'entity-kv-list';
  const telemetry = [
    ['Parser engine', parsedDoc.parserEngine],
    ['Column estimate', `${report.layoutSummary.columnCountEstimate} column(s)`],
    ['Layout summary', report.layoutSummary.summary],
    ['Header or footer chars', String(report.headerFooterText.length)],
  ];
  for (const [k, v] of telemetry) {
    const row = document.createElement('div');
    row.className = 'entity-kv-row caption-2';
    const keyEl = document.createElement('span');
    keyEl.className = 'entity-key caption-4';
    keyEl.textContent = k;
    const valEl = document.createElement('span');
    valEl.className = 'entity-val tabular';
    valEl.textContent = v;
    row.append(keyEl, valEl);
    layoutList.append(row);
  }
  layoutBlock.append(layoutList);

  leftBody.append(contactBlock, secBlock, dateBlock, skillsBlock, layoutBlock);
  leftPane.append(leftHeader, leftBody);

  // =========================================================================
  // RIGHT PANE: Exact Raw Extracted Text Stream
  // =========================================================================
  const rightPane = document.createElement('div');
  rightPane.className = 'inspector-pane';

  const rightHeader = document.createElement('div');
  rightHeader.className = 'pane-header';

  const rightTitle = document.createElement('h3');
  rightTitle.className = 'title-4';
  rightTitle.textContent = 'Exact raw extracted text stream';

  const toolbar = document.createElement('div');
  toolbar.className = 'raw-toolbar';

  const kwSpans = report.keywordAnalysis.jdProvided
    ? findMatchedKeywordSpans(report.rawText, report.keywordAnalysis.matched)
    : [];

  let showJumps = true;
  let showEncoding = true;
  let showKeywords = report.keywordAnalysis.jdProvided;

  const jumpToggle = document.createElement('button');
  jumpToggle.type = 'button';
  jumpToggle.className = 'toggle-chip is-jump button-xsm tabular';
  jumpToggle.setAttribute('aria-pressed', 'true');
  jumpToggle.textContent = `Reading order jumps (${report.readingOrderAnomalies.length})`;

  const encToggle = document.createElement('button');
  encToggle.type = 'button';
  encToggle.className = 'toggle-chip is-encoding button-xsm tabular';
  encToggle.setAttribute('aria-pressed', 'true');
  encToggle.textContent = `Glyph issues (${report.encodingAnomalies.length})`;

  const kwToggle = document.createElement('button');
  kwToggle.type = 'button';
  kwToggle.className = 'toggle-chip is-keyword button-xsm tabular';
  kwToggle.setAttribute('aria-pressed', String(showKeywords));
  kwToggle.textContent = `JD keywords (${kwSpans.length})`;
  if (!report.keywordAnalysis.jdProvided) {
    kwToggle.disabled = true;
    kwToggle.title = 'Paste a job description to highlight matched keywords';
  }

  const nextIssueBtn = document.createElement('button');
  nextIssueBtn.type = 'button';
  nextIssueBtn.className = 'btn btn-ghost button-xsm';
  nextIssueBtn.textContent = 'Next issue';
  nextIssueBtn.disabled = report.readingOrderAnomalies.length + report.encodingAnomalies.length === 0;

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'btn btn-ghost button-xsm';
  copyBtn.textContent = 'Copy raw text';

  toolbar.append(jumpToggle, encToggle, kwToggle, nextIssueBtn, copyBtn);
  rightHeader.append(rightTitle, toolbar);

  const rawBox = document.createElement('pre');
  rawBox.className = 'raw-stream-box';
  rawBox.id = 'raw-stream-output';

  let issueIndex = -1;

  function renderRawStream() {
    rawBox.textContent = '';
    const text = report.rawText;
    if (!text) {
      rawBox.textContent = '[No selectable text was extracted from this document.]';
      return;
    }

    /** @type {Array<{ startOffset: number, endOffset: number, kind: 'encoding' | 'jump' | 'keyword', tooltip: string, badge?: string }>} */
    const activeSpans = [];

    if (showEncoding) {
      for (const a of report.encodingAnomalies) {
        activeSpans.push({
          startOffset: a.startOffset,
          endOffset: a.endOffset,
          kind: 'encoding',
          tooltip: a.description,
          badge: a.kind === 'private-use' || a.kind === 'replacement' || a.kind === 'control' ? `[${a.codePoint}]` : undefined,
        });
      }
    }

    if (showJumps) {
      for (const j of report.readingOrderAnomalies) {
        activeSpans.push({
          startOffset: j.startOffset,
          endOffset: j.endOffset,
          kind: 'jump',
          tooltip: j.description,
        });
      }
    }

    if (showKeywords) {
      for (const k of kwSpans) {
        activeSpans.push({
          startOffset: k.startOffset,
          endOffset: k.endOffset,
          kind: 'keyword',
          tooltip: `Matched JD keyword: ${k.label}`,
        });
      }
    }

    const sorted = resolveNonOverlappingSpans(activeSpans, text.length);
    const frag = document.createDocumentFragment();
    let pos = 0;

    for (const span of sorted) {
      if (span.startOffset > pos) {
        frag.append(document.createTextNode(text.slice(pos, span.startOffset)));
      }
      const mark = document.createElement('mark');
      mark.className =
        span.kind === 'encoding'
          ? 'hl-encoding'
          : span.kind === 'jump'
            ? 'hl-jump'
            : 'hl-keyword';
      mark.title = span.tooltip;
      const slice = text.slice(span.startOffset, span.endOffset);
      mark.textContent = span.badge ? `${span.badge}` : slice;
      if (span.kind === 'encoding' || span.kind === 'jump') {
        mark.dataset.issue = 'true';
      }
      frag.append(mark);
      pos = span.endOffset;
    }

    if (pos < text.length) {
      frag.append(document.createTextNode(text.slice(pos)));
    }

    rawBox.append(frag);
    issueIndex = -1;
  }

  jumpToggle.addEventListener('click', () => {
    showJumps = !showJumps;
    jumpToggle.setAttribute('aria-pressed', String(showJumps));
    renderRawStream();
  });

  encToggle.addEventListener('click', () => {
    showEncoding = !showEncoding;
    encToggle.setAttribute('aria-pressed', String(showEncoding));
    renderRawStream();
  });

  kwToggle.addEventListener('click', () => {
    showKeywords = !showKeywords;
    kwToggle.setAttribute('aria-pressed', String(showKeywords));
    renderRawStream();
  });

  nextIssueBtn.addEventListener('click', () => {
    const issueMarks = rawBox.querySelectorAll('mark[data-issue="true"]');
    if (issueMarks.length === 0) return;
    issueMarks.forEach((m) => m.classList.remove('hl-active'));
    issueIndex = (issueIndex + 1) % issueMarks.length;
    const target = issueMarks[issueIndex];
    target.classList.add('hl-active');
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(report.rawText || '');
      copyBtn.textContent = 'Copied';
      window.setTimeout(() => {
        copyBtn.textContent = 'Copy raw text';
      }, 1400);
    } catch {
      copyBtn.textContent = 'Copy failed';
    }
  });

  renderRawStream();
  rightPane.append(rightHeader, rawBox);

  split.append(leftPane, rightPane);
  container.append(split);
}
