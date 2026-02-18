import type { Utterance, HostId } from '../shared/types.js';

/** Risultato della generazione TTS per una singola utterance */
export interface TtsResult {
  utterance: Utterance;
  audioFilePath: string;         // percorso file audio generato (es. output/audio/seg_xxx_001_HOST_A.mp3)
  durationSec: number;           // durata reale dell'audio in secondi
  fileSizeBytes: number;         // dimensione file in bytes
  generatedAt: number;           // timestamp ms
}

/** Risultato batch per un intero segmento */
export interface TtsBatchResult {
  segmentId: string;
  results: TtsResult[];
  totalDurationSec: number;      // somma durate
  generationTimeSec: number;     // tempo impiegato per generare tutto il batch
}

/** Voice config per un singolo host */
export interface VoiceConfig {
  hostId: HostId;
  voiceId: string;               // ElevenLabs voice ID
  stability: number;
  similarityBoost: number;
  style: number;
}

/** Interfaccia dell'adapter TTS */
export interface TtsAdapter {
  /** Genera audio per una singola utterance */
  generateSpeech(utterance: Utterance, segmentId: string, index: number): Promise<TtsResult>;

  /** Genera audio per tutte le utterance di un segmento (in sequenza) */
  generateBatch(utterances: Utterance[], segmentId: string): Promise<TtsBatchResult>;

  /** Ritorna la configurazione voce per un host */
  getVoiceConfig(hostId: HostId): VoiceConfig;
}
