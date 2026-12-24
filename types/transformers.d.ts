// Minimal surface of the pinned browser module used by the scoring worker.
declare module 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js' {
  export const env: {
    allowLocalModels: boolean;
    backends: { onnx: { wasm: { numThreads: number } } };
  };
  export function pipeline(task: 'feature-extraction', model: string, options: {
    device: 'wasm'; dtype: 'q8'; revision: string;
  }): Promise<(text: string | string[], options: {
    pooling: string; normalize: boolean;
  }) => Promise<{ tolist(): number[][] }>>;
}
