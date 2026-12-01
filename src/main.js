// @ts-check

import { parseDocxFile } from './parsers/docxParser.js';
import { parsePdfFile } from './parsers/pdfParser.js';
import { scoreDocument } from './engine/scorer.js';
import { SAMPLE_BROKEN_DOC, SAMPLE_STRONG_DOC, SAMPLE_STRONG_JD } from './data/samples.js';
import { createUploadPanel } from './components/uploadPanel.js';
import { renderQuickHighlights, renderScoreGauge } from './components/scoreGauge.js';
import { renderSubScoreCards } from './components/subScoreCards.js';
import { renderRawViewInspector } from './components/rawViewInspector.js';
import { renderReportExporter } from './components/reportExporter.js';
import {
  initGlassSheen,
  initHeroSpecimen,
  prefersReducedMotion,
  setDetailsOpenSmooth,
} from './ui/motion.js';

const THEME_KEY = 'ats-diagnostic-theme';
const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Builds a crisp 16px sun or moon SVG icon (1.5 stroke).
 * @param {'sun' | 'moon'} kind
 * @returns {SVGElement}
 */
function createThemeSvg(kind) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  if (kind === 'sun') {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('cx', '12');
    circle.setAttribute('cy', '12');
    circle.setAttribute('r', '4');
    svg.append(circle);

    const rays = [
      ['12', '2', '12', '4'],
      ['12', '20', '12', '22'],
      ['4.93', '4.93', '6.34', '6.34'],
      ['17.66', '17.66', '19.07', '19.07'],
      ['2', '12', '4', '12'],
      ['20', '12', '22', '12'],
      ['6.34', '17.66', '4.93', '19.07'],
      ['19.07', '4.93', '17.66', '6.34'],
    ];
    for (const [x1, y1, x2, y2] of rays) {
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('x1', x1);
      line.setAttribute('y1', y1);
      line.setAttribute('x2', x2);
      line.setAttribute('y2', y2);
      svg.append(line);
    }
  } else {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z');
    svg.append(path);
  }

  return svg;
}

/**
 * Initializes Light/Dark mode toggle with localStorage persistence and icon swap.
 */
function initThemeToggle() {
  const toggleBtn = document.getElementById('theme-toggle');
  const toggleLabel = document.getElementById('theme-toggle-label');
  const toggleIcon = document.getElementById('theme-toggle-icon');
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (!toggleBtn || !toggleLabel) return;

  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const saved = window.localStorage.getItem(THEME_KEY);
  const initialTheme = saved === 'dark' || saved === 'light' ? saved : prefersDark ? 'dark' : 'light';

  /**
   * @param {'light' | 'dark'} theme
   */
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const isDark = theme === 'dark';
    toggleBtn?.setAttribute('aria-pressed', String(isDark));
    if (toggleLabel) {
      toggleLabel.textContent = isDark ? 'Light mode' : 'Dark mode';
    }
    if (toggleIcon) {
      toggleIcon.textContent = '';
      toggleIcon.append(createThemeSvg(isDark ? 'sun' : 'moon'));
    }
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#111213' : '#f2f2ee');
    }
  }

  applyTheme(initialTheme);

  toggleBtn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    window.localStorage.setItem(THEME_KEY, next);
    applyTheme(next);
  });
}

/**
 * Wires the Privacy and methodology native modal dialog.
 */
function initPrivacyDialog() {
  const openBtn = document.getElementById('open-privacy-btn');
  const closeBtn = document.getElementById('close-privacy-btn');
  const dialogEl = /** @type {HTMLDialogElement | null} */ (document.getElementById('privacy-dialog'));
  if (!openBtn || !closeBtn || !dialogEl) return;

  openBtn.addEventListener('click', () => {
    if (typeof dialogEl.showModal === 'function') {
      dialogEl.showModal();
    } else {
      dialogEl.setAttribute('open', '');
    }
  });

  closeBtn.addEventListener('click', () => {
    if (typeof dialogEl.close === 'function') {
      dialogEl.close();
    } else {
      dialogEl.removeAttribute('open');
    }
  });

  dialogEl.addEventListener('click', (e) => {
    if (e.target === dialogEl && typeof dialogEl.close === 'function') {
      dialogEl.close();
    }
  });
}

/**
 * Links the proportional 100-pt rubric weight bar segments to the four empty-state pillar cards.
 */
function initRubricHoverSync() {
  const emptySection = document.getElementById('empty-state-section');
  if (!emptySection) return;

  const elements = /** @type {NodeListOf<HTMLElement>} */ (emptySection.querySelectorAll('[data-pillar]'));
  elements.forEach((el) => {
    const pillar = el.dataset.pillar;
    if (!pillar) return;
    el.addEventListener('mouseenter', () => {
      emptySection.querySelectorAll(`[data-pillar="${pillar}"]`).forEach((m) => m.classList.add('is-active'));
    });
    el.addEventListener('mouseleave', () => {
      emptySection.querySelectorAll(`[data-pillar="${pillar}"]`).forEach((m) => m.classList.remove('is-active'));
    });
  });
}

function bootstrap() {
  initThemeToggle();
  initPrivacyDialog();
  initGlassSheen(document);
  initRubricHoverSync();

  const inputSection = document.getElementById('input-section');
  const emptyStateSection = document.getElementById('empty-state-section');
  const loadingSkeleton = document.getElementById('loading-skeleton');
  const dashboardSection = document.getElementById('dashboard-section');
  const gaugeMount = document.getElementById('score-gauge-mount');
  const exportMount = document.getElementById('export-mount');
  const quickHighlightsMount = document.getElementById('quick-highlights-mount');
  const subscoresMount = document.getElementById('subscores-mount');
  const inspectorMount = document.getElementById('inspector-mount');
  const expandAllBtn = document.getElementById('expand-all-btn');
  const collapseAllBtn = document.getElementById('collapse-all-btn');
  const heroUploadCta = document.getElementById('hero-upload-cta');
  const heroSampleCta = document.getElementById('hero-sample-cta');
  const navRubricLink = document.getElementById('nav-rubric-link');

  if (
    !inputSection ||
    !dashboardSection ||
    !gaugeMount ||
    !exportMount ||
    !quickHighlightsMount ||
    !subscoresMount ||
    !inspectorMount
  ) {
    return;
  }

  /** @type {import('./types.js').ParsedDocument | null} */
  let currentDoc = null;
  let currentJd = '';

  /**
   * @param {boolean} isLoading
   */
  function setLoadingState(isLoading) {
    if (isLoading) {
      emptyStateSection?.classList.add('is-hidden');
      dashboardSection?.classList.add('dashboard-hidden');
      loadingSkeleton?.classList.remove('is-hidden');
    } else {
      loadingSkeleton?.classList.add('is-hidden');
    }
  }

  function runDiagnostic() {
    if (!currentDoc) return;
    const report = scoreDocument(currentDoc, currentJd);

    emptyStateSection?.classList.add('is-hidden');
    loadingSkeleton?.classList.add('is-hidden');
    dashboardSection?.classList.remove('dashboard-hidden');

    if (navRubricLink) {
      navRubricLink.setAttribute('href', '#subscores-heading');
    }

    if (!prefersReducedMotion() && dashboardSection) {
      dashboardSection.classList.remove('dash-enter');
      void dashboardSection.offsetWidth;
      dashboardSection.classList.add('dash-enter');
    }

    if (gaugeMount) renderScoreGauge(gaugeMount, report);
    if (exportMount) renderReportExporter(exportMount, report);
    if (quickHighlightsMount) renderQuickHighlights(quickHighlightsMount, report);
    if (subscoresMount) renderSubScoreCards(subscoresMount, report);
    if (inspectorMount) renderRawViewInspector(inspectorMount, currentDoc, report);
  }

  const uploadPanel = createUploadPanel(inputSection, {
    onFileSelected: async (file) => {
      uploadPanel.showLoading(file.name);
      setLoadingState(true);
      try {
        const lower = file.name.toLowerCase();
        const parsed = lower.endsWith('.pdf') ? await parsePdfFile(file) : await parseDocxFile(file);
        currentDoc = parsed;
        uploadPanel.showLoadedDoc(parsed);
        runDiagnostic();
      } catch (err) {
        setLoadingState(false);
        if (!currentDoc) emptyStateSection?.classList.remove('is-hidden');
        else dashboardSection?.classList.remove('dashboard-hidden');
        uploadPanel.showError(err instanceof Error ? err.message : String(err));
      }
    },
    onLoadStrongSample: () => {
      currentDoc = SAMPLE_STRONG_DOC;
      currentJd = SAMPLE_STRONG_JD;
      uploadPanel.setJdText(SAMPLE_STRONG_JD);
      uploadPanel.showLoadedDoc(SAMPLE_STRONG_DOC);
      runDiagnostic();
    },
    onLoadBrokenSample: () => {
      currentDoc = SAMPLE_BROKEN_DOC;
      if (!currentJd.trim()) {
        currentJd = SAMPLE_STRONG_JD;
        uploadPanel.setJdText(SAMPLE_STRONG_JD);
      }
      uploadPanel.showLoadedDoc(SAMPLE_BROKEN_DOC);
      runDiagnostic();
    },
    onJdChange: (jdText) => {
      currentJd = jdText;
      if (currentDoc) {
        runDiagnostic();
      }
    },
  });

  function scrollToDashboard() {
    dashboardSection?.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start',
    });
  }

  initHeroSpecimen({
    onLoadStrongSample: () => {
      currentDoc = SAMPLE_STRONG_DOC;
      currentJd = SAMPLE_STRONG_JD;
      uploadPanel.setJdText(SAMPLE_STRONG_JD);
      uploadPanel.showLoadedDoc(SAMPLE_STRONG_DOC);
      runDiagnostic();
    },
    onLoadBrokenSample: () => {
      currentDoc = SAMPLE_BROKEN_DOC;
      if (!currentJd.trim()) {
        currentJd = SAMPLE_STRONG_JD;
        uploadPanel.setJdText(SAMPLE_STRONG_JD);
      }
      uploadPanel.showLoadedDoc(SAMPLE_BROKEN_DOC);
      runDiagnostic();
    },
    onAfterLoad: scrollToDashboard,
  });

  heroUploadCta?.addEventListener('click', () => {
    inputSection.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'center',
    });
    uploadPanel.pulseFocus();
  });

  heroSampleCta?.addEventListener('click', () => {
    currentDoc = SAMPLE_STRONG_DOC;
    currentJd = SAMPLE_STRONG_JD;
    uploadPanel.setJdText(SAMPLE_STRONG_JD);
    uploadPanel.showLoadedDoc(SAMPLE_STRONG_DOC);
    runDiagnostic();
    scrollToDashboard();
  });

  expandAllBtn?.addEventListener('click', () => {
    subscoresMount.querySelectorAll('details').forEach((d) => {
      setDetailsOpenSmooth(d, true);
    });
  });

  collapseAllBtn?.addEventListener('click', () => {
    subscoresMount.querySelectorAll('details').forEach((d) => {
      setDetailsOpenSmooth(d, false);
    });
  });
}

bootstrap();
