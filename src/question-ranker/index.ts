import { randomUUID } from 'crypto';
import { createChildLogger } from '../shared/logger.js';
import { isSpam, isQuestion } from './filters.js';
import { scoreQuestion } from './scorer.js';
import type { ChatMessage, QuestionCandidate, QuestionQueue } from './types.js';

const log = createChildLogger('question-ranker');

export { createQuestionQueue } from './question-queue.js';

export function processMessage(
  message: ChatMessage,
  queue: QuestionQueue,
  productKeywords: string[],
): QuestionCandidate | null {
  // 1. Filtra spam
  if (isSpam(message)) {
    return null;
  }

  // 2. Identifica se è una domanda
  if (!isQuestion(message)) {
    log.debug({ username: message.username }, 'Messaggio non è una domanda, ignorato');
    return null;
  }

  // 3. Crea candidato
  const candidate: QuestionCandidate = {
    id: randomUUID(),
    fromMessageId: message.id,
    username: message.username,
    text: message.text,
    relevanceScore: 0,
    noveltyScore: 0,
    utilityScore: 0,
    combinedScore: 0,
    createdAt: Date.now(),
    alreadyAnswered: false,
  };

  // 4. Scora
  const answeredTexts = queue.getAnsweredTexts();
  const scored = scoreQuestion(candidate, productKeywords, answeredTexts);

  // 5. Aggiungi alla coda
  queue.add(scored);

  log.info(
    {
      id: scored.id,
      username: scored.username,
      text: scored.text,
      combinedScore: scored.combinedScore,
    },
    `Domanda processata: "${scored.text}" (score: ${scored.combinedScore})`,
  );

  return scored;
}
