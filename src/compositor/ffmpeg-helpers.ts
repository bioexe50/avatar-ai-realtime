import { execFile } from 'child_process';
import { promisify } from 'util';
import { createChildLogger } from '../shared/logger.js';

const execFileAsync = promisify(execFile);
const log = createChildLogger('ffmpeg');

/**
 * Esegue un comando FFmpeg con logging.
 */
export async function runFfmpeg(args: string[], description: string): Promise<string> {
  log.debug({ args: args.join(' '), description }, `FFmpeg: ${description}`);

  try {
    const { stderr } = await execFileAsync('ffmpeg', args, {
      maxBuffer: 10 * 1024 * 1024,
    });
    return stderr;
  } catch (error: any) {
    log.error({ description, stderr: error.stderr?.slice(-500) }, `FFmpeg errore: ${description}`);
    throw new Error(`FFmpeg failed (${description}): ${error.stderr?.slice(-200) || error.message}`);
  }
}

/**
 * Esegue ffprobe per ottenere info su un file.
 */
export async function runFfprobe(filePath: string): Promise<{ duration: number; width: number; height: number }> {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v', 'quiet',
    '-print_format', 'json',
    '-show_format',
    '-show_streams',
    filePath,
  ]);

  const info = JSON.parse(stdout);
  const videoStream = info.streams?.find((s: any) => s.codec_type === 'video');

  return {
    duration: parseFloat(info.format?.duration || '0'),
    width: videoStream?.width || 0,
    height: videoStream?.height || 0,
  };
}

/**
 * Genera un video test con sfondo colorato e testo.
 */
export async function generateTestClip(
  outputPath: string,
  durationSec: number,
  options: {
    width?: number;
    height?: number;
    fps?: number;
    bgColor?: string;
    text?: string;
    textColor?: string;
    fontSize?: number;
  } = {}
): Promise<void> {
  const {
    width = 720,
    height = 720,
    fps = 30,
    bgColor = '0x2d2d44',
    text = 'Test',
    textColor = 'white',
    fontSize = 48,
  } = options;

  const fontFile = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
  const escapedText = escapeFFmpegText(text);

  // Use two separate lavfi inputs: color video + silent audio
  // Then apply drawbox + drawtext as video filters
  const videoFilter = [
    `drawbox=x=${Math.floor(width / 2 - 80)}:y=${Math.floor(height / 2 - 120)}:w=160:h=160:color=white@0.3:t=fill`,
    `drawtext=text='${escapedText}':fontfile=${fontFile}:fontsize=${fontSize}:fontcolor=${textColor}:x=(w-text_w)/2:y=${Math.floor(height / 2 + 60)}:shadowcolor=black:shadowx=2:shadowy=2`,
  ].join(',');

  await runFfmpeg([
    '-y',
    '-f', 'lavfi', '-i', `color=c=${bgColor}:s=${width}x${height}:r=${fps}:d=${durationSec}`,
    '-f', 'lavfi', '-i', `anullsrc=r=44100:cl=stereo`,
    '-vf', videoFilter,
    '-t', String(durationSec),
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-shortest',
    outputPath,
  ], `Genera test clip: ${text} (${durationSec}s)`);
}

/**
 * Escape caratteri speciali per il filtro drawtext di FFmpeg.
 */
export function escapeFFmpegText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\\\'")
    .replace(/:/g, '\\:')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/%/g, '%%');
}
