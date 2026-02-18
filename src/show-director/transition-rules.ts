import { createChildLogger } from '../shared/logger.js';
import type { PhaseConfig, ShowPhase } from '../shared/types.js';

const log = createChildLogger('transition-rules');

export interface QueueInfo {
  size: number;
  topScore: number;
  aboveThreshold: number;
}

export interface TransitionResult {
  shouldTransition: boolean;
  triggeredBy: 'TIMER' | 'QUEUE_THRESHOLD' | 'MANUAL' | null;
  targetPhase: ShowPhase;
  reason: string;
}

export function evaluateTransitions(
  phaseConfig: PhaseConfig,
  elapsedSec: number,
  queueInfo: QueueInfo,
): TransitionResult {
  const noTransition: TransitionResult = {
    shouldTransition: false,
    triggeredBy: null,
    targetPhase: phaseConfig.nextPhase,
    reason: '',
  };

  let timerResult: TransitionResult | null = null;
  let queueResult: TransitionResult | null = null;

  for (const rule of phaseConfig.transitionRules) {
    if (rule.type === 'QUEUE_THRESHOLD' && phaseConfig.phase !== 'QNA') {
      const minQueueSize = rule.config.minQueueSize ?? 3;
      const minScore = rule.config.minScore ?? 0.7;
      if (queueInfo.aboveThreshold >= minQueueSize) {
        queueResult = {
          shouldTransition: true,
          triggeredBy: 'QUEUE_THRESHOLD',
          targetPhase: 'QNA',
          reason: `${queueInfo.aboveThreshold} domande in coda con score >= ${minScore} (soglia: ${minQueueSize})`,
        };
      }
    }

    if (rule.type === 'TIMER') {
      const durationSec = rule.config.durationSec ?? phaseConfig.defaultDurationSec;
      if (elapsedSec >= durationSec) {
        timerResult = {
          shouldTransition: true,
          triggeredBy: 'TIMER',
          targetPhase: phaseConfig.nextPhase,
          reason: `Timer scaduto dopo ${Math.round(elapsedSec)}s (limite: ${durationSec}s)`,
        };
      }
    }
  }

  // QUEUE_THRESHOLD has priority over TIMER
  const result = queueResult ?? timerResult ?? noTransition;

  if (result.shouldTransition) {
    log.debug(
      { phase: phaseConfig.phase, triggeredBy: result.triggeredBy, reason: result.reason },
      'Valutazione transizione',
    );
  }

  return result;
}
