import { createChildLogger } from '../shared/logger.js';
import { getEnvOptional } from '../shared/config.js';
import { createYouTubeChatSource } from '../chat-ingestion/youtube-chat-source.js';
import { existsSync } from 'fs';
import { resolve } from 'path';
import type { ChatMessage } from '../chat-ingestion/types.js';

const log = createChildLogger('yt-chat-test');

const TEST_DURATION_SEC = 60;

async function main() {
  log.info('=== Test YouTube Live Chat ===');
  log.info('');

  // Verifica prerequisiti
  const videoId = getEnvOptional('YOUTUBE_VIDEO_ID');
  const clientId = getEnvOptional('YOUTUBE_CLIENT_ID');
  const tokenPath = resolve(process.cwd(), 'config', 'youtube-tokens.json');

  if (!clientId) {
    log.error('YOUTUBE_CLIENT_ID non impostato nel .env');
    log.error('Segui le istruzioni nel task prompt per configurare OAuth2.');
    process.exit(1);
  }

  if (!existsSync(tokenPath)) {
    log.error(`Token non trovati: ${tokenPath}`);
    log.error('Esegui prima: pnpm run yt-auth');
    process.exit(1);
  }

  if (!videoId) {
    log.error('YOUTUBE_VIDEO_ID non impostato nel .env');
    log.error("Inserisci l'ID di un video live attivo (es. dQw4w9WgXcQ dalla URL).");
    process.exit(1);
  }

  log.info(`Video ID: ${videoId}`);
  log.info(`Durata test: ${TEST_DURATION_SEC}s`);
  log.info('');

  const source = createYouTubeChatSource();

  let totalMessages = 0;
  const messagesByUser = new Map<string, number>();
  const allMessages: ChatMessage[] = [];

  source.onMessage((msg) => {
    totalMessages++;
    allMessages.push(msg);

    const count = (messagesByUser.get(msg.username) || 0) + 1;
    messagesByUser.set(msg.username, count);

    log.info(
      { user: msg.username, text: msg.text.slice(0, 80) },
      `[${msg.username}] ${msg.text.slice(0, 80)}`
    );
  });

  log.info('Avvio polling chat...');
  source.start();

  const statusInterval = setInterval(() => {
    const status = source.getStatus();
    log.info({
      messages: totalMessages,
      users: messagesByUser.size,
      pollInterval: status.pollIntervalMs,
      quota: status.quotaUsed,
    }, `Stato: ${totalMessages} messaggi, ${messagesByUser.size} utenti, intervallo ${status.pollIntervalMs}ms`);
  }, 15000);

  await new Promise<void>((resolve) => {
    setTimeout(() => {
      source.stop();
      clearInterval(statusInterval);
      resolve();
    }, TEST_DURATION_SEC * 1000);
  });

  // Report finale
  log.info('');
  log.info('=== Report finale ===');
  log.info(`Messaggi totali: ${totalMessages}`);
  log.info(`Utenti unici: ${messagesByUser.size}`);

  if (totalMessages > 0) {
    const topUsers = [...messagesByUser.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    log.info('');
    log.info('Top 5 utenti:');
    for (const [user, count] of topUsers) {
      log.info(`  ${user}: ${count} messaggi`);
    }

    log.info('');
    log.info('Ultimi 5 messaggi:');
    for (const msg of allMessages.slice(-5)) {
      log.info(`  [${msg.username}] ${msg.text.slice(0, 100)}`);
    }
  } else {
    log.info('');
    log.info('Nessun messaggio ricevuto.');
    log.info('Verifica che:');
    log.info('  1. Il video sia una live ATTIVA (non un video registrato)');
    log.info('  2. La chat live sia abilitata');
    log.info('  3. Ci siano messaggi nella chat');
  }

  log.info('');
  log.info('=== Test completato ===');
}

main().catch(console.error);
