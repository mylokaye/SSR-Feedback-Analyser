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
const characterCount = requiredElement('#character-count', HTMLElement);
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
const modelError = requiredElement('#model-error', HTMLButtonElement);
const errorDetail = requiredElement('#error-detail', HTMLElement);
const ratingGauge = requiredElement('#rating-gauge', SVGSVGElement);
const ratingGaugeTitle = requiredElement('#rating-gauge-title', SVGTitleElement);
const primaryValue = requiredElement('#rating', SVGTextElement);
const ratingGaugeActive = requiredElement('#rating-gauge-active', SVGPathElement);
const ratingGaugeIndicator = requiredElement('#rating-gauge-indicator', SVGCircleElement);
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

const numberFormat = new Intl.NumberFormat('en-GB');
function updateCharacterCount() {
  characterCount.textContent = `${numberFormat.format(feedback.textLength)} / ${numberFormat.format(feedback.maxLength)} characters`;
}

feedback.addEventListener('input', updateCharacterCount);
window.addEventListener('pageshow', updateCharacterCount);
updateCharacterCount();

// Use the SVG path for both the fill and the dot so they stay aligned.
/** @param {number} value @param {number} minimum @param {number} maximum */
function updateGauge(value, minimum, maximum) {
  const progress = (value - minimum) / (maximum - minimum);
  const point = ratingGaugeActive.getPointAtLength(ratingGaugeActive.getTotalLength() * progress);
  ratingGaugeActive.style.strokeDashoffset = String(100 * (1 - progress));
  ratingGaugeIndicator.setAttribute('cx', String(point.x));
  ratingGaugeIndicator.setAttribute('cy', String(point.y));
}

/** @param {number} count */
function setPending(count) {
  pendingCount = count;
  const busy = count > 0;
  feedback.readOnly = busy;
  ratingGauge.setAttribute('aria-busy', String(busy));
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

/** @param {'preparing' | 'ready' | 'idle' | 'error'} state @param {string} label @param {string} detail */
function setModelStatus(state, label, detail = '') {
  hideErrorDetail();
  modelStatus.hidden = Boolean(detail);
  modelStatus.dataset.state = state;
  modelStatus.textContent = label;
  modelError.hidden = !detail;
  modelError.textContent = detail ? label : '';
  errorDetail.textContent = detail;
  if (detail) showStatus(`${label}. ${detail}`, true);
}

function hideErrorDetail() {
  if (errorDetail.hidePopover) errorDetail.hidePopover();
  else errorDetail.hidden = true;
}

// Support keyboard, touch and hover even without interest invokers.
if (!('interestForElement' in modelError)) {
  function showDetail() {
    if (errorDetail.showPopover) errorDetail.showPopover();
    else errorDetail.hidden = false;
  }
  modelError.addEventListener('focus', showDetail);
  modelError.addEventListener('pointerenter', showDetail);
  modelError.addEventListener('blur', hideErrorDetail);
  let dismissTimer = 0;
  for (const element of [modelError, errorDetail]) {
    element.addEventListener('pointerenter', () => clearTimeout(dismissTimer));
    element.addEventListener('pointerleave', event => {
      if (event.pointerType !== 'touch' && !modelError.matches(':focus-visible')) {
        dismissTimer = window.setTimeout(hideErrorDetail, 250);
      }
    });
  }
  if (!('showPopover' in HTMLElement.prototype)) {
    errorDetail.hidden = true;
    modelError.addEventListener('click', showDetail);
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') hideErrorDetail();
    });
    document.addEventListener('pointerdown', event => {
      if (event.target !== modelError && event.target !== errorDetail) hideErrorDetail();
    });
  }
}

/** @param {'about' | 'references'} view */
function openSiteDialog(view) {
  const showingReferences = view === 'references';
  dialogTitle.textContent = showingReferences ? 'Reference statements' : 'About this tool';
  aboutPanel.hidden = showingReferences;
  referencesPanel.hidden = !showingReferences;
  if (!siteDialog.open) {
    siteDialog.showModal();
    siteDialog.scrollTop = 0;
  }
}

/** @param {string} message @param {string | null} failureLabel */
function stopAnalysis(message, failureLabel = 'Model unavailable') {
  worker?.terminate();
  worker = undefined;
  modelReady = false;
  setPending(0);
  if (failureLabel) {
    setModelStatus('error', failureLabel, message);
  } else {
    setModelStatus('idle', 'Model idle');
    showStatus(message, true);
  }
}

const interpretations = {
  Detractor: 'The customer is unlikely to recommend you.',
  Passive: 'The customer may recommend you, but has reservations.',
  Promoter: 'The customer is very likely to recommend you.',
};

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
  ratingGauge.dataset.category = gaugeCategory;
  ratingGaugeTitle.textContent = single
    ? `Likelihood to Recommend: ${displayScore}, ${category}.`
    : `Inferred NPS: ${displayScore}, from minus 100 to plus 100.`;
  ratingGaugeAxisMin.textContent = single ? '0' : '−100';
  ratingGaugeAxisMax.textContent = single ? '10' : '+100';
  ratingGaugeIndicator.removeAttribute('display');
  updateGauge(score, minimum, maximum);
  secondaryValue.dataset.category = single ? category : '';
  secondaryValue.textContent = single ? category : String(ratings.length);
  const counts = Object.entries({ Promoters: promoters, Passives: passives, Detractors: detractors });
  if (single) {
    breakdown.textContent = interpretations[category];
  } else {
    breakdown.replaceChildren(...counts.map(([label, count]) => {
      const item = document.createElement('span');
      const value = document.createElement('strong');
      value.textContent = String(count);
      item.append(label + ' ', value);
      return item;
    }));
  }
  const announcement = [
    `${primaryLabel.textContent} ${displayScore}.`,
    `${secondaryLabel.textContent} ${secondaryValue.textContent}.`,
    single ? interpretations[category] : counts.map(pair => pair.join(' ')).join(', ') + '.',
  ];
  showStatus(announcement.join(' '), true);
}

function clearResults() {
  primaryLabel.textContent = 'Likelihood to Recommend';
  secondaryLabel.textContent = 'NPS Category';
  breakdown.textContent = '';
  ratingGauge.removeAttribute('data-category');
  primaryValue.textContent = '—';
  ratingGaugeTitle.textContent = 'Likelihood to Recommend; no score yet';
  ratingGaugeAxisMin.textContent = '0';
  ratingGaugeAxisMax.textContent = '10';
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
      if (data.stage === 'model') {
        stopAnalysis('Could not load the model. Check your connection and select Analyse to retry.');
      } else {
        stopAnalysis('Could not score the feedback. Try fewer comments or reload the page.', 'Analysis failed');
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
function sendRequest(input) {
  try {
    if (!worker) {
      worker = new Worker(new URL('./scoring.js', import.meta.url), { type: 'module' });
      worker.addEventListener('message', handleWorkerMessage);
      worker.addEventListener('error', event => {
        if (event.target !== worker) return;
        if (modelReady) stopAnalysis('Analysis failed to run. Reload the page and try again.', 'Analysis failed');
        else stopAnalysis('Model download failed. Check your connection and select Analyse to retry.');
      });
      worker.addEventListener('messageerror', event => {
        if (event.target === worker) stopAnalysis('Could not read the response. Please try again.', 'Analysis failed');
      });
    }
    worker.postMessage(input);
  } catch {
    stopAnalysis('Could not start the model in this browser. Reload the page and try again.');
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
  const comments = feedback.value.split('\n').map(line => line.trim()).filter(Boolean);
  const longComment = comments.findIndex(line => line.length > 1000);
  if (!comments.length) feedback.setCustomValidity('Enter feedback to analyse.');
  else if (comments.length > 100) feedback.setCustomValidity('Enter up to 100 comments, one per line.');
  else if (longComment >= 0) feedback.setCustomValidity(`Shorten comment ${longComment + 1} to 1,000 characters or fewer.`);
  if (!feedback.reportValidity()) return;

  const statements = referenceFields.map(field => field.value.trim());
  for (const [rating, field] of referenceFields.entries()) {
    if (!statements[rating]) field.setCustomValidity(`Enter a reference statement for rating ${rating}.`);
    if (!field.validity.valid) {
      openSiteDialog('references');
      field.reportValidity();
      return;
    }
  }
  return { comments, statements };
}

form.addEventListener('input', event => {
  if (!(event.target instanceof HTMLTextAreaElement)) return;
  event.target.setCustomValidity('');
  event.target.removeAttribute('aria-invalid');
  clearResults();
});

form.addEventListener('invalid', event => {
  if (event.target instanceof HTMLTextAreaElement) event.target.setAttribute('aria-invalid', 'true');
}, true);

openReferences.addEventListener('click', () => openSiteDialog('references'));
openAbout.addEventListener('click', () => openSiteDialog('about'));
closeDialog.addEventListener('click', () => siteDialog.close());
if (!('closedBy' in HTMLDialogElement.prototype)) {
  /** @param {PointerEvent} event */
  function outsideDialog(event) {
    const rect = siteDialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom;
  }
  let pressedOutside = false;
  siteDialog.addEventListener('pointerdown', event => { pressedOutside = outsideDialog(event); });
  siteDialog.addEventListener('pointerup', event => {
    if (pressedOutside && outsideDialog(event)) siteDialog.close();
  });
}

resetReferences.addEventListener('click', () => {
  referenceFields.forEach(field => {
    field.value = field.defaultValue;
    field.setCustomValidity('');
    field.removeAttribute('aria-invalid');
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
  setPending(input.comments.length);
  if (modelReady) showStatus('Analysing feedback…', true);
  else setModelStatus('preparing', 'Loading model');
  sendRequest(input);
});

restoreStatements();
button.disabled = false;
sendRequest({ comments: [], statements: [] });
