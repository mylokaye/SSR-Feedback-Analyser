import { summarizeRatings } from './ratings.js';

/** @import { AnalysisRequest, AnalysisReply } from '../types/analysis' */

/**
 * @template {Element} T
 * @param {string} selector
 * @param {new () => T} type
 */
function requiredElement(selector, type) {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`Missing or invalid element: ${selector}`);
  return element;
}

const form = requiredElement('form', HTMLFormElement);
const feedback = requiredElement('#feedback', HTMLTextAreaElement);
const button = requiredElement('[type="submit"]', HTMLButtonElement);
const referenceFields = Array.from({ length: 11 }, (_, rating) =>
  requiredElement(`#reference-${rating}`, HTMLTextAreaElement));
const resetReferences = requiredElement('#reset-references', HTMLButtonElement);
const siteDialog = requiredElement('#site-dialog', HTMLDialogElement);
const dialogTitle = requiredElement('#dialog-title', HTMLHeadingElement);
const aboutPanel = requiredElement('#about-panel', HTMLElement);
const referencesPanel = requiredElement('#references-panel', HTMLElement);
const openReferences = requiredElement('#open-references', HTMLButtonElement);
const openAbout = requiredElement('#open-about', HTMLButtonElement);
const closeDialog = requiredElement('#close-dialog', HTMLButtonElement);
const statementKey = 'ssr-nps-reference-statements';
const status = requiredElement('#status', HTMLElement);
const modelStatus = requiredElement('#model-status', HTMLElement);
const ratingGauge = requiredElement('#rating-gauge', SVGSVGElement);
const ratingGaugeTitle = requiredElement('#rating-gauge-title', SVGTitleElement);
const primaryValue = requiredElement('#rating', SVGTextElement);
const ratingGaugeActive = requiredElement('#rating-gauge-active', SVGPathElement);
const ratingGaugeIndicator = requiredElement('#rating-gauge-indicator', SVGCircleElement);
const ratingGaugeStatus = requiredElement('#rating-gauge-status', SVGTextElement);
const ratingGaugeAxisMin = requiredElement('#rating-gauge-axis-min', SVGTextElement);
const ratingGaugeAxisMax = requiredElement('#rating-gauge-axis-max', SVGTextElement);
const secondaryValue = requiredElement('#category', HTMLElement);
const primaryLabel = requiredElement('#primary-label', HTMLElement);
const secondaryLabel = requiredElement('#secondary-label', HTMLElement);
const breakdown = requiredElement('#breakdown', HTMLElement);
const cancel = requiredElement('#cancel', HTMLButtonElement);
const storageNotice = requiredElement('#storage-notice', HTMLElement);

/** @type {Worker | undefined} */
let worker;
let pendingCount = 0;
let modelReady = false;
const gaugeRadius = 145;
const gaugeArcLength = Math.PI * gaugeRadius;

/** @param {number} value @param {number} minimum @param {number} maximum */
function updateGauge(value, minimum, maximum) {
  const progress = Math.max(0, Math.min(1, (value - minimum) / (maximum - minimum)));
  const angle = Math.PI * (1 - progress);
  ratingGaugeActive.style.strokeDasharray = String(gaugeArcLength);
  ratingGaugeActive.style.strokeDashoffset = String(gaugeArcLength * (1 - progress));
  ratingGaugeIndicator.setAttribute('cx', String(200 + gaugeRadius * Math.cos(angle)));
  ratingGaugeIndicator.setAttribute('cy', String(160 - gaugeRadius * Math.sin(angle)));
}

/** @param {number} count */
function setPending(count) {
  pendingCount = count;
  const busy = count > 0;
  feedback.readOnly = busy;
  for (const field of referenceFields) field.readOnly = busy;
  resetReferences.disabled = busy;
  if (busy) button.setAttribute('aria-disabled', 'true');
  else button.removeAttribute('aria-disabled');
  if (!busy && document.activeElement === cancel) button.focus();
  cancel.hidden = !busy;
}

/** @param {string} message */
function showStatus(message, hidden = false) {
  status.classList.toggle('visually-hidden', hidden);
  status.textContent = message;
}

/** @param {'preparing' | 'ready' | 'error'} state @param {string} label @param {string} detail */
function setModelStatus(state, label, detail = '') {
  modelStatus.dataset.state = state;
  modelStatus.textContent = label;
  if (detail) {
    modelStatus.title = detail;
    modelStatus.setAttribute('aria-label', `${label}. ${detail}`);
  } else {
    modelStatus.removeAttribute('title');
    modelStatus.removeAttribute('aria-label');
  }
}

/** @param {'about' | 'references'} view */
function openSiteDialog(view) {
  const showingReferences = view === 'references';
  dialogTitle.textContent = showingReferences ? 'Reference statements' : 'About this tool';
  aboutPanel.hidden = showingReferences;
  referencesPanel.hidden = !showingReferences;
  if (!siteDialog.open) siteDialog.showModal();
}

/** @param {string} message @param {string | null} failureLabel */
function stopAnalysis(message, failureLabel = 'Model unavailable') {
  worker?.terminate();
  worker = undefined;
  setPending(0);
  if (failureLabel) {
    setModelStatus('error', failureLabel, message);
    showStatus('');
  } else {
    showStatus(message);
  }
}

/** @param {number[]} ratings */
function renderResults(ratings) {
  const single = ratings.length === 1;
  const { promoters, passives, detractors, nps } = summarizeRatings(ratings);
  primaryLabel.textContent = single ? 'Likelihood to Recommend' : 'Inferred NPS';
  secondaryLabel.textContent = single ? 'NPS Category' : 'Comments';
  const score = single ? ratings[0] : nps;
  const displayScore = single ? `${score}/10` : (nps > 0 ? '+' : '') + nps;
  const category = promoters ? 'Promoter' : passives ? 'Passive' : 'Detractor';
  const gaugeCategory = single ? category : nps > 0 ? 'Promoter' : nps < 0 ? 'Detractor' : 'Passive';
  const minimum = single ? 0 : -100;
  const maximum = single ? 10 : 100;
  primaryValue.textContent = displayScore;
  primaryValue.dataset.category = gaugeCategory;
  ratingGauge.dataset.category = gaugeCategory;
  ratingGaugeTitle.textContent = single
    ? `Likelihood to Recommend: ${displayScore}, ${category}.`
    : `Inferred NPS: ${displayScore}, from minus 100 to plus 100.`;
  ratingGaugeStatus.textContent = single ? category : '';
  ratingGaugeAxisMin.textContent = single ? '0' : '−100';
  ratingGaugeAxisMax.textContent = single ? '10' : '+100';
  ratingGaugeIndicator.removeAttribute('display');
  updateGauge(score, minimum, maximum);
  secondaryValue.dataset.category = single ? category : '';
  secondaryValue.textContent = single ? category : String(ratings.length);
  breakdown.textContent = single ? '' : `Promoters ${promoters} · Passives ${passives} · Detractors ${detractors}`;
  const announcement = [
    `${primaryLabel.textContent} ${displayScore}.`,
    `${secondaryLabel.textContent} ${secondaryValue.textContent}.`,
    single ? '' : breakdown.textContent + '.',
  ];
  showStatus(announcement.filter(Boolean).join(' '), true);
}

function clearResults() {
  primaryLabel.textContent = 'Likelihood to Recommend';
  secondaryLabel.textContent = 'NPS Category';
  breakdown.textContent = '';
  primaryValue.dataset.category = '';
  ratingGauge.removeAttribute('data-category');
  primaryValue.textContent = '—';
  ratingGaugeTitle.textContent = 'Likelihood to Recommend; no score yet';
  ratingGaugeStatus.textContent = '';
  ratingGaugeAxisMin.textContent = '0';
  ratingGaugeAxisMax.textContent = '10';
  ratingGaugeActive.style.strokeDashoffset = String(gaugeArcLength);
  ratingGaugeIndicator.setAttribute('display', 'none');
  secondaryValue.dataset.category = '';
  secondaryValue.textContent = '—';
  showStatus('');
}

// The worker returns one integer rating per submitted comment, in input order.
/** @param {number[]} ratings */
function isRatingBatch(ratings) {
  return Array.isArray(ratings) && ratings.length === pendingCount &&
    Array.from(ratings).every(score => Number.isInteger(score) && score >= 0 && score <= 10);
}

/** @param {MessageEvent<AnalysisReply>} event */
function handleWorkerMessage({ data, target }) {
  if (target !== worker) return;
  switch (data?.type) {
    case 'ready':
      modelReady = true;
      setModelStatus('ready', 'Model ready');
      if (pendingCount) showStatus('Analysing feedback…', true);
      return;
    case 'ambiguous':
      if (!pendingCount) return;
      showStatus('Two or more ratings tied. Try more specific feedback or distinct reference statements.');
      setPending(0);
      return;
    case 'error':
      if (pendingCount) {
        stopAnalysis(data.stage === 'model'
          ? 'Could not load the model. Check your connection and try again.'
          : 'Could not score the feedback. Try fewer comments or reload the page.',
        data.stage === 'model' ? 'Model unavailable' : 'Analysis failed');
      } else {
        worker?.terminate();
        worker = undefined;
        setModelStatus('error', 'Model unavailable', 'Model download failed. Check your connection; it will retry when you analyse feedback.');
        showStatus('');
      }
      return;
    case 'result':
      if (!pendingCount) return;
      if (isRatingBatch(data.ratings)) {
        renderResults(data.ratings);
        setPending(0);
        return;
      }
  }
  stopAnalysis('Unexpected analysis response. Please try again.', 'Analysis failed');
}

/** @param {AnalysisRequest} input */
function startAnalysis(input) {
  setPending(input.comments.length);
  if (modelReady) {
    setModelStatus('ready', 'Model ready');
    showStatus('Analysing feedback…', true);
  }
  else {
    setModelStatus('preparing', 'Loading model');
    showStatus('Loading the model… The first analysis needs a download.');
  }
  try {
    if (!worker) {
      worker = new Worker(new URL('./scoring.js', import.meta.url), { type: 'module' });
      worker.addEventListener('message', handleWorkerMessage);
      worker.addEventListener('error', event => {
        if (event.target === worker) {
          stopAnalysis('Analysis failed to run. Check your connection or reload the page.', 'Analysis failed');
        }
      });
      worker.addEventListener('messageerror', event => {
        if (event.target === worker) {
          stopAnalysis('Could not read analysis results. Please try again.', 'Analysis failed');
        }
      });
    }
    worker.postMessage(input);
  } catch {
    stopAnalysis('Could not start analysis in this browser. Reload the page and try again.', 'Analysis failed');
  }
}

function prepareModel() {
  if (worker || modelReady) return;
  setModelStatus('preparing', 'Preparing model');
  try {
    worker = new Worker(new URL('./scoring.js', import.meta.url), { type: 'module' });
    worker.addEventListener('message', handleWorkerMessage);
    worker.addEventListener('error', event => {
      if (event.target === worker) {
        worker?.terminate();
        worker = undefined;
        if (!pendingCount) {
          setModelStatus('error', 'Model unavailable', 'Model download failed. Check your connection; it will retry when you analyse feedback.');
          showStatus('');
        } else {
          stopAnalysis('Model download failed. Check your connection and try again.');
        }
      }
    });
    worker.addEventListener('messageerror', event => {
      if (event.target === worker) {
        worker?.terminate();
        worker = undefined;
        if (!pendingCount) {
          setModelStatus('error', 'Model unavailable', 'Could not read model status. It will retry when you analyse feedback.');
          showStatus('');
        } else {
          stopAnalysis('Could not read model status. Please try again.');
        }
      }
    });
    worker.postMessage({ comments: [], statements: [] });
  } catch {
    worker = undefined;
    setModelStatus('error', 'Model unavailable', 'Could not start the model download. It will retry when you analyse feedback.');
    showStatus('');
  }
}

function restoreStatements() {
  try {
    const raw = localStorage.getItem(statementKey);
    if (raw === null) return;
    const saved = JSON.parse(raw);
    if (Array.isArray(saved) && saved.length === referenceFields.length &&
        saved.every((text, i) => typeof text === 'string' && text.trim() && text.length <= referenceFields[i].maxLength)) {
      referenceFields.forEach((field, i) => { field.value = saved[i]; });
      return;
    }
  } catch {
    storageNotice.textContent = 'Could not load saved statements. Using defaults for this session.';
    return;
  }
  storageNotice.textContent = 'Saved statements were invalid. Using defaults.';
}

/** @param {string[]} statements */
function saveStatements(statements) {
  try {
    localStorage.setItem(statementKey, JSON.stringify(statements));
    storageNotice.textContent = '';
  } catch {
    storageNotice.textContent = 'Could not save statements. Changes apply only until you reload the page.';
  }
}

function readValidatedInput() {
  const comment = feedback.value.trim();
  if (!comment) {
    feedback.setCustomValidity('Enter customer feedback to analyse.');
    feedback.reportValidity();
    return;
  }

  const statements = referenceFields.map(field => field.value.trim());
  const blank = statements.indexOf('');
  if (blank !== -1) {
    const field = referenceFields[blank];
    openSiteDialog('references');
    field.setCustomValidity('Enter a reference statement for rating ' + blank + '.');
    field.reportValidity();
    return;
  }

  const comments = comment.split('\n').map(line => line.trim()).filter(Boolean);
  if (comments.length > 100 || comments.some(line => line.length > 1000)) {
    feedback.setCustomValidity('Enter up to 100 comments with at most 1,000 characters each.');
    feedback.reportValidity();
    return;
  }
  return { comments, statements };
}

form.addEventListener('input', event => {
  if (event.target instanceof HTMLTextAreaElement) event.target.setCustomValidity('');
  clearResults();
});

form.addEventListener('invalid', event => {
  if (event.target instanceof HTMLTextAreaElement && referenceFields.includes(event.target)) {
    openSiteDialog('references');
  }
}, true);

openReferences.addEventListener('click', () => openSiteDialog('references'));
openAbout.addEventListener('click', () => openSiteDialog('about'));
closeDialog.addEventListener('click', () => siteDialog.close());
siteDialog.addEventListener('click', event => {
  if (event.target === siteDialog) siteDialog.close();
});

resetReferences.addEventListener('click', () => {
  referenceFields.forEach(field => {
    field.value = field.defaultValue;
    field.setCustomValidity('');
  });
  saveStatements(referenceFields.map(field => field.value));
  clearResults();
});

cancel.addEventListener('click', () => stopAnalysis('Analysis cancelled.', null));

form.addEventListener('submit', event => {
  event.preventDefault();
  if (pendingCount) return;
  const input = readValidatedInput();
  if (!input) return;
  clearResults();
  saveStatements(input.statements);
  startAnalysis(input);
});

restoreStatements();
button.disabled = false;
prepareModel();
