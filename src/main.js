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

const THEME_KEY = 'ats-diagnostic-theme';

/**
 * Initializes Light/Dark mode toggle with localStorage persistence.
 */
function initThemeToggle() {
  const toggleBtn = document.getElementById('theme-toggle');
  const toggleLabel = document.getElementById('theme-toggle-label');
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

function bootstrap() {
  initThemeToggle();
  initPrivacyDialog();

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

  expandAllBtn?.addEventListener('click', () => {
    subscoresMount.querySelectorAll('details').forEach((d) => {
      d.open = true;
    });
  });

  collapseAllBtn?.addEventListener('click', () => {
    subscoresMount.querySelectorAll('details').forEach((d) => {
      d.open = false;
    });
  });
}

bootstrap();
