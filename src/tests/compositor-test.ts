import { createChildLogger } from '../shared/logger.js';
import { loadHosts, loadProduct } from '../shared/config.js';
import { createCompositor } from '../compositor/index.js';
import { generateTestClip, runFfprobe } from '../compositor/ffmpeg-helpers.js';
import { mkdirSync } from 'fs';
import { resolve } from 'path';
import { randomUUID } from 'crypto';
import type { CompositorClip, CompositorOverlay } from '../compositor/types.js';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);
const log = createChildLogger('compositor-test');

const hosts = loadHosts();
const product = loadProduct();

const overlay: CompositorOverlay = {
  productName: product.name,
  productTagline: product.tagline || 'Acqua pura dal rubinetto',
  showPhase: 'PITCH',
  hostNames: {
    HOST_A: hosts[0].name,
    HOST_B: hosts[1].name,
  },
};

const testClipDefs = [
  { hostId: 'HOST_A' as const, text: `Ciao a tutti! Oggi parliamo di ${product.name}!`, duration: 5, bgColor: '0x1e3a5f' },
  { hostId: 'HOST_B' as const, text: `${product.name} depura l'acqua direttamente dal rubinetto.`, duration: 6, bgColor: '0x3a1e5f' },
  { hostId: 'HOST_A' as const, text: `Incredibile! E quanto costa? Vediamo l'offerta!`, duration: 4, bgColor: '0x1e3a5f' },
];

async function checkFfmpeg(): Promise<boolean> {
  try {
    await execFileAsync('ffmpeg', ['-version']);
    log.info('FFmpeg trovato');
    return true;
  } catch {
    log.error('FFmpeg NON trovato! Installa con: sudo apt-get install -y ffmpeg');
    return false;
  }
}

async function generateTestClips(): Promise<CompositorClip[]> {
  const testVideoDir = resolve(process.cwd(), 'output', 'test-clips');
  mkdirSync(testVideoDir, { recursive: true });

  const clips: CompositorClip[] = [];

  for (let i = 0; i < testClipDefs.length; i++) {
    const def = testClipDefs[i];
    const hostName = def.hostId === 'HOST_A' ? hosts[0].name : hosts[1].name;
    const videoPath = resolve(testVideoDir, `test_${i + 1}_${def.hostId}.mp4`);

    log.info(`Generazione test clip ${i + 1}: ${hostName} (${def.duration}s)...`);

    await generateTestClip(videoPath, def.duration, {
      width: 720,
      height: 720,
      bgColor: def.bgColor,
      text: hostName,
      fontSize: 56,
    });

    const info = await runFfprobe(videoPath);
    log.info({
      file: videoPath.split('/').pop(),
      duration: info.duration.toFixed(1),
      resolution: `${info.width}x${info.height}`,
    }, `Test clip generato: ${info.width}x${info.height}, ${info.duration.toFixed(1)}s`);

    clips.push({
      hostId: def.hostId,
      videoPath,
      audioPath: videoPath,
      durationSec: def.duration,
      text: def.text,
      index: i + 1,
    });
  }

  return clips;
}

async function main() {
  log.info('=== Test Compositor ===');
  log.info('');

  if (!(await checkFfmpeg())) {
    process.exit(1);
  }

  // Step 1: Genera clip video di test
  log.info('--- Step 1: Generazione clip di test ---');
  const clips = await generateTestClips();
  log.info(`${clips.length} clip di test generati`);
  log.info('');

  // Step 2: Test compositing singolo clip
  log.info('--- Step 2: Compositing singolo clip ---');
  const compositor = createCompositor();
  const singleComposed = await compositor.composeClip(clips[0], overlay, 'side-by-side');

  const singleInfo = await runFfprobe(singleComposed);
  log.info({
    file: singleComposed.split('/').pop(),
    duration: singleInfo.duration.toFixed(1),
    resolution: `${singleInfo.width}x${singleInfo.height}`,
  }, `Clip composto: ${singleInfo.width}x${singleInfo.height}, ${singleInfo.duration.toFixed(1)}s`);
  log.info('');

  // Step 3: Test compositing segmento intero
  log.info('--- Step 3: Compositing segmento (3 clip -> 1 video) ---');
  const segmentId = randomUUID();
  const result = await compositor.composeSegment(clips, overlay, segmentId);

  const segmentInfo = await runFfprobe(result.outputPath);
  log.info('');
  log.info('--- Risultato finale ---');
  log.info({
    file: result.outputPath.split('/').pop(),
    duration: segmentInfo.duration.toFixed(1),
    resolution: `${segmentInfo.width}x${segmentInfo.height}`,
    sizeMB: Math.round(result.fileSizeBytes / 1024 / 1024 * 10) / 10,
    clipCount: result.clipCount,
    compositionTime: Math.round(result.compositionTimeSec),
  }, `Segmento finale: ${segmentInfo.width}x${segmentInfo.height}, ${segmentInfo.duration.toFixed(1)}s, ${Math.round(result.fileSizeBytes / 1024 / 1024 * 10) / 10}MB`);

  log.info('');
  log.info(`Il video composito e in: ${result.outputPath}`);
  log.info('Aprilo con un player video per verificare il layout.');
  log.info('');
  log.info('=== Test completato ===');
}

main().catch(console.error);
