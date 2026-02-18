import { createChildLogger } from '../shared/logger.js';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { existsSync, mkdirSync } from 'fs';
import { dirname } from 'path';

const execFileAsync = promisify(execFile);
const log = createChildLogger('standby-gen');

/**
 * Genera un video standby brandizzato.
 *
 * Il video mostra:
 * - Sfondo scuro con gradiente
 * - Testo "AVATAR AI REALTIME" in grande
 * - Testo "La diretta inizierà a breve..." animato
 * - Testo "Multiwater — Acqua pura dal rubinetto"
 * - Durata configurabile, audio silenzioso
 *
 * Output: MP4 con H.264 + AAC silent, stesse proprietà dei video compositi.
 */
export async function generateStandbyVideo(
  outputPath: string,
  durationSec: number,
  resolution: string,  // "1280x720"
  fps: number,
): Promise<string> {
  const dir = dirname(outputPath);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

  // Se esiste già, riusa
  if (existsSync(outputPath)) {
    log.info({ outputPath }, 'Video standby già presente, riuso');
    return outputPath;
  }

  const [width, height] = resolution.split('x').map(Number);

  // FFmpeg: genera video con drawtext su sfondo scuro + audio silenzioso
  const args = [
    // Video: sfondo colorato
    '-f', 'lavfi',
    '-i', `color=c=#1a1a2e:s=${width}x${height}:d=${durationSec}:r=${fps}`,
    // Audio: silenzio
    '-f', 'lavfi',
    '-i', `anullsrc=r=44100:cl=stereo`,
    '-t', String(durationSec),
    // Filtro video: testo sovrapposto
    '-vf', [
      // Bordo accento in alto
      `drawbox=x=0:y=0:w=${width}:h=4:color=#e94560:t=fill`,
      // Titolo
      `drawtext=text='AVATAR AI REALTIME':fontsize=48:fontcolor=white:x=(w-text_w)/2:y=h/3-30:font=Sans`,
      // Sottotitolo
      `drawtext=text='La diretta inizierà a breve...':fontsize=28:fontcolor=#e94560:x=(w-text_w)/2:y=h/2:font=Sans`,
      // Prodotto
      `drawtext=text='Multiwater — Acqua pura dal rubinetto':fontsize=22:fontcolor=#888888:x=(w-text_w)/2:y=h*2/3:font=Sans`,
      // Bordo accento in basso
      `drawbox=x=0:y=${height - 4}:w=${width}:h=4:color=#e94560:t=fill`,
    ].join(','),
    // Encoding
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-pix_fmt', 'yuv420p',
    '-b:v', '2500k',
    '-g', String(fps * 2),   // GOP = 2 secondi
    '-c:a', 'aac',
    '-b:a', '128k',
    '-ar', '44100',
    '-shortest',
    '-y',
    outputPath,
  ];

  log.info({ outputPath, durationSec, resolution }, 'Generazione video standby...');

  try {
    await execFileAsync('ffmpeg', args, { timeout: 30000 });
    log.info({ outputPath }, 'Video standby generato');
    return outputPath;
  } catch (error: any) {
    log.error({ error: error.message, stderr: error.stderr?.slice(-500) }, 'Errore generazione standby');
    throw error;
  }
}
