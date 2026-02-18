import type { ChatMessage, QuestionCandidate } from '../shared/types.js';

export type { ChatMessage, QuestionCandidate };

export interface QuestionQueue {
  add(candidate: QuestionCandidate): void;
  getTopQuestions(limit: number): QuestionCandidate[];
  markAnswered(id: string): void;
  size(): number;
  getAnsweredTexts(): string[];
}
