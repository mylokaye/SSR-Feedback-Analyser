import { test, expect } from '@playwright/test';

async function mockModel(page, source) {
  await page.route('https://cdn.jsdelivr.net/**', route => route.fulfill({
    contentType: 'text/javascript',
    headers: { 'Access-Control-Allow-Origin': '*' },
    body: 'export const env = { backends: { onnx: { wasm: {} } } };' + source,
  }));
}

async function submit(page, feedback) {
  await page.locator('#feedback').fill(feedback);
  await page.locator('[type=submit]').click();
}

test('worker errors, cancellation and ties allow retry without stale results', async ({ page }) => {
  await page.route('**/scoring.js', route => route.fulfill({
    contentType: 'text/javascript',
    body: `self.onmessage = ({data}) => {
      if (data.comments[0] === 'hang') return;
      const reply = {
        unknown: {type: 'unknown'},
        broken: {type: 'result'},
        invalid: {type: 'result', ratings: [11]},
        incomplete: {type: 'result', ratings: []},
        tie: {type: 'ambiguous'},
        batch: {type: 'result', ratings: [0, 10]},
      };
      self.postMessage(reply[data.comments[0]] ?? {
        type: 'result', ratings: [9]
      });
    };`,
  }));
  await page.goto('/');
  for (const input of ['unknown', 'broken', 'invalid', 'incomplete']) {
    await submit(page, input);
    await expect(page.locator('#feedback')).toBeEditable();
    await expect(page.getByRole('status')).toContainText(/fail|unexpected|invalid/i);
  }
  await submit(page, 'hang');
  const cancel = page.getByRole('button', { name: /cancel/i });
  await cancel.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[type=submit]')).toBeFocused();
  await expect(page.locator('#feedback')).toBeEditable();
  await submit(page, 'tie');
  await expect(page.getByRole('status')).toContainText(/tied/i);
  await submit(page, 'batch\nsecond');
  await expect(page.locator('#breakdown')).toContainText('Detractors 1');
  await submit(page, 'quick response');
  await expect(page.locator('#rating')).toHaveText('9/10');
  await expect(page.locator('#category')).toHaveText('Promoter');
  await expect(page.locator('#drivers')).toHaveText('Responsiveness');
  await expect(page.locator('#breakdown')).toBeEmpty();
});

test('validation opens hidden references and reset restores the defaults', async ({ page }) => {
  await page.goto('/');
  await submit(page, 'a'.repeat(1001));
  await expect(page.locator('#feedback:invalid')).toHaveCount(1);
  const field = page.locator('#reference-4');
  const initial = await field.inputValue();
  await page.locator('summary').click();
  await field.fill('    ');
  await page.locator('summary').click();
  await submit(page, 'valid');
  await expect(field).toBeVisible();
  await expect(field).toBeFocused();
  await page.locator('#reset-references').click();
  await expect(field).toHaveValue(initial);
});

test('real worker scores batches, detects ties and refreshes edited references', async ({ page }) => {
  // Substitute only the model. Unit vectors make the expected rating unambiguous.
  await mockModel(page, `
      const vector = index => Array.from({length: 11}, (_, i) => Number(i === index));
      export async function pipeline() {
        return async input => ({
          tolist: () => Array.isArray(input)
            ? input.map((statement, i) => vector(statement === 'duplicate' ? 10 : i))
            : [vector(Number(input))]
        });
      }`);
  await page.goto('/');
  await submit(page, '6\n7\n8\n9\n10\n9');
  await expect(page.locator('#rating')).toHaveText('+33');
  await expect(page.locator('#breakdown')).toHaveText('Promoters 3 · Passives 2 · Detractors 1');
  await page.locator('summary').click();
  await page.locator('#reference-0').fill('duplicate');
  await submit(page, '6\n10');
  await expect(page.getByRole('status')).toContainText('tied');
  await expect(page.locator('#rating')).toHaveText('—');
  await page.reload();
  await expect(page.locator('#reference-0')).toHaveValue('duplicate');
});

test('blocked storage leaves editing available and explains the saving limit', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Access denied', 'SecurityError'); },
    });
  });
  await page.goto('/');
  await page.locator('summary').click();
  await page.locator('#reset-references').click();
  await expect(page.locator('#reference-0')).toBeEditable();
  await expect(page.getByRole('alert')).toContainText(/could not|cannot|unavailable|only/i);
});

test('failed model downloads and inference errors give different recovery advice', async ({ page }) => {
  await mockModel(page, `
      export async function pipeline() {
        throw new Error('Offline');
      }`);
  await page.goto('/');
  await submit(page, 'quality');
  await expect(page.getByRole('status')).toContainText(/connection/i);
  await expect(page.locator('#feedback')).toBeEditable();
  await mockModel(page, `
      export async function pipeline() {
        return async () => { throw new Error('Inference failed'); };
      }`);
  await submit(page, 'quality');
  await expect(page.locator('#feedback')).toBeEditable();
  await expect(page.getByRole('status')).not.toContainText(/connection/i);
  await expect(page.getByRole('status')).toContainText(/fail|could not/i);
});

test('rejects too many comments and ignores corrupt stored statements', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ssr-nps-reference-statements', '{'));
  await page.goto('/');
  await expect(page.locator('#reference-0')).not.toHaveValue('');
  await submit(page, Array(101).fill('quick').join('\n'));
  await expect(page.locator('#feedback:invalid')).toHaveCount(1);
});

test('overlapping worker requests use their own reference vectors', async ({ page }) => {
  await mockModel(page, `
    let initialized = false;
    export async function pipeline() {
      if (initialized) throw new Error('Model initialized twice');
      initialized = true;
      await new Promise(resolve => setTimeout(resolve, 20));
      return async input => ({
        tolist: () => Array.isArray(input)
          ? input.map(text => text === 'match' ? [1, 0] : [0, 1])
          : [[1, 0]]
      });
    }`);
  await page.goto('/');
  const replies = await page.evaluate(() => new Promise((resolve, reject) => {
    const worker = new Worker('./scoring.js', { type: 'module' });
    const results = [];
    worker.onerror = () => reject(new Error('Worker failed'));
    worker.onmessage = ({ data }) => {
      if (data.type === 'ready') return;
      results.push(data);
      if (results.length === 2) {
        worker.terminate();
        resolve(results);
      }
    };
    for (const rating of [2, 9]) {
      const statements = Array(11).fill('other');
      statements[rating] = 'match';
      worker.postMessage({ comments: ['first', 'second'], statements });
    }
  }));
  expect(replies).toEqual([
    { type: 'result', ratings: [2, 2] },
    { type: 'result', ratings: [9, 9] },
  ]);
});

test('accepts 100 trimmed comments at the total limit and guards duplicate submission', async ({ page }) => {
  await page.route('**/scoring.js', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      let requests = 0;
      self.onmessage = ({data: {comments, statements}}) => {
        requests++;
        self.postMessage({type: 'ready'});
        setTimeout(() => {
          const valid = requests === 1 && comments.length === 100 &&
            comments[0].length === 1000 && comments[99] === 'last' &&
            statements[0] === 'first' && statements[10] === 'final';
          self.postMessage({type: 'result', ratings: comments.map(() => valid ? 10 : 0)});
        }, 100);
      };`,
  }));
  await page.goto('/');
  await page.locator('summary').click();
  await page.locator('#reference-0').fill(' first ');
  await page.locator('#reference-10').fill(' final ');
  await page.locator('#reference-10').evaluate(field => field.parentElement.prepend(field));
  const input = ['a'.repeat(1000), ...Array(98).fill('b'.repeat(192)), ' last '].join('\n');
  await page.locator('#feedback').fill(input.padEnd(20000));
  await page.locator('form').evaluate(form => {
    form.requestSubmit();
    form.requestSubmit();
  });
  await expect(page.locator('#rating')).toHaveText('+100');
  await expect(page.locator('#category')).toHaveText('100');
});
