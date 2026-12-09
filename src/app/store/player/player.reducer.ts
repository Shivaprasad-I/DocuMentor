import { createFeature, createReducer, on } from '@ngrx/store';
import { TargetRectPayload } from '../../core/models/bridge.model';
import { ConsequenceReport, MistakeRecord } from '../../core/models/flow.model';
import { BundlesActions } from '../bundles/bundles.actions';
import { PlayerActions, PlayerMode } from './player.actions';

export type PlayerStatus = 'idle' | 'playing' | 'paused_on_error' | 'completed';

export interface ActivityLogItem {
  id: number;
  label: string;
  detail: string;
  kind: 'info' | 'success' | 'warning' | 'error';
  timestamp: number;
}

export interface PlayerState {
  activeFlowId: string | null;
  currentStepIndex: number;
  status: PlayerStatus;
  mode: PlayerMode;
  bridgeReady: boolean;
  iframeRevision: number;
  targetStatus: TargetRectPayload | null;
  activeConsequence: ConsequenceReport | null;
  mistakes: MistakeRecord[];
  activityLog: ActivityLogItem[];
}

const initialState: PlayerState = {
  activeFlowId: null,
  currentStepIndex: 0,
  status: 'idle',
  mode: 'guided',
  bridgeReady: false,
  iframeRevision: 0,
  targetStatus: null,
  activeConsequence: null,
  mistakes: [],
  activityLog: [],
};

let nextLogId = 1;
function appendLog(
  log: ActivityLogItem[],
  label: string,
  detail: string,
  kind: ActivityLogItem['kind'],
): ActivityLogItem[] {
  const entry: ActivityLogItem = {
    id: nextLogId++,
    label,
    detail,
    kind,
    timestamp: Date.now(),
  };
  return [entry, ...log].slice(0, 30);
}

export const playerFeature = createFeature({
  name: 'player',
  reducer: createReducer(
    initialState,
    on(BundlesActions.loadBundleSuccess, (state, { bundle }) => {
      const firstFlowId = bundle.flows[0]?.flowId ?? null;
      return {
        ...state,
        activeFlowId: firstFlowId,
        currentStepIndex: 0,
        status: firstFlowId ? ('playing' as const) : ('idle' as const),
        bridgeReady: false,
        iframeRevision: state.iframeRevision + 1,
        targetStatus: null,
        activeConsequence: null,
        mistakes: [],
        activityLog: appendLog(
          state.activityLog,
          'Bundle Loaded',
          `${bundle.title} (${bundle.flows.length} flow${bundle.flows.length === 1 ? '' : 's'})`,
          'info',
        ),
      };
    }),

    on(PlayerActions.startFlow, (state, { flowId }) => ({
      ...state,
      activeFlowId: flowId,
      currentStepIndex: 0,
      status: 'playing',
      bridgeReady: false,
      iframeRevision: state.iframeRevision + 1,
      targetStatus: null,
      activeConsequence: null,
      mistakes: [],
      activityLog: appendLog(state.activityLog, 'Flow Started', flowId, 'info'),
    })),

    on(PlayerActions.resetFlow, (state) => ({
      ...state,
      currentStepIndex: 0,
      status: state.activeFlowId ? 'playing' : 'idle',
      bridgeReady: false,
      iframeRevision: state.iframeRevision + 1,
      targetStatus: null,
      activeConsequence: null,
      mistakes: [],
      activityLog: appendLog(
        state.activityLog,
        'Flow Reset',
        'Reloaded application to initial state',
        'info',
      ),
    })),

    on(PlayerActions.setMode, (state, { mode }) => ({
      ...state,
      mode,
      activityLog: appendLog(
        state.activityLog,
        'Mode Changed',
        mode === 'guided' ? 'Guided Spotlight Mode' : 'Sandbox (Free-Play) Mode',
        'info',
      ),
    })),

    on(PlayerActions.goToStep, (state, { stepIndex }) => ({
      ...state,
      currentStepIndex: Math.max(0, stepIndex),
      status: 'playing',
      activeConsequence: null,
    })),

    on(PlayerActions.advanceStep, (state) => ({
      ...state,
      currentStepIndex: state.currentStepIndex + 1,
      status: 'playing',
      activeConsequence: null,
      activityLog: appendLog(
        state.activityLog,
        'Step Completed',
        `Advanced to step ${state.currentStepIndex + 2}`,
        'success',
      ),
    })),

    on(PlayerActions.flowCompleted, (state) => ({
      ...state,
      status: 'completed',
      activeConsequence: null,
      targetStatus: null,
      activityLog: appendLog(
        state.activityLog,
        'Flow Completed',
        `Finished with ${state.mistakes.length} recorded mistake(s)`,
        'success',
      ),
    })),

    on(PlayerActions.bridgeReady, (state) => ({
      ...state,
      bridgeReady: true,
      activityLog: appendLog(
        state.activityLog,
        'Bridge Ready',
        'vd-bridge attached inside application iframe',
        'info',
      ),
    })),

    on(PlayerActions.bridgeTargetRectUpdated, (state, { targetStatus }) => ({
      ...state,
      targetStatus,
    })),

    on(PlayerActions.validationFailed, (state, { consequence }) => ({
      ...state,
      status: 'paused_on_error',
      activeConsequence: consequence,
      mistakes: [
        ...state.mistakes,
        {
          stepId: consequence.stepId,
          stepTitle: consequence.stepTitle,
          kind: 'validation',
          summary: consequence.violations.map((v) => v.message).join(' | '),
          timestamp: Date.now(),
        },
      ],
      activityLog: appendLog(
        state.activityLog,
        'Validation Caught',
        `${consequence.violations.length} missed requirement(s) on "${consequence.stepTitle}"`,
        'error',
      ),
    })),

    on(PlayerActions.offPathClicked, (state, { clickedSelector, expectedTitle }) => ({
      ...state,
      activityLog: appendLog(
        state.activityLog,
        'Free Exploration',
        `Clicked ${clickedSelector} (next step: ${expectedTitle})`,
        'info',
      ),
    })),

    on(PlayerActions.dismissConsequenceToFix, (state) => ({
      ...state,
      status: 'playing',
      activeConsequence: null,
    })),

    on(PlayerActions.continuePastConsequence, (state) => ({
      ...state,
      status: 'playing',
      activeConsequence: null,
    })),
  ),
});
