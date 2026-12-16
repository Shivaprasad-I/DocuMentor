export interface DomRectDto {
  top: number;
  left: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

export interface FormFieldSnapshot {
  key: string;
  selector: string;
  value: string | boolean;
  validityMessage?: string;
}

export type TableRowSnapshot = Record<string, FormFieldSnapshot>;

export interface TargetRectPayload {
  selector: string;
  found: boolean;
  visible: boolean;
  needsScroll: boolean;
  scrollDirection: 'up' | 'down' | 'left' | 'right' | null;
  targetRect: DomRectDto | null;
  scrollContainerRect: DomRectDto | null;
}

export interface BridgeUserActionEvent {
  eventType: 'click' | 'submit';
  targetSelector: string;
  matchedTargetSelector: string | null;
  targetDataId: string | null;
  targetClasses: string[];
  isFormControl?: boolean;
  isFormInteraction?: boolean;
  formSnapshot: Record<string, FormFieldSnapshot>;
  tableGroups?: Record<string, TableRowSnapshot[]>;
  appErrors: Array<{ field: string; message: string }>;
}

export interface BridgeErrorDetail {
  selector: string;
  label: string;
  message: string;
  consequence: string;
}

export interface PickedElementPayload {
  target: string;
  targetText?: string;
  targetLabel?: string;
  targetFallbacks?: string[];
  previewLabel: string;
  matchCount: number;
  advanceOn: 'click' | 'submit';
  framework?: string;
}

export type HostToBridgeCommand =
    | {
      type: 'VD_SET_TARGET';
      selector: string | null;
      stepTarget?: string | null;
      targetText?: string;
      targetLabel?: string;
      targetFallbacks?: string[];
      stepTitle?: string;
      stepInstruction?: string | null;
      stepIndex?: number;
      totalSteps?: number;
      highlightColor?: string;
      hasValidation?: boolean;
      fieldSelectors?: string[];
      tableSelectors?: Array<{
        groupKey: string;
        rowSelector: string;
        fieldSelectors: Array<{ key: string; selector: string }>;
      }>;
    }
  | { type: 'VD_SET_TRAINING_MODE'; enabled: boolean }
  | { type: 'VD_ACTION_VERDICT'; valid: boolean }
  | { type: 'VD_HIGHLIGHT_ERRORS'; errors: BridgeErrorDetail[] }
  | { type: 'VD_CLEAR_ERRORS' }
  | {
      type: 'VD_SCROLL_TO_TARGET';
      selector: string;
      targetText?: string;
      targetLabel?: string;
      targetFallbacks?: string[];
    }
  | { type: 'VD_START_PICKER' }
  | { type: 'VD_STOP_PICKER' }
  | {
      type: 'VD_PREVIEW_TARGET';
      selector: string | null;
      targetText?: string;
      targetLabel?: string;
      targetFallbacks?: string[];
    }
  | {
      type: 'VD_HIGHLIGHT_INFO';
      selector: string | null;
      targetText?: string;
      targetLabel?: string;
      targetFallbacks?: string[];
    };

export type BridgeToHostMessage =
  | { type: 'VD_BRIDGE_READY' }
  | { type: 'VD_TARGET_RECT'; payload: TargetRectPayload }
  | { type: 'VD_USER_ACTION'; payload: BridgeUserActionEvent }
  | { type: 'VD_ELEMENT_PICKED'; payload: PickedElementPayload }
  | { type: 'VD_PICKER_CANCELLED' };
