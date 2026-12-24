import assert from 'node:assert/strict';
import test from 'node:test';
import { nearestRating, summarizeRatings } from '../ssr-feedback-analyser/dist/ratings.js';

const vectors = Array.from({ length: 11 }, (_, rating) =>
  Array.from({ length: 11 }, (_, index) => Number(index === rating)));

test('selects each exact reference including the extremes', () => {
  vectors.forEach((vector, i) => assert.equal(nearestRating(vector, vectors), i));
});

test('only ties for the highest weight are ambiguous', () => {
  const repeated = [...vectors];
  repeated[0] = repeated[10];
  assert.equal(nearestRating(vectors[10], repeated), null);
  assert.equal(nearestRating(vectors[6], repeated), 6);
  assert.equal(nearestRating(vectors[0], repeated), null);
});

test('counts both category boundaries and rounds NPS for the entire batch', () => {
  assert.deepEqual(summarizeRatings([0, 6, 7, 8, 9, 10]), {
    detractors: 2, passives: 2, promoters: 2, nps: 0,
  });
  assert.equal(summarizeRatings([0, 6, 8]).nps, -67);
  assert.equal(summarizeRatings([7, 9, 10]).nps, 67);
  assert.equal(summarizeRatings([10]).nps, 100);
  assert.equal(summarizeRatings([0]).nps, -100);
});
