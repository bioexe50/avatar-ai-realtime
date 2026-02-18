import type { Segment, Utterance, LlmContext } from '../shared/types.js';

export type { Segment, Utterance, LlmContext };

export interface LlmEngine {
  generateScript(segment: Segment, context: LlmContext): Promise<Utterance[]>;
}
