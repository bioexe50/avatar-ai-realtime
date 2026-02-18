import { randomUUID } from 'crypto';
import { createChildLogger } from '../shared/logger.js';
import { createStateMachine } from './state-machine.js';
import { evaluateTransitions } from './transition-rules.js';
import type { StateMachine } from './state-machine.js';
import type { QueueInfo } from './transition-rules.js';
import type { Segment, ShowPhase, PhaseConfig, HostProfile, HostId, ShowState } from '../shared/types.js';

const log = createChildLogger('show-director');

export interface ShowDirector {
  tick(now: number, queueInfo: QueueInfo): Segment | null;
  getCurrentPhase(): ShowPhase;
  getState(): ShowState;
  forceTransition(phase: ShowPhase, now: number): Segment;
}

function determineAssignment(phase: ShowPhase): HostId | 'BOTH' {
  switch (phase) {
    case 'DEMO':
      return 'HOST_B';
    case 'CLOSE':
      return 'HOST_A';
    default:
      return 'BOTH';
  }
}

export function createShowDirector(
  hosts: HostProfile[],
  phaseConfigs: PhaseConfig[],
): ShowDirector {
  const sm: StateMachine = createStateMachine(hosts, phaseConfigs);

  function getPhaseConfig(phase: ShowPhase): PhaseConfig {
    return phaseConfigs.find((c) => c.phase === phase)!;
  }

  function buildSegment(targetPhase: ShowPhase): Segment {
    return {
      id: randomUUID(),
      type: 'SCRIPT',
      phase: targetPhase,
      assignedTo: determineAssignment(targetPhase),
      payload: {},
    };
  }

  return {
    tick(now: number, queueInfo: QueueInfo): Segment | null {
      const elapsedSec = sm.getPhaseElapsedSec(now);
      const currentPhase = sm.getCurrentPhase();
      const config = getPhaseConfig(currentPhase);
      const result = evaluateTransitions(config, elapsedSec, queueInfo);

      if (!result.shouldTransition) return null;

      const targetPhase = result.triggeredBy === 'QUEUE_THRESHOLD' ? 'QNA' : config.nextPhase;

      if (targetPhase === 'PITCH' && currentPhase === 'CLOSE') {
        sm.incrementCycle();
      }

      const oldPhase = currentPhase;
      sm.transitionTo(targetPhase, now);

      const segment = buildSegment(targetPhase);

      log.info(
        {
          from: oldPhase,
          to: targetPhase,
          triggeredBy: result.triggeredBy,
          reason: result.reason,
          cycleCount: sm.getState().cycleCount,
          segmentId: segment.id,
          assignedTo: segment.assignedTo,
        },
        `Fase cambiata: ${oldPhase} → ${targetPhase}`,
      );

      return segment;
    },

    getCurrentPhase() {
      return sm.getCurrentPhase();
    },

    getState() {
      return sm.getState();
    },

    forceTransition(phase: ShowPhase, now: number): Segment {
      log.warn({ phase }, 'Transizione forzata');
      sm.transitionTo(phase, now);
      return buildSegment(phase);
    },
  };
}
