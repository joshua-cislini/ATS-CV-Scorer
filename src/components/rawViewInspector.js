// @ts-check

import { findMatchedKeywordSpans } from '../engine/keywords.js';
import { prefersReducedMotion } from '../ui/motion.js';

/**
 * Side-by-side "ATS Raw View" Inspector:
 * Left pane = Extracted entities OR interactive Page Coordinate Reading-Order Map.
 * Right pane = Exact raw extracted text stream with interactive highlights & jump stepping.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/** @type {WeakMap<HTMLElement, AbortController>} */
const inspectorListeners = new WeakMap();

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
 * Renders the Entities summary view inside the left inspector pane.
 * @param {HTMLElement} host
 * @param {import('../types.js').ParsedDocument} parsedDoc
 * @param {import('../types.js').DiagnosticReport} report
 */
function renderEntitiesView(host, parsedDoc, report) {
  host.textContent = '';
  const e = report.entities;

  // 1. Contact Fields
  const contactBlock = document.createElement('div');
  contactBlock.className = 'entity-section';
  const contactTitle = document.createElement('div');
  contactTitle.className = 'title-5 text-secondary';
  contactTitle.textContent = 'Contact fields in main body';
  contactBlock.append(contactTitle);

  const contactList = document.createElement('div');
  contactList.className = 'entity-kv-list';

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

  host.append(contactBlock, secBlock, dateBlock, skillsBlock, layoutBlock);
}

/**
 * Renders the interactive Page Coordinate Reading-Order Map (for PDF/sample geometry)
 * or an OOXML structure blueprint (for DOCX documents).
 * @param {HTMLElement} host
 * @param {import('../types.js').ParsedDocument} parsedDoc
 * @param {import('../types.js').DiagnosticReport} report
 * @param {(startOffset: number, endOffset: number) => void} onSelectRange
 */
function renderPageMapView(host, parsedDoc, report, onSelectRange) {
  host.textContent = '';

  const pagesWithBoxes = (parsedDoc.pages || []).filter((p) => p.items && p.items.length > 0);

  if (pagesWithBoxes.length === 0) {
    const panel = document.createElement('div');
    panel.className = 'pagemap-panel';

    const title = document.createElement('div');
    title.className = 'title-5 text-secondary';
    title.textContent = 'OOXML document structure map';
    panel.append(title);

    if (parsedDoc.docxStats) {
      const s = parsedDoc.docxStats;
      const grid = document.createElement('div');
      grid.className = 'ooxml-diagram';
      const nodes = [
        { label: 'Paragraphs', value: String(s.paragraphCount), tone: '' },
        {
          label: 'Layout tables',
          value: `${s.tableCount} (${s.nestedTableCount} nested)`,
          tone: s.tableCount > 0 ? 'is-warn' : '',
        },
        {
          label: 'Table text share',
          value: `${Math.round(s.tableTextRatio * 100)}%`,
          tone: s.tableTextRatio > 0.35 ? 'is-fail' : s.tableTextRatio > 0.1 ? 'is-warn' : '',
        },
        {
          label: 'Floating text boxes',
          value: String(s.textBoxCount),
          tone: s.textBoxCount > 0 ? 'is-fail' : '',
        },
        {
          label: 'Multi-column sections',
          value: String(s.multiColumnSections),
          tone: s.multiColumnSections > 0 ? 'is-warn' : '',
        },
        {
          label: 'Embedded images',
          value: String(s.imageCount),
          tone: s.imageCount > 2 ? 'is-warn' : '',
        },
      ];
      for (const n of nodes) {
        const card = document.createElement('div');
        card.className = `ooxml-node ${n.tone}`.trim();
        const k = document.createElement('span');
        k.className = 'caption-5 text-muted';
        k.textContent = n.label;
        const v = document.createElement('span');
        v.className = 'body-4 tabular mono';
        v.textContent = n.value;
        card.append(k, v);
        grid.append(card);
      }
      panel.append(grid);
    } else {
      const note = document.createElement('p');
      note.className = 'caption-2 text-muted';
      note.textContent = 'No page bounding-box coordinates were extracted for this document.';
      panel.append(note);
    }

    host.append(panel);
    return;
  }

  let activePageIdx = 0;
  const panel = document.createElement('div');
  panel.className = 'pagemap-panel';

  const controls = document.createElement('div');
  controls.className = 'pagemap-controls';

  const legend = document.createElement('div');
  legend.className = 'pagemap-legend caption-5';
  const legendItems = [
    ['is-flow', 'Stream flow'],
    ['is-jump', 'Column / backward jump'],
    ['is-trap', 'Header / footer zone'],
  ];
  for (const [cls, label] of legendItems) {
    const item = document.createElement('span');
    item.className = 'legend-item';
    const sw = document.createElement('span');
    sw.className = `legend-swatch ${cls}`;
    item.append(sw, document.createTextNode(label));
    legend.append(item);
  }
  controls.append(legend);

  if (pagesWithBoxes.length > 1) {
    const pageSwitch = document.createElement('div');
    pageSwitch.className = 'segmented-control';
    pagesWithBoxes.forEach((p, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'segmented-btn caption-5 tabular';
      btn.textContent = `P${p.pageNumber}`;
      btn.setAttribute('aria-pressed', String(idx === activePageIdx));
      btn.addEventListener('click', () => {
        activePageIdx = idx;
        pageSwitch.querySelectorAll('button').forEach((b, bIdx) => {
          b.setAttribute('aria-pressed', String(bIdx === idx));
        });
        drawPage(pagesWithBoxes[activePageIdx]);
      });
      pageSwitch.append(btn);
    });
    controls.append(pageSwitch);
  }

  const frame = document.createElement('div');
  frame.className = 'pagemap-frame';

  const readout = document.createElement('div');
  readout.className = 'pagemap-readout caption-5 mono tabular';
  readout.textContent = 'Click any text block to jump to its offset in the raw stream';

  /**
   * @param {import('../types.js').PageGeometry} page
   */
  function drawPage(page) {
    frame.textContent = '';
    const w = page.width || 612;
    const h = page.height || 792;

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.setAttribute('class', 'pagemap-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Coordinate reading-order blueprint for page ${page.pageNumber}`);

    // Top and bottom 6.5% header/footer trap zones
    const zoneH = h * 0.065;
    const topZone = document.createElementNS(SVG_NS, 'rect');
    topZone.setAttribute('x', '0');
    topZone.setAttribute('y', '0');
    topZone.setAttribute('width', String(w));
    topZone.setAttribute('height', String(zoneH));
    topZone.setAttribute('class', 'pagemap-zone');

    const botZone = document.createElementNS(SVG_NS, 'rect');
    botZone.setAttribute('x', '0');
    botZone.setAttribute('y', String(h - zoneH));
    botZone.setAttribute('width', String(w));
    botZone.setAttribute('height', String(zoneH));
    botZone.setAttribute('class', 'pagemap-zone');

    svg.append(topZone, botZone);

    const pageAnomalies = report.readingOrderAnomalies.filter((a) => a.page === page.pageNumber);

    /** @param {import('../types.js').TextItemBox} box */
    function isAnomalous(box) {
      return pageAnomalies.some(
        (a) => box.endOffset > a.startOffset && box.startOffset < a.endOffset
      );
    }

    // Draw reading-order vectors between consecutive items
    for (let i = 1; i < page.items.length; i += 1) {
      const prev = page.items[i - 1];
      const curr = page.items[i];
      const x1 = prev.x + Math.max(4, prev.width) * 0.5;
      const y1 = prev.y - (prev.height || 10) * 0.35;
      const x2 = curr.x + Math.max(4, curr.width) * 0.5;
      const y2 = curr.y - (curr.height || 10) * 0.35;

      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('x1', x1.toFixed(1));
      line.setAttribute('y1', y1.toFixed(1));
      line.setAttribute('x2', x2.toFixed(1));
      line.setAttribute('y2', y2.toFixed(1));

      const dx = Math.abs(curr.x - prev.x);
      const dy = curr.y - prev.y;
      const isJump = isAnomalous(curr) || dy < -10 || (Math.abs(dy) < 5 && dx > 120 && curr.x < prev.x);
      line.setAttribute('class', isJump ? 'pagemap-jump-line' : 'pagemap-flow-line');
      svg.append(line);
    }

    // Draw interactive bounding boxes for each TextItemBox
    for (const box of page.items) {
      const rect = document.createElementNS(SVG_NS, 'rect');
      const boxH = Math.max(5, box.height || 10);
      const boxW = Math.max(8, box.width || 18);
      const boxY = Math.max(1, box.y - boxH * 0.82);

      rect.setAttribute('x', box.x.toFixed(1));
      rect.setAttribute('y', boxY.toFixed(1));
      rect.setAttribute('width', boxW.toFixed(1));
      rect.setAttribute('height', boxH.toFixed(1));
      rect.setAttribute('rx', '1.5');
      const flagged = isAnomalous(box);
      rect.setAttribute('class', flagged ? 'pagemap-box is-anomaly' : 'pagemap-box');
      rect.setAttribute('tabindex', '0');

      const titleEl = document.createElementNS(SVG_NS, 'title');
      titleEl.textContent = `#${box.streamIndex}: ${box.str}`;
      rect.append(titleEl);

      const activate = () => {
        svg.querySelectorAll('.pagemap-box.is-selected').forEach((el) => el.classList.remove('is-selected'));
        rect.classList.add('is-selected');
        const snippet = box.str.length > 48 ? `${box.str.slice(0, 48)}…` : box.str;
        readout.textContent = `#${box.streamIndex} (x:${Math.round(box.x)}, y:${Math.round(box.y)}) — "${snippet}"`;
        onSelectRange(box.startOffset, box.endOffset);
      };

      rect.addEventListener('click', activate);
      rect.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          activate();
        }
      });

      svg.append(rect);
    }

    frame.append(svg);
  }

  drawPage(pagesWithBoxes[0]);
  panel.append(controls, frame, readout);
  host.append(panel);
}

/**
 * Renders the Side-by-side Raw View Inspector.
 * @param {HTMLElement} container
 * @param {import('../types.js').ParsedDocument} parsedDoc
 * @param {import('../types.js').DiagnosticReport} report
 */
export function renderRawViewInspector(container, parsedDoc, report) {
  const prevController = inspectorListeners.get(container);
  if (prevController) {
    prevController.abort();
  }
  const ac = new AbortController();
  inspectorListeners.set(container, ac);

  container.textContent = '';

  const split = document.createElement('div');
  split.className = 'inspector-split';

  // =========================================================================
  // LEFT PANE: Structured Extraction Summary / Page Coordinate Map
  // =========================================================================
  const leftPane = document.createElement('div');
  leftPane.className = 'inspector-pane glass-card';

  const leftHeader = document.createElement('div');
  leftHeader.className = 'pane-header';

  const leftTitle = document.createElement('h3');
  leftTitle.className = 'title-4';
  leftTitle.textContent = 'Parser inspection';

  const leftHeaderRight = document.createElement('div');
  leftHeaderRight.className = 'pane-header-right';

  const viewSwitch = document.createElement('div');
  viewSwitch.className = 'segmented-control';
  viewSwitch.setAttribute('role', 'group');
  viewSwitch.setAttribute('aria-label', 'Inspection mode');

  const entitiesBtn = document.createElement('button');
  entitiesBtn.type = 'button';
  entitiesBtn.className = 'segmented-btn caption-5';
  entitiesBtn.textContent = 'Entities';
  entitiesBtn.setAttribute('aria-pressed', 'true');

  const mapBtn = document.createElement('button');
  mapBtn.type = 'button';
  mapBtn.className = 'segmented-btn caption-5';
  mapBtn.textContent = 'Page map';
  mapBtn.setAttribute('aria-pressed', 'false');

  viewSwitch.append(entitiesBtn, mapBtn);

  const leftTag = document.createElement('span');
  leftTag.className = 'caption-5 telemetry-tag';
  leftTag.textContent = parsedDoc.fileType.toUpperCase();

  leftHeaderRight.append(viewSwitch, leftTag);
  leftHeader.append(leftTitle, leftHeaderRight);

  const leftBody = document.createElement('div');
  leftBody.className = 'pane-body-scroll';

  // =========================================================================
  // RIGHT PANE: Exact Raw Extracted Text Stream
  // =========================================================================
  const rightPane = document.createElement('div');
  rightPane.className = 'inspector-pane glass-card';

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

  const totalIssues = report.readingOrderAnomalies.length + report.encodingAnomalies.length;
  const nextIssueBtn = document.createElement('button');
  nextIssueBtn.type = 'button';
  nextIssueBtn.className = 'btn btn-ghost button-xsm tabular';
  nextIssueBtn.textContent = totalIssues > 0 ? `Next issue (0/${totalIssues})` : 'Next issue';
  nextIssueBtn.disabled = totalIssues === 0;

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
  /** @type {{ startOffset: number, endOffset: number } | null} */
  let focusedSlice = null;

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

    /** @type {HTMLElement | null} */
    let sliceAnchor = null;

    /**
     * Appends plain text, wrapping `focusedSlice` if it falls inside [from, to).
     * @param {number} from
     * @param {number} to
     */
    function appendPlainRange(from, to) {
      if (to <= from) return;
      if (
        focusedSlice &&
        focusedSlice.endOffset > from &&
        focusedSlice.startOffset < to
      ) {
        const fStart = Math.max(from, focusedSlice.startOffset);
        const fEnd = Math.min(to, focusedSlice.endOffset);
        if (fStart > from) frag.append(document.createTextNode(text.slice(from, fStart)));
        const sel = document.createElement('mark');
        sel.className = 'hl-active';
        sel.textContent = text.slice(fStart, fEnd);
        frag.append(sel);
        sliceAnchor = sel;
        if (fEnd < to) frag.append(document.createTextNode(text.slice(fEnd, to)));
      } else {
        frag.append(document.createTextNode(text.slice(from, to)));
      }
    }

    for (const span of sorted) {
      if (span.startOffset > pos) {
        appendPlainRange(pos, span.startOffset);
      }
      const mark = document.createElement('mark');
      mark.className =
        span.kind === 'encoding'
          ? 'hl-encoding'
          : span.kind === 'jump'
            ? 'hl-jump'
            : 'hl-keyword';
      mark.title = span.tooltip;
      if (span.kind === 'keyword') {
        mark.dataset.kwLabel = span.tooltip.replace(/^Matched JD keyword:\s*/, '').toLowerCase();
      }
      const slice = text.slice(span.startOffset, span.endOffset);
      mark.textContent = span.badge ? `${span.badge}` : slice;
      if (span.kind === 'encoding' || span.kind === 'jump') {
        mark.dataset.issue = 'true';
      }
      if (
        focusedSlice &&
        span.endOffset > focusedSlice.startOffset &&
        span.startOffset < focusedSlice.endOffset
      ) {
        mark.classList.add('hl-active');
        sliceAnchor = mark;
      }
      frag.append(mark);
      pos = span.endOffset;
    }

    if (pos < text.length) {
      appendPlainRange(pos, text.length);
    }

    rawBox.append(frag);
    issueIndex = -1;
    if (totalIssues > 0) {
      nextIssueBtn.textContent = `Next issue (0/${totalIssues})`;
    }

    if (sliceAnchor) {
      sliceAnchor.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'center',
      });
    }
  }

  /** @param {number} startOffset @param {number} endOffset */
  function focusTextRange(startOffset, endOffset) {
    focusedSlice = { startOffset, endOffset };
    renderRawStream();
  }

  entitiesBtn.addEventListener('click', () => {
    entitiesBtn.setAttribute('aria-pressed', 'true');
    mapBtn.setAttribute('aria-pressed', 'false');
    renderEntitiesView(leftBody, parsedDoc, report);
  });

  mapBtn.addEventListener('click', () => {
    entitiesBtn.setAttribute('aria-pressed', 'false');
    mapBtn.setAttribute('aria-pressed', 'true');
    renderPageMapView(leftBody, parsedDoc, report, focusTextRange);
  });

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
    rawBox.querySelectorAll('.hl-active').forEach((m) => m.classList.remove('hl-active'));
    issueIndex = (issueIndex + 1) % issueMarks.length;
    const target = issueMarks[issueIndex];
    target.classList.add('hl-active');
    nextIssueBtn.textContent = `Next issue (${issueIndex + 1}/${issueMarks.length})`;
    target.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'center',
    });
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

  window.addEventListener(
    'ats:focus-keyword',
    (ev) => {
      const detail = /** @type {CustomEvent<{ label?: string, matchedAs?: string[] }>} */ (ev).detail;
      if (!detail || !report.keywordAnalysis.jdProvided) return;
      if (!showKeywords) {
        showKeywords = true;
        kwToggle.setAttribute('aria-pressed', 'true');
        focusedSlice = null;
        renderRawStream();
      }
      const targetLabel = (detail.label || '').toLowerCase();
      const kwMarks = /** @type {NodeListOf<HTMLElement>} */ (rawBox.querySelectorAll('mark.hl-keyword'));
      rawBox.querySelectorAll('.hl-active').forEach((m) => m.classList.remove('hl-active'));
      const match = Array.from(kwMarks).find((m) => (m.dataset.kwLabel || '') === targetLabel);
      if (match) {
        match.classList.add('hl-active');
        rightPane.scrollIntoView({
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'nearest',
        });
        match.scrollIntoView({
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'center',
        });
      }
    },
    { signal: ac.signal }
  );

  renderEntitiesView(leftBody, parsedDoc, report);
  leftPane.append(leftHeader, leftBody);

  renderRawStream();
  rightPane.append(rightHeader, rawBox);

  split.append(leftPane, rightPane);
  container.append(split);
}
