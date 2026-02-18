import { createChildLogger } from '../shared/logger.js';
import { loadProduct } from '../shared/config.js';
import { createMockChatSource } from '../chat-ingestion/index.js';
import { createQuestionQueue, processMessage } from '../question-ranker/index.js';

const log = createChildLogger('ranker-test');

log.info('=== Test Question Ranker ===');
log.info('Messaggi mock → Filtri → Scorer → Coda prioritaria');
log.info('Premi Ctrl+C per fermare e vedere il riepilogo\n');

const product = loadProduct();
const chatSource = createMockChatSource();
const queue = createQuestionQueue();

let totalMessages = 0;
let questionsFound = 0;

chatSource.onMessage((message) => {
  totalMessages++;
  const result = processMessage(message, queue, product.keywords);
  if (result) {
    questionsFound++;
  }

  // Ogni 10 messaggi, stampa il riepilogo della coda
  if (totalMessages % 10 === 0) {
    const top = queue.getTopQuestions(5);
    log.info('');
    log.info(`--- Riepilogo dopo ${totalMessages} messaggi (${questionsFound} domande trovate, ${queue.size()} in coda) ---`);
    if (top.length > 0) {
      log.info('Top 5 domande:');
      top.forEach((q, i) => {
        log.info(
          {
            rank: i + 1,
            score: q.combinedScore,
            relevance: q.relevanceScore,
            novelty: q.noveltyScore,
            utility: q.utilityScore,
          },
          `  #${i + 1} [${q.combinedScore}] ${q.username}: "${q.text}"`,
        );
      });
    }
    log.info('');
  }
});

chatSource.start();

// Ferma dopo 90 secondi
setTimeout(() => {
  printFinalSummary();
  process.exit(0);
}, 90_000);

process.on('SIGINT', () => {
  printFinalSummary();
  process.exit(0);
});

function printFinalSummary() {
  chatSource.stop();
  log.info('\n=== RIEPILOGO FINALE ===');
  log.info(`Messaggi totali: ${totalMessages}`);
  log.info(`Domande identificate: ${questionsFound}`);
  log.info(`Domande in coda: ${queue.size()}`);

  const top = queue.getTopQuestions(10);
  if (top.length > 0) {
    log.info('\nTop 10 domande per score:');
    top.forEach((q, i) => {
      log.info(
        `  #${i + 1} [score: ${q.combinedScore}] ${q.username}: "${q.text}" (rel: ${q.relevanceScore}, nov: ${q.noveltyScore}, util: ${q.utilityScore})`,
      );
    });
  }
}
