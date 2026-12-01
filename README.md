# [ATS Document Scorer](https://ats-cv-scorer.pages.dev/)

*See your resume the way an Applicant Tracking System does, without uploading it anywhere.*

**The Problem**
Clean-looking resumes frequently break inside automated parsers. Multi-column layouts scramble reading order, contact details hidden in headers get dropped, and custom fonts turn into garbled characters, costing candidates interviews before a human ever sees their application.

**The Solution**
ATS Document Scorer is a lightweight, browser-based diagnostic tool for `.pdf` and `.docx` resumes. It inspects raw text extraction, coordinate-based reading flow, structural entities, and job-description alignment, giving you an actionable 100-point report and a live view of the raw extracted text stream.

**Why It's Different**
- **Privacy by Design:** 100% client-side document processing with a strict Content Security Policy — your resumes and job descriptions never leave your browser.
- **Transparent Scoring:** Every point is explained across four weighted categories, not hidden behind an opaque AI score.
- **Instant & Free:** No accounts, no paywalls, and open-source under the MIT License.

---

A privacy-first, client-side web application that analyzes `.pdf` and `.docx` resumes against an optional Job Description (JD) to produce a transparent **ATS Parseability & Alignment Diagnostic**. All parsing, layout analysis, entity extraction, and scoring execute locally in the browser with zero backend dependencies.

## Key Capabilities

- **PDF & DOCX Parsing:** Extracts text streams, coordinates, and document structure from `.pdf` and `.docx` files directly in the browser.
- **Layout & Reading-Order Diagnostics:** Evaluates multi-column coordinate flow (with right-aligned date protection) and flags layout tables as well as header/footer contact traps.
- **Structural & Entity Detection:** Verifies standard section headings, main-body contact information, and date chronology consistency.
- **Job Description Alignment:** Computes normalized keyword/alias overlap alongside action-verb and quantified metric density when a JD is supplied.
- **Raw Text Stream Inspection:** Displays the extracted text stream so you can see exactly how an Applicant Tracking System reads your document.
- **Report Export & Theming:** Export diagnostic results and switch cleanly between light and dark themes.

## Privacy & Architecture

- **100% Local Processing:** All document parsing, coordinate inspection, entity extraction, keyword matching, and scoring run entirely inside your browser. No resume files, extracted text, or job descriptions are ever transmitted.
- **Web Vitals & Privacy Notice:** The hosted site uses [Cronitor RUM](https://cronitor.io/real-user-monitoring) (`rum.cronitor.io`) and Cloudflare Web Analytics (`static.cloudflareinsights.com` / `cloudflareinsights.com`) solely for anonymous Core Web Vitals and page performance monitoring. These are the only external origins permitted by the strict `Content-Security-Policy` in [`index.html`](./index.html) (no ad trackers, no third-party fonts, no remote AI APIs).
- **Zero Build Step / Zero npm:** Built with native ES2022+ modules (`<script type="module">`), JSDoc type contracts ([`src/types.js`](./src/types.js)), native `DecompressionStream` and `DOMParser` DOCX/ZIP parsing ([`src/parsers/zipReader.js`](./src/parsers/zipReader.js), [`src/parsers/docxParser.js`](./src/parsers/docxParser.js)), vendored `pdfjs-dist` ([`vendor/pdfjs/`](./vendor/pdfjs/)), and vendored Geist & Geist Mono fonts ([`vendor/fonts/`](./vendor/fonts/)).

## Scoring Rubric (100 Points)

| Category | Weight | What It Evaluates |
| --- | --- | --- |
| **A. Text Extractability & Encoding** | 25 pts | Selectable text density / scanned PDF detection (15 pts) and Unicode glyph & ligature integrity (10 pts). |
| **B. Layout & Reading-Order Integrity** | 30 pts | Multi-column & coordinate flow with right-aligned date guard (15 pts) and layout tables / header-footer contact trap detection (15 pts). |
| **C. Structural & Entity Detection** | 25 pts | Standard section headings (10 pts), main-body contact entities (10 pts), and date chronology consistency (5 pts). |
| **D. Job Description Alignment** | 20 pts | Normalized keyword/alias overlap (12 pts) and action-verb & quantified metric density (8 pts). |

> **Note:** When no Job Description is provided, the overall score automatically scales from the 80 structural points across categories A–C.

## Getting Started

1. Start the local static server using `start.bat` on Windows, or with Python 3:
   ```sh
   python3 serve.py 8080
   ```
2. Open `http://127.0.0.1:8080` in your browser.
3. Click **Load sample CV & JD** (or **Load broken layout sample**) for instant testing, or drop your own `.pdf` or `.docx` resume into the upload panel.

## Project Structure

```text
├── index.html          # Application entry point and strict CSP configuration
├── styles.css          # Application styles and light/dark theme tokens
├── serve.py            # Minimal Python 3 static HTTP server for local use
├── start.bat           # Windows launcher script
├── src/
│   ├── main.js         # Application initialization and orchestration
│   ├── types.js        # JSDoc type definitions and contracts
│   ├── components/     # UI components (upload panel, score gauge, cards, raw view, exporter)
│   ├── data/           # Built-in sample resumes and job descriptions
│   ├── engine/         # Scoring engine, layout analyzer, and keyword matcher
│   └── parsers/        # PDF, pure-JS fallback PDF, DOCX, and ZIP parsers
├── tests/
│   ├── test.html       # Browser-based test runner
│   ├── engine.test.js  # Unit and fixture integration tests
│   └── fixtures/       # Binary .pdf and .docx test resumes
└── vendor/
    ├── pdfjs/          # Vendored pdfjs-dist library and worker
    └── fonts/          # Vendored Geist and Geist Mono variable fonts
```

## Testing

With `serve.py` running, open `http://127.0.0.1:8080/tests/test.html` in your browser to execute the deterministic unit tests and binary `.pdf` / `.docx` fixture integration tests.

## License

This project is licensed under the MIT License, see [LICENSE](./LICENSE) for details.

### Third-Party Notices

- **pdfjs-dist** ([`vendor/pdfjs/LICENSE`](./vendor/pdfjs/LICENSE)) Apache License 2.0
- **Geist & Geist Mono Fonts** ([`vendor/fonts/LICENSE`](./vendor/fonts/LICENSE)) SIL Open Font License 1.1
