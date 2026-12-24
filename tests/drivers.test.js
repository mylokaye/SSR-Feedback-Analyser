import assert from 'node:assert/strict';
import test from 'node:test';
import { detectDrivers } from '../ssr-feedback-analyser/dist/drivers.js';
import phrases from '../ssr-feedback-analyser/dist/driver-phrases.js';

test('all configured phrases identify their own driver', () => {
  for (const [driver, cues] of Object.entries(phrases)) {
    for (const cue of cues) {
      assert.ok(detectDrivers([cue]).includes(driver), cue);
    }
  }
});

test('matches case, hyphens and apostrophes, once per driver in catalogue order', () => {
  assert.deepEqual(detectDrivers(['GOOD VALUE. Quick-response!', 'didn’t listen', 'value']),
    ['Responsiveness', 'Understanding of needs', 'Value']);
});

test('does not join clauses or comments or match inside a longer word', () => {
  assert.deepEqual(detectDrivers(['quick. response', 'quick', 'response', 'overpricedness']), []);
});
