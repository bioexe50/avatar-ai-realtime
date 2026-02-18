import type { ProductInfo } from '../../shared/types.js';

export function buildPitchPrompt(product: ProductInfo): string {
  return `FASE: PITCH — Presentazione del prodotto

Genera un dialogo di vendita per ${product.name}. I due host presentano il prodotto con entusiasmo.

LINEE GUIDA:
- Presenta le caratteristiche principali: ${product.features.slice(0, 4).join('; ')}
- L'entertainer fa domande e commenti entusiasti
- L'esperta risponde con dettagli tecnici accessibili
- Menziona il vantaggio ambientale (meno plastica, meno CO2)
- Durata: 4-8 battute totali
- Chiudi invitando a scrivere domande in chat

PREZZO: ${product.priceLabel}
Menziona il prezzo solo se il dialogo lo porta naturalmente.`;
}
