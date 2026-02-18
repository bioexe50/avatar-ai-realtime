import { createChildLogger } from '../shared/logger.js';
import type { QuestionCandidate } from './types.js';

const log = createChildLogger('scorer');

function jaccardSimilarity(a: string, b: string): number {
  const wordsA = new Set(a.toLowerCase().split(/\s+/).filter(Boolean));
  const wordsB = new Set(b.toLowerCase().split(/\s+/).filter(Boolean));
  if (wordsA.size === 0 && wordsB.size === 0) return 1;
  const union = new Set([...wordsA, ...wordsB]);
  let intersection = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) intersection++;
  }
  return intersection / union.size;
}

export function scoreQuestion(
  candidate: QuestionCandidate,
  productKeywords: string[],
  answeredTexts: string[],
): QuestionCandidate {
  const textLower = candidate.text.toLowerCase();

  // --- relevanceScore ---
  const matchCount = productKeywords.filter((kw) => textLower.includes(kw.toLowerCase())).length;
  let relevanceScore: number;
  if (matchCount === 0) relevanceScore = 0.3;
  else if (matchCount === 1) relevanceScore = 0.5;
  else if (matchCount === 2) relevanceScore = 0.7;
  else relevanceScore = 0.9;

  if (textLower.includes('multiwater')) {
    relevanceScore = Math.min(1.0, relevanceScore + 0.1);
  }

  // --- noveltyScore ---
  let noveltyScore: number;
  if (answeredTexts.length === 0) {
    noveltyScore = 1.0;
  } else {
    let maxSim = 0;
    for (const answered of answeredTexts) {
      const sim = jaccardSimilarity(candidate.text, answered);
      if (sim > maxSim) maxSim = sim;
    }
    if (maxSim > 0.6) noveltyScore = 0.2;
    else if (maxSim >= 0.3) noveltyScore = 0.5;
    else noveltyScore = 0.9;
  }

  // --- utilityScore ---
  const len = candidate.text.length;
  let utilityScore: number;
  if (len < 15) utilityScore = 0.3;
  else if (len <= 50) utilityScore = 0.7;
  else if (len <= 100) utilityScore = 0.9;
  else utilityScore = 0.6;

  if (candidate.text.includes('?')) {
    utilityScore = Math.min(1.0, utilityScore + 0.1);
  }

  // --- combinedScore ---
  const combinedScore = Math.round((relevanceScore * 0.5 + noveltyScore * 0.3 + utilityScore * 0.2) * 1000) / 1000;

  log.debug(
    { id: candidate.id, combinedScore, relevanceScore, noveltyScore, utilityScore },
    'Domanda scorata',
  );

  return {
    ...candidate,
    relevanceScore,
    noveltyScore,
    utilityScore,
    combinedScore,
  };
}
