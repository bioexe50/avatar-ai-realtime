import { mkdirSync, statSync, unlinkSync, copyFileSync, writeFileSync } from 'fs';
import { resolve } from 'path';
import { createChildLogger } from '../shared/logger.js';
import { getEnvOptional } from '../shared/config.js';
import { runFfmpeg, escapeFFmpegText } from './ffmpeg-helpers.js';
import type { Compositor, CompositorClip, CompositorOverlay, CompositorLayout, CompositorResult } from './types.js';
import type { HostId } from '../shared/types.js';

const log = createChildLogger('compositor');
const fontFile = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';

export function createCompositor(): Compositor {
  const outputWidth = parseInt(getEnvOptional('COMPOSITOR_OUTPUT_WIDTH') || '1280', 10);
  const outputHeight = parseInt(getEnvOptional('COMPOSITOR_OUTPUT_HEIGHT') || '720', 10);
  const fps = parseInt(getEnvOptional('COMPOSITOR_FPS') || '30', 10);
  const videoBitrate = getEnvOptional('COMPOSITOR_VIDEO_BITRATE') || '2500k';
  const audioBitrate = getEnvOptional('COMPOSITOR_AUDIO_BITRATE') || '128k';
  const bgColor = getEnvOptional('COMPOSITOR_BACKGROUND_COLOR') || '#1a1a2e';
  const accentColor = getEnvOptional('COMPOSITOR_ACCENT_COLOR') || '#e94560';

  // Dimensioni host nel layout side-by-side
  const hostSize = Math.min(
    Math.floor((outputWidth - 120) / 2),
    Math.floor(outputHeight - 200)
  );

  const hostAX = Math.floor((outputWidth / 2 - hostSize) / 2);
  const hostAY = 30;
  const hostBX = Math.floor(outputWidth / 2 + (outputWidth / 2 - hostSize) / 2);
  const hostBY = 30;

  const tempDir = resolve(process.cwd(), 'output', 'composed', 'temp');
  const outputDir = resolve(process.cwd(), 'output', 'composed');
  mkdirSync(tempDir, { recursive: true });
  mkdirSync(outputDir, { recursive: true });

  async function composeClip(
    clip: CompositorClip,
    overlay: CompositorOverlay,
    _layout: CompositorLayout
  ): Promise<string> {
    const outputPath = resolve(tempDir, `composed_${clip.index.toString().padStart(3, '0')}_${clip.hostId}.mp4`);

    const activeHostId = clip.hostId;
    const inactiveHostId: HostId = activeHostId === 'HOST_A' ? 'HOST_B' : 'HOST_A';
    const activeHostName = overlay.hostNames[activeHostId];
    const inactiveHostName = overlay.hostNames[inactiveHostId];

    const activeX = activeHostId === 'HOST_A' ? hostAX : hostBX;
    const activeY = activeHostId === 'HOST_A' ? hostAY : hostBY;
    const inactiveX = activeHostId === 'HOST_A' ? hostBX : hostAX;
    const inactiveY = activeHostId === 'HOST_A' ? hostBY : hostAY;

    // Escape testi per FFmpeg
    const productText = escapeFFmpegText(overlay.productName);
    const taglineText = escapeFFmpegText(overlay.productTagline || '');
    const phaseText = escapeFFmpegText(overlay.showPhase);
    const activeNameText = escapeFFmpegText(activeHostName);
    const inactiveNameText = escapeFFmpegText(inactiveHostName);

    const lowerThirdText = taglineText
      ? `${productText} - ${taglineText}`
      : productText;

    const bgColorHex = bgColor.replace('#', '0x');
    const accentColorHex = accentColor.replace('#', '');

    // Safe border coordinates
    const borderX = Math.max(0, activeX - 2);
    const borderY = Math.max(0, activeY - 2);

    const filterComplex = [
      // [bg] Sfondo colorato
      `color=c=${bgColorHex}:s=${outputWidth}x${outputHeight}:r=${fps}[bg]`,

      // [active] Scala video host attivo
      `[0:v]scale=${hostSize}:${hostSize}:force_original_aspect_ratio=decrease,pad=${hostSize}:${hostSize}:(ow-iw)/2:(oh-ih)/2:color=${bgColorHex},setsar=1[active]`,

      // Overlay host attivo sullo sfondo
      `[bg][active]overlay=${activeX}:${activeY}[with_active]`,

      // Placeholder host inattivo (box scuro con nome)
      `[with_active]drawbox=x=${inactiveX}:y=${inactiveY}:w=${hostSize}:h=${hostSize}:color=0x2d2d44:t=fill[with_inactive_box]`,

      // Nome host inattivo centrato nel box
      `[with_inactive_box]drawtext=text='${inactiveNameText}':fontfile=${fontFile}:fontsize=36:fontcolor=gray:x=${inactiveX}+(${hostSize}-text_w)/2:y=${inactiveY}+(${hostSize}-text_h)/2:shadowcolor=black:shadowx=1:shadowy=1[with_names]`,

      // Bordo host attivo (accento)
      `[with_names]drawbox=x=${borderX}:y=${borderY}:w=${hostSize + 4}:h=${hostSize + 4}:color=0x${accentColorHex}:t=3[with_border]`,

      // Nome host attivo sotto il video
      `[with_border]drawtext=text='${activeNameText}':fontfile=${fontFile}:fontsize=24:fontcolor=white:x=${activeX}+(${hostSize}-text_w)/2:y=${activeY}+${hostSize}+8:shadowcolor=black:shadowx=1:shadowy=1[with_active_name]`,

      // Lower third bar (sfondo semi-trasparente)
      `[with_active_name]drawbox=x=0:y=${outputHeight - 80}:w=${outputWidth}:h=50:color=black@0.7:t=fill[with_lower_bg]`,

      // Lower third text
      `[with_lower_bg]drawtext=text='${lowerThirdText}':fontfile=${fontFile}:fontsize=22:fontcolor=white:x=(w-text_w)/2:y=${outputHeight - 70}[with_lower]`,

      // Badge fase (angolo in basso a destra)
      `[with_lower]drawtext=text='${phaseText}':fontfile=${fontFile}:fontsize=18:fontcolor=white:x=w-text_w-20:y=${outputHeight - 30}:box=1:boxcolor=0x${accentColorHex}@0.8:boxborderw=6[out]`,
    ].join(';');

    const args = [
      '-y',
      '-i', clip.videoPath,
      '-filter_complex', filterComplex,
      '-map', '[out]',
      '-map', '0:a?',
      '-c:v', 'libx264',
      '-preset', 'fast',
      '-b:v', videoBitrate,
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', audioBitrate,
      '-t', String(clip.durationSec),
      outputPath,
    ];

    log.info(
      { hostId: activeHostId, index: clip.index, duration: clip.durationSec },
      `Compositing clip ${clip.index}: ${activeHostName} parla (${clip.durationSec}s)`
    );

    await runFfmpeg(args, `Compose clip ${clip.index} (${activeHostName})`);

    return outputPath;
  }

  async function composeSegment(
    clips: CompositorClip[],
    overlay: CompositorOverlay,
    segmentId: string
  ): Promise<CompositorResult> {
    const startTime = Date.now();
    const segIdShort = segmentId.slice(0, 8);

    log.info(
      { segmentId: segIdShort, clipCount: clips.length },
      `Compositing segmento: ${clips.length} clip`
    );

    // Step 1: Compone ogni clip individualmente
    const composedPaths: string[] = [];
    for (const clip of clips) {
      const composedPath = await composeClip(clip, overlay, 'side-by-side');
      composedPaths.push(composedPath);
    }

    // Step 2: Concatena tutti i clip composti
    const finalOutputPath = resolve(outputDir, `segment_${segIdShort}.mp4`);

    if (composedPaths.length === 1) {
      copyFileSync(composedPaths[0], finalOutputPath);
    } else {
      const concatListPath = resolve(tempDir, `concat_${segIdShort}.txt`);
      const concatContent = composedPaths
        .map(p => `file '${p}'`)
        .join('\n');
      writeFileSync(concatListPath, concatContent);

      await runFfmpeg([
        '-y',
        '-f', 'concat',
        '-safe', '0',
        '-i', concatListPath,
        '-c', 'copy',
        finalOutputPath,
      ], `Concatena ${composedPaths.length} clip → segmento ${segIdShort}`);
    }

    const compositionTimeSec = (Date.now() - startTime) / 1000;
    const fileSizeBytes = statSync(finalOutputPath).size;
    const totalDurationSec = clips.reduce((sum, c) => sum + c.durationSec, 0);

    // Cleanup temp files
    for (const p of composedPaths) {
      try { unlinkSync(p); } catch { /* ignore */ }
    }

    log.info(
      {
        segmentId: segIdShort,
        clipCount: clips.length,
        totalDurationSec: Math.round(totalDurationSec),
        fileSizeMB: Math.round(fileSizeBytes / 1024 / 1024 * 10) / 10,
        compositionTimeSec: Math.round(compositionTimeSec),
      },
      `Segmento composito: ${Math.round(totalDurationSec)}s, ${Math.round(fileSizeBytes / 1024 / 1024 * 10) / 10}MB in ${Math.round(compositionTimeSec)}s`
    );

    return {
      segmentId,
      outputPath: finalOutputPath,
      durationSec: totalDurationSec,
      fileSizeBytes,
      clipCount: clips.length,
      compositionTimeSec,
    };
  }

  return { composeClip, composeSegment };
}
