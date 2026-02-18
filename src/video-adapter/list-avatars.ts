import { createChildLogger } from '../shared/logger.js';
import { getEnv } from '../shared/config.js';

const log = createChildLogger('list-avatars');

async function main() {
  const apiKey = getEnv('HEYGEN_API_KEY');

  log.info('Recupero lista avatar da HeyGen...');

  const response = await fetch('https://api.heygen.com/v2/avatars', {
    headers: {
      'X-Api-Key': apiKey,
      'Accept': 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`HeyGen API error ${response.status}: ${await response.text()}`);
  }

  const data = await response.json() as {
    data: {
      avatars: Array<{
        avatar_id: string;
        avatar_name: string;
        gender?: string;
        preview_image_url?: string;
        preview_video_url?: string;
      }>;
    };
  };

  const avatars = data.data.avatars;
  log.info(`Trovati ${avatars.length} avatar:`);
  log.info('');

  for (const avatar of avatars) {
    log.info(
      { id: avatar.avatar_id, name: avatar.avatar_name, gender: avatar.gender || 'n/a' },
      `${avatar.avatar_name} (${avatar.avatar_id})`,
    );
  }

  log.info('');
  log.info('Copia gli avatar_id desiderati nel file .env:');
  log.info('HEYGEN_AVATAR_ID_HOST_A=<avatar_id_maschile>');
  log.info('HEYGEN_AVATAR_ID_HOST_B=<avatar_id_femminile>');
}

main().catch(console.error);
