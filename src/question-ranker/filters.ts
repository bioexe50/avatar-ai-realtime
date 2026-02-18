import { createChildLogger } from '../shared/logger.js';
import type { ChatMessage } from './types.js';

const log = createChildLogger('filters');

const URL_REGEX = /https?:\/\/|www\./i;
const SPAM_PATTERNS = /clicca qui|seguitemi|comprate|link in bio|www\.|\.com/i;
const INTERROGATIVE_WORDS = /^(come|quanto|quanta|quanti|quante|quando|dove|perché|perche|cosa|quale|quali|chi|che)\b/i;
const QUESTION_PATTERNS = /vorrei sapere|mi dite|potete dire|è possibile|e possibile|si può|si puo|funziona|c'è|c è|avete|esiste|conviene|vale la pena|mi interessa sapere|qualcuno sa/i;

export function isSpam(message: ChatMessage): boolean {
  const { text, username } = message;

  // Contiene URL
  if (URL_REGEX.test(text)) {
    log.debug({ username, reason: 'contiene URL' }, 'Messaggio scartato come spam');
    return true;
  }

  // Tutto maiuscolo E più di 3 esclamativi o interrogativi
  const upper = text.replace(/[^a-zA-ZÀ-ÿ]/g, '');
  if (upper.length > 5 && upper === upper.toUpperCase()) {
    const exclCount = (text.match(/[!?]/g) || []).length;
    if (exclCount > 3) {
      log.debug({ username, reason: 'tutto maiuscolo con troppi esclamativi/interrogativi' }, 'Messaggio scartato come spam');
      return true;
    }
  }

  // Testo > 200 char E contiene ripetizioni di 3+ caratteri uguali consecutivi
  if (text.length > 200 && /(.)\1{2,}/.test(text)) {
    log.debug({ username, reason: 'testo lungo con ripetizioni' }, 'Messaggio scartato come spam');
    return true;
  }

  // Pattern spam
  if (SPAM_PATTERNS.test(text)) {
    log.debug({ username, reason: 'contiene pattern spam' }, 'Messaggio scartato come spam');
    return true;
  }

  return false;
}

export function isQuestion(message: ChatMessage): boolean {
  const { text, username } = message;

  // Lunghezza minima
  if (text.length < 10) return false;

  const trimmed = text.trim();

  // Contiene "?"
  if (trimmed.includes('?')) {
    log.debug({ username, text }, 'Identificata come domanda');
    return true;
  }

  // Inizia con parola interrogativa
  if (INTERROGATIVE_WORDS.test(trimmed)) {
    log.debug({ username, text }, 'Identificata come domanda');
    return true;
  }

  // Contiene pattern di domanda
  if (QUESTION_PATTERNS.test(trimmed)) {
    log.debug({ username, text }, 'Identificata come domanda');
    return true;
  }

  return false;
}
