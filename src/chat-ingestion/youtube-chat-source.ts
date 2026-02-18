import { google, youtube_v3 } from 'googleapis';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { createChildLogger } from '../shared/logger.js';
import { getEnv, getEnvOptional } from '../shared/config.js';
import type { ChatSource, ChatMessage } from './types.js';

const log = createChildLogger('youtube-chat');
const TOKEN_PATH = resolve(process.cwd(), 'config', 'youtube-tokens.json');

// ---------- OAuth2 Client ----------

function createAuthClient(): InstanceType<typeof google.auth.OAuth2> {
  const clientId = getEnv('YOUTUBE_CLIENT_ID');
  const clientSecret = getEnv('YOUTUBE_CLIENT_SECRET');
  const redirectUri = getEnvOptional('YOUTUBE_REDIRECT_URI') || 'http://localhost:3456/oauth2callback';

  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);

  if (!existsSync(TOKEN_PATH)) {
    throw new Error(
      `Token YouTube non trovati in ${TOKEN_PATH}. Esegui "pnpm run yt-auth" per autorizzare.`
    );
  }

  const tokens = JSON.parse(readFileSync(TOKEN_PATH, 'utf-8'));
  oauth2Client.setCredentials(tokens);

  oauth2Client.on('tokens', (newTokens) => {
    if (newTokens.refresh_token) {
      const updated = { ...tokens, ...newTokens };
      writeFileSync(TOKEN_PATH, JSON.stringify(updated, null, 2));
      log.info('Token YouTube aggiornati');
    }
  });

  return oauth2Client;
}

// ---------- Helpers ----------

async function getLiveChatId(youtube: youtube_v3.Youtube, videoId: string): Promise<string> {
  log.info({ videoId }, 'Recupero liveChatId dal video...');

  const response = await youtube.videos.list({
    part: ['liveStreamingDetails'],
    id: [videoId],
  });

  const video = response.data.items?.[0];
  if (!video) {
    throw new Error(`Video non trovato: ${videoId}`);
  }

  const liveChatId = video.liveStreamingDetails?.activeLiveChatId;
  if (!liveChatId) {
    throw new Error(
      `Nessuna chat live attiva per il video ${videoId}. ` +
      `Assicurati che il video sia una live attiva con chat abilitata.`
    );
  }

  log.info({ videoId, liveChatId }, `LiveChatId ottenuto: ${liveChatId}`);
  return liveChatId;
}

// ---------- Factory ----------

export function createYouTubeChatSource(): ChatSource & { getStatus(): YouTubeChatStatus } {
  const auth = createAuthClient();
  const youtube = google.youtube({ version: 'v3', auth });

  const videoId = getEnv('YOUTUBE_VIDEO_ID');
  const maxResults = parseInt(getEnvOptional('YOUTUBE_MAX_RESULTS') || '200', 10);
  const pollIntervalOverride = getEnvOptional('YOUTUBE_POLL_INTERVAL_MS');

  let liveChatId: string | null = null;
  let nextPageToken: string | undefined = undefined;
  let pollIntervalMs = 5000;
  let quotaUsed = 0;
  const callbacks: Array<(message: ChatMessage) => void> = [];
  let pollTimer: ReturnType<typeof setTimeout> | null = null;
  let isRunning = false;

  function convertMessage(msg: youtube_v3.Schema$LiveChatMessage): ChatMessage | null {
    const snippet = msg.snippet;
    const author = msg.authorDetails;

    if (!snippet || !author) return null;

    if (snippet.type !== 'textMessageEvent') {
      if (snippet.type === 'superChatEvent' || snippet.type === 'superStickerEvent') {
        log.info({ type: snippet.type, author: author.displayName }, `Evento speciale: ${snippet.type}`);
      }
      return null;
    }

    const text = snippet.textMessageDetails?.messageText || snippet.displayMessage || '';
    if (!text.trim()) return null;

    return {
      id: msg.id || `yt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      platform: 'YOUTUBE',
      liveChatId: liveChatId || '',
      userId: author.channelId || '',
      username: author.displayName || 'Utente YouTube',
      text: text.trim(),
      timestamp: snippet.publishedAt ? new Date(snippet.publishedAt).getTime() : Date.now(),
    };
  }

  async function pollOnce(): Promise<ChatMessage[]> {
    if (!liveChatId) {
      liveChatId = await getLiveChatId(youtube, videoId);
    }

    try {
      const response = await youtube.liveChatMessages.list({
        liveChatId,
        part: ['snippet', 'authorDetails'],
        maxResults,
        pageToken: nextPageToken,
      });

      quotaUsed += 5; // liveChatMessages.list costa ~5 unità

      const data = response.data;
      nextPageToken = data.nextPageToken || undefined;

      if (data.pollingIntervalMillis) {
        pollIntervalMs = pollIntervalOverride
          ? parseInt(pollIntervalOverride, 10)
          : data.pollingIntervalMillis;
      }

      if (data.offlineAt) {
        log.warn({ offlineAt: data.offlineAt }, 'La live è terminata!');
      }

      const messages: ChatMessage[] = [];
      for (const item of data.items || []) {
        const msg = convertMessage(item);
        if (msg) messages.push(msg);
      }

      if (messages.length > 0) {
        log.info(
          { count: messages.length, quotaUsed, pollInterval: pollIntervalMs },
          `Ricevuti ${messages.length} messaggi (quota usata: ${quotaUsed})`
        );
      } else {
        log.debug({ quotaUsed, pollInterval: pollIntervalMs }, 'Nessun nuovo messaggio');
      }

      return messages;
    } catch (error: unknown) {
      const err = error as { response?: { status?: number; data?: { error?: { errors?: Array<{ reason?: string }> } } }; code?: number; message?: string };
      const status = err.response?.status || err.code;
      const reason = err.response?.data?.error?.errors?.[0]?.reason;

      if (status === 403 && reason === 'liveChatEnded') {
        log.warn('La chat live è terminata');
        stop();
        return [];
      }

      if (status === 403 && reason === 'liveChatDisabled') {
        log.error('La chat live è disabilitata per questo video');
        stop();
        return [];
      }

      if (status === 403 && reason === 'quotaExceeded') {
        log.error({ quotaUsed }, 'Quota YouTube API esaurita! Riprova domani.');
        stop();
        return [];
      }

      if (status === 401) {
        log.error('Token scaduto o non valido. Esegui "pnpm run yt-auth" per ri-autorizzare.');
        stop();
        return [];
      }

      log.error({ status, reason, error: err.message }, `Errore YouTube API: ${err.message}`);
      return [];
    }
  }

  function stop() {
    isRunning = false;
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
    log.info({ quotaUsed }, `YouTube Chat Source fermato (quota usata oggi: ${quotaUsed})`);
  }

  async function pollLoop() {
    if (!isRunning) return;

    const messages = await pollOnce();

    for (const msg of messages) {
      for (const cb of callbacks) {
        try { cb(msg); } catch { /* ignore */ }
      }
    }

    if (isRunning) {
      pollTimer = setTimeout(pollLoop, pollIntervalMs);
    }
  }

  return {
    start() {
      if (isRunning) return;
      isRunning = true;
      log.info({ videoId, maxResults }, 'Avvio YouTube Chat Source');
      pollLoop();
    },

    stop,

    onMessage(callback: (message: ChatMessage) => void) {
      callbacks.push(callback);
    },

    getStatus(): YouTubeChatStatus {
      return {
        isRunning,
        videoId,
        liveChatId,
        pollIntervalMs,
        quotaUsed,
        nextPageToken: nextPageToken ? 'set' : 'none',
      };
    },
  };
}

export interface YouTubeChatStatus {
  isRunning: boolean;
  videoId: string;
  liveChatId: string | null;
  pollIntervalMs: number;
  quotaUsed: number;
  nextPageToken: string;
}
