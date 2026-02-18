import type { ProductInfo } from '../../shared/types.js';

export function buildDemoPrompt(product: ProductInfo): string {
  return `FASE: DEMO — Dimostrazione tecnica

Genera un dialogo dove l'esperta spiega come funziona ${product.name} nel dettaglio.

LINEE GUIDA:
- Focus su aspetti tecnici: filtro a carboni attivi con ioni d'argento, ricarica dall'alto, erogazione a dosi/continuo
- L'esperta guida la spiegazione
- L'entertainer fa domande che il pubblico farebbe ("ma praticamente come funziona?", "e se non ho l'allaccio?")
- Menziona le dimensioni compatte (23x48x47 cm)
- Parla dei pannelli colorati intercambiabili
- Durata: 4-8 battute totali

NON fare claim medici sull'acqua filtrata.`;
}
