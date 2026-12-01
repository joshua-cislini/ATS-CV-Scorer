// @ts-check

import {
  analyzeActionVerbsAndMetrics,
  extractJdKeywords,
  extractKnownSkillsFromCv,
  matchKeywordsAgainstCv,
} from './keywords.js';
import { analyzeLayout } from './layoutAnalyzer.js';

const SECTION_PATTERNS = [
  {
    category: 'Experience',
    required: true,
    points: 3.5,
    regex: /^(?:work\s+experience|professional\s+experience|experience|employment\s+history|work\s+history|career\s+history|relevant\s+experience)$/i,
  },
  {
    category: 'Education',
    required: true,
    points: 2.5,
    regex: /^(?:education|academic\s+background|education\s*(?:&|and)\s*training|qualifications|academic\s+qualifications)$/i,
  },
  {
    category: 'Skills',
    required: true,
    points: 2.5,
    regex: /^(?:skills|technical\s+skills|core\s+competencies|competencies|technologies|tech\s+stack|skills\s*(?:&|and)\s*tools|key\s+skills)$/i,
  },
  {
    category: 'Summary',
    required: false,
    points: 0.75,
    regex: /^(?:summary|professional\s+summary|executive\s+summary|profile|about\s+me|career\s+summary|objective)$/i,
  },
  {
    category: 'Projects',
    required: false,
    points: 0.75,
    regex: /^(?:projects|selected\s+projects|key\s+projects|personal\s+projects|open\s+source)$/i,
  },
  {
    category: 'Certifications',
    required: false,
    points: 0,
    regex: /^(?:certifications|licenses\s*(?:&|and)\s*certifications|certificates|awards|honors|publications|languages)$/i,
  },
];

/**
 * Extracts contact info from a given text + link URLs.
 * Rejects date ranges like `2020-2024` or `01/2021 - 05/2023` from phone detection.
 * @param {string} text
 * @param {string[]} linkUrls
 */
function extractContactFields(text, linkUrls = []) {
  const combinedSource = `${text || ''}\n${(linkUrls || []).join('\n')}`;

  // Emails
  const emailRe = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
  const emails = Array.from(new Set((combinedSource.match(emailRe) || []).map((e) => e.toLowerCase())));

  // Phones (must have >= 7 digits, not resemble a date range or year pair)
  const phoneCandidateRe = /(?:(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\d{2,4}[\s.-])?\d{3,4}[\s.-]\d{3,4}(?:[\s.-]\d{1,4})?|\+\d{8,15})/g;
  const phonesSet = new Set();
  const phoneMatches = (text || '').match(phoneCandidateRe) || [];
  for (const raw of phoneMatches) {
    const clean = raw.trim();
    const digits = clean.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) continue;
    // Reject patterns like "2020 - 2024" or "2021-2023" or "01/2021-05/2023"
    if (/^(?:19|20)\d{2}[\s.-]+(?:19|20)\d{2}$/.test(clean)) continue;
    if (/^\d{4}\s*[-–—]\s*\d{4}$/.test(clean)) continue;
    // Must contain either '+', parentheses, spaces, or >= 9 digits
    if (!clean.startsWith('+') && !/[()\s.-]/.test(clean) && digits.length < 9) continue;
    phonesSet.add(clean);
  }
  const phones = Array.from(phonesSet);

  // URLs: LinkedIn, GitHub, Portfolio
  const urlRe = /(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in\/[A-Za-z0-9_-]+|github\.com\/[A-Za-z0-9_.-]+|[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+\/[^\s),;]+)/gi;
  const rawUrls = [...(combinedSource.match(urlRe) || []), ...(linkUrls || [])];
  const linkedin = /** @type {string[]} */ ([]);
  const github = /** @type {string[]} */ ([]);
  const portfolios = /** @type {string[]} */ ([]);
  const seenUrls = new Set();

  for (const u of rawUrls) {
    const cleanUrl = u.replace(/[.,;)>]+$/, '').trim();
    if (!cleanUrl || cleanUrl.includes('@')) continue;
    const key = cleanUrl.toLowerCase();
    if (seenUrls.has(key)) continue;
    seenUrls.add(key);

    if (/linkedin\.com/i.test(cleanUrl)) linkedin.push(cleanUrl);
    else if (/github\.com/i.test(cleanUrl)) github.push(cleanUrl);
    else if (/^https?:\/\//i.test(cleanUrl) || /\.(?:dev|io|me|com|org|net|ch|uk|de)\b/i.test(cleanUrl)) {
      portfolios.push(cleanUrl);
    }
  }

  // Location heuristic in top ~15 lines
  const topLines = (text || '').split(/\r?\n/).slice(0, 15);
  let location = null;
  const cityStateRe = /\b([A-Z][a-zA-Z.-]+(?:\s[A-Z][a-zA-Z.-]+){0,2},\s?(?:[A-Z]{2}|UK|USA|US|Canada|Switzerland|Germany|France|Remote))\b/;
  for (const line of topLines) {
    const m = line.match(cityStateRe);
    if (m) {
      location = m[1];
      break;
    }
    if (/\b(?:Remote|Hybrid)\b/i.test(line) && line.length < 70) {
      const locMatch = line.match(/\b(Remote|Hybrid)\b/i);
      if (locMatch) {
        location = locMatch[1];
        break;
      }
    }
  }

  return { emails, phones, linkedin, github, portfolios, location };
}

/**
 * Detects standard CV section headings using line-isolation heuristics and optional DOCX heading styles.
 * @param {string} bodyText
 * @param {string[]} docxHeadingTexts
 * @returns {import('../types.js').DetectedSection[]}
 */
function detectSections(bodyText, docxHeadingTexts = []) {
  const lines = (bodyText || '').split(/\r?\n/);
  /** @type {import('../types.js').DetectedSection[]} */
  const detected = [];
  const seenCategories = new Set();
  const docxHeadingSet = new Set(docxHeadingTexts.map((h) => h.trim().toLowerCase()));

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.length > 55) return;
    if (trimmed.endsWith('.') && trimmed.split(/\s+/).length > 3) return;

    // Strip decorative trailing colon or surrounding bullets/bars
    const normalizedHeading = trimmed
      .replace(/^[\u2022\-–—|•\s]+|[:|•\s]+$/g, '')
      .replace(/\s+/g, ' ');

    if (!normalizedHeading) return;
    const isDocxHeading = docxHeadingSet.has(trimmed.toLowerCase());
    const looksIsolated =
      isDocxHeading ||
      normalizedHeading.split(/\s+/).length <= 4;

    if (!looksIsolated) return;

    for (const pat of SECTION_PATTERNS) {
      if (pat.regex.test(normalizedHeading)) {
        if (!seenCategories.has(pat.category)) {
          seenCategories.add(pat.category);
          detected.push({
            category: pat.category,
            heading: trimmed,
            lineNumber: idx + 1,
          });
        }
        break;
      }
    }
  });

  return detected;
}

/**
 * Detects date ranges and classifies format consistency.
 * @param {string} bodyText
 * @returns {import('../types.js').DetectedDateRange[]}
 */
function detectDateRanges(bodyText) {
  const lines = (bodyText || '').split(/\r?\n/);
  /** @type {import('../types.js').DetectedDateRange[]} */
  const results = [];

  const monthRangeRe =
    /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+\d{4}\s*[-–—to]+\s*(?:(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+\d{4}|Present|Current|Now|Ongoing)\b/gi;
  const slashRangeRe =
    /\b(?:0?[1-9]|1[0-2])\/\d{4}\s*[-–—to]+\s*(?:(?:0?[1-9]|1[0-2])\/\d{4}|Present|Current|Now|Ongoing)\b/gi;
  const yearRangeRe =
    /\b(?:19|20)\d{2}\s*[-–—to]+\s*(?:(?:19|20)\d{2}|Present|Current|Now|Ongoing)\b/gi;

  lines.forEach((line, idx) => {
    let matched = false;
    for (const m of line.matchAll(monthRangeRe)) {
      results.push({ raw: m[0].trim(), format: 'Month YYYY', lineNumber: idx + 1 });
      matched = true;
    }
    for (const m of line.matchAll(slashRangeRe)) {
      results.push({ raw: m[0].trim(), format: 'MM/YYYY', lineNumber: idx + 1 });
      matched = true;
    }
    if (!matched) {
      for (const m of line.matchAll(yearRangeRe)) {
        results.push({ raw: m[0].trim(), format: 'YYYY', lineNumber: idx + 1 });
      }
    }
  });

  return results;
}

/**
 * Scans rawText for encoding / glyph / ligature anomalies and returns exact offsets.
 * @param {string} rawText
 * @returns {import('../types.js').EncodingAnomaly[]}
 */
export function scanEncodingAnomalies(rawText) {
  /** @type {import('../types.js').EncodingAnomaly[]} */
  const anomalies = [];
  if (!rawText) return anomalies;

  for (let i = 0; i < rawText.length; i++) {
    const code = rawText.charCodeAt(i);
    const ch = rawText[i];

    if (code === 0xfffd) {
      anomalies.push({
        startOffset: i,
        endOffset: i + 1,
        char: ch,
        codePoint: 'U+FFFD',
        kind: 'replacement',
        description: 'Unicode replacement character (U+FFFD): font encoding failed to map this glyph.',
      });
    } else if (code >= 0xe000 && code <= 0xf8ff) {
      anomalies.push({
        startOffset: i,
        endOffset: i + 1,
        char: ch,
        codePoint: `U+${code.toString(16).toUpperCase().padStart(4, '0')}`,
        kind: 'private-use',
        description: `Private Use Area icon glyph (U+${code.toString(16).toUpperCase()}): custom icon fonts render as unreadable boxes in ATS parsers.`,
      });
    } else if ((code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) || code === 0x7f) {
      anomalies.push({
        startOffset: i,
        endOffset: i + 1,
        char: ch,
        codePoint: `U+${code.toString(16).toUpperCase().padStart(4, '0')}`,
        kind: 'control',
        description: `Unexpected ASCII control character (U+${code.toString(16).toUpperCase().padStart(4, '0')}).`,
      });
    }
  }

  // Broken ligature splits (e.g. "pro f ile", "con f ig") or Unicode ligatures left un-normalized
  const brokenLigRe = /\b[a-z]{2,}(?:f\s+[il]|ff\s+[il])[a-z]{2,}\b/g;
  let m;
  while ((m = brokenLigRe.exec(rawText)) !== null) {
    anomalies.push({
      startOffset: m.index,
      endOffset: m.index + m[0].length,
      char: m[0],
      codePoint: 'LIGATURE',
      kind: 'broken-ligature',
      description: `Broken ligature split ("${m[0]}") that prevents exact keyword matching.`,
    });
  }

  // Spaced-out letters (e.g. "E X P E R I E N C E")
  const spacedRe = /\b(?:[A-Za-z]\s){4,}[A-Za-z]\b/g;
  while ((m = spacedRe.exec(rawText)) !== null) {
    anomalies.push({
      startOffset: m.index,
      endOffset: m.index + m[0].length,
      char: m[0],
      codePoint: 'SPACING',
      kind: 'spaced-letters',
      description: `Letter-spaced heading/word ("${m[0]}") breaks ATS section and keyword detection.`,
    });
  }

  return anomalies;
}

/**
 * Helper to derive status from earned/max score.
 * @param {number} score
 * @param {number} maxScore
 * @returns {'pass' | 'warn' | 'fail'}
 */
function statusForScore(score, maxScore) {
  if (maxScore <= 0) return 'pass';
  const ratio = score / maxScore;
  if (ratio >= 0.8) return 'pass';
  if (ratio >= 0.5) return 'warn';
  return 'fail';
}

/**
 * Rounds to 1 decimal place cleanly.
 * @param {number} n
 * @returns {number}
 */
function round1(n) {
  return Math.round(n * 10) / 10;
}

/**
 * Evaluates a ParsedDocument + optional Job Description against the 100-point ATS Diagnostic Rubric.
 * Pure, deterministic, zero side effects.
 * @param {import('../types.js').ParsedDocument} parsedDoc
 * @param {string} [jobDescription]
 * @returns {import('../types.js').DiagnosticReport}
 */
export function scoreDocument(parsedDoc, jobDescription = '') {
  const rawText = parsedDoc.rawText || '';
  const bodyText = parsedDoc.bodyText || rawText;
  const headerFooterText = parsedDoc.headerFooterText || '';

  // =========================================================================
  // A. Text Extractability & Encoding (25 pts)
  // =========================================================================
  const nonWsChars = bodyText.replace(/\s+/g, '').length;
  const pageCount = Math.max(1, parsedDoc.pageCount || 1);
  const charsPerPage = Math.round(nonWsChars / pageCount);
  const emptyPages = parsedDoc.pages.filter((p) => (p.rawText || '').replace(/\s+/g, '').length < 25).length;

  let textLayerScore = 15;
  /** @type {'pass' | 'warn' | 'fail'} */
  let textLayerStatus = 'pass';
  let textLayerSummary = `Extracted ${nonWsChars.toLocaleString()} non-whitespace characters across ${pageCount} page(s) (${charsPerPage}/page).`;
  /** @type {string | null} */
  let textLayerFix = null;

  if (nonWsChars < 40 || (parsedDoc.fileType === 'pdf' && emptyPages > pageCount / 2)) {
    textLayerScore = nonWsChars === 0 ? 0 : 2;
    textLayerStatus = 'fail';
    textLayerSummary =
      parsedDoc.fileType === 'pdf'
        ? `Critical: Scanned or image-only PDF detected (${nonWsChars} chars extracted across ${pageCount} page(s); ${emptyPages} page(s) empty).`
        : `Critical: Document yielded almost no selectable body text (${nonWsChars} chars).`;
    textLayerFix =
      'Re-export your CV directly from Word, Google Docs, or LaTeX as a text-selectable PDF or standard .docx (never scan or print-to-image).';
  } else if (charsPerPage < 180 || emptyPages > 0) {
    textLayerScore = 9;
    textLayerStatus = 'warn';
    textLayerSummary = `Low selectable text density (${charsPerPage} chars/page; ${emptyPages} sparse page(s)). Parts of the CV may be embedded as images.`;
    textLayerFix = 'Ensure all text—including your header, charts, or skill bars—is real selectable text rather than raster images or SVG outlines.';
  }

  const encodingAnomalies = scanEncodingAnomalies(rawText);
  const replacementCount = encodingAnomalies.filter((a) => a.kind === 'replacement').length;
  const puaCount = encodingAnomalies.filter((a) => a.kind === 'private-use').length;
  const ligatureOrSpaceCount = encodingAnomalies.filter(
    (a) => a.kind === 'broken-ligature' || a.kind === 'spaced-letters'
  ).length;
  const controlCount = encodingAnomalies.filter((a) => a.kind === 'control').length;

  let encodingPenalty =
    replacementCount * 2.5 + puaCount * 1.5 + ligatureOrSpaceCount * 1.5 + controlCount * 1.0;
  if (nonWsChars === 0) encodingPenalty = 10;
  const encodingScore = round1(Math.max(0, 10 - Math.min(10, encodingPenalty)));
  const encodingStatus = statusForScore(encodingScore, 10);

  let encodingSummary = 'All extracted characters map cleanly to standard Unicode text.';
  /** @type {string | null} */
  let encodingFix = null;
  if (nonWsChars === 0) {
    encodingSummary = 'No text stream available to verify character encoding.';
    encodingFix = 'Provide a text-selectable PDF or DOCX.';
  } else if (encodingAnomalies.length > 0) {
    const parts = [];
    if (replacementCount > 0) parts.push(`${replacementCount} replacement char(s) (\\uFFFD)`);
    if (puaCount > 0) parts.push(`${puaCount} Private Use icon glyph(s)`);
    if (ligatureOrSpaceCount > 0) parts.push(`${ligatureOrSpaceCount} broken ligature/letter-spaced artifact(s)`);
    if (controlCount > 0) parts.push(`${controlCount} control char(s)`);
    encodingSummary = `Detected ${parts.join(', ')}.`;
    encodingFix =
      'Replace icon-font symbols (FontAwesome/Wingdings) with plain text labels ("Email:", "Phone:") and disable stylistic ligatures or letter-spacing.';
  }

  /** @type {import('../types.js').CategoryResult} */
  const catExtractability = {
    id: 'extractability',
    title: 'Text Extractability & Encoding',
    score: round1(textLayerScore + encodingScore),
    maxScore: 25,
    status: statusForScore(textLayerScore + encodingScore, 25),
    summary: textLayerStatus === 'fail' ? textLayerSummary : encodingAnomalies.length > 0 ? encodingSummary : textLayerSummary,
    checks: [
      {
        id: 'selectable-text',
        title: 'Selectable Text Layer',
        status: textLayerStatus,
        score: textLayerScore,
        maxScore: 15,
        summary: textLayerSummary,
        details: [
          `Total body characters (non-whitespace): ${nonWsChars.toLocaleString()}`,
          `Average characters per page: ${charsPerPage.toLocaleString()}`,
          `Empty/sparse pages (< 25 chars): ${emptyPages} of ${pageCount}`,
        ],
        fix: textLayerFix,
      },
      {
        id: 'glyph-integrity',
        title: 'Character & Glyph Integrity',
        status: encodingStatus,
        score: encodingScore,
        maxScore: 10,
        summary: encodingSummary,
        details: encodingAnomalies.slice(0, 6).map((a) => `${a.codePoint}: ${a.description}`),
        fix: encodingFix,
      },
    ],
  };

  // =========================================================================
  // B. Layout & Reading-Order Integrity (30 pts)
  // =========================================================================
  const layoutSummary = analyzeLayout(parsedDoc);
  const docxStats = parsedDoc.docxStats;

  let flowScore = 15;
  /** @type {'pass' | 'warn' | 'fail'} */
  let flowStatus = 'pass';
  let flowSummary = layoutSummary.summary;
  /** @type {string | null} */
  let flowFix = null;

  if (nonWsChars < 40) {
    flowScore = 0;
    flowStatus = 'fail';
    flowSummary = 'Cannot verify reading order because no selectable text layer was found.';
    flowFix = 'Export a text-selectable single-column document.';
  } else if (parsedDoc.fileType === 'docx' && docxStats) {
    const penalty = docxStats.multiColumnSections * 4 + docxStats.textBoxCount * 4;
    flowScore = Math.max(2, 15 - Math.min(13, penalty));
    flowStatus = statusForScore(flowScore, 15);
    if (docxStats.textBoxCount > 0 || docxStats.multiColumnSections > 0) {
      flowFix =
        'Convert multi-column sections and floating text boxes into standard single-column Word paragraphs.';
    }
  } else {
    if (layoutSummary.interleavedLineCount > 0 || layoutSummary.backwardJumpCount > 1) {
      const penalty =
        4 +
        Math.min(7, layoutSummary.interleavedLineCount * 1.5) +
        Math.min(4, layoutSummary.backwardJumpCount * 2);
      flowScore = round1(Math.max(1, 15 - penalty));
      flowStatus = 'fail';
      flowFix =
        'Switch to a single-column layout so the PDF text stream reads cleanly top-to-bottom without jumping across columns.';
    } else if (layoutSummary.isMultiColumn || layoutSummary.backwardJumpCount === 1) {
      flowScore = 11;
      flowStatus = 'warn';
      flowFix =
        'Although the current stream reads column-by-column, some legacy ATS parsers still sort strictly by Y-coordinate; single-column layouts remain safest.';
    }
  }

  // Sub-check B2: Table & Header/Footer Traps (15 pts = 8 tables + 7 header/footer)
  let tableScore = 8;
  /** @type {'pass' | 'warn' | 'fail'} */
  let tableStatus = 'pass';
  let tableSummary = 'No layout tables detected.';
  /** @type {string[]} */
  const tableDetails = [];
  /** @type {string | null} */
  let tableFix = null;

  if (docxStats) {
    const pct = Math.round(docxStats.tableTextRatio * 100);
    tableDetails.push(`Tables: ${docxStats.tableCount}, Nested tables: ${docxStats.nestedTableCount}, Max columns: ${docxStats.maxTableColumns}`);
    tableDetails.push(`Share of body text inside tables: ${pct}%`);

    if (docxStats.nestedTableCount > 0 || docxStats.tableTextRatio > 0.35) {
      tableScore = docxStats.nestedTableCount > 0 ? 1 : 2;
      tableStatus = 'fail';
      tableSummary = `Heavy table usage (${pct}% of body text inside ${docxStats.tableCount} table(s)${docxStats.nestedTableCount ? ', including nested tables' : ''}).`;
      tableFix = 'Remove layout tables and use standard paragraphs with tab stops or borders instead.';
    } else if (docxStats.tableCount > 0 && docxStats.tableTextRatio > 0.1) {
      tableScore = 5;
      tableStatus = 'warn';
      tableSummary = `Moderate table usage (${pct}% of body text inside ${docxStats.tableCount} table(s)).`;
      tableFix = 'Keep core experience and contact details outside tables so older parsers do not scramble cells.';
    } else if (docxStats.tableCount > 0) {
      tableScore = 7;
      tableStatus = 'pass';
      tableSummary = `Minimal table usage (${pct}% of body text).`;
    }
  } else if (layoutSummary.tableGridRowCount >= 3) {
    tableScore = layoutSummary.tableGridRowCount >= 8 ? 3 : 5;
    tableStatus = tableScore <= 3 ? 'fail' : 'warn';
    tableSummary = `Detected ${layoutSummary.tableGridRowCount} multi-cell grid row(s) on PDF page(s) ${layoutSummary.tableGridPages.join(', ')}.`;
    tableDetails.push(`Grid pages: ${layoutSummary.tableGridPages.join(', ')}`);
    tableFix = 'Replace multi-column tables/grids with simple bulleted lists or single-line entries.';
  }

  // Contact trap check: body vs header/footer
  const bodyContacts = extractContactFields(bodyText, parsedDoc.linkUrls);
  const hfContacts = extractContactFields(headerFooterText, []);

  /** @type {import('../types.js').HeaderOnlyContact[]} */
  const headerOnlyContacts = [];
  for (const em of hfContacts.emails) {
    if (!bodyContacts.emails.includes(em)) {
      headerOnlyContacts.push({ type: 'Email', value: em });
    }
  }
  for (const ph of hfContacts.phones) {
    const phDigits = ph.replace(/\D/g, '');
    const inBody = bodyContacts.phones.some((bp) => bp.replace(/\D/g, '') === phDigits);
    if (!inBody) {
      headerOnlyContacts.push({ type: 'Phone', value: ph });
    }
  }

  let hfScore = 7;
  /** @type {'pass' | 'warn' | 'fail'} */
  let hfStatus = 'pass';
  let hfSummary = 'No critical contact details trapped exclusively in headers or footers.';
  /** @type {string | null} */
  let hfFix = null;

  if (headerOnlyContacts.length > 0) {
    hfScore = 1;
    hfStatus = 'fail';
    hfSummary = `Contact trap: ${headerOnlyContacts.map((c) => `${c.type} (${c.value})`).join(', ')} found ONLY in document header/footer.`;
    hfFix =
      'Move your email and phone number out of the Word Header/Footer or PDF outer margin and into the main document body.';
  } else if (headerFooterText.trim().length > 0) {
    hfSummary = 'Header/footer text detected, but essential contact info is safely present in the main body.';
  }

  const combinedTrapScore = round1(tableScore + hfScore);
  const combinedTrapStatus =
    hfStatus === 'fail' || tableStatus === 'fail'
      ? 'fail'
      : tableStatus === 'warn'
        ? 'warn'
        : 'pass';

  /** @type {import('../types.js').CategoryResult} */
  const catLayout = {
    id: 'layout',
    title: 'Layout & Reading-Order Integrity',
    score: round1(flowScore + combinedTrapScore),
    maxScore: 30,
    status: statusForScore(flowScore + combinedTrapScore, 30),
    summary: hfStatus === 'fail' ? hfSummary : flowStatus !== 'pass' ? flowSummary : tableSummary,
    checks: [
      {
        id: 'column-flow',
        title: 'Column & Coordinate Flow',
        status: flowStatus,
        score: flowScore,
        maxScore: 15,
        summary: flowSummary,
        details: [
          `Multi-column pages: ${layoutSummary.multiColumnPages.length > 0 ? layoutSummary.multiColumnPages.join(', ') : 'None'}`,
          `Cross-column interleaves: ${layoutSummary.interleavedLineCount}`,
          `Unexpected reading-order jumps: ${layoutSummary.backwardJumpCount}`,
        ],
        fix: flowFix,
      },
      {
        id: 'table-header-traps',
        title: 'Table & Header/Footer Traps',
        status: combinedTrapStatus,
        score: combinedTrapScore,
        maxScore: 15,
        summary: `${tableSummary} ${hfSummary}`,
        details: [
          ...tableDetails,
          headerOnlyContacts.length > 0
            ? `Header/footer-only contacts: ${headerOnlyContacts.map((c) => `${c.type}: ${c.value}`).join('; ')}`
            : 'Header/footer contact check: clean',
        ],
        fix: [hfFix, tableFix].filter(Boolean).join(' ') || null,
      },
    ],
  };

  // =========================================================================
  // C. Structural & Entity Detection (25 pts)
  // =========================================================================
  const sections = detectSections(bodyText, docxStats ? docxStats.headingTexts : []);
  const foundCatSet = new Set(sections.map((s) => s.category));

  let sectionScore = 0;
  for (const pat of SECTION_PATTERNS) {
    if (foundCatSet.has(pat.category)) {
      sectionScore += pat.points;
    }
  }
  sectionScore = round1(Math.min(10, sectionScore));
  const missingCore = ['Experience', 'Education', 'Skills'].filter((c) => !foundCatSet.has(c));
  const sectionStatus = missingCore.length === 0 ? (sectionScore >= 8.5 ? 'pass' : 'warn') : sectionScore >= 5 ? 'warn' : 'fail';

  // Contact Extraction (10 pts: Email 4, Phone 3, Social/URL 2, Location 1)
  let contactScore = 0;
  if (bodyContacts.emails.length > 0) contactScore += 4;
  if (bodyContacts.phones.length > 0) contactScore += 3;
  if (bodyContacts.linkedin.length > 0 || bodyContacts.github.length > 0 || bodyContacts.portfolios.length > 0) {
    contactScore += 2;
  }
  if (bodyContacts.location) contactScore += 1;

  const missingContactItems = [];
  if (bodyContacts.emails.length === 0) missingContactItems.push('email');
  if (bodyContacts.phones.length === 0) missingContactItems.push('phone number');
  if (bodyContacts.linkedin.length === 0 && bodyContacts.github.length === 0 && bodyContacts.portfolios.length === 0) {
    missingContactItems.push('LinkedIn/GitHub/portfolio URL');
  }
  if (!bodyContacts.location) missingContactItems.push('city/region or Remote location');

  // Date & Chronology Parsing (5 pts)
  const dateRanges = detectDateRanges(bodyText);
  const formatSet = new Set(dateRanges.map((d) => d.format));
  let dateScore = 0;
  if (dateRanges.length >= 2) dateScore += 3.5;
  else if (dateRanges.length === 1) dateScore += 2;

  if (dateRanges.length >= 2 && formatSet.size === 1) {
    dateScore += 1.5;
  } else if (dateRanges.length >= 1 && formatSet.size <= 2) {
    dateScore += 0.75;
  }
  dateScore = round1(Math.min(5, dateScore));

  /** @type {import('../types.js').CategoryResult} */
  const catStructure = {
    id: 'structure',
    title: 'Structural & Entity Detection',
    score: round1(sectionScore + contactScore + dateScore),
    maxScore: 25,
    status: statusForScore(sectionScore + contactScore + dateScore, 25),
    summary:
      missingCore.length === 0 && missingContactItems.length === 0
        ? `Detected ${sections.length} standard sections, full body contact details, and ${dateRanges.length} date range(s).`
        : `Detected ${sections.length} standard section(s) and ${dateRanges.length} date range(s).`,
    checks: [
      {
        id: 'section-headers',
        title: 'Standard Section Headers',
        status: sectionStatus,
        score: sectionScore,
        maxScore: 10,
        summary:
          missingCore.length === 0
            ? `Recognized all core ATS headings (${sections.map((s) => s.category).join(', ')}).`
            : `Missing standard core heading(s): ${missingCore.join(', ')}.`,
        details: sections.map((s) => `Line ${s.lineNumber}: [${s.category}] "${s.heading}"`),
        fix:
          missingCore.length > 0
            ? `Rename creative headings to standard ATS labels on their own line: ${missingCore.join(', ')}.`
            : null,
      },
      {
        id: 'contact-entities',
        title: 'Contact Information Extraction',
        status: statusForScore(contactScore, 10),
        score: contactScore,
        maxScore: 10,
        summary:
          missingContactItems.length === 0
            ? 'All primary contact entities extracted cleanly from the main document body.'
            : `Could not extract from body text: ${missingContactItems.join(', ')}.`,
        details: [
          `Email: ${bodyContacts.emails.join(', ') || 'Not found in body'}`,
          `Phone: ${bodyContacts.phones.join(', ') || 'Not found in body'}`,
          `Links: ${[...bodyContacts.linkedin, ...bodyContacts.github, ...bodyContacts.portfolios].join(', ') || 'None found'}`,
          `Location: ${bodyContacts.location || 'Not detected'}`,
        ],
        fix:
          missingContactItems.length > 0
            ? `Place plain-text ${missingContactItems.join(', ')} near the top of the main document body (not inside headers or images).`
            : null,
      },
      {
        id: 'date-chronology',
        title: 'Date & Chronology Parsing',
        status: statusForScore(dateScore, 5),
        score: dateScore,
        maxScore: 5,
        summary:
          dateRanges.length >= 2
            ? `Found ${dateRanges.length} date range(s) using ${formatSet.size === 1 ? `consistent ${Array.from(formatSet)[0]} format` : `${formatSet.size} mixed formats (${Array.from(formatSet).join(', ')})`}.`
            : `Found ${dateRanges.length} recognizable employment/education date range(s).`,
        details: dateRanges.slice(0, 6).map((d) => `Line ${d.lineNumber}: ${d.raw} (${d.format})`),
        fix:
          dateRanges.length < 2 || formatSet.size > 1
            ? 'Use one consistent date format throughout (e.g., "Jan 2022 – Present" or "01/2022 - 05/2024").'
            : null,
      },
    ],
  };

  // =========================================================================
  // D. Job Description Alignment (20 pts — or auto-scaled when no JD)
  // =========================================================================
  const jdProvided = (jobDescription || '').trim().length >= 20;
  const jdKeywords = jdProvided ? extractJdKeywords(jobDescription) : [];
  const keywordAnalysis = matchKeywordsAgainstCv(jdKeywords, bodyText);
  const impactStats = analyzeActionVerbsAndMetrics(bodyText);
  const skillsFound = extractKnownSkillsFromCv(bodyText);

  const structuralRawScore = round1(catExtractability.score + catLayout.score + catStructure.score);
  const structuralMaxScore = 80;

  let alignmentCategory;
  let overallScore;
  /** @type {'full' | 'structural-only'} */
  let scoringMode = 'full';

  if (!jdProvided || keywordAnalysis.totalJdKeywords === 0) {
    scoringMode = 'structural-only';
    overallScore = Math.round((structuralRawScore / structuralMaxScore) * 100);

    const verbPts = round1(Math.min(4, (impactStats.actionVerbs.length / 6) * 4));
    const metricPts = round1(Math.min(4, (impactStats.metrics.length / 4) * 4));
    const readinessPts = round1(verbPts + metricPts);

    alignmentCategory = /** @type {import('../types.js').CategoryResult} */ ({
      id: 'alignment',
      title: 'Job Description Alignment',
      score: 0,
      maxScore: 20,
      skipped: true,
      status: 'info',
      summary:
        'No Job Description provided — Overall Score is auto-scaled from the 80 structural parseability points.',
      checks: [
        {
          id: 'jd-keyword-overlap',
          title: 'Normalized Keyword & Skill Overlap',
          status: 'info',
          score: 0,
          maxScore: 12,
          summary: 'Paste a target Job Description above to unlock deterministic keyword and skill gap analysis.',
          details: [
            `Detected ${skillsFound.length} recognizable technical/domain skill(s) in your CV.`,
          ],
          fix: null,
        },
        {
          id: 'action-verb-metrics',
          title: 'Role & Action-Verb Density (Preview)',
          status: statusForScore(readinessPts, 8),
          score: readinessPts,
          maxScore: 8,
          summary: `Found ${impactStats.actionVerbs.length} distinct strong action verb(s) and ${impactStats.metrics.length} quantified metric(s) across ${impactStats.bulletCount} bullet(s).`,
          details: [
            `Action verbs: ${impactStats.actionVerbs.slice(0, 10).join(', ') || 'None detected'}`,
            `Quantified metrics: ${impactStats.metrics.slice(0, 8).join(', ') || 'None detected'}`,
          ],
          fix:
            impactStats.metrics.length < 4
              ? 'Add measurable outcomes (%, $, latency/time saved, scale) to more experience bullets.'
              : null,
        },
      ],
    });
  } else {
    const overlapScore = round1(Math.min(12, (keywordAnalysis.overlapRatio / 0.75) * 12));
    const verbPts = round1(Math.min(4, (impactStats.actionVerbs.length / 6) * 4));
    const metricPts = round1(Math.min(4, (impactStats.metrics.length / 4) * 4));
    const impactScore = round1(verbPts + metricPts);
    const alignmentScore = round1(overlapScore + impactScore);

    overallScore = Math.round(structuralRawScore + alignmentScore);

    alignmentCategory = /** @type {import('../types.js').CategoryResult} */ ({
      id: 'alignment',
      title: 'Job Description Alignment',
      score: alignmentScore,
      maxScore: 20,
      skipped: false,
      status: statusForScore(alignmentScore, 20),
      summary: `Matched ${keywordAnalysis.matched.length} of ${keywordAnalysis.totalJdKeywords} JD keywords (${Math.round(keywordAnalysis.overlapRatio * 100)}% weighted overlap).`,
      checks: [
        {
          id: 'jd-keyword-overlap',
          title: 'Normalized Keyword & Skill Overlap',
          status: statusForScore(overlapScore, 12),
          score: overlapScore,
          maxScore: 12,
          summary: `Matched ${keywordAnalysis.matched.length}/${keywordAnalysis.totalJdKeywords} JD keywords (${Math.round(keywordAnalysis.overlapRatio * 100)}% weighted coverage).`,
          details: [
            `Matched: ${keywordAnalysis.matched.slice(0, 10).map((m) => m.display).join(', ') || 'None'}`,
            `Missing: ${keywordAnalysis.missing.slice(0, 10).map((m) => m.display).join(', ') || 'None'}`,
          ],
          fix:
            keywordAnalysis.missing.length > 0
              ? `If applicable to your genuine experience, incorporate missing JD terms naturally: ${keywordAnalysis.missing.slice(0, 6).map((m) => m.display).join(', ')}.`
              : null,
        },
        {
          id: 'action-verb-metrics',
          title: 'Role & Action-Verb Density',
          status: statusForScore(impactScore, 8),
          score: impactScore,
          maxScore: 8,
          summary: `Found ${impactStats.actionVerbs.length} distinct strong action verb(s) and ${impactStats.metrics.length} measurable impact metric(s).`,
          details: [
            `Action verbs (${impactStats.actionVerbs.length}): ${impactStats.actionVerbs.slice(0, 10).join(', ') || 'None'}`,
            `Metrics (${impactStats.metrics.length}): ${impactStats.metrics.slice(0, 8).join(', ') || 'None'}`,
          ],
          fix:
            impactScore < 6
              ? 'Start experience bullets with strong action verbs ("Architected", "Reduced", "Scaled") paired with concrete metrics (%, $, time saved).'
              : null,
        },
      ],
    });
  }

  overallScore = Math.max(0, Math.min(100, overallScore));
  const overallStatus = statusForScore(overallScore, 100);

  return {
    generatedAt: new Date().toISOString(),
    fileName: parsedDoc.fileName,
    fileType: parsedDoc.fileType,
    overallScore,
    overallStatus,
    scoringMode,
    structuralRawScore,
    structuralMaxScore,
    categories: [catExtractability, catLayout, catStructure, alignmentCategory],
    entities: {
      emails: bodyContacts.emails,
      phones: bodyContacts.phones,
      linkedin: bodyContacts.linkedin,
      github: bodyContacts.github,
      portfolios: bodyContacts.portfolios,
      location: bodyContacts.location,
      headerOnlyContacts,
      sections,
      dateRanges,
      skillsFound,
      actionVerbs: impactStats.actionVerbs,
      metrics: impactStats.metrics,
    },
    keywordAnalysis,
    layoutSummary,
    readingOrderAnomalies: layoutSummary.readingOrderAnomalies,
    encodingAnomalies,
    rawText,
    bodyText,
    headerFooterText,
  };
}
