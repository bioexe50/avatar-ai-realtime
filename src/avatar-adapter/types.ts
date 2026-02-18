import type { Utterance } from '../shared/types.js';

export type { Utterance };

export interface AvatarAdapter {
  speak(utterance: Utterance): Promise<void>;
  speakBatch(utterances: Utterance[]): Promise<void>;
}
