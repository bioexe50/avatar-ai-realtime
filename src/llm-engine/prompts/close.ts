export function buildClosePrompt(): string {
  return `FASE: CLOSE — Chiusura del segmento

Genera il dialogo di chiusura di questo ciclo della televendita. Si torna poi al PITCH.

LINEE GUIDA:
- L'entertainer ringrazia il pubblico, ricorda di scrivere domande
- L'esperta fa un breve riepilogo dei punti chiave
- Entrambi anticipano che ci sarà ancora tanto da scoprire
- Tono: caloroso, riconoscente, che lascia voglia di restare
- Durata: 3-5 battute totali

NON dire "arrivederci" o "fine" — la live continua.`;
}
