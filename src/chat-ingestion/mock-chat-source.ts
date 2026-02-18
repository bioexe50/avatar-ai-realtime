import { randomUUID } from 'crypto';
import { createChildLogger } from '../shared/logger.js';
import { getEnv } from '../shared/config.js';
import type { ChatMessage, ChatSource } from './types.js';

const log = createChildLogger('mock-chat');

// ---------- Nomi italiani realistici ----------
const USERNAMES = [
  'Marco_B', 'Anna Rossi', 'GiuseppeNapoli', 'LauraFit', 'Simone87',
  'MammaDi3', 'ChefTony', 'ElenaVerde', 'FrancyMilano', 'Luca_Roma',
  'SaraStyle', 'PaoloVeg', 'ChiaraBio', 'RobertoTech', 'ValentinaK',
  'DavideGym', 'GiuliaLove', 'AndreaSud', 'FedericaEco', 'MatteoChef',
  'AlessiaFit', 'NicolaBar', 'SilviaGreen', 'FabioNord', 'CristinaHome',
  'DanieleRun', 'MartaCook', 'TommasoDJ', 'GretaLife', 'AlessandroP',
  'MonicaRoma', 'EnricoPadova',
];

// ---------- Domande pertinenti (~60%) ----------
const QUESTIONS = [
  'Quanto costa al mese?',
  'Ci sono costi nascosti?',
  'Il canone è fisso?',
  'Ma toglie anche il calcare?',
  'Ogni quanto si cambia il filtro?',
  'Funziona senza allaccio idrico?',
  'Posso metterlo in ufficio?',
  'Che dimensioni ha?',
  'Si può spostare facilmente?',
  "L'acqua frizzante è buona?",
  'Quanta acqua fredda fa?',
  "Ma è meglio dell'acqua in bottiglia?",
  'Cosa succede se si rompe?',
  'La manutenzione è inclusa?',
  'Posso disdire quando voglio?',
  'Come funziona esattamente?',
  'Lo avete anche in bianco?',
  'Dove lo compro?',
  'quanto costa',
  'vorrei sapere se toglie il cloro',
  'mi dite le dimensioni',
  'Ma il Multiwater funziona anche con acqua di pozzo?',
  'Quanti litri di acqua fredda fa al giorno?',
  'Si può collegare direttamente al rubinetto?',
  'Avete un numero verde per assistenza?',
  'Il filtro a carboni attivi dura quanto?',
  'è possibile provarlo prima di comprarlo?',
  'conviene rispetto alle bottiglie di plastica?',
  'qualcuno sa se lo consegnano anche in Sardegna?',
  'vale la pena prendere il Multiwater per una famiglia di 4 persone?',
  'Mi interessa sapere come si ricarica dall alto',
  'ma i pannelli colorati sono inclusi nel prezzo?',
  'si può pagare a rate?',
];

// ---------- Commenti generici (~30%) ----------
const COMMENTS = [
  'Ciao a tutti!',
  'Buonasera!',
  'Eccomi!',
  'Bellissimo!',
  'Wow interessante',
  'Lo voglio!',
  'Grande Luca!',
  'Che bel tempo oggi',
  'Primo!',
  'Saluti da Napoli',
  '👍',
  '❤️',
  'Top!',
  'Bravissimi',
  'Sempre al top ragazzi',
  'Sto guardando dal telefono',
  'Buona serata a tutti',
  'Presente!',
  'Ciao da Palermo!',
  'Bravi continuate così',
];

// ---------- Spam (~10%) ----------
const SPAM = [
  'Guarda questo sito www.spam.com',
  'CLICCA QUI per vincere un iPhone!!!',
  'Comprate il mio corso di trading online',
  'Seguitemi su Instagram @xxxpromozioni',
  'OFFERTA INCREDIBILE!!!! CLICCA ORA!!!!',
  'Link in bio per guadagnare 5000 euro al giorno',
  'www.guadagnafacile.com il miglior sito di sempre',
  'A'.repeat(250),
  'COMPRA COMPRA COMPRA!!!! SUBITO SUBITO!!!!',
  'Visitate il mio canale e iscrivetevi www.miocanale.com',
];

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function generateMessage(questionRatio: number, spamRatio: number): ChatMessage {
  const roll = Math.random();
  let text: string;

  if (roll < spamRatio) {
    text = pickRandom(SPAM);
  } else if (roll < spamRatio + questionRatio) {
    text = pickRandom(QUESTIONS);
  } else {
    text = pickRandom(COMMENTS);
  }

  return {
    id: randomUUID(),
    platform: 'MOCK',
    liveChatId: 'mock-live',
    userId: randomUUID(),
    username: pickRandom(USERNAMES),
    text,
    timestamp: Date.now(),
  };
}

export function createMockChatSource(): ChatSource {
  const intervalMin = Number(getEnv('MOCK_CHAT_INTERVAL_MIN_MS', '2000'));
  const intervalMax = Number(getEnv('MOCK_CHAT_INTERVAL_MAX_MS', '5000'));
  const questionRatio = Number(getEnv('MOCK_CHAT_QUESTION_RATIO', '0.6'));
  const spamRatio = Number(getEnv('MOCK_CHAT_SPAM_RATIO', '0.1'));

  let timer: ReturnType<typeof setTimeout> | null = null;
  let running = false;
  const listeners: Array<(message: ChatMessage) => void> = [];

  function scheduleNext() {
    if (!running) return;
    const delay = intervalMin + Math.random() * (intervalMax - intervalMin);
    timer = setTimeout(() => {
      const message = generateMessage(questionRatio, spamRatio);
      log.info({ id: message.id, username: message.username, text: message.text }, 'Nuovo messaggio');
      for (const cb of listeners) {
        cb(message);
      }
      scheduleNext();
    }, delay);
  }

  return {
    start() {
      running = true;
      log.info('MockChatSource avviata');
      scheduleNext();
    },
    stop() {
      running = false;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      log.info('MockChatSource fermata');
    },
    onMessage(callback) {
      listeners.push(callback);
    },
  };
}
