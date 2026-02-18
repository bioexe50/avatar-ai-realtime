import { createChildLogger } from '../shared/logger.js';
import type { LlmEngine } from './types.js';
import type { Segment, Utterance, LlmContext } from '../shared/types.js';

const log = createChildLogger('mock-llm');

export function createMockLlmEngine(): LlmEngine {
  log.info('MockLlmEngine creato');

  return {
    async generateScript(segment: Segment, context: LlmContext): Promise<Utterance[]> {
      log.info({ phase: segment.phase, assignedTo: segment.assignedTo }, 'Generazione mock script');

      const hostA = context.hosts.find(h => h.id === 'HOST_A')!;
      const hostB = context.hosts.find(h => h.id === 'HOST_B')!;

      switch (segment.phase) {
        case 'INTRO':
          return [
            { hostId: 'HOST_A', text: `Ciao a tutti e benvenuti! Sono ${hostA.name} e questa è una puntata speciale.` },
            { hostId: 'HOST_B', text: `Buonasera a tutti, sono ${hostB.name}. Oggi vi parliamo di qualcosa che cambierà il vostro modo di bere acqua.` },
            { hostId: 'HOST_A', text: `Esatto! Scriveteci le vostre domande in chat, le leggeremo in diretta!` },
          ];

        case 'PITCH':
          return [
            { hostId: 'HOST_A', text: `Allora ${hostB.name}, raccontaci di ${context.product.name}. Cos'è esattamente?` },
            { hostId: 'HOST_B', text: `${context.product.name} è ${context.product.description.slice(0, 100)}. Ed è in comodato d'uso!` },
            { hostId: 'HOST_A', text: `Fantastico! E quanto costa?` },
            { hostId: 'HOST_B', text: `Solo ${context.product.priceLabel}. Manutenzione inclusa, nessun costo nascosto.` },
          ];

        case 'DEMO':
          return [
            { hostId: 'HOST_B', text: `Vi mostro come funziona il filtro a carboni attivi con ioni d'argento. Rimuove cloro, pesticidi, piombo...` },
            { hostId: 'HOST_A', text: `Ma praticamente, devo chiamare un idraulico per installarlo?` },
            { hostId: 'HOST_B', text: `Assolutamente no! Grazie alla ricarica dall'alto puoi posizionarlo ovunque senza allaccio idrico.` },
          ];

        case 'QNA': {
          const questions = segment.payload.questions || [];
          if (questions.length === 0) {
            return [
              { hostId: 'HOST_A', text: `Ragazzi, scriveteci le vostre domande in chat! Siamo qui per voi.` },
              { hostId: 'HOST_B', text: `Sì, qualsiasi dubbio sul prodotto, sull'installazione, sul prezzo... chiedete pure!` },
            ];
          }
          const utterances: Utterance[] = [];
          for (const q of questions.slice(0, 3)) {
            utterances.push({
              hostId: 'HOST_A',
              text: `Senti ${hostB.name}, ${q.username} ci chiede: "${q.text}"`,
            });
            utterances.push({
              hostId: 'HOST_B',
              text: `Ottima domanda ${q.username}! Per quanto riguarda questo aspetto, il ${context.product.name} offre una soluzione completa con manutenzione inclusa.`,
            });
          }
          return utterances;
        }

        case 'OFFER':
          return [
            { hostId: 'HOST_A', text: `Adesso viene il bello! ${hostB.name}, spiegaci come si può avere ${context.product.name}.` },
            { hostId: 'HOST_B', text: `Allora, la formula è semplicissima: ${context.product.priceLabel}. Non dovete comprare nulla!` },
            { hostId: 'HOST_A', text: `Avete capito? Nessun acquisto! Solo il canone mensile e avete tutto incluso.` },
            { hostId: 'HOST_B', text: `Esatto. Manutenzione, assistenza, sostituzione componenti. Per informazioni: ${context.product.ctaText}.` },
          ];

        case 'CLOSE':
          return [
            { hostId: 'HOST_A', text: `Grazie a tutti per essere con noi! Continuate a scrivere in chat, leggiamo tutto.` },
            { hostId: 'HOST_B', text: `Ci sono ancora tante cose da scoprire su ${context.product.name}. Restate con noi!` },
            { hostId: 'HOST_A', text: `Non andate via, tra poco torniamo con altre informazioni e rispondiamo alle vostre domande!` },
          ];

        default:
          return [];
      }
    },
  };
}
