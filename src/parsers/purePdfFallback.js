// @ts-check

/**
 * Lightweight pure-JS PDF fallback parser.
 * Used only if pdfjs-dist or its local Web Worker fails to initialize in a restricted runtime.
 * Supports uncompressed and /FlateDecode content streams with BT...ET text operators.
 */

const latinDecoder = new TextDecoder('latin1');
const utf16beDecoder = new TextDecoder('utf-16be');

/**
 * Inflates a zlib/FlateDecode PDF stream via native DecompressionStream('deflate').
 * @param {Uint8Array} bytes
 * @returns {Promise<Uint8Array>}
 */
async function inflatePdfStream(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream unavailable');
  }
  const ds = new DecompressionStream('deflate');
  const writer = ds.writable.getWriter();
  const writePromise = writer.write(/** @type {BufferSource} */ (bytes)).then(() => writer.close());
  const reader = ds.readable.getReader();
  /** @type {Uint8Array[]} */
  const chunks = [];
  let len = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      len += value.byteLength;
    }
  }
  await writePromise;
  const out = new Uint8Array(len);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.byteLength;
  }
  return out;
}

/**
 * Decodes a PDF literal string `(...)` with basic escape sequences.
 * @param {string} raw
 * @returns {string}
 */
function decodePdfLiteral(raw) {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    const next = raw[++i];
    if (next === undefined) break;
    if (next === 'n') out += '\n';
    else if (next === 'r') out += '\r';
    else if (next === 't') out += '\t';
    else if (next === 'b') out += '\b';
    else if (next === 'f') out += '\f';
    else if (next === '(' || next === ')' || next === '\\') out += next;
    else if (/[0-7]/.test(next)) {
      let oct = next;
      if (i + 1 < raw.length && /[0-7]/.test(raw[i + 1])) oct += raw[++i];
      if (i + 1 < raw.length && /[0-7]/.test(raw[i + 1])) oct += raw[++i];
      out += String.fromCharCode(parseInt(oct, 8));
    } else {
      out += next;
    }
  }
  return out;
}

/**
 * Decodes a PDF hex string `<...>`.
 * @param {string} hex
 * @returns {string}
 */
function decodePdfHex(hex) {
  const clean = hex.replace(/\s+/g, '');
  const padded = clean.length % 2 === 1 ? `${clean}0` : clean;
  const bytes = new Uint8Array(padded.length / 2);
  for (let i = 0; i < padded.length; i += 2) {
    bytes[i / 2] = parseInt(padded.slice(i, i + 2), 16);
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return utf16beDecoder.decode(bytes.subarray(2));
  }
  return latinDecoder.decode(bytes);
}

/**
 * Parses ToUnicode CMap blocks (`beginbfchar` / `beginbfrange`) if present.
 * @param {string} text
 * @returns {Map<number, string>}
 */
function parseToUnicodeMap(text) {
  /** @type {Map<number, string>} */
  const cmap = new Map();
  const bfcharRe = /beginbfchar([\s\S]*?)endbfchar/g;
  let m;
  while ((m = bfcharRe.exec(text)) !== null) {
    const pairRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
    let p;
    while ((p = pairRe.exec(m[1])) !== null) {
      cmap.set(parseInt(p[1], 16), decodePdfHex(p[2]));
    }
  }
  const bfrangeRe = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((m = bfrangeRe.exec(text)) !== null) {
    const rangeRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
    let r;
    while ((r = rangeRe.exec(m[1])) !== null) {
      const start = parseInt(r[1], 16);
      const end = parseInt(r[2], 16);
      let dst = parseInt(r[3], 16);
      for (let code = start; code <= end && code - start < 512; code++, dst++) {
        cmap.set(code, String.fromCodePoint(dst));
      }
    }
  }
  return cmap;
}

/**
 * Extracts text items from a PDF content stream string.
 * @param {string} streamText
 * @param {number} pageNumber
 * @param {number} pageHeight
 * @param {number} baseOffset
 * @param {number} startStreamIndex
 * @returns {{ items: import('../types.js').TextItemBox[], pageRawText: string }}
 */
function extractFromContentStream(streamText, pageNumber, pageHeight, baseOffset, startStreamIndex) {
  /** @type {import('../types.js').TextItemBox[]} */
  const items = [];
  let pageRawText = '';
  let streamIndex = startStreamIndex;

  const btEtRe = /\bBT\b([\s\S]*?)\bET\b/g;
  let blockMatch;

  while ((blockMatch = btEtRe.exec(streamText)) !== null) {
    const block = blockMatch[1];
    let curX = 72;
    let curY = pageHeight - 72;
    let fontSize = 11;

    // Tokenize positioning & text operators within BT...ET
    const opRe =
      /(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+Tm|(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+T[dD]|\/[A-Za-z0-9_]+\s+(\d+(?:\.\d+)?)\s+Tf|(\[(?:[^\[\]]|\((?:\\.|[^\\)])*\))*\])\s*TJ|(\((?:\\.|[^\\)])*\)|<[0-9a-fA-F\s]+>)\s*(?:Tj|'|")|\bT\*/g;

    let op;
    let prevY = null;
    while ((op = opRe.exec(block)) !== null) {
      if (op[6] !== undefined) {
        // Tm
        curX = parseFloat(op[5]);
        curY = pageHeight - parseFloat(op[6]);
        fontSize = Math.max(6, Math.abs(parseFloat(op[4])) || fontSize);
      } else if (op[7] !== undefined) {
        // Td / TD
        curX += parseFloat(op[7]);
        curY -= parseFloat(op[8]);
      } else if (op[9] !== undefined) {
        // Tf
        fontSize = Math.max(6, parseFloat(op[9]));
      } else if (op[0] === 'T*') {
        curY += fontSize * 1.2;
      } else {
        let str = '';
        if (op[10] !== undefined) {
          // TJ array
          const innerRe = /\(((?:\\.|[^\\)])*)\)|<([0-9a-fA-F\s]+)>|(-?\d+(?:\.\d+)?)/g;
          let part;
          while ((part = innerRe.exec(op[10])) !== null) {
            if (part[1] !== undefined) str += decodePdfLiteral(part[1]);
            else if (part[2] !== undefined) str += decodePdfHex(part[2]);
            else if (part[3] !== undefined && parseFloat(part[3]) < -180) str += ' ';
          }
        } else if (op[11] !== undefined) {
          const token = op[11];
          str = token.startsWith('<')
            ? decodePdfHex(token.slice(1, -1))
            : decodePdfLiteral(token.slice(1, -1));
        }

        if (str) {
          if (prevY !== null && Math.abs(curY - prevY) > fontSize * 0.5) {
            pageRawText += '\n';
          } else if (pageRawText && !pageRawText.endsWith(' ') && !pageRawText.endsWith('\n') && !str.startsWith(' ')) {
            pageRawText += ' ';
          }
          const startOffset = baseOffset + pageRawText.length;
          pageRawText += str;
          const endOffset = baseOffset + pageRawText.length;
          items.push({
            str,
            x: curX,
            y: curY,
            width: Math.max(4, str.length * fontSize * 0.5),
            height: fontSize,
            fontName: 'fallback',
            hasEOL: true,
            page: pageNumber,
            streamIndex: streamIndex++,
            startOffset,
            endOffset,
          });
          prevY = curY;
        }
      }
    }

    if (pageRawText && !pageRawText.endsWith('\n')) {
      pageRawText += '\n';
    }
  }

  return { items, pageRawText };
}

/**
 * Pure-JS fallback PDF parser when pdfjs-dist cannot run.
 * @param {ArrayBuffer} arrayBuffer
 * @param {string} fileName
 * @returns {Promise<import('../types.js').ParsedDocument>}
 */
export async function parsePdfFallback(arrayBuffer, fileName) {
  const bytes = new Uint8Array(arrayBuffer);
  const rawAscii = latinDecoder.decode(bytes);
  if (!rawAscii.startsWith('%PDF-')) {
    throw new Error('Invalid PDF file: missing %PDF- header.');
  }

  const pageMatches = rawAscii.match(/\/Type\s*\/Page\b(?!s)/g);
  const pageCount = Math.max(1, pageMatches ? pageMatches.length : 1);

  /** @type {string[]} */
  const contentStreams = [];
  const streamRe = /<<([\s\S]*?)>>\s*stream\r?\n/g;
  let match;
  while ((match = streamRe.exec(rawAscii)) !== null) {
    const dict = match[1];
    const start = match.index + match[0].length;
    const endIdx = rawAscii.indexOf('endstream', start);
    if (endIdx === -1) continue;
    let sliceEnd = endIdx;
    if (bytes[sliceEnd - 1] === 10) sliceEnd -= 1;
    if (bytes[sliceEnd - 1] === 13) sliceEnd -= 1;
    const streamBytes = bytes.subarray(start, sliceEnd);

    let decoded = '';
    if (/\/FlateDecode\b/.test(dict)) {
      try {
        const inflated = await inflatePdfStream(streamBytes);
        decoded = latinDecoder.decode(inflated);
      } catch {
        continue;
      }
    } else {
      decoded = latinDecoder.decode(streamBytes);
    }

    if (decoded.includes('BT') && decoded.includes('ET')) {
      contentStreams.push(decoded);
    } else if (decoded.includes('beginbfchar')) {
      parseToUnicodeMap(decoded);
    }
  }

  const pageHeight = 792;
  const pageWidth = 612;
  /** @type {import('../types.js').PageGeometry[]} */
  const pages = [];
  let fullRawText = '';
  let streamIdx = 0;

  if (contentStreams.length === 0) {
    for (let p = 1; p <= pageCount; p++) {
      pages.push({
        pageNumber: p,
        width: pageWidth,
        height: pageHeight,
        items: [],
        rawText: '',
        charCount: 0,
        headerFooterText: '',
        linkUrls: [],
      });
    }
  } else {
    contentStreams.forEach((streamText, idx) => {
      if (idx > 0 && fullRawText && !fullRawText.endsWith('\n')) {
        fullRawText += '\n\n';
      }
      const { items, pageRawText } = extractFromContentStream(
        streamText,
        idx + 1,
        pageHeight,
        fullRawText.length,
        streamIdx
      );
      streamIdx += items.length;
      fullRawText += pageRawText;
      pages.push({
        pageNumber: idx + 1,
        width: pageWidth,
        height: pageHeight,
        items,
        rawText: pageRawText,
        charCount: pageRawText.trim().length,
        headerFooterText: '',
        linkUrls: [],
      });
    });
  }

  // Extract URI links from PDF link dictionaries
  /** @type {string[]} */
  const linkUrls = [];
  const uriRe = /\/URI\s*\(([^)]+)\)/g;
  let uriMatch;
  while ((uriMatch = uriRe.exec(rawAscii)) !== null) {
    linkUrls.push(decodePdfLiteral(uriMatch[1]));
  }

  return {
    fileName,
    fileType: 'pdf',
    fileSizeBytes: arrayBuffer.byteLength,
    pageCount: Math.max(pageCount, pages.length),
    rawText: fullRawText.trim(),
    bodyText: fullRawText.trim(),
    headerFooterText: '',
    pages,
    docxStats: null,
    linkUrls: Array.from(new Set(linkUrls)),
    parserEngine: 'Pure-JS PDF Fallback Parser',
    parseWarnings: [
      'Used lightweight pure-JS PDF fallback parser; install/serve vendor/pdfjs for full font-encoding and CMap accuracy.',
    ],
  };
}
