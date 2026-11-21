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

// SSR at temperature 1 and epsilon 0 for the five rating statements.
function distribution(response, references) {
  const similarities = references.map(reference => (1 + dot(response, reference)) / 2);
  const minimum = Math.min(...similarities);
  const weights = similarities.map(similarity => similarity - minimum);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map(weight => total > 0 ? weight / total : 1 / weights.length);
}

self.addEventListener('message', async ({ data: { comment, statements } }) => {
  try {
    if (!extractor) {
      extractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
        device: 'wasm',
        dtype: 'q8',
        revision: '751bff37182d3f1213fa05d7196b954e230abad9',
      });
      self.postMessage({ type: 'ready' });
    }

    const [response] = (await extractor(comment, embeddingOptions)).tolist();
    if (!previousStatements || statements.some((text, index) => text !== previousStatements[index])) {
      referenceVectors = (await extractor(statements, embeddingOptions)).tolist();
      previousStatements = statements;
    }
    const probabilities = distribution(response, referenceVectors);
    const rating = probabilities.reduce((sum, probability, index) => sum + probability * (index + 1), 0);
    self.postMessage({ type: 'result', rating, csat: probabilities[3] + probabilities[4] });
  } catch (error) {
    console.error('Feedback analysis failed.', error);
    self.postMessage({ type: 'error' });
  }
});
