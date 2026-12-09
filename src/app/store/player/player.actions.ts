import { createActionGroup, emptyProps, props } from '@ngrx/store';
import {
  BridgeUserActionEvent,
  TargetRectPayload,
} from '../../core/models/bridge.model';
import { ConsequenceReport } from '../../core/models/flow.model';

export type PlayerMode = 'guided' | 'sandbox';

export const PlayerActions = createActionGroup({
  source: 'Player',
  events: {
    'Start Flow': props<{ flowId: string }>(),
    'Reset Flow': emptyProps(),
    'Set Mode': props<{ mode: PlayerMode }>(),
    'Go To Step': props<{ stepIndex: number }>(),
    'Advance Step': emptyProps(),
    'Flow Completed': emptyProps(),

    'Bridge Ready': emptyProps(),
    'Bridge Target Rect Updated': props<{ targetStatus: TargetRectPayload }>(),
    'Bridge Action Received': props<{ event: BridgeUserActionEvent }>(),

    'Validation Failed': props<{ consequence: ConsequenceReport }>(),
    'Off Path Clicked': props<{ clickedSelector: string; expectedTitle: string }>(),
    'Dismiss Consequence To Fix': emptyProps(),
    'Continue Past Consequence': emptyProps(),
    'Scroll To Target Requested': emptyProps(),
  },
});
