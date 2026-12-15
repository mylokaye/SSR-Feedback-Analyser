import { env, pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';

const embeddingOptions = { pooling: 'mean', normalize: true };
env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;

let extractor;
let referenceVectors;
let previousStatements;

function dot(left, right) {
  return left.reduce((sum, value, index) => sum + value * right[index], 0);
}

// SSR at temperature 1 and epsilon 0 for the eleven recommendation statements.
function distribution(response, references) {
  const similarities = references.map(reference => (1 + dot(response, reference)) / 2);
  const minimum = Math.min(...similarities);
  const weights = similarities.map(similarity => similarity - minimum);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map(weight => total > 0 ? weight / total : 1 / weights.length);
}

self.addEventListener('message', async ({ data: { comments, statements } }) => {
  try {
    if (!extractor) {
      extractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
        device: 'wasm',
        dtype: 'q8',
        revision: '751bff37182d3f1213fa05d7196b954e230abad9',
      });
      self.postMessage({ type: 'ready' });
    }

    if (!previousStatements || statements.some((text, index) => text !== previousStatements[index])) {
      referenceVectors = (await extractor(statements, embeddingOptions)).tolist();
      previousStatements = statements;
    }
    const ratings = [];
    for (const comment of comments) {
      const [response] = (await extractor(comment, embeddingOptions)).tolist();
      const weights = distribution(response, referenceVectors);
      // The modal rating preserves extremes that a weighted mean would compress.
      const best = Math.max(...weights);
      if (weights.indexOf(best) !== weights.lastIndexOf(best)) {
        self.postMessage({ type: 'ambiguous' });
        return;
      }
      ratings.push(weights.indexOf(best));
    }
    const promoters = ratings.filter(score => score >= 9).length;
    const detractors = ratings.filter(score => score <= 6).length;
    const passives = ratings.length - promoters - detractors;
    const nps = Math.round(100 * (promoters - detractors) / ratings.length);
    self.postMessage({ type: 'result', ratings, promoters, passives, detractors, nps });
  } catch (error) {
    console.error('Feedback analysis failed.', error);
    self.postMessage({ type: 'error' });
  }
});
