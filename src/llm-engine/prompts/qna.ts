import type { QuestionCandidate } from '../../shared/types.js';

export function buildQnaPrompt(questions: QuestionCandidate[]): string {
  if (questions.length === 0) {
    return `FASE: Q&A — Domande dal pubblico

Non ci sono domande in coda. Genera un breve dialogo dove i due host invitano il pubblico a fare domande.

LINEE GUIDA:
- L'entertainer incoraggia le domande con entusiasmo
- L'esperta anticipa le domande più frequenti
- Durata: 2-4 battute totali`;
  }

  const questionsList = questions
    .map((q, i) => `${i + 1}. ${q.username} chiede: "${q.text}"`)
    .join('\n');

  return `FASE: Q&A — Domande dal pubblico

Ci sono ${questions.length} domande dal pubblico. Rispondi a TUTTE citando gli username.

DOMANDE:
${questionsList}

LINEE GUIDA:
- L'entertainer LEGGE ogni domanda citando il nome: "Senti Giulia, ${questions[0].username} ci chiede..."
- L'esperta RISPONDE con competenza e chiarezza
- Se più domande sono simili, raggruppale: "${questions[0].username} e altri chiedono..."
- Ogni risposta deve essere accurata secondo i dati prodotto — non inventare
- Se una domanda riguarda qualcosa non presente nei dati, dì onestamente che verificherete e risponderete
- Durata: 2-3 battute per domanda, totale 4-8 battute
- Chiudi ringraziando chi ha scritto e invitando altre domande

IMPORTANTE: Cita SEMPRE gli username reali. Mai ignorare chi ha fatto la domanda.`;
}
