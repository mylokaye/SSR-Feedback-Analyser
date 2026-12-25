import { env, pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';

import { nearestRating } from './ratings.js';

const embeddingOptions = { pooling: 'mean', normalize: true };
env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;

/** @type {Awaited<ReturnType<typeof pipeline>> | undefined} */
let extractor;
/** @type {{ statements: string[], vectors: number[][] } | undefined} */
let cache;

/** @import { AnalysisRequest, AnalysisReply } from '../types/analysis' */

/** @param {AnalysisReply} message */
function reply(message) {
  self.postMessage(message);
}

/** @param {AnalysisRequest} request */
async function analyse({ comments, statements }) {
  /** @type {'model' | 'inference'} */
  let stage = 'model';
  try {
    if (!extractor) {
      extractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
        device: 'wasm',
        dtype: 'q8',
        revision: '751bff37182d3f1213fa05d7196b954e230abad9',
      });
      reply({ type: 'ready' });
    }

    stage = 'inference';
    if (comments.length === 0) return;
    if (!cache || statements.some((text, index) => text !== cache?.statements[index])) {
      const vectors = (await extractor(statements, embeddingOptions)).tolist();
      cache = { statements, vectors };
    }
    const referenceVectors = cache.vectors;
    const ratings = [];
    for (const comment of comments) {
      const [response] = (await extractor(comment, embeddingOptions)).tolist();
      const rating = nearestRating(response, referenceVectors);
      if (rating === null) {
        reply({ type: 'ambiguous' });
        return;
      }
      ratings.push(rating);
    }
    reply({ type: 'result', ratings });
  } catch {
    reply({ type: 'error', stage });
  }
}

// Keep model initialization and the reference cache exclusive to one request.
let pending = Promise.resolve();
self.addEventListener('message', ({ data }) => {
  pending = pending.then(() => analyse(data));
});
