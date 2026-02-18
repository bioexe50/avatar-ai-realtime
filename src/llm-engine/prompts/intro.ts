import type { HostProfile } from '../../shared/types.js';

export function buildIntroPrompt(hosts: HostProfile[]): string {
  const hostA = hosts.find(h => h.id === 'HOST_A')!;
  const hostB = hosts.find(h => h.id === 'HOST_B')!;

  return `FASE: INTRO — Apertura della live

Genera il dialogo di apertura della televendita. I due host si presentano e danno il benvenuto al pubblico.

LINEE GUIDA:
- ${hostA.name} apre con energia, saluta il pubblico, crea entusiasmo
- ${hostB.name} si presenta, anticipa di cosa si parlerà
- Invitano a scrivere domande in chat
- Tono: caldo, accogliente, entusiasta ma non forzato
- Durata: 4-6 battute totali

NON menzionare ancora il prezzo. Solo anticipazione del prodotto.`;
}
