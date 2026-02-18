import { createChildLogger } from '../shared/logger.js';
import type { ShowState, ShowPhase, PhaseConfig, HostProfile } from '../shared/types.js';

const log = createChildLogger('state-machine');

export interface StateMachine {
  getState(): ShowState;
  getCurrentPhase(): ShowPhase;
  getPhaseElapsedSec(now: number): number;
  transitionTo(phase: ShowPhase, now: number): void;
  incrementCycle(): void;
}

export function createStateMachine(
  hosts: HostProfile[],
  phaseConfigs: PhaseConfig[],
  initialPhase?: ShowPhase,
): StateMachine {
  const state: ShowState = {
    currentPhase: initialPhase ?? 'INTRO',
    phaseStartedAt: Date.now(),
    cycleCount: 0,
    hosts,
    phaseConfigs,
  };

  return {
    getState() {
      return state;
    },

    getCurrentPhase() {
      return state.currentPhase;
    },

    getPhaseElapsedSec(now: number) {
      return (now - state.phaseStartedAt) / 1000;
    },

    transitionTo(phase: ShowPhase, now: number) {
      const oldPhase = state.currentPhase;
      const elapsedSec = (now - state.phaseStartedAt) / 1000;
      state.currentPhase = phase;
      state.phaseStartedAt = now;
      log.info(
        { from: oldPhase, to: phase, elapsed: Math.round(elapsedSec * 10) / 10, cycleCount: state.cycleCount },
        'Transizione fase',
      );
    },

    incrementCycle() {
      state.cycleCount++;
    },
  };
}
