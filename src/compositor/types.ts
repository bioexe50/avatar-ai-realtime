import type { HostId } from '../shared/types.js';

/** Layout del compositor */
export type CompositorLayout = 'side-by-side' | 'active-speaker' | 'fullscreen';

/** Configurazione di un singolo clip nel segmento */
export interface CompositorClip {
  hostId: HostId;
  videoPath: string;
  audioPath: string;
  durationSec: number;
  text: string;
  index: number;
}

/** Overlay da mostrare sul video composito */
export interface CompositorOverlay {
  productName: string;
  productTagline?: string;
  showPhase: string;
  hostNames: Record<HostId, string>;
}

/** Risultato compositing di un segmento */
export interface CompositorResult {
  segmentId: string;
  outputPath: string;
  durationSec: number;
  fileSizeBytes: number;
  clipCount: number;
  compositionTimeSec: number;
}

/** Interfaccia del compositor */
export interface Compositor {
  composeClip(clip: CompositorClip, overlay: CompositorOverlay, layout: CompositorLayout): Promise<string>;
  composeSegment(clips: CompositorClip[], overlay: CompositorOverlay, segmentId: string): Promise<CompositorResult>;
}
