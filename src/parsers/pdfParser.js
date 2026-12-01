// @ts-check

import { parsePdfFallback } from './purePdfFallback.js';

/** @type {any | null} */
let cachedPdfjs = null;

/**
 * Lazily loads vendored pdfjs-dist ES module and configures its local worker.
 * @returns {Promise<any>}
 */
async function loadPdfJs() {
  if (cachedPdfjs) return cachedPdfjs;
  const mod = await import('../../vendor/pdfjs/pdf.min.mjs');
  const workerUrl = new URL('../../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  mod.GlobalWorkerOptions.workerSrc = workerUrl;
  cachedPdfjs = mod;
  return mod;
}

/**
 * Joins PDF text items in parser stream order while tracking exact character offsets
 * and separating margin header/footer bands from main body text.
 * @param {any[]} rawItems
 * @param {number} pageNumber
 * @param {number} pageWidth
 * @param {number} pageHeight
 * @param {number} baseOffset
 * @param {number} startStreamIndex
 * @returns {{ items: import('../types.js').TextItemBox[], pageRawText: string, pageBodyText: string, pageHeaderFooterText: string, nextStreamIndex: number }}
 */
function buildPageGeometry(rawItems, pageNumber, pageWidth, pageHeight, baseOffset, startStreamIndex) {
  /** @type {import('../types.js').TextItemBox[]} */
  const items = [];
  let pageRawText = '';
  /** @type {string[]} */
  const bodyLines = [];
  /** @type {string[]} */
  const hfLines = [];

  let currentBodyLine = '';
  let currentHfLine = '';
  let streamIndex = startStreamIndex;

  /** @type {import('../types.js').TextItemBox | null} */
  let prevBox = null;

  const topMarginY = pageHeight * 0.065;
  const bottomMarginY = pageHeight * 0.935;

  for (const item of rawItems) {
    if (!item || typeof item.str !== 'string') continue;
    const str = item.str;
    const transform = Array.isArray(item.transform) ? item.transform : [10, 0, 0, 10, 0, pageHeight - 72];
    const tx = Number(transform[4] || 0);
    const ty = Number(transform[5] || 0);
    const x = tx;
    const y = pageHeight - ty;
    const width = Math.abs(Number(item.width || 0));
    const height = Math.abs(
      Number(item.height || Math.hypot(Number(transform[2] || 0), Number(transform[3] || 0)) || Math.abs(Number(transform[0] || 0)) || 10)
    );
    const hasEOL = Boolean(item.hasEOL);

    // Determine separator before appending item.str in parser stream order
    if (prevBox !== null) {
      const yDiff = Math.abs(y - prevBox.y);
      const lineThreshold = Math.max(4, Math.max(height, prevBox.height) * 0.55);

      if (prevBox.hasEOL || yDiff > lineThreshold) {
        if (!pageRawText.endsWith('\n')) {
          pageRawText += '\n';
        }
        if (currentBodyLine.trim()) {
          bodyLines.push(currentBodyLine.trimEnd());
        }
        currentBodyLine = '';
        if (currentHfLine.trim()) {
          hfLines.push(currentHfLine.trimEnd());
        }
        currentHfLine = '';
      } else if (str.length > 0 && pageRawText.length > 0) {
        const prevEndsSpace = /\s$/.test(pageRawText);
        const currStartsSpace = /^\s/.test(str);
        const gap = x - (prevBox.x + prevBox.width);
        if (!prevEndsSpace && !currStartsSpace && gap > Math.max(1.5, height * 0.14)) {
          pageRawText += ' ';
          if (currentBodyLine) currentBodyLine += ' ';
          if (currentHfLine) currentHfLine += ' ';
        }
      }
    }

    const startOffset = baseOffset + pageRawText.length;
    pageRawText += str;
    const endOffset = baseOffset + pageRawText.length;

    const isHeaderFooter = (y <= topMarginY || y >= bottomMarginY) && str.trim().length > 0;
    if (isHeaderFooter) {
      currentHfLine += str;
    } else if (str.length > 0) {
      currentBodyLine += str;
    }

    const box = {
      str,
      x,
      y,
      width,
      height,
      fontName: typeof item.fontName === 'string' ? item.fontName : '',
      hasEOL,
      page: pageNumber,
      streamIndex: streamIndex++,
      startOffset,
      endOffset,
    };

    if (str.trim().length > 0) {
      items.push(box);
    }
    prevBox = box;

    if (hasEOL && !pageRawText.endsWith('\n')) {
      pageRawText += '\n';
      if (currentBodyLine.trim()) {
        bodyLines.push(currentBodyLine.trimEnd());
      }
      currentBodyLine = '';
      if (currentHfLine.trim()) {
        hfLines.push(currentHfLine.trimEnd());
      }
      currentHfLine = '';
      prevBox = { ...box, hasEOL: false };
    }
  }

  if (currentBodyLine.trim()) bodyLines.push(currentBodyLine.trimEnd());
  if (currentHfLine.trim()) hfLines.push(currentHfLine.trimEnd());

  return {
    items,
    pageRawText,
    pageBodyText: bodyLines.join('\n'),
    pageHeaderFooterText: hfLines.join('\n'),
    nextStreamIndex: streamIndex,
  };
}

/**
 * Parses a `.pdf` File or ArrayBuffer locally in the browser using vendored pdfjs-dist.
 * @param {File | ArrayBuffer} fileOrBuffer
 * @param {string} [providedName]
 * @returns {Promise<import('../types.js').ParsedDocument>}
 */
export async function parsePdfFile(fileOrBuffer, providedName = 'resume.pdf') {
  const fileName = fileOrBuffer instanceof File ? fileOrBuffer.name : providedName;
  const arrayBuffer = fileOrBuffer instanceof File ? await fileOrBuffer.arrayBuffer() : fileOrBuffer;
  const fileSizeBytes = arrayBuffer.byteLength;

  if (fileSizeBytes < 8) {
    throw new Error('File is empty or too small to be a valid PDF.');
  }

  const headerBytes = new Uint8Array(arrayBuffer, 0, Math.min(1024, fileSizeBytes));
  const headerStr = new TextDecoder('latin1').decode(headerBytes);
  if (!headerStr.includes('%PDF-')) {
    throw new Error('Invalid PDF file: missing %PDF- signature.');
  }

  let pdfjsLib;
  try {
    pdfjsLib = await loadPdfJs();
  } catch (err) {
    const fallbackDoc = await parsePdfFallback(arrayBuffer, fileName);
    fallbackDoc.parseWarnings.unshift(
      `pdfjs-dist could not load (${err instanceof Error ? err.message : String(err)}).`
    );
    return fallbackDoc;
  }

  let pdf = null;
  try {
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(arrayBuffer),
      isEvalSupported: false,
      disableFontFace: true,
      useSystemFonts: false,
      verbosity: 0,
    });
    pdf = await loadingTask.promise;

    /** @type {import('../types.js').PageGeometry[]} */
    const pages = [];
    /** @type {string[]} */
    const bodyParts = [];
    /** @type {string[]} */
    const hfParts = [];
    /** @type {string[]} */
    const allLinks = [];
    let fullRawText = '';
    let streamIndex = 0;

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent({ includeMarkedContent: false });

      if (pageNum > 1 && fullRawText && !fullRawText.endsWith('\n\n')) {
        fullRawText += fullRawText.endsWith('\n') ? '\n' : '\n\n';
      }

      const geom = buildPageGeometry(
        textContent.items || [],
        pageNum,
        viewport.width,
        viewport.height,
        fullRawText.length,
        streamIndex
      );
      streamIndex = geom.nextStreamIndex;
      fullRawText += geom.pageRawText;

      /** @type {string[]} */
      const pageLinks = [];
      try {
        const annotations = await page.getAnnotations();
        for (const annot of annotations) {
          if (annot && annot.subtype === 'Link' && typeof annot.url === 'string' && annot.url) {
            pageLinks.push(annot.url);
            allLinks.push(annot.url);
          }
        }
      } catch {
        // Ignore annotation read errors on malformed PDFs
      }

      if (geom.pageBodyText.trim()) bodyParts.push(geom.pageBodyText.trim());
      if (geom.pageHeaderFooterText.trim()) hfParts.push(geom.pageHeaderFooterText.trim());

      pages.push({
        pageNumber: pageNum,
        width: viewport.width,
        height: viewport.height,
        items: geom.items,
        rawText: geom.pageRawText,
        charCount: geom.pageRawText.trim().length,
        headerFooterText: geom.pageHeaderFooterText,
        linkUrls: Array.from(new Set(pageLinks)),
      });
    }

    /** @type {string[]} */
    const parseWarnings = [];
    const emptyPages = pages.filter((p) => p.charCount < 25).length;
    if (emptyPages > 0) {
      parseWarnings.push(
        `${emptyPages} of ${pages.length} page(s) yielded almost no selectable text (possible scanned image or outlined font).`
      );
    }

    return {
      fileName,
      fileType: 'pdf',
      fileSizeBytes,
      pageCount: pdf.numPages,
      rawText: fullRawText.trimEnd(),
      bodyText: bodyParts.join('\n\n').trim() || fullRawText.trim(),
      headerFooterText: hfParts.join('\n').trim(),
      pages,
      docxStats: null,
      linkUrls: Array.from(new Set(allLinks)),
      parserEngine: `pdfjs-dist v${pdfjsLib.version || '4.10.38'} (local worker)`,
      parseWarnings,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/password/i.test(msg)) {
      throw new Error('This PDF is password-protected and cannot be parsed without unlocking it first.');
    }
    // Try pure-JS fallback if pdfjs worker errored (e.g. strict CSP in unusual environments)
    if (/worker/i.test(msg)) {
      const fallbackDoc = await parsePdfFallback(arrayBuffer, fileName);
      fallbackDoc.parseWarnings.unshift(`PDF.js worker fallback triggered: ${msg}`);
      return fallbackDoc;
    }
    throw new Error(`Failed to parse PDF: ${msg}`);
  } finally {
    if (pdf && typeof pdf.destroy === 'function') {
      try {
        await pdf.destroy();
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}
