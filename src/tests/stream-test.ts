import 'dotenv/config';
import { createChildLogger } from '../shared/logger.js';
import { createStream } from '../stream-output/index.js';
import { existsSync, mkdirSync, statSync } from 'fs';
import { resolve } from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);
const log = createChildLogger('stream-test');

/**
 * Genera un video di test con FFmpeg (simula un segmento composito).
 */
async function generateTestSegment(
  outputPath: string,
  label: string,
  durationSec: number,
  bgColor: string,
): Promise<string> {
  if (existsSync(outputPath)) return outputPath;

  const dir = resolve(process.cwd(), 'output', 'stream', 'test-segments');
  mkdirSync(dir, { recursive: true });

  const args = [
    '-f', 'lavfi', '-i', `color=c=${bgColor}:s=1280x720:d=${durationSec}:r=30`,
    '-f', 'lavfi', '-i', `anullsrc=r=44100:cl=stereo`,
    '-t', String(durationSec),
    '-vf', [
      `drawtext=text='${label}':fontsize=48:fontcolor=white:x=(w-text_w)/2:y=(h-text_h)/2:font=Sans`,
      `drawtext=text='Segmento di test':fontsize=24:fontcolor=#cccccc:x=(w-text_w)/2:y=h*2/3:font=Sans`,
    ].join(','),
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k', '-ar', '44100',
    '-shortest', '-y',
    outputPath,
  ];

  await execFileAsync('ffmpeg', args, { timeout: 30000 });
  return outputPath;
}

async function runTest() {
  console.log('');
  console.log('╔══════════════════════════════════════════╗');
  console.log('║      STREAM OUTPUT — TEST                ║');
  console.log('╚══════════════════════════════════════════╝');
  console.log('');

  const mode = process.env.STREAM_OUTPUT || 'file';
  console.log(`  Modalità: ${mode}`);
  console.log(`  ${mode === 'rtmp' ? 'RTMP URL: ' + process.env.STREAM_RTMP_URL : 'Output file: ' + (process.env.STREAM_OUTPUT_FILE || 'output/stream/live.flv')}`);
  console.log('');

  // ============================================================
  // STEP 1: Genera segmenti di test
  // ============================================================
  console.log('--- STEP 1: Generazione segmenti di test ---');
  const segDir = resolve(process.cwd(), 'output', 'stream', 'test-segments');
  mkdirSync(segDir, { recursive: true });

  const segments = [
    { path: resolve(segDir, 'segment_1.mp4'), label: 'SEGMENTO 1 - INTRO', duration: 5, color: '#2d3436' },
    { path: resolve(segDir, 'segment_2.mp4'), label: 'SEGMENTO 2 - PITCH', duration: 5, color: '#0984e3' },
    { path: resolve(segDir, 'segment_3.mp4'), label: 'SEGMENTO 3 - QNA',   duration: 5, color: '#6c5ce7' },
  ];

  for (const seg of segments) {
    await generateTestSegment(seg.path, seg.label, seg.duration, seg.color);
    console.log(`  ✅ ${seg.label} (${seg.duration}s)`);
  }
  console.log('');

  // ============================================================
  // STEP 2: Avvia lo stream
  // ============================================================
  console.log('--- STEP 2: Avvio stream ---');
  const stream = createStream();

  // Registra callbacks
  stream.onStatusChange((s) => {
    log.info({ status: s }, `[callback] Status: ${s}`);
  });
  stream.onSegmentStart((p) => {
    log.info({ segment: p }, `[callback] Segmento iniziato`);
  });
  stream.onSegmentEnd((p) => {
    log.info({ segment: p }, `[callback] Segmento completato`);
  });
  stream.onError((e) => {
    log.error({ error: e }, `[callback] Errore`);
  });

  await stream.start();
  console.log('  ✅ Stream avviato');
  console.log('');

  // ============================================================
  // STEP 3: Accoda segmenti con delay
  // ============================================================
  console.log('--- STEP 3: Accodamento segmenti ---');

  // Aspetta che il primo standby venga riprodotto
  await sleep(3000);

  // Accoda il primo segmento
  stream.enqueueSegment(segments[0].path);
  console.log(`  📤 Accodato: ${segments[0].label}`);

  // Aspetta e accoda il secondo
  await sleep(8000);
  stream.enqueueSegment(segments[1].path);
  console.log(`  📤 Accodato: ${segments[1].label}`);

  // Aspetta e accoda il terzo
  await sleep(8000);
  stream.enqueueSegment(segments[2].path);
  console.log(`  📤 Accodato: ${segments[2].label}`);

  // Lascia riprodurre
  await sleep(15000);

  // ============================================================
  // STEP 4: Stampa stato e ferma
  // ============================================================
  console.log('');
  console.log('--- STEP 4: Stato finale ---');
  const state = stream.getState();
  console.log(`  Status: ${state.status}`);
  console.log(`  Uptime: ${state.uptimeSeconds}s`);
  console.log(`  Segmenti riprodotti: ${state.segmentsPlayed}`);
  console.log(`  Coda residua: ${state.queueSize}`);
  console.log(`  Bytes inviati: ${(state.totalBytesSent / 1024 / 1024).toFixed(2)} MB`);
  console.log(`  Errori: ${state.errors.length}`);
  if (state.errors.length > 0) {
    state.errors.slice(-3).forEach(e => console.log(`    → ${e}`));
  }
  console.log('');

  await stream.stop();
  console.log('  ✅ Stream fermato');
  console.log('');

  // ============================================================
  // Verifica output
  // ============================================================
  if (mode === 'file') {
    const outFile = resolve(process.cwd(), process.env.STREAM_OUTPUT_FILE || 'output/stream/live.flv');
    if (existsSync(outFile)) {
      const size = statSync(outFile).size;
      console.log(`  📁 File output: ${outFile}`);
      console.log(`  📦 Dimensione: ${(size / 1024 / 1024).toFixed(2)} MB`);
      console.log('');

      if (size > 100000) {
        console.log('  ✅ File output valido (>100KB)');
      } else {
        console.log('  ⚠️  File output piccolo — potrebbe essere incompleto');
      }
    } else {
      console.log('  ❌ File output non trovato!');
    }
  } else {
    if (state.segmentsPlayed >= 2) {
      console.log('  ✅ Stream RTMP funzionante');
    } else {
      console.log('  ⚠️  Pochi segmenti riprodotti — verifica la connessione');
    }
  }

  console.log('');
  console.log('╔══════════════════════════════════════════╗');
  console.log('║           TEST COMPLETATO                ║');
  console.log('╚══════════════════════════════════════════╝');
  console.log('');

  process.exit(0);
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

runTest().catch((error) => {
  console.error('Errore nel test:', error);
  process.exit(1);
});
