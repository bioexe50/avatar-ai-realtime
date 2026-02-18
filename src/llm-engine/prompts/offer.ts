import type { ProductInfo, OfferState } from '../../shared/types.js';

export function buildOfferPrompt(product: ProductInfo, offerState: OfferState): string {
  const offerDetails = offerState.isActive
    ? `L'offerta è ATTIVA. ${offerState.remainingSlots ? `Posti rimasti: ${offerState.remainingSlots}.` : ''} ${offerState.expiresAt ? 'A tempo limitato.' : ''}`
    : `Nessuna offerta speciale attiva. Presenta la formula standard.`;

  return `FASE: OFFER — Presentazione dell'offerta

Genera il dialogo dove i due host presentano la formula commerciale di ${product.name}.

DETTAGLI OFFERTA:
- Formula: ${product.priceLabel}
- Garanzie: ${product.guarantees.join('; ')}
- ${offerDetails}
- CTA: ${product.ctaText} — ${product.ctaUrl}

LINEE GUIDA:
- L'entertainer crea urgenza con entusiasmo (ma senza esagerare)
- L'esperta spiega i dettagli della formula: comodato d'uso, manutenzione inclusa, nessun acquisto
- Entrambi spingono la call to action
- Menziona che è un comodato d'uso, non un acquisto
- Durata: 4-8 battute totali

REGOLE: Rispetta i limiti del prodotto. Non promettere sconti. Non menzionare la vendita diretta.`;
}
