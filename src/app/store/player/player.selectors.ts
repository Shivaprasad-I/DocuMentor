import { createSelector } from '@ngrx/store';
import { bundlesFeature } from '../bundles/bundles.reducer';
import { playerFeature } from './player.reducer';

export const selectActiveFlow = createSelector(
  bundlesFeature.selectActiveBundle,
  playerFeature.selectActiveFlowId,
  (bundle, activeFlowId) => {
    if (!bundle || !activeFlowId) return null;
    return bundle.flows.find((f) => f.flowId === activeFlowId) ?? null;
  },
);

export const selectCurrentStep = createSelector(
  selectActiveFlow,
  playerFeature.selectCurrentStepIndex,
  playerFeature.selectStatus,
  (flow, stepIndex, status) => {
    if (!flow || status === 'completed' || status === 'idle') return null;
    return flow.steps[stepIndex] ?? null;
  },
);

export const selectTotalSteps = createSelector(
  selectActiveFlow,
  (flow) => flow?.steps.length ?? 0,
);

export const selectProgressPercent = createSelector(
  selectTotalSteps,
  playerFeature.selectCurrentStepIndex,
  playerFeature.selectStatus,
  (total, index, status) => {
    if (total === 0) return 0;
    if (status === 'completed') return 100;
    return Math.round((index / total) * 100);
  },
);
