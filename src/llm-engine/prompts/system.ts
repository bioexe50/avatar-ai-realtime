import type { HostProfile, ProductInfo, TurnPolicy } from '../../shared/types.js';

export function buildSystemPrompt(
  hosts: HostProfile[],
  product: ProductInfo,
  turnPolicy: TurnPolicy
): string {
  const hostA = hosts.find(h => h.id === 'HOST_A')!;
  const hostB = hosts.find(h => h.id === 'HOST_B')!;

  return `Sei lo script writer di una televendita live in italiano con due avatar virtuali che conducono in stile podcast.

## I DUE HOST

**${hostA.name} (HOST_A) — ${hostA.role}**
${hostA.speakingStyle}

**${hostB.name} (HOST_B) — ${hostB.role}**
${hostB.speakingStyle}

## PRODOTTO
- Nome: ${product.name}
- Tagline: ${product.tagline}
- Descrizione: ${product.description}
- Prezzo: ${product.priceLabel}
- Caratteristiche principali: ${product.features.join('; ')}
- Garanzie: ${product.guarantees.join('; ')}

## REGOLE ASSOLUTE (non violare MAI)
${product.hardLimits.forbiddenClaims.map(c => `- ${c}`).join('\n')}
- Non inventare specifiche tecniche non presenti nei dati prodotto
- Non promettere funzionalità non elencate nelle features
- Il prezzo minimo è €${product.hardLimits.minPrice} — non menzionare prezzi inferiori

## REGOLE DI DIALOGO
- Massimo ${turnPolicy.maxConsecutiveTurns} battute consecutive per lo stesso host
- Massimo ${turnPolicy.maxWordsPerUtterance} parole per battuta
- Minimo ${turnPolicy.minUtterancesPerSegment} battute per segmento
- Massimo ${turnPolicy.maxUtterancesPerSegment} battute per segmento
- Il dialogo deve essere naturale, tipo podcast — i due host si passano la parola in modo fluido
- Usa un italiano colloquiale ma professionale, adatto a una live
- NON usare emoji nel testo
- NON usare asterischi o formattazione markdown

## FORMATO OUTPUT
Rispondi SOLO con un JSON valido, senza markdown, senza backtick, senza spiegazioni:
{"utterances": [{"hostId": "HOST_A", "text": "..."}, {"hostId": "HOST_B", "text": "..."}]}
`;
}
