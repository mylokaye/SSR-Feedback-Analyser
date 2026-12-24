export interface AnalysisRequest {
  comments: string[];
  statements: string[];
}

export type AnalysisReply =
  | { type: 'ready' }
  | { type: 'ambiguous' }
  | { type: 'error'; stage: 'model' | 'inference' }
  | { type: 'result'; ratings: number[] };
