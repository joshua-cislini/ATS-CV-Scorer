// @ts-check

/**
 * Pure layout geometry and reading-order analyzer for PDF bounding boxes and DOCX stats.
 * Explicitly guards against single-column right-aligned date/location false positives.
 */

const DATE_OR_LOCATION_RIGHT_SEGMENT_RE =
  /^(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|(?:0?[1-9]|1[0-2])\/\d{4}|\d{4}|present|current|ongoing|now)(?:\s*[-–—to]+\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|(?:0?[1-9]|1[0-2])\/\d{4}|\d{4}|present|current|ongoing|now))?$/i;

const SHORT_LOCATION_RE =
  /^(?:remote|hybrid|onsite|[A-Z][a-zA-Z.\s]{1,22},\s?(?:[A-Z]{2}|UK|USA|US|CA|DE|CH|FR|Remote))$/i;

/**
 * Computes the median of a non-empty numeric array.
 * @param {number[]} values
 * @returns {number}
 */
function median(values) {
  if (values.length === 0) return 10;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * Checks whether a right-hand line segment looks like a right-aligned date, page number, or short location tag
 * rather than a separate narrative column.
 * @param {string} text
 * @returns {boolean}
 */
export function isRightAlignedMetadataSegment(text) {
  const clean = (text || '').trim();
  if (!clean) return true;
  if (DATE_OR_LOCATION_RIGHT_SEGMENT_RE.test(clean)) return true;
  if (SHORT_LOCATION_RE.test(clean)) return true;
  if (/^(?:page\s*)?\d+(?:\s*(?:of|\/)\s*\d+)?$/i.test(clean)) return true;
  return false;
}

/**
 * Clusters PDF text items on a page into visual lines based on Y coordinate proximity.
 * @param {import('../types.js').TextItemBox[]} items
 * @param {number} yTolerance
 * @returns {Array<{ y: number, items: import('../types.js').TextItemBox[] }>}
 */
export function clusterItemsIntoVisualLines(items, yTolerance) {
  if (!items || items.length === 0) return [];
  const sortedByY = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  /** @type {Array<{ y: number, items: import('../types.js').TextItemBox[] }>} */
  const lines = [];

  for (const item of sortedByY) {
    const lastLine = lines[lines.length - 1];
    if (!lastLine || Math.abs(item.y - lastLine.y) > yTolerance) {
      lines.push({ y: item.y, items: [item] });
    } else {
      lastLine.items.push(item);
      lastLine.y =
        lastLine.items.reduce((sum, it) => sum + it.y, 0) / lastLine.items.length;
    }
  }

  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
  }
  return lines;
}

/**
 * Splits a visual line into horizontal segments whenever a gap >= gapThreshold exists.
 * @param {import('../types.js').TextItemBox[]} lineItems
 * @param {number} gapThreshold
 * @returns {Array<{ startX: number, endX: number, text: string, items: import('../types.js').TextItemBox[] }>}
 */
function splitLineSegments(lineItems, gapThreshold) {
  if (lineItems.length === 0) return [];
  /** @type {Array<{ startX: number, endX: number, text: string, items: import('../types.js').TextItemBox[] }>} */
  const segments = [];
  let current = {
    startX: lineItems[0].x,
    endX: lineItems[0].x + lineItems[0].width,
    text: lineItems[0].str,
    items: [lineItems[0]],
  };

  for (let i = 1; i < lineItems.length; i++) {
    const item = lineItems[i];
    const gap = item.x - current.endX;
    if (gap >= gapThreshold) {
      segments.push(current);
      current = {
        startX: item.x,
        endX: item.x + item.width,
        text: item.str,
        items: [item],
      };
    } else {
      current.endX = Math.max(current.endX, item.x + item.width);
      current.text += (gap > 1.5 && !current.text.endsWith(' ') && !item.str.startsWith(' ') ? ' ' : '') + item.str;
      current.items.push(item);
    }
  }
  segments.push(current);
  return segments;
}

/**
 * Analyzes layout geometry and reading order for a ParsedDocument.
 * @param {import('../types.js').ParsedDocument} parsedDoc
 * @returns {import('../types.js').LayoutSummary}
 */
export function analyzeLayout(parsedDoc) {
  /** @type {import('../types.js').ReadingOrderAnomaly[]} */
  const readingOrderAnomalies = [];
  /** @type {number[]} */
  const multiColumnPages = [];
  /** @type {number[]} */
  const tableGridPages = [];
  let interleavedLineCount = 0;
  let backwardJumpCount = 0;
  let tableGridRowCount = 0;
  let maxColumnEstimate = 1;

  // DOCX structural path
  if (parsedDoc.fileType === 'docx' && parsedDoc.docxStats) {
    const stats = parsedDoc.docxStats;
    const isMultiColumn = stats.multiColumnSections > 0 || stats.maxTableColumns >= 2 && stats.tableTextRatio > 0.35;
    if (stats.multiColumnSections > 0) {
      multiColumnPages.push(1);
      maxColumnEstimate = 2;
    }

    // Locate floating textboxes in rawText so the Raw View Inspector can highlight them
    for (const tbText of stats.textBoxTexts) {
      const snippet = tbText.slice(0, 120);
      const firstLine = tbText.split('\n')[0] || tbText;
      const idx = parsedDoc.rawText.indexOf(firstLine);
      if (idx !== -1) {
        readingOrderAnomalies.push({
          page: 1,
          startOffset: idx,
          endOffset: idx + Math.min(tbText.length, parsedDoc.rawText.length - idx),
          kind: 'floating-box',
          description: 'Content inside a floating Word text box (legacy ATS parsers often skip or reorder text boxes).',
          snippet,
        });
      }
    }

    const parts = [];
    if (stats.tableCount > 0) {
      parts.push(`${stats.tableCount} table(s) covering ${Math.round(stats.tableTextRatio * 100)}% of body text`);
    }
    if (stats.textBoxCount > 0) {
      parts.push(`${stats.textBoxCount} floating text box(es)`);
    }
    if (stats.multiColumnSections > 0) {
      parts.push(`${stats.multiColumnSections} multi-column Word section(s)`);
    }

    return {
      isMultiColumn,
      multiColumnPages,
      columnCountEstimate: maxColumnEstimate,
      readingOrderAnomalies,
      interleavedLineCount: 0,
      backwardJumpCount: stats.textBoxCount,
      tableGridPages: stats.tableCount > 0 ? [1] : [],
      tableGridRowCount: stats.tableCount,
      summary: parts.length > 0 ? parts.join('; ') : 'Clean single-column DOCX paragraph flow.',
    };
  }

  // PDF / Sample geometry path
  for (const page of parsedDoc.pages) {
    const bodyItems = page.items.filter((it) => {
      const topY = page.height * 0.065;
      const botY = page.height * 0.935;
      return it.y > topY && it.y < botY && it.str.trim().length > 0;
    });

    if (bodyItems.length < 4) continue;

    const medHeight = median(bodyItems.map((it) => it.height || 10));
    const yTolerance = Math.max(3, medHeight * 0.45);
    const gapThreshold = Math.max(24, page.width * 0.045);
    const visualLines = clusterItemsIntoVisualLines(bodyItems, yTolerance);

    // 1. Detect true multi-column gutter X-band (ignoring right-aligned dates/locations)
    /** @type {Array<{ gutterX: number, lineY: number, leftSeg: any, rightSeg: any }>} */
    const multiColCandidates = [];
    let pageGridRows = 0;

    for (const line of visualLines) {
      const segs = splitLineSegments(line.items, gapThreshold);
      if (segs.length >= 3) {
        const nonMetaSegs = segs.filter((s) => !isRightAlignedMetadataSegment(s.text));
        if (nonMetaSegs.length >= 3) {
          pageGridRows += 1;
        }
      }
      if (segs.length === 2) {
        const left = segs[0];
        const right = segs[1];
        const leftClean = left.text.trim();
        const rightClean = right.text.trim();

        // Guard: ignore single-column rows with right-aligned dates/locations
        if (isRightAlignedMetadataSegment(rightClean)) {
          continue;
        }
        const leftSubstantial = leftClean.length >= 10 || leftClean.split(/\s+/).length >= 2;
        const rightSubstantial = rightClean.length >= 12 || rightClean.split(/\s+/).length >= 2;
        if (leftSubstantial && rightSubstantial) {
          const gutterX = (left.endX + right.startX) / 2;
          multiColCandidates.push({ gutterX, lineY: line.y, leftSeg: left, rightSeg: right });
        }
      }
    }

    if (pageGridRows >= 3) {
      tableGridPages.push(page.pageNumber);
      tableGridRowCount += pageGridRows;
    }

    // Group candidates by consistent gutterX (within +/- 8% of page width)
    let pageGutterX = null;
    if (multiColCandidates.length >= 4) {
      const binWidth = Math.max(24, page.width * 0.08);
      /** @type {Map<number, number[]>} */
      const bins = new Map();
      for (const cand of multiColCandidates) {
        const binKey = Math.round(cand.gutterX / binWidth);
        if (!bins.has(binKey)) bins.set(binKey, []);
        bins.get(binKey)?.push(cand.gutterX);
      }
      let bestList = /** @type {number[]} */ ([]);
      for (const list of bins.values()) {
        if (list.length > bestList.length) bestList = list;
      }
      if (bestList.length >= 4) {
        pageGutterX = median(bestList);
        multiColumnPages.push(page.pageNumber);
        maxColumnEstimate = Math.max(maxColumnEstimate, 2);
      }
    }

    // 2. Walk raw parser stream order to detect cross-column interleaving and backward jumps
    const streamItems = [...bodyItems].sort((a, b) => a.streamIndex - b.streamIndex);
    if (pageGutterX !== null) {
      // Tag each item as 'L' or 'R' relative to pageGutterX (skip full-width centered headers spanning gutter)
      /** @type {Array<{ item: import('../types.js').TextItemBox, side: 'L' | 'R' | 'SPAN' }>} */
      const tagged = streamItems.map((item) => {
        const itemEnd = item.x + item.width;
        if (item.x < pageGutterX - 10 && itemEnd > pageGutterX + 10) {
          return { item, side: 'SPAN' };
        }
        const center = item.x + item.width / 2;
        return { item, side: center < pageGutterX ? 'L' : 'R' };
      });

      const adjacentYBand = medHeight * 2.2;
      for (let i = 1; i < tagged.length; i++) {
        const prev = tagged[i - 1];
        const curr = tagged[i];
        if (prev.side === 'SPAN' || curr.side === 'SPAN') continue;

        const sameRowBand = Math.abs(curr.item.y - prev.item.y) <= adjacentYBand;
        if (prev.side !== curr.side && sameRowBand) {
          // Ignore single-column right-aligned date tags if any slipped near gutter
          if (curr.side === 'R' && isRightAlignedMetadataSegment(curr.item.str)) continue;
          interleavedLineCount += 1;
          readingOrderAnomalies.push({
            page: page.pageNumber,
            startOffset: curr.item.startOffset,
            endOffset: curr.item.endOffset,
            kind: 'cross-column-interleave',
            description: `Cross-column reading-order jump on page ${page.pageNumber}: parser jumped from ${prev.side === 'L' ? 'left' : 'right'} column to ${curr.side === 'L' ? 'left' : 'right'} column on the same horizontal band.`,
            snippet: `${prev.item.str.trim()} -> ${curr.item.str.trim()}`.slice(0, 120),
          });
        }
      }
    }

    // 3. Detect unexpected upward Y jumps (floating text boxes / scrambled reading order)
    for (let i = 1; i < streamItems.length; i++) {
      const prev = streamItems[i - 1];
      const curr = streamItems[i];
      const upwardJump = prev.y - curr.y;
      if (upwardJump > medHeight * 4.5) {
        // If multi-column, transitioning from left column bottom to right column top is expected once!
        const isCleanColTransition =
          pageGutterX !== null &&
          prev.x + prev.width / 2 < pageGutterX &&
          curr.x + curr.width / 2 > pageGutterX;
        if (!isCleanColTransition) {
          backwardJumpCount += 1;
          readingOrderAnomalies.push({
            page: page.pageNumber,
            startOffset: curr.startOffset,
            endOffset: curr.endOffset,
            kind: 'backward-jump',
            description: `Unexpected vertical jump upward (${Math.round(upwardJump)}pt) on page ${page.pageNumber}, typical of floating text boxes or scrambled PDF layers.`,
            snippet: curr.str.trim().slice(0, 120),
          });
        }
      }
    }
  }

  let summary = 'Clean single-column top-to-bottom reading order.';
  if (multiColumnPages.length > 0 && interleavedLineCount > 0) {
    summary = `Multi-column layout on page(s) ${multiColumnPages.join(', ')} with ${interleavedLineCount} cross-column interleaving jump(s) in raw stream.`;
  } else if (multiColumnPages.length > 0) {
    summary = `Multi-column layout detected on page(s) ${multiColumnPages.join(', ')} (stream reads column-by-column).`;
  } else if (backwardJumpCount > 0) {
    summary = `Single-column flow with ${backwardJumpCount} unexpected vertical reading-order jump(s).`;
  }

  return {
    isMultiColumn: multiColumnPages.length > 0,
    multiColumnPages,
    columnCountEstimate: maxColumnEstimate,
    readingOrderAnomalies,
    interleavedLineCount,
    backwardJumpCount,
    tableGridPages,
    tableGridRowCount,
    summary,
  };
}
