// @ts-check

/**
 * Input panel: drag and drop PDF/DOCX uploader, built-in sample loaders,
 * and optional Job Description textarea with live debounced updates.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Creates an 18px upload line icon (1.5 stroke).
 * @returns {SVGElement}
 */
function createUploadIcon() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4');
  const poly = document.createElementNS(SVG_NS, 'polyline');
  poly.setAttribute('points', '17 8 12 3 7 8');
  const line = document.createElementNS(SVG_NS, 'line');
  line.setAttribute('x1', '12');
  line.setAttribute('y1', '3');
  line.setAttribute('x2', '12');
  line.setAttribute('y2', '15');

  svg.append(path, poly, line);
  return svg;
}

/**
 * Formats byte count into readable units.
 * @param {number} bytes
 * @returns {string}
 */
function formatBytes(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Mounts the Upload + Job Description input panel.
 * @param {HTMLElement} container
 * @param {{
 *   onFileSelected: (file: File) => void | Promise<void>,
 *   onLoadStrongSample: () => void,
 *   onLoadBrokenSample: () => void,
 *   onJdChange: (jdText: string) => void
 * }} callbacks
 */
export function createUploadPanel(container, callbacks) {
  container.textContent = '';

  const card = document.createElement('div');
  card.className = 'glass-card glass-interactive input-grid';

  // Left Column: File Upload + Sample Loaders
  const leftCol = document.createElement('div');
  leftCol.className = 'input-col';

  const leftTitleRow = document.createElement('div');
  leftTitleRow.className = 'step-heading-row';
  const leftStep = document.createElement('span');
  leftStep.className = 'step-index-chip caption-3';
  leftStep.textContent = '01';
  const leftTitle = document.createElement('h2');
  leftTitle.className = 'title-3';
  leftTitle.textContent = 'Resume file (.pdf or .docx)';
  leftTitleRow.append(leftStep, leftTitle);

  const leftHint = document.createElement('p');
  leftHint.className = 'caption-2 text-muted';
  leftHint.textContent = 'Parsed locally using browser PDF and OOXML readers';

  const dropzone = document.createElement('div');
  dropzone.className = 'dropzone';
  dropzone.id = 'resume-dropzone';
  dropzone.setAttribute('role', 'button');
  dropzone.setAttribute('tabindex', '0');
  dropzone.setAttribute('aria-label', 'Upload resume PDF or DOCX file. Click or drag and drop.');

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  fileInput.className = 'sr-only-input';
  fileInput.id = 'cv-file-input';

  const dzIconBox = document.createElement('div');
  dzIconBox.className = 'dropzone-icon-box';
  dzIconBox.append(createUploadIcon());

  const dzTitle = document.createElement('div');
  dzTitle.className = 'body-4';
  dzTitle.textContent = 'Drop a .pdf or .docx file, or click to browse';

  const dzSub = document.createElement('div');
  dzSub.className = 'caption-5 text-muted';
  dzSub.textContent = 'Checks text layer, coordinate reading order, tables, headers, and encoding';

  const fmtRow = document.createElement('div');
  fmtRow.className = 'format-badge-row';
  const pdfTag = document.createElement('span');
  pdfTag.className = 'telemetry-tag caption-5';
  pdfTag.textContent = '.PDF';
  const docxTag = document.createElement('span');
  docxTag.className = 'telemetry-tag caption-5';
  docxTag.textContent = '.DOCX';
  fmtRow.append(pdfTag, docxTag);

  dropzone.append(dzIconBox, dzTitle, dzSub, fmtRow, fileInput);

  const btnRow = document.createElement('div');
  btnRow.className = 'btn-row';

  const sampleBtn = document.createElement('button');
  sampleBtn.type = 'button';
  sampleBtn.id = 'load-sample-btn';
  sampleBtn.className = 'btn btn-primary button-sm';
  sampleBtn.textContent = 'Load sample CV & JD';

  const brokenSampleBtn = document.createElement('button');
  brokenSampleBtn.type = 'button';
  brokenSampleBtn.id = 'load-broken-sample-btn';
  brokenSampleBtn.className = 'btn btn-glass button-sm';
  brokenSampleBtn.textContent = 'Load broken layout sample';

  btnRow.append(sampleBtn, brokenSampleBtn);

  const statusHost = document.createElement('div');
  statusHost.id = 'upload-status-host';

  leftCol.append(leftTitleRow, leftHint, dropzone, btnRow, statusHost);

  // Right Column: Optional Job Description
  const rightCol = document.createElement('div');
  rightCol.className = 'input-col';

  const jdHeader = document.createElement('div');
  jdHeader.className = 'jd-header';

  const rightTitleRow = document.createElement('div');
  rightTitleRow.className = 'step-heading-row';
  const rightStep = document.createElement('span');
  rightStep.className = 'step-index-chip caption-3';
  rightStep.textContent = '02';
  const rightTitle = document.createElement('label');
  rightTitle.className = 'title-3';
  rightTitle.setAttribute('for', 'jd-textarea');
  rightTitle.textContent = 'Target job description (optional)';
  rightTitleRow.append(rightStep, rightTitle);

  const jdCount = document.createElement('span');
  jdCount.className = 'caption-4 telemetry-tag';
  jdCount.id = 'jd-word-count';
  jdCount.textContent = '0 words';

  jdHeader.append(rightTitleRow, jdCount);

  const rightHint = document.createElement('p');
  rightHint.className = 'caption-2 text-muted';
  rightHint.textContent = 'Add a target posting to score keyword overlap (20 pts), or leave blank for structural scoring';

  const jdTextarea = document.createElement('textarea');
  jdTextarea.id = 'jd-textarea';
  jdTextarea.className = 'jd-textarea body-6';
  jdTextarea.placeholder = 'Paste the job requirements, tools, and preferred skills here';

  const jdBtnRow = document.createElement('div');
  jdBtnRow.className = 'btn-row';

  const clearJdBtn = document.createElement('button');
  clearJdBtn.type = 'button';
  clearJdBtn.id = 'clear-jd-btn';
  clearJdBtn.className = 'btn btn-ghost button-sm';
  clearJdBtn.textContent = 'Clear job description';

  jdBtnRow.append(clearJdBtn);
  rightCol.append(jdHeader, rightHint, jdTextarea, jdBtnRow);

  card.append(leftCol, rightCol);
  container.append(card);

  function updateWordCount() {
    const words = jdTextarea.value.trim() ? jdTextarea.value.trim().split(/\s+/).length : 0;
    jdCount.textContent = `${words} word${words === 1 ? '' : 's'}`;
  }

  let debounceTimer = /** @type {number | null} */ (null);
  jdTextarea.addEventListener('input', () => {
    updateWordCount();
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      callbacks.onJdChange(jdTextarea.value);
    }, 250);
  });

  clearJdBtn.addEventListener('click', () => {
    jdTextarea.value = '';
    updateWordCount();
    callbacks.onJdChange('');
  });

  /**
   * Validates file extension and triggers callback.
   * @param {File} file
   */
  function handleChosenFile(file) {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
      showError('Upload failed. Select a .pdf or .docx file.');
      return;
    }
    callbacks.onFileSelected(file);
  }

  dropzone.addEventListener('click', (e) => {
    if (e.target !== fileInput) fileInput.click();
  });

  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    if (file) {
      handleChosenFile(file);
      fileInput.value = '';
    }
  });

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('is-dragover');
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('is-dragover');
  });

  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('is-dragover');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) handleChosenFile(file);
  });

  sampleBtn.addEventListener('click', () => callbacks.onLoadStrongSample());
  brokenSampleBtn.addEventListener('click', () => callbacks.onLoadBrokenSample());

  /**
   * @param {string} message
   */
  function showError(message) {
    statusHost.textContent = '';
    const err = document.createElement('div');
    err.className = 'banner-error caption-2';
    err.setAttribute('role', 'alert');
    err.textContent = message;
    statusHost.append(err);
  }

  /**
   * @param {import('../types.js').ParsedDocument} doc
   */
  function showLoadedDoc(doc) {
    statusHost.textContent = '';
    const chip = document.createElement('div');
    chip.className = 'file-chip';

    const left = document.createElement('div');
    const nameSpan = document.createElement('div');
    nameSpan.className = 'file-chip-name body-5';
    nameSpan.textContent = doc.fileName;

    const metaSpan = document.createElement('div');
    metaSpan.className = 'caption-5 text-muted tabular mono';
    metaSpan.textContent = `${doc.pageCount} page(s) · ${formatBytes(doc.fileSizeBytes)} · ${doc.parserEngine}`;
    left.append(nameSpan, metaSpan);

    const badge = document.createElement('span');
    badge.className = 'status-tag tag-pass caption-3';
    badge.textContent = 'Parsed locally';

    chip.append(left, badge);
    statusHost.append(chip);

    if (doc.parseWarnings && doc.parseWarnings.length > 0) {
      const warn = document.createElement('div');
      warn.className = 'banner-warn caption-2';
      warn.textContent = doc.parseWarnings.join(' ');
      statusHost.append(warn);
    }
  }

  /**
   * @param {string} fileName
   */
  function showLoading(fileName) {
    statusHost.textContent = '';
    const chip = document.createElement('div');
    chip.className = 'file-chip caption-2';
    chip.textContent = `Parsing "${fileName}" locally in your browser`;
    statusHost.append(chip);
  }

  /**
   * @param {string} text
   */
  function setJdText(text) {
    jdTextarea.value = text;
    updateWordCount();
  }

  /**
   * Highlights the dropzone briefly to draw focus.
   */
  function pulseFocus() {
    dropzone.classList.add('is-highlighted');
    dropzone.focus({ preventScroll: true });
    window.setTimeout(() => {
      dropzone.classList.remove('is-highlighted');
    }, 900);
  }

  return {
    showError,
    showLoadedDoc,
    showLoading,
    setJdText,
    pulseFocus,
  };
}
