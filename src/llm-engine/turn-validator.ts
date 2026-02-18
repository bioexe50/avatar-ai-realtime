import { createChildLogger } from '../shared/logger.js';
import type { Utterance, TurnPolicy, HostId } from '../shared/types.js';

const log = createChildLogger('turn-validator');

export function validateUtterances(
  utterances: Utterance[],
  turnPolicy: TurnPolicy
): Utterance[] {
  let validated = [...utterances];

  // 1. Filtra utterance vuote
  validated = validated.filter(u => u.text.trim().length > 0);

  // 2. Tronca se troppe utterance
  if (validated.length > turnPolicy.maxUtterancesPerSegment) {
    log.warn(
      { original: utterances.length, max: turnPolicy.maxUtterancesPerSegment },
      'Troppe utterance, troncate'
    );
    validated = validated.slice(0, turnPolicy.maxUtterancesPerSegment);
  }

  // 3. Tronca parole per utterance
  validated = validated.map(u => {
    const words = u.text.split(/\s+/);
    if (words.length > turnPolicy.maxWordsPerUtterance) {
      log.warn(
        { hostId: u.hostId, words: words.length, max: turnPolicy.maxWordsPerUtterance },
        'Utterance troppo lunga, troncata'
      );
      return { ...u, text: words.slice(0, turnPolicy.maxWordsPerUtterance).join(' ') + '...' };
    }
    return u;
  });

  // 4. Controlla turni consecutivi — se troppi dallo stesso host, inserisci l'altro
  const result: Utterance[] = [];
  let consecutiveCount = 0;
  let lastHostId: HostId | null = null;

  for (const u of validated) {
    if (u.hostId === lastHostId) {
      consecutiveCount++;
      if (consecutiveCount >= turnPolicy.maxConsecutiveTurns) {
        log.warn(
          { hostId: u.hostId, consecutive: consecutiveCount + 1 },
          'Troppi turni consecutivi, utterance spostata'
        );
        // Salta questa utterance (l'LLM ha generato troppi turni consecutivi)
        continue;
      }
    } else {
      consecutiveCount = 0;
    }
    lastHostId = u.hostId;
    result.push(u);
  }

  // 5. Stima durata per ogni utterance (circa 150 parole al minuto = 2.5 parole/sec)
  const withDuration = result.map(u => ({
    ...u,
    estimatedDurationSec: Math.max(2, Math.round(u.text.split(/\s+/).length / 2.5)),
  }));

  log.debug(
    {
      original: utterances.length,
      validated: withDuration.length,
      totalDurationSec: withDuration.reduce((sum, u) => sum + (u.estimatedDurationSec || 0), 0),
    },
    'Utterance validate'
  );

  return withDuration;
}
