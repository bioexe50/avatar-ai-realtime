import { createChildLogger } from '../shared/logger.js';
import type { QuestionCandidate, QuestionQueue } from './types.js';

const log = createChildLogger('question-queue');

export function createQuestionQueue(maxSize: number = 50): QuestionQueue {
  const questions: QuestionCandidate[] = [];

  return {
    add(candidate: QuestionCandidate): void {
      // Inserisci in ordine decrescente di combinedScore
      let inserted = false;
      for (let i = 0; i < questions.length; i++) {
        if (candidate.combinedScore > questions[i].combinedScore) {
          questions.splice(i, 0, candidate);
          inserted = true;
          break;
        }
      }
      if (!inserted) {
        questions.push(candidate);
      }

      // Rimuovi l'ultimo se supera maxSize
      if (questions.length > maxSize) {
        questions.pop();
      }

      log.info(
        { id: candidate.id, username: candidate.username, score: candidate.combinedScore, queueSize: questions.length },
        'Domanda aggiunta alla coda',
      );
    },

    getTopQuestions(limit: number): QuestionCandidate[] {
      return questions.filter((q) => !q.alreadyAnswered).slice(0, limit);
    },

    markAnswered(id: string): void {
      const q = questions.find((q) => q.id === id);
      if (q) {
        q.alreadyAnswered = true;
        log.info({ id }, 'Domanda marcata come risposta');
      }
    },

    size(): number {
      return questions.filter((q) => !q.alreadyAnswered).length;
    },

    getAnsweredTexts(): string[] {
      return questions.filter((q) => q.alreadyAnswered).map((q) => q.text);
    },
  };
}
