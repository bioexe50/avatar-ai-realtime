import { createChildLogger } from '../shared/logger.js';
import { createMockChatSource } from '../chat-ingestion/index.js';

const log = createChildLogger('chat-test');

log.info('=== Test Chat Ingestion Mock ===');
log.info('I messaggi arriveranno ogni 2-5 secondi (configurabile via .env)');
log.info('Premi Ctrl+C per fermare\n');

const chatSource = createMockChatSource();

let messageCount = 0;

chatSource.onMessage((message) => {
  messageCount++;
  log.info(
    {
      count: messageCount,
      username: message.username,
      text: message.text,
      platform: message.platform,
    },
    `[${messageCount}] ${message.username}: ${message.text}`,
  );
});

chatSource.start();

// Ferma dopo 60 secondi se non interrotto prima
setTimeout(() => {
  chatSource.stop();
  log.info(`\n=== Test completato — ${messageCount} messaggi generati ===`);
  process.exit(0);
}, 60_000);

// Gestisci Ctrl+C
process.on('SIGINT', () => {
  chatSource.stop();
  log.info(`\n=== Test interrotto — ${messageCount} messaggi generati ===`);
  process.exit(0);
});
