// @ts-check

import { readZipEntries } from './zipReader.js';

const utf8Decoder = new TextDecoder('utf-8');

/**
 * Parses an XML string using DOMParser and throws on malformed XML.
 * @param {string} xmlText
 * @param {string} partName
 * @returns {Document}
 */
function parseXml(xmlText, partName) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const parseError = doc.getElementsByTagName('parsererror')[0];
  if (parseError) {
    throw new Error(`Malformed XML inside ${partName}.`);
  }
  return doc;
}

/**
 * Parses a `.rels` XML part into a Map<rId, targetUrl>.
 * @param {Uint8Array | undefined} relsBytes
 * @returns {Map<string, string>}
 */
function parseRelsMap(relsBytes) {
  /** @type {Map<string, string>} */
  const map = new Map();
  if (!relsBytes) return map;

  try {
    const doc = parseXml(utf8Decoder.decode(relsBytes), 'relationships');
    const rels = doc.getElementsByTagName('Relationship');
    for (let i = 0; i < rels.length; i++) {
      const el = rels[i];
      const id = el.getAttribute('Id') || '';
      const target = el.getAttribute('Target') || '';
      const targetMode = el.getAttribute('TargetMode') || '';
      const type = el.getAttribute('Type') || '';
      if (id && target && (targetMode === 'External' || type.endsWith('/hyperlink') || /^(https?:|mailto:|tel:)/i.test(target))) {
        map.set(id, target);
      }
    }
  } catch {
    // Ignore optional malformed rels
  }
  return map;
}

/**
 * Checks element localName regardless of XML namespace prefix.
 * @param {Node | null} node
 * @param {string} name
 * @returns {boolean}
 */
function isTag(node, name) {
  return Boolean(node && node.nodeType === 1 && /** @type {Element} */ (node).localName === name);
}

/**
 * Gets attribute by localName or prefixed name.
 * @param {Element} el
 * @param {string} localName
 * @returns {string}
 */
function getAttr(el, localName) {
  for (let i = 0; i < el.attributes.length; i++) {
    const attr = el.attributes[i];
    if (attr.localName === localName || attr.name === localName || attr.name.endsWith(`:${localName}`)) {
      return attr.value;
    }
  }
  return '';
}

/**
 * Extracts text from a single WordprocessingML paragraph element (`w:p`),
 * avoiding duplicate `<mc:Fallback>` branches when `<mc:Choice>` is present.
 * @param {Element} pEl
 * @param {Map<string, string>} relsMap
 * @param {{ links: string[], textBoxTexts: string[], textBoxCount: number, textBoxCharCount: number, imageCount: number, headingTexts: string[], pageBreakCount: number }} ctx
 * @param {boolean} insideTextBox
 * @returns {string}
 */
function extractParagraphText(pEl, relsMap, ctx, insideTextBox = false) {
  let text = '';
  let headingStyle = '';

  /**
   * @param {Node} node
   * @param {boolean} inTxbx
   */
  function walk(node, inTxbx) {
    if (node.nodeType !== 1) return;
    const el = /** @type {Element} */ (node);
    const local = el.localName;

    // Avoid mc:AlternateContent duplicating text across Choice & Fallback
    if (local === 'AlternateContent') {
      /** @type {Element | null} */
      let choice = null;
      /** @type {Element | null} */
      let fallback = null;
      for (let i = 0; i < el.children.length; i++) {
        const child = el.children[i];
        if (child.localName === 'Choice') choice = child;
        else if (child.localName === 'Fallback') fallback = child;
      }
      if (choice) {
        walk(choice, inTxbx);
      } else if (fallback) {
        walk(fallback, inTxbx);
      }
      return;
    }

    if (local === 'pPr') {
      for (let i = 0; i < el.children.length; i++) {
        const child = el.children[i];
        if (child.localName === 'pStyle') {
          headingStyle = getAttr(child, 'val');
        }
      }
      return;
    }

    if (local === 'drawing' || local === 'pict') {
      ctx.imageCount += 1;
    }

    if (local === 'txbxContent') {
      ctx.textBoxCount += 1;
      const tbLines = [];
      for (let i = 0; i < el.children.length; i++) {
        const child = el.children[i];
        if (child.localName === 'p') {
          const line = extractParagraphText(child, relsMap, ctx, true);
          if (line.trim()) tbLines.push(line.trim());
        } else if (child.localName === 'tbl') {
          const tblText = extractTableText(child, relsMap, ctx, null, true);
          if (tblText.trim()) tbLines.push(tblText.trim());
        }
      }
      const combined = tbLines.join('\n');
      if (combined) {
        ctx.textBoxTexts.push(combined);
        ctx.textBoxCharCount += combined.replace(/\s+/g, '').length;
        if (text && !text.endsWith('\n')) text += '\n';
        text += combined;
      }
      return;
    }

    if (local === 'hyperlink') {
      const rId = getAttr(el, 'id');
      if (rId && relsMap.has(rId)) {
        ctx.links.push(/** @type {string} */ (relsMap.get(rId)));
      }
    }

    if (local === 't' || local === 'delText') {
      text += el.textContent || '';
      return;
    }
    if (local === 'tab') {
      text += '\t';
      return;
    }
    if (local === 'br' || local === 'cr') {
      const brType = getAttr(el, 'type');
      if (brType === 'page') {
        ctx.pageBreakCount += 1;
        text += '\n';
      } else {
        text += '\n';
      }
      return;
    }
    if (local === 'lastRenderedPageBreak') {
      ctx.pageBreakCount += 1;
      return;
    }

    for (let i = 0; i < el.childNodes.length; i++) {
      walk(el.childNodes[i], inTxbx);
    }
  }

  for (let i = 0; i < pEl.childNodes.length; i++) {
    walk(pEl.childNodes[i], insideTextBox);
  }

  const trimmed = text.trim();
  if (trimmed && /^(Heading|Title|Subtitle)/i.test(headingStyle)) {
    ctx.headingTexts.push(trimmed);
  }
  return text;
}

/**
 * Extracts text and structure metrics from a WordprocessingML table (`w:tbl`).
 * @param {Element} tblEl
 * @param {Map<string, string>} relsMap
 * @param {{ links: string[], textBoxTexts: string[], textBoxCount: number, textBoxCharCount: number, imageCount: number, headingTexts: string[], pageBreakCount: number }} ctx
 * @param {{ tableCount: number, nestedTableCount: number, maxTableColumns: number, tableCharCount: number } | null} tableStats
 * @param {boolean} isNested
 * @returns {string}
 */
function extractTableText(tblEl, relsMap, ctx, tableStats, isNested = false) {
  if (tableStats) {
    tableStats.tableCount += 1;
    if (isNested) {
      tableStats.nestedTableCount += 1;
    }
  }

  /** @type {string[]} */
  const rowTexts = [];

  for (let i = 0; i < tblEl.children.length; i++) {
    const tr = tblEl.children[i];
    if (tr.localName !== 'tr') continue;

    /** @type {string[]} */
    const cellTexts = [];
    let colCount = 0;

    for (let j = 0; j < tr.children.length; j++) {
      const tc = tr.children[j];
      if (tc.localName !== 'tc') continue;
      colCount += 1;

      /** @type {string[]} */
      const tcParts = [];
      for (let k = 0; k < tc.children.length; k++) {
        const child = tc.children[k];
        if (child.localName === 'p') {
          const pText = extractParagraphText(child, relsMap, ctx, false).trim();
          if (pText) tcParts.push(pText);
        } else if (child.localName === 'tbl') {
          const nested = extractTableText(child, relsMap, ctx, tableStats, true).trim();
          if (nested) tcParts.push(nested);
        }
      }
      cellTexts.push(tcParts.join('\n'));
    }

    if (tableStats && colCount > tableStats.maxTableColumns) {
      tableStats.maxTableColumns = colCount;
    }

    const nonEmptyCells = cellTexts.filter((c) => c.length > 0);
    if (nonEmptyCells.length > 0) {
      const rowLine = nonEmptyCells.join(' | ');
      rowTexts.push(rowLine);
      if (tableStats && !isNested) {
        tableStats.tableCharCount += rowLine.replace(/\s+/g, '').length;
      }
    }
  }

  return rowTexts.join('\n');
}

/**
 * Parses a WordprocessingML XML part (`word/document.xml`, `word/header*.xml`, `word/footer*.xml`).
 * @param {Uint8Array} xmlBytes
 * @param {string} partName
 * @param {Map<string, string>} relsMap
 * @returns {{ text: string, paragraphCount: number, tableStats: { tableCount: number, nestedTableCount: number, maxTableColumns: number, tableCharCount: number }, multiColumnSections: number, ctx: { links: string[], textBoxTexts: string[], textBoxCount: number, textBoxCharCount: number, imageCount: number, headingTexts: string[], pageBreakCount: number } }}
 */
function parseWordPart(xmlBytes, partName, relsMap) {
  const xmlText = utf8Decoder.decode(xmlBytes);
  const doc = parseXml(xmlText, partName);

  const ctx = {
    links: /** @type {string[]} */ ([]),
    textBoxTexts: /** @type {string[]} */ ([]),
    textBoxCount: 0,
    textBoxCharCount: 0,
    imageCount: 0,
    headingTexts: /** @type {string[]} */ ([]),
    pageBreakCount: 0,
  };

  const tableStats = {
    tableCount: 0,
    nestedTableCount: 0,
    maxTableColumns: 0,
    tableCharCount: 0,
  };

  let paragraphCount = 0;
  let multiColumnSections = 0;
  /** @type {string[]} */
  const blocks = [];

  const bodyEl = doc.getElementsByTagNameNS('*', 'body')[0] || doc.documentElement;

  /**
   * @param {Element} container
   */
  function processContainer(container) {
    for (let i = 0; i < container.children.length; i++) {
      const el = container.children[i];
      if (isTag(el, 'p')) {
        paragraphCount += 1;
        const pText = extractParagraphText(el, relsMap, ctx, false);
        if (pText.trim()) {
          blocks.push(pText.replace(/\s+$/g, ''));
        }
        // Check inline sectPr inside paragraph
        const sectPrs = el.getElementsByTagNameNS('*', 'sectPr');
        for (let s = 0; s < sectPrs.length; s++) {
          const cols = sectPrs[s].getElementsByTagNameNS('*', 'cols')[0];
          if (cols) {
            const num = Number(getAttr(cols, 'num') || '1');
            if (num > 1) multiColumnSections += 1;
          }
        }
      } else if (isTag(el, 'tbl')) {
        const tblText = extractTableText(el, relsMap, ctx, tableStats, false);
        if (tblText.trim()) {
          blocks.push(tblText);
        }
      } else if (isTag(el, 'sdt')) {
        const sdtContent = el.getElementsByTagNameNS('*', 'sdtContent')[0];
        if (sdtContent) processContainer(sdtContent);
      } else if (isTag(el, 'sectPr')) {
        const cols = el.getElementsByTagNameNS('*', 'cols')[0];
        if (cols) {
          const num = Number(getAttr(cols, 'num') || '1');
          if (num > 1) multiColumnSections += 1;
        }
      }
    }
  }

  processContainer(bodyEl);

  return {
    text: blocks.join('\n'),
    paragraphCount,
    tableStats,
    multiColumnSections,
    ctx,
  };
}

/**
 * Parses a `.docx` File or ArrayBuffer completely locally in the browser.
 * @param {File | ArrayBuffer} fileOrBuffer
 * @param {string} [providedName]
 * @returns {Promise<import('../types.js').ParsedDocument>}
 */
export async function parseDocxFile(fileOrBuffer, providedName = 'resume.docx') {
  const fileName = fileOrBuffer instanceof File ? fileOrBuffer.name : providedName;
  const arrayBuffer = fileOrBuffer instanceof File ? await fileOrBuffer.arrayBuffer() : fileOrBuffer;

  const entries = await readZipEntries(arrayBuffer);
  const documentBytes = entries.get('word/document.xml');
  if (!documentBytes) {
    throw new Error('Invalid DOCX file: missing word/document.xml.');
  }

  const docRels = parseRelsMap(entries.get('word/_rels/document.xml.rels'));
  const mainPart = parseWordPart(documentBytes, 'word/document.xml', docRels);

  // Inspect all header*.xml and footer*.xml parts
  const headerFooterLines = /** @type {string[]} */ ([]);
  const headerFooterLinks = /** @type {string[]} */ ([]);

  const sortedPartNames = Array.from(entries.keys())
    .filter((name) => /^word\/(header|footer)\d*\.xml$/i.test(name))
    .sort();

  for (const partName of sortedPartNames) {
    const bytes = entries.get(partName);
    if (!bytes) continue;
    const baseName = partName.slice('word/'.length);
    const relsMap = parseRelsMap(entries.get(`word/_rels/${baseName}.rels`));
    const hfPart = parseWordPart(bytes, partName, relsMap);
    if (hfPart.text.trim()) {
      headerFooterLines.push(hfPart.text.trim());
    }
    headerFooterLinks.push(...hfPart.ctx.links);
  }

  const bodyText = mainPart.text.trim();
  const headerFooterText = headerFooterLines.join('\n').trim();
  const rawText = [
    headerFooterText ? `[HEADER / FOOTER]\n${headerFooterText}\n[/HEADER / FOOTER]` : '',
    bodyText,
  ]
    .filter(Boolean)
    .join('\n\n');

  const totalBodyCharCount = bodyText.replace(/\s+/g, '').length;
  const tableTextRatio = totalBodyCharCount > 0 ? mainPart.tableStats.tableCharCount / totalBodyCharCount : 0;
  const estimatedPages = Math.max(
    1,
    mainPart.ctx.pageBreakCount > 0
      ? mainPart.ctx.pageBreakCount + 1
      : Math.ceil(Math.max(1, bodyText.length) / 2600)
  );

  const allLinks = Array.from(new Set([...mainPart.ctx.links, ...headerFooterLinks]));

  /** @type {string[]} */
  const parseWarnings = [];
  if (mainPart.ctx.textBoxCount > 0) {
    parseWarnings.push(
      `Detected ${mainPart.ctx.textBoxCount} floating text box(es) in DOCX; legacy ATS parsers frequently skip or misorder text boxes.`
    );
  }
  if (mainPart.tableStats.tableCount > 0 && tableTextRatio > 0.25) {
    parseWarnings.push(
      `${Math.round(tableTextRatio * 100)}% of body text is inside Word tables (${mainPart.tableStats.tableCount} table(s)).`
    );
  }

  return {
    fileName,
    fileType: 'docx',
    fileSizeBytes: arrayBuffer.byteLength,
    pageCount: estimatedPages,
    rawText,
    bodyText,
    headerFooterText,
    pages: [
      {
        pageNumber: 1,
        width: 612,
        height: 792,
        items: [],
        rawText: bodyText,
        charCount: bodyText.length,
        headerFooterText,
        linkUrls: allLinks,
      },
    ],
    docxStats: {
      paragraphCount: mainPart.paragraphCount,
      tableCount: mainPart.tableStats.tableCount,
      nestedTableCount: mainPart.tableStats.nestedTableCount,
      maxTableColumns: mainPart.tableStats.maxTableColumns,
      tableCharCount: mainPart.tableStats.tableCharCount,
      totalBodyCharCount,
      tableTextRatio,
      textBoxCount: mainPart.ctx.textBoxCount,
      textBoxCharCount: mainPart.ctx.textBoxCharCount,
      textBoxTexts: mainPart.ctx.textBoxTexts,
      imageCount: mainPart.ctx.imageCount,
      multiColumnSections: mainPart.multiColumnSections,
      headingTexts: Array.from(new Set(mainPart.ctx.headingTexts)),
    },
    linkUrls: allLinks,
    parserEngine: 'Native Browser DOCX/ZIP Inspector',
    parseWarnings,
  };
}
