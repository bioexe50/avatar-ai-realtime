import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { createChildLogger } from '../shared/logger.js';
import { getEnv } from '../shared/config.js';

const log = createChildLogger('list-voices');

async function main() {
  const apiKey = getEnv('ELEVENLABS_API_KEY');
  const client = new ElevenLabsClient({ apiKey });

  log.info('Ricerca voci italiane su ElevenLabs...');
  log.info('');

  const voices = await client.voices.search({
    search: 'italian',
  });

  if (!voices.voices || voices.voices.length === 0) {
    log.warn('Nessuna voce italiana trovata. Prova a cercare manualmente su https://elevenlabs.io/voice-library');
    return;
  }

  log.info(`Trovate ${voices.voices.length} voci italiane:`);
  log.info('');

  for (const voice of voices.voices) {
    log.info({
      id: voice.voiceId,
      name: voice.name,
      category: voice.category,
      labels: voice.labels,
    }, `${voice.name} (${voice.voiceId})`);
  }

  log.info('');
  log.info('Copia i voice_id desiderati nel file .env:');
  log.info('ELEVENLABS_VOICE_ID_HOST_A=<voice_id_maschile>');
  log.info('ELEVENLABS_VOICE_ID_HOST_B=<voice_id_femminile>');
}

main().catch(console.error);
