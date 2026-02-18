import "dotenv/config";
import { google } from 'googleapis';
import { createServer } from 'http';
import { parse as parseUrl } from 'url';
import { writeFileSync, mkdirSync } from 'fs';
import { resolve } from 'path';
import { createChildLogger } from '../shared/logger.js';

const log = createChildLogger('youtube-auth');

const SCOPES = [
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/youtube',
];

const TOKEN_PATH = resolve(process.cwd(), 'config', 'youtube-tokens.json');

async function main() {
  const clientId = process.env.YOUTUBE_CLIENT_ID;
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
  const redirectUri = process.env.YOUTUBE_REDIRECT_URI || 'http://localhost:3456/oauth2callback';

  if (!clientId || !clientSecret) {
    log.error('Imposta YOUTUBE_CLIENT_ID e YOUTUBE_CLIENT_SECRET nel .env');
    process.exit(1);
  }

  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: SCOPES,
    prompt: 'consent',
  });

  log.info('');
  log.info('=== Autorizzazione YouTube ===');
  log.info('');
  log.info('Apri questo URL nel browser:');
  log.info('');
  log.info(authUrl);
  log.info('');
  log.info('In attesa del callback...');

  return new Promise<void>((resolvePromise, rejectPromise) => {
    const server = createServer(async (req, res) => {
      try {
        const urlParts = parseUrl(req.url || '', true);

        if (urlParts.pathname === '/oauth2callback') {
          const code = urlParts.query.code as string;

          if (!code) {
            res.writeHead(400);
            res.end('Errore: codice di autorizzazione mancante');
            return;
          }

          const { tokens } = await oauth2Client.getToken(code);

          mkdirSync(resolve(process.cwd(), 'config'), { recursive: true });
          writeFileSync(TOKEN_PATH, JSON.stringify(tokens, null, 2));

          log.info('');
          log.info(`Token salvati in: ${TOKEN_PATH}`);
          log.info(`Access token: ${tokens.access_token?.slice(0, 20)}...`);
          log.info(`Refresh token: ${tokens.refresh_token ? 'presente' : 'MANCANTE!'}`);
          log.info(`Scadenza: ${tokens.expiry_date ? new Date(tokens.expiry_date).toISOString() : 'n/a'}`);
          log.info('');
          log.info('Autorizzazione completata! Puoi chiudere il browser.');

          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end('<h1>Autorizzazione completata!</h1><p>Puoi chiudere questa finestra.</p>');

          server.close();
          resolvePromise();
        }
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        log.error({ error: message }, 'Errore durante il callback OAuth');
        res.writeHead(500);
        res.end('Errore interno');
        server.close();
        rejectPromise(error);
      }
    });

    const port = parseInt(new URL(redirectUri).port || '3456', 10);
    server.listen(port, () => {
      log.info(`Server OAuth in ascolto su porta ${port}`);
    });
  });
}

main().catch(console.error);
