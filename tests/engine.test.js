// @ts-check

import {
  analyzeActionVerbsAndMetrics,
  canonicalizeTerm,
  extractJdKeywords,
  matchKeywordsAgainstCv,
} from '../src/engine/keywords.js';
import { analyzeLayout } from '../src/engine/layoutAnalyzer.js';
import { scoreDocument } from '../src/engine/scorer.js';
import { parseDocxFile } from '../src/parsers/docxParser.js';
import { parsePdfFile } from '../src/parsers/pdfParser.js';
import { SAMPLE_BROKEN_DOC, SAMPLE_STRONG_DOC, SAMPLE_STRONG_JD } from '../src/data/samples.js';

/** @type {Array<{ name: string, fn: () => Promise<void> | void }>} */
const tests = [];

function test(name, fn) {
  tests.push({ name, fn });
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion failed');
}

function assertEqual(actual, expected, msg) {
  if (actual !== expected) {
    throw new Error(`${msg || 'Expected equality'}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
  }
}

// ---------------------------------------------------------------------------
// 1. Keyword Normalizer & Alias Engine Unit Tests
// ---------------------------------------------------------------------------
test('canonicalizeTerm maps JS/C++/RESTful/K8s aliases accurately', () => {
  assertEqual(canonicalizeTerm('JS').canonical, 'javascript', 'JS -> javascript');
  assertEqual(canonicalizeTerm('JavaScript').canonical, 'javascript', 'JavaScript -> javascript');
  assertEqual(canonicalizeTerm('C++').canonical, 'cpp', 'C++ -> cpp');
  assertEqual(canonicalizeTerm('RESTful API').canonical, 'rest', 'RESTful API -> rest');
  assertEqual(canonicalizeTerm('K8s').canonical, 'kubernetes', 'K8s -> kubernetes');
});

test('matchKeywordsAgainstCv handles C++, JS, RESTful, CI/CD boundaries without breaking on punctuation', () => {
  const jd = 'Seeking engineer with C++, JS, RESTful APIs, and CI/CD experience.';
  const cv = 'Built high-throughput C++ and JavaScript services with REST API endpoints and automated cicd pipelines.';
  const kws = extractJdKeywords(jd);
  const res = matchKeywordsAgainstCv(kws, cv);

  const matchedCanonicals = new Set(res.matched.map((m) => m.canonical));
  assert(matchedCanonicals.has('cpp'), 'Should match C++');
  assert(matchedCanonicals.has('javascript'), 'Should match JS via JavaScript');
  assert(matchedCanonicals.has('rest'), 'Should match RESTful via REST API');
  assert(matchedCanonicals.has('cicd'), 'Should match CI/CD via cicd');
});

test('analyzeActionVerbsAndMetrics counts strong verbs and quantified metrics while ignoring years', () => {
  const cv = [
    '• Architected distributed queues handling 120,000+ events/sec and reduced latency by 45%.',
    '• Spearheaded cost cleanup saving $250k annually (2021 - 2024).',
  ].join('\n');
  const stats = analyzeActionVerbsAndMetrics(cv);
  assert(stats.actionVerbs.includes('architected'), 'Detects architected');
  assert(stats.actionVerbs.includes('spearheaded'), 'Detects spearheaded');
  assert(stats.metrics.includes('45%'), 'Detects 45%');
  assert(stats.metrics.some((m) => m.includes('$250k')), 'Detects $250k');
  assert(!stats.metrics.includes('2021') && !stats.metrics.includes('2024'), 'Does not treat years as metrics');
});

// ---------------------------------------------------------------------------
// 2. Layout Geometry & Reading Order Unit Tests
// ---------------------------------------------------------------------------
test('layoutAnalyzer does NOT flag single-column resumes with right-aligned dates as multi-column', () => {
  const layout = analyzeLayout(SAMPLE_STRONG_DOC);
  assertEqual(layout.isMultiColumn, false, 'Strong sample should be single-column');
  assertEqual(layout.interleavedLineCount, 0, 'Zero interleaving expected');
});

test('layoutAnalyzer detects multi-column cross-column interleaving in broken sample', () => {
  const layout = analyzeLayout(SAMPLE_BROKEN_DOC);
  assertEqual(layout.isMultiColumn, true, 'Broken sample should be detected as multi-column');
  assert(layout.interleavedLineCount >= 3, `Expected >=3 interleaved jumps, got ${layout.interleavedLineCount}`);
});

// ---------------------------------------------------------------------------
// 3. Scoring Rubric & Edge Case Unit Tests
// ---------------------------------------------------------------------------
test('scoreDocument returns high full-mode score for strong sample + JD', () => {
  const report = scoreDocument(SAMPLE_STRONG_DOC, SAMPLE_STRONG_JD);
  assertEqual(report.scoringMode, 'full', 'Should use full mode when JD provided');
  assert(report.overallScore >= 85, `Expected >=85 overall score, got ${report.overallScore}`);
  assertEqual(report.entities.headerOnlyContacts.length, 0, 'No header-only contacts');
  assert(report.entities.sections.length >= 4, 'Should detect Experience, Education, Skills, etc.');
});

test('scoreDocument auto-scales 80 structural points to 100 when no JD is provided', () => {
  const report = scoreDocument(SAMPLE_STRONG_DOC, '');
  assertEqual(report.scoringMode, 'structural-only', 'Should use structural-only mode');
  const expected = Math.round((report.structuralRawScore / 80) * 100);
  assertEqual(report.overallScore, expected, 'Auto-scaled overall score should match structural ratio');
  const alignCat = report.categories.find((c) => c.id === 'alignment');
  assertEqual(alignCat?.skipped, true, 'Alignment category marked skipped when no JD');
});

test('scoreDocument detects PUA icons, U+FFFD, header-only email trap, and interleaving on broken sample', () => {
  const report = scoreDocument(SAMPLE_BROKEN_DOC, SAMPLE_STRONG_JD);
  assert(report.overallScore < 70, `Expected broken sample < 70, got ${report.overallScore}`);
  assert(report.encodingAnomalies.some((a) => a.kind === 'private-use'), 'Should detect PUA icon glyphs');
  assert(report.encodingAnomalies.some((a) => a.kind === 'replacement'), 'Should detect U+FFFD replacement char');
  assert(report.entities.headerOnlyContacts.some((c) => c.type === 'Email'), 'Should detect header-only email trap');
});

test('scoreDocument does not parse date ranges like 2020-2024 as phone numbers', () => {
  const doc = {
    ...SAMPLE_STRONG_DOC,
    bodyText: 'Jane Doe\njane@example.com\nEXPERIENCE\nEngineer (2020 - 2024)\nWorked 01/2018 - 12/2019',
    rawText: 'Jane Doe\njane@example.com\nEXPERIENCE\nEngineer (2020 - 2024)\nWorked 01/2018 - 12/2019',
  };
  const report = scoreDocument(doc, '');
  assertEqual(report.entities.phones.length, 0, 'Date ranges must not be extracted as phones');
});

// ---------------------------------------------------------------------------
// 4. Real Binary Fixture Integration Tests (.docx and .pdf)
// ---------------------------------------------------------------------------
async function fetchFixtureBuffer(name) {
  const resp = await fetch(`./fixtures/${name}`);
  if (!resp.ok) throw new Error(`Failed to fetch fixture ${name}: ${resp.status}`);
  return resp.arrayBuffer();
}

test('Integration: parses real clean_resume.docx and scores >= 85', async () => {
  const buf = await fetchFixtureBuffer('clean_resume.docx');
  const parsed = await parseDocxFile(buf, 'clean_resume.docx');
  assertEqual(parsed.fileType, 'docx', 'fileType is docx');
  assert(parsed.linkUrls.some((u) => u.includes('linkedin.com/in/jordanlee')), 'Extracts hyperlink from document.xml.rels');
  const report = scoreDocument(parsed, SAMPLE_STRONG_JD);
  assert(report.overallScore >= 85, `Expected clean_resume.docx >= 85, got ${report.overallScore}`);
});

test('Integration: parses real trapped_table_resume.docx, avoids AlternateContent duplication, flags header trap & table/textbox', async () => {
  const buf = await fetchFixtureBuffer('trapped_table_resume.docx');
  const parsed = await parseDocxFile(buf, 'trapped_table_resume.docx');
  assert(parsed.docxStats !== null, 'docxStats populated');
  assertEqual(parsed.docxStats?.textBoxCount, 1, 'Should count Choice textbox once without Fallback duplication');
  assert(parsed.docxStats && parsed.docxStats.tableTextRatio > 0.35, 'Should detect heavy table usage');
  const report = scoreDocument(parsed, '');
  assert(report.entities.headerOnlyContacts.some((c) => c.type === 'Email'), 'Detects header-only email in word/header1.xml');
  assert(report.readingOrderAnomalies.some((a) => a.kind === 'floating-box'), 'Flags floating text box anomaly');
});

test('Integration: parses real clean_resume.pdf with pdfjs-dist and ignores right-aligned dates', async () => {
  const buf = await fetchFixtureBuffer('clean_resume.pdf');
  const parsed = await parsePdfFile(buf, 'clean_resume.pdf');
  assertEqual(parsed.fileType, 'pdf', 'fileType is pdf');
  assert(parsed.fileSizeBytes > 500, `Expected fileSizeBytes > 500, got ${parsed.fileSizeBytes}`);
  assert(parsed.pages[0].items.length > 5, 'Should extract PDF text boxes');
  const report = scoreDocument(parsed, SAMPLE_STRONG_JD);
  assertEqual(report.layoutSummary.isMultiColumn, false, 'Right-aligned dates must not trigger multi-column warning');
  assert(report.overallScore >= 80, `Expected clean_resume.pdf >= 80, got ${report.overallScore}`);
});

test('Integration: parses real interleaved_2col_resume.pdf and flags cross-column interleaving + header-only contact', async () => {
  const buf = await fetchFixtureBuffer('interleaved_2col_resume.pdf');
  const parsed = await parsePdfFile(buf, 'interleaved_2col_resume.pdf');
  const report = scoreDocument(parsed, '');
  assertEqual(report.layoutSummary.isMultiColumn, true, 'Detects 2-column PDF layout');
  assert(report.layoutSummary.interleavedLineCount >= 2, 'Detects interleaved horizontal jumps');
  assert(report.entities.headerOnlyContacts.some((c) => c.type === 'Email'), 'Detects PDF top-margin header-only email');
});

test('Integration: parses real scanned_empty.pdf and flags critical 0-character ATS failure', async () => {
  const buf = await fetchFixtureBuffer('scanned_empty.pdf');
  const parsed = await parsePdfFile(buf, 'scanned_empty.pdf');
  const report = scoreDocument(parsed, '');
  const extractCat = report.categories.find((c) => c.id === 'extractability');
  assertEqual(extractCat?.status, 'fail', 'Extractability must fail on scanned empty PDF');
  assert(report.overallScore <= 25, `Expected low score for scanned PDF, got ${report.overallScore}`);
});

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------
async function runAll() {
  const summaryEl = document.getElementById('test-summary');
  const listEl = document.getElementById('test-results');
  if (!summaryEl || !listEl) return;

  let passed = 0;
  let failed = 0;

  for (const t of tests) {
    const li = document.createElement('li');
    try {
      await t.fn();
      passed += 1;
      li.className = 'test-pass';
      li.textContent = `PASS: ${t.name}`;
    } catch (err) {
      failed += 1;
      li.className = 'test-fail';
      li.textContent = `FAIL: ${t.name} -> ${err instanceof Error ? err.message : String(err)}`;
    }
    listEl.append(li);
  }

  summaryEl.textContent = `${passed} passed, ${failed} failed (total ${tests.length})`;
  summaryEl.dataset.status = failed === 0 ? 'pass' : 'fail';
}

runAll();
