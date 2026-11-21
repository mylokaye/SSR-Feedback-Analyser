const form = document.querySelector('form');
const feedback = document.querySelector('#feedback');
const button = form.querySelector('[type="submit"]');
const referenceEditor = document.querySelector('#references');
const referenceFields = [...referenceEditor.querySelectorAll('textarea')];
const resetReferences = document.querySelector('#reset-references');
const statementKey = 'ssr-reference-statements';
const status = document.querySelector('#status');
const rating = document.querySelector('#rating');
const csat = document.querySelector('#csat');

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
  if (data.type === 'error') {
    fail();
    return;
  }
  rating.textContent = data.rating.toFixed(1) + '/5';
  csat.textContent = Math.round(data.csat * 100) + '%';
  status.textContent = 'Estimated rating ' + rating.textContent + '. Estimated CSAT ' + csat.textContent + '.';
  status.classList.add('visually-hidden');
  finish();
}

function clearResults() {
  rating.textContent = csat.textContent = '—';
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
    field.setCustomValidity('Enter a reference statement for rating ' + (blank + 1) + '.');
    field.reportValidity();
    return;
  }

  saveStatements(statements);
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
    worker.postMessage({ comment, statements });
  } catch {
    fail();
  }
});

button.disabled = false;
