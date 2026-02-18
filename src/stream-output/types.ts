export type StreamOutputMode = 'file' | 'rtmp';
export type StreamStatus = 'idle' | 'starting' | 'standby' | 'playing' | 'error' | 'stopped';

export interface StreamConfig {
  mode: StreamOutputMode;
  rtmpUrl: string;           // es. rtmp://a.rtmp.youtube.com/live2
  streamKey: string;         // chiave stream YouTube
  outputFile: string;        // percorso file per mode=file
  videoBitrate: string;      // es. "2500k"
  audioBitrate: string;      // es. "128k"
  fps: number;
  resolution: string;        // es. "1280x720"
  preset: string;            // x264 preset
  standbyDurationSec: number;
}

export interface StreamState {
  status: StreamStatus;
  startedAt: number | null;
  segmentsPlayed: number;
  currentSegment: string | null;   // path del segmento in riproduzione
  queueSize: number;
  totalBytesSent: number;
  errors: string[];
  uptimeSeconds: number;
}

export interface StreamOutput {
  // Ciclo di vita
  start(): Promise<void>;
  stop(): Promise<void>;

  // Segmenti
  enqueueSegment(videoPath: string): void;

  // Stato
  getState(): StreamState;
  getStatus(): StreamStatus;

  // Eventi (callback)
  onStatusChange(callback: (status: StreamStatus) => void): void;
  onSegmentStart(callback: (path: string) => void): void;
  onSegmentEnd(callback: (path: string) => void): void;
  onError(callback: (error: string) => void): void;
}
