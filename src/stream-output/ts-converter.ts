import { createChildLogger } from '../shared/logger.js';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { existsSync } from 'fs';

const execFileAsync = promisify(execFile);
const log = createChildLogger('ts-converter');

/**
 * Converte un file MP4 in MPEG-TS mantenendo le stesse proprietà video/audio.
 * L'MPEG-TS è concatenabile via `cat` senza re-encoding.
 *
 * @param inputPath - percorso file MP4
 * @param outputPath - percorso file .ts output
 * @returns percorso del file .ts creato
 */
export async function convertToMpegTs(inputPath: string, outputPath: string): Promise<string> {
  if (!existsSync(inputPath)) {
    throw new Error(`File input non trovato: ${inputPath}`);
  }

  // Se il .ts esiste già, riusa
  if (existsSync(outputPath)) {
    return outputPath;
  }

  const args = [
    '-i', inputPath,
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-ar', '44100',
    '-f', 'mpegts',
    '-y',
    outputPath,
  ];

  log.info({ inputPath, outputPath }, 'Conversione MP4 → MPEG-TS...');

  try {
    await execFileAsync('ffmpeg', args, { timeout: 60000 });
    log.info({ outputPath }, 'Conversione completata');
    return outputPath;
  } catch (error: any) {
    log.error({ error: error.message }, 'Errore conversione TS');
    throw error;
  }
}
