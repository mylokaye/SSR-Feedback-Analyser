import { detectDrivers } from './drivers.js';

const form = document.querySelector('form');
const feedback = document.querySelector('#feedback');
const button = form.querySelector('[type="submit"]');
const referenceEditor = document.querySelector('#references');
const referenceFields = [...referenceEditor.querySelectorAll('textarea')];
const resetReferences = document.querySelector('#reset-references');
const statementKey = 'ssr-nps-reference-statements';
const status = document.querySelector('#status');
const rating = document.querySelector('#rating');
const breakdown = document.querySelector('#breakdown');
const [ratingLabel, categoryLabel] = document.querySelectorAll('dt');
const category = document.querySelector('#category');

const drivers = document.querySelector('#drivers');

let worker;
let analysing = false;

function finish() {
  analysing = false;
  feedback.readOnly = false;
  referenceFields.forEach(field => { field.readOnly = false; });
  resetReferences.disabled = false;
  button.removeAttribute('aria-disabled');
}

function fail() {
  worker?.terminate();
  worker = undefined;
  status.textContent = 'Analysis failed. Check your connection and try again.';
  finish();
}

function receive({ data }) {
  if (data.type === 'ready') {
    status.textContent = 'Analysing feedback…';
    return;
  }
  if (data.type === 'ambiguous') {
    status.textContent = 'Two or more ratings tied. Try more specific feedback or distinct reference statements.';
    finish();
    return;
  }
  if (data.type === 'error') {
    fail();
    return;
  }
  const { ratings, promoters, passives, detractors, nps } = data;
  if (ratings.length === 1) {
    rating.textContent = ratings[0] + '/10';
    category.textContent = promoters ? 'Promoter' : passives ? 'Passive' : 'Detractor';
  } else {
    ratingLabel.textContent = 'Estimated NPS';
    categoryLabel.textContent = 'Comments';
    rating.textContent = (nps > 0 ? '+' : '') + nps;
    category.textContent = ratings.length;
    breakdown.textContent = `Promoters ${promoters} · Passives ${passives} · Detractors ${detractors}`;
  }
  status.textContent = `${ratingLabel.textContent} ${rating.textContent}. ${categoryLabel.textContent} ${category.textContent}. ${breakdown.textContent}`;
  status.classList.add('visually-hidden');
  finish();
}

function clearResults() {
  drivers.textContent = '—';
  ratingLabel.textContent = 'Estimated recommendation';
  categoryLabel.textContent = 'NPS category';
  breakdown.textContent = '';
  rating.textContent = category.textContent = '—';
  status.textContent = '';
}

try {
  const saved = JSON.parse(localStorage.getItem(statementKey));
  if (Array.isArray(saved) && saved.length === referenceFields.length &&
      saved.every((text, index) => typeof text === 'string' && text.trim() && text.length <= referenceFields[index].maxLength)) {
    referenceFields.forEach((field, index) => { field.value = saved[index]; });
  }
} catch {
  // Scoring still works when browser storage is unavailable.
}

function saveStatements(statements) {
  try {
    localStorage.setItem(statementKey, JSON.stringify(statements));
  } catch {
    // Keep the edited statements in the current form.
  }
}

form.addEventListener('input', event => {
  event.target.setCustomValidity('');
  clearResults();
});

referenceEditor.addEventListener('invalid', () => {
  referenceEditor.open = true;
}, true);

resetReferences.addEventListener('click', () => {
  referenceFields.forEach(field => {
    field.value = field.defaultValue;
    field.setCustomValidity('');
  });
  saveStatements(referenceFields.map(field => field.value));
  clearResults();
});

form.addEventListener('submit', event => {
  event.preventDefault();
  if (analysing) return;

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
  clearResults();
  saveStatements(statements);
  drivers.textContent = detectDrivers(comments).join(', ') || '—';
  analysing = true;
  feedback.readOnly = true;
  referenceFields.forEach(field => { field.readOnly = true; });
  resetReferences.disabled = true;
  button.setAttribute('aria-disabled', 'true');
  status.classList.remove('visually-hidden');
  status.textContent = worker ? 'Analysing feedback…' : 'Loading the model… The first analysis needs a download.';

  try {
    if (!worker) {
      worker = new Worker(new URL('./scoring.js', import.meta.url), { type: 'module' });
      worker.addEventListener('message', receive);
      worker.addEventListener('error', fail);
    }
    worker.postMessage({ comments, statements });
  } catch {
    fail();
  }
});

button.disabled = false;
