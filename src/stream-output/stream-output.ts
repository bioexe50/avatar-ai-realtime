import { createChildLogger } from '../shared/logger.js';
import { spawn, type ChildProcess } from 'child_process';
import { readFileSync, existsSync, mkdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { generateStandbyVideo } from './standby-generator.js';
import { convertToMpegTs } from './ts-converter.js';
import type { StreamConfig, StreamState, StreamStatus, StreamOutput } from './types.js';

const log = createChildLogger('stream-output');

export function createStreamOutput(config: StreamConfig): StreamOutput {
  let status: StreamStatus = 'idle';
  let ffmpegProcess: ChildProcess | null = null;
  let startedAt: number | null = null;
  let segmentsPlayed = 0;
  let currentSegment: string | null = null;
  let totalBytesSent = 0;
  let errors: string[] = [];
  let running = false;
  let standbyTsPath: string | null = null;

  // Coda segmenti
  const segmentQueue: string[] = [];

  // Callbacks
  const statusCallbacks: Array<(status: StreamStatus) => void> = [];
  const segStartCallbacks: Array<(path: string) => void> = [];
  const segEndCallbacks: Array<(path: string) => void> = [];
  const errorCallbacks: Array<(error: string) => void> = [];

  function setStatus(newStatus: StreamStatus): void {
    status = newStatus;
    statusCallbacks.forEach(cb => cb(newStatus));
    log.info({ status: newStatus }, `Stream status: ${newStatus}`);
  }

  function emitError(msg: string): void {
    errors.push(msg);
    if (errors.length > 20) errors.shift(); // mantieni ultimi 20
    errorCallbacks.forEach(cb => cb(msg));
    log.error(msg);
  }

  /**
   * Costruisci il comando FFmpeg per l'output.
   * Input: stdin (pipe:0) con MPEG-TS
   * Output: RTMP o file locale
   */
  function buildFfmpegArgs(): string[] {
    const destination = config.mode === 'rtmp'
      ? `${config.rtmpUrl}/${config.streamKey}`
      : config.outputFile;

    const args = [
      // Input da stdin in formato MPEG-TS
      '-re',                           // leggi a velocità reale
      '-f', 'mpegts',
      '-i', 'pipe:0',
      // Video encoding
      '-c:v', 'libx264',
      '-preset', config.preset,
      '-b:v', config.videoBitrate,
      '-maxrate', config.videoBitrate,
      '-bufsize', `${parseInt(config.videoBitrate) * 2}k`,
      '-pix_fmt', 'yuv420p',
      '-g', String(config.fps * 2),    // keyframe ogni 2 secondi
      '-r', String(config.fps),
      // Audio encoding
      '-c:a', 'aac',
      '-b:a', config.audioBitrate,
      '-ar', '44100',
      // Output
      '-f', 'flv',
      '-flvflags', 'no_duration_filesize',
      destination,
    ];

    return args;
  }

  /**
   * Scrive dati MPEG-TS nello stdin di FFmpeg.
   * Ritorna il numero di byte scritti.
   */
  function writeToFfmpeg(data: Buffer): number {
    if (!ffmpegProcess || !ffmpegProcess.stdin || ffmpegProcess.stdin.destroyed) {
      return 0;
    }

    try {
      ffmpegProcess.stdin.write(data);
      totalBytesSent += data.length;
      return data.length;
    } catch (err: any) {
      emitError(`Errore scrittura stdin FFmpeg: ${err.message}`);
      return 0;
    }
  }

  /**
   * Legge un file .ts e lo scrive nello stdin FFmpeg.
   * Usa readFileSync per semplicità (i file sono piccoli, < 10MB).
   */
  function feedFile(tsPath: string): boolean {
    if (!existsSync(tsPath)) {
      emitError(`File non trovato: ${tsPath}`);
      return false;
    }

    const data = readFileSync(tsPath);
    const bytes = writeToFfmpeg(data);
    log.info({ tsPath, bytes, sizeMB: (data.length / 1024 / 1024).toFixed(2) }, 'File inviato a FFmpeg');
    return bytes > 0;
  }

  /**
   * Loop principale: alterna standby e segmenti.
   */
  async function streamLoop(): Promise<void> {
    while (running) {
      // Se c'è un segmento in coda, riproducilo
      if (segmentQueue.length > 0) {
        const segPath = segmentQueue.shift()!;
        currentSegment = segPath;
        setStatus('playing');
        segStartCallbacks.forEach(cb => cb(segPath));

        // Converti in .ts
        const tsPath = segPath.replace(/\.mp4$/i, '.ts');
        try {
          await convertToMpegTs(segPath, tsPath);
          feedFile(tsPath);
          segmentsPlayed++;
        } catch (err: any) {
          emitError(`Errore conversione/feed segmento: ${err.message}`);
        }

        segEndCallbacks.forEach(cb => cb(segPath));
        currentSegment = null;

        // Breve pausa per non sovraccaricare
        await sleep(500);

      } else {
        // Nessun segmento → standby
        if (standbyTsPath && status !== 'standby') {
          setStatus('standby');
        }

        if (standbyTsPath) {
          feedFile(standbyTsPath);
        }

        // Attendi prima di ri-controllare la coda
        // La durata dell'attesa è circa la durata del video standby
        await sleep(config.standbyDurationSec * 1000);
      }
    }
  }

  async function start(): Promise<void> {
    if (running) {
      log.warn('Stream già avviato');
      return;
    }

    setStatus('starting');

    // 1. Genera standby video
    const standbyDir = resolve(process.cwd(), 'output', 'stream');
    mkdirSync(standbyDir, { recursive: true });
    const standbyMp4 = resolve(standbyDir, 'standby.mp4');
    standbyTsPath = resolve(standbyDir, 'standby.ts');

    await generateStandbyVideo(standbyMp4, config.standbyDurationSec, config.resolution, config.fps);
    await convertToMpegTs(standbyMp4, standbyTsPath);

    // 2. Assicura directory output per mode=file
    if (config.mode === 'file') {
      const outDir = dirname(resolve(process.cwd(), config.outputFile));
      mkdirSync(outDir, { recursive: true });
    }

    // 3. Avvia FFmpeg
    const args = buildFfmpegArgs();
    const destination = config.mode === 'rtmp'
      ? `${config.rtmpUrl}/****` // maschera la key nel log
      : config.outputFile;

    log.info({ mode: config.mode, destination, preset: config.preset }, 'Avvio FFmpeg...');

    ffmpegProcess = spawn('ffmpeg', args, {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    ffmpegProcess.stderr?.on('data', (data: Buffer) => {
      const msg = data.toString().trim();
      // Logga solo errori, non il progress
      if (msg.includes('error') || msg.includes('Error') || msg.includes('Invalid')) {
        emitError(`FFmpeg: ${msg.slice(0, 200)}`);
      }
    });

    ffmpegProcess.on('close', (code) => {
      log.info({ code }, 'FFmpeg terminato');
      if (running) {
        emitError(`FFmpeg chiuso inaspettatamente con codice ${code}`);
        setStatus('error');
        running = false;
      }
    });

    ffmpegProcess.on('error', (err) => {
      emitError(`FFmpeg errore spawn: ${err.message}`);
      setStatus('error');
      running = false;
    });

    // 4. Avvia loop
    running = true;
    startedAt = Date.now();

    // Avvia il loop in background (non bloccante)
    streamLoop().catch(err => {
      emitError(`Errore nel loop di streaming: ${err.message}`);
      setStatus('error');
      running = false;
    });

    setStatus('standby');
  }

  async function stop(): Promise<void> {
    log.info('Arresto stream...');
    running = false;

    if (ffmpegProcess) {
      // Chiudi stdin per segnalare fine stream
      try {
        ffmpegProcess.stdin?.end();
      } catch {}

      // Attendi un po' per la chiusura pulita
      await sleep(2000);

      // Force kill se ancora vivo
      if (ffmpegProcess && !ffmpegProcess.killed) {
        ffmpegProcess.kill('SIGTERM');
        await sleep(1000);
        if (ffmpegProcess && !ffmpegProcess.killed) {
          ffmpegProcess.kill('SIGKILL');
        }
      }

      ffmpegProcess = null;
    }

    setStatus('stopped');
  }

  function enqueueSegment(videoPath: string): void {
    segmentQueue.push(videoPath);
    log.info({ videoPath, queueSize: segmentQueue.length }, 'Segmento accodato');
  }

  function getState(): StreamState {
    return {
      status,
      startedAt,
      segmentsPlayed,
      currentSegment,
      queueSize: segmentQueue.length,
      totalBytesSent,
      errors: [...errors],
      uptimeSeconds: startedAt ? Math.round((Date.now() - startedAt) / 1000) : 0,
    };
  }

  function getStatus(): StreamStatus {
    return status;
  }

  return {
    start,
    stop,
    enqueueSegment,
    getState,
    getStatus,
    onStatusChange: (cb) => statusCallbacks.push(cb),
    onSegmentStart: (cb) => segStartCallbacks.push(cb),
    onSegmentEnd: (cb) => segEndCallbacks.push(cb),
    onError: (cb) => errorCallbacks.push(cb),
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
