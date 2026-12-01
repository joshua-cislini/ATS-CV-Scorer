// @ts-check

/**
 * Built-in sample ParsedDocuments and Job Descriptions for instant zero-upload testing.
 * Offsets in rawText are computed programmatically so inspector highlights align accurately.
 */

/**
 * Helper to build a geometrically accurate simulated PDF ParsedDocument from stream items.
 * @param {string} fileName
 * @param {Array<{ str: string, x: number, y: number, width: number, height?: number, hasEOL?: boolean }>} rawItems
 * @param {string} [headerFooterText]
 * @param {string[]} [linkUrls]
 * @returns {import('../types.js').ParsedDocument}
 */
function buildSimulatedPdfDoc(fileName, rawItems, headerFooterText = '', linkUrls = []) {
  const pageWidth = 612;
  const pageHeight = 792;
  let rawText = '';
  /** @type {string[]} */
  const bodyLines = [];
  let currentLine = '';

  /** @type {import('../types.js').TextItemBox[]} */
  const items = [];
  let prev = null;

  rawItems.forEach((entry, idx) => {
    const height = entry.height || 10.5;
    const hasEOL = entry.hasEOL !== undefined ? entry.hasEOL : true;

    if (prev !== null) {
      const yDiff = Math.abs(entry.y - prev.y);
      if (prev.hasEOL || yDiff > 5) {
        if (!rawText.endsWith('\n')) rawText += '\n';
        if (currentLine.trim()) bodyLines.push(currentLine.trimEnd());
        currentLine = '';
      } else if (rawText.length > 0 && !rawText.endsWith(' ') && !entry.str.startsWith(' ')) {
        rawText += ' ';
        if (currentLine) currentLine += ' ';
      }
    }

    const startOffset = rawText.length;
    rawText += entry.str;
    const endOffset = rawText.length;

    const isHeaderFooter = entry.y <= pageHeight * 0.065 || entry.y >= pageHeight * 0.935;
    if (!isHeaderFooter) {
      currentLine += entry.str;
    }

    const box = {
      str: entry.str,
      x: entry.x,
      y: entry.y,
      width: entry.width,
      height,
      fontName: 'Helvetica',
      hasEOL,
      page: 1,
      streamIndex: idx,
      startOffset,
      endOffset,
    };
    items.push(box);
    prev = box;
  });

  if (currentLine.trim()) bodyLines.push(currentLine.trimEnd());

  return {
    fileName,
    fileType: 'sample',
    fileSizeBytes: rawText.length * 2,
    pageCount: 1,
    rawText,
    bodyText: bodyLines.join('\n'),
    headerFooterText,
    pages: [
      {
        pageNumber: 1,
        width: pageWidth,
        height: pageHeight,
        items,
        rawText,
        charCount: rawText.length,
        headerFooterText,
        linkUrls,
      },
    ],
    docxStats: null,
    linkUrls,
    parserEngine: 'Built-in Sample PDF Geometry Fixture',
    parseWarnings: [],
  };
}

export const SAMPLE_STRONG_JD = `Senior Full-Stack Software Engineer
We are looking for a Senior Full-Stack Engineer to architect reliable web platforms and developer tooling.

Requirements:
- 5+ years of experience with TypeScript, JavaScript (ES2022+), and React
- Strong backend expertise with Node.js, RESTful APIs, GraphQL, and PostgreSQL
- Production experience with Docker, Kubernetes (K8s), and CI/CD pipelines
- Cloud infrastructure knowledge on AWS and Terraform (Infrastructure as Code)
- Track record of improving Web Performance, Accessibility (WCAG / a11y), and Automated Testing (Playwright / Vitest)`;

export const SAMPLE_STRONG_DOC = buildSimulatedPdfDoc(
  'Elena_Vance_Senior_FullStack_CV.pdf',
  [
    { str: 'Elena Vance', x: 54, y: 64, width: 140, height: 18, hasEOL: true },
    {
      str: 'Seattle, WA  |  elena.vance@example.com  |  +1 (206) 555-0194  |  linkedin.com/in/elenavance  |  github.com/evance',
      x: 54,
      y: 84,
      width: 495,
      height: 10,
      hasEOL: true,
    },
    { str: 'SUMMARY', x: 54, y: 112, width: 70, height: 12, hasEOL: true },
    {
      str: 'Senior Full-Stack Engineer with 7+ years building accessible, high-throughput web applications in TypeScript, React, and Node.js.',
      x: 54,
      y: 128,
      width: 500,
      height: 10.5,
      hasEOL: true,
    },
    { str: 'EXPERIENCE', x: 54, y: 156, width: 92, height: 12, hasEOL: true },
    { str: 'Staff Software Engineer — Northstar Cloud', x: 54, y: 174, width: 260, height: 11, hasEOL: false },
    { str: 'Mar 2022 - Present', x: 458, y: 174, width: 100, height: 10.5, hasEOL: true },
    {
      str: '• Architected a multi-tenant React and TypeScript analytics portal serving 140,000+ monthly active users with 99.95% uptime.',
      x: 62,
      y: 192,
      width: 492,
      height: 10,
      hasEOL: true,
    },
    {
      str: '• Reduced p95 REST API latency by 42% by optimizing PostgreSQL query plans and introducing Redis caching.',
      x: 62,
      y: 208,
      width: 480,
      height: 10,
      hasEOL: true,
    },
    {
      str: '• Automated CI/CD deployment workflows with Docker and Kubernetes, cutting release lead time from 4 hours to 18 minutes.',
      x: 62,
      y: 224,
      width: 492,
      height: 10,
      hasEOL: true,
    },
    { str: 'Senior Software Engineer — Cascadia Systems', x: 54, y: 250, width: 268, height: 11, hasEOL: false },
    { str: 'Jun 2019 - Feb 2022', x: 454, y: 250, width: 104, height: 10.5, hasEOL: true },
    {
      str: '• Spearheaded WCAG 2.1 AA accessibility remediation across 35 core UI flows, boosting Lighthouse accessibility score to 98%.',
      x: 62,
      y: 268,
      width: 492,
      height: 10,
      hasEOL: true,
    },
    {
      str: '• Built end-to-end Playwright test suites and Node.js microservices handling $18M in annual subscription billing.',
      x: 62,
      y: 284,
      width: 485,
      height: 10,
      hasEOL: true,
    },
    { str: 'SKILLS', x: 54, y: 314, width: 52, height: 12, hasEOL: true },
    {
      str: 'Languages & Frontend: TypeScript, JavaScript (ES2022), React, HTML5, CSS3, Accessibility (a11y / WCAG)',
      x: 54,
      y: 332,
      width: 490,
      height: 10,
      hasEOL: true,
    },
    {
      str: 'Backend & Infra: Node.js, REST APIs, PostgreSQL, Redis, Docker, Kubernetes, AWS, CI/CD, Playwright',
      x: 54,
      y: 348,
      width: 485,
      height: 10,
      hasEOL: true,
    },
    { str: 'PROJECTS', x: 54, y: 376, width: 72, height: 12, hasEOL: true },
    {
      str: '• OpenMetrics Exporter: Open-source Node.js telemetry collector with 1,200+ GitHub stars and zero-downtime reloads.',
      x: 62,
      y: 394,
      width: 490,
      height: 10,
      hasEOL: true,
    },
    { str: 'EDUCATION', x: 54, y: 422, width: 82, height: 12, hasEOL: true },
    { str: 'B.S. in Computer Science — University of Washington', x: 54, y: 440, width: 310, height: 10.5, hasEOL: false },
    { str: 'Sep 2014 - Jun 2018', x: 454, y: 440, width: 104, height: 10.5, hasEOL: true },
  ],
  '',
  ['https://linkedin.com/in/elenavance', 'https://github.com/evance']
);

export const SAMPLE_BROKEN_DOC = buildSimulatedPdfDoc(
  'Marcus_Reed_2Col_Design_CV.pdf',
  [
    { str: 'marcus.reed@example.com  |  +1 415 555 0147', x: 180, y: 28, width: 250, height: 9, hasEOL: true },
    { str: 'MARCUS REED', x: 54, y: 72, width: 140, height: 16, hasEOL: true },
    { str: '\uF0E0 Contact via Header', x: 54, y: 108, width: 150, height: 10, hasEOL: false },
    { str: 'MY JOURNEY', x: 255, y: 108, width: 105, height: 11, hasEOL: true },
    { str: '\uF095 San Francisco', x: 54, y: 128, width: 140, height: 10, hasEOL: false },
    { str: 'Lead Product Engineer at Nimbus Labs (2021 - Present)', x: 255, y: 128, width: 295, height: 10, hasEOL: true },
    { str: 'TOOLKIT', x: 54, y: 148, width: 120, height: 11, hasEOL: false },
    { str: 'Built high\uFFFDimpact React dashboards and TypeScript SDKs.', x: 255, y: 148, width: 300, height: 10, hasEOL: true },
    { str: 'JavaScript / React / Node.js', x: 54, y: 168, width: 160, height: 10, hasEOL: false },
    { str: 'Led cross-functional sprints and reduced bugs by 25%.', x: 255, y: 168, width: 290, height: 10, hasEOL: true },
    { str: 'Docker / AWS / PostgreSQL', x: 54, y: 188, width: 160, height: 10, hasEOL: false },
    { str: 'Software Engineer at Orbit Corp (03/2018 - 11/2021)', x: 255, y: 188, width: 285, height: 10, hasEOL: true },
    { str: 'EDUCATION', x: 54, y: 214, width: 120, height: 11, hasEOL: false },
    { str: 'B.Sc. Software Systems, UC Davis (2014 - 2018)', x: 255, y: 214, width: 270, height: 10, hasEOL: true },
  ],
  'marcus.reed@example.com  |  +1 415 555 0147',
  []
);
