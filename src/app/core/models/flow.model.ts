export type ValidationRuleType = 'required' | 'min' | 'max' | 'pattern';

export interface StepValidationRule {
  field: string;
  label: string;
  rule: ValidationRuleType;
  value?: number | string;
  message: string;
  consequence: string;
}

export interface TableValidationRule {
  table: string;
  label: string;
  minRows?: number;
  emptyMessage?: string;
  emptyConsequence?: string;
  rowRules?: StepValidationRule[];
}

export interface StepMoreInfoItem {
  id: string;
  title: string;
  target: string;
  targetText?: string;
  targetLabel?: string;
  targetFallbacks?: string[];
  description: string;
}

export interface FlowStep {
  id: string;
  title: string;
  target: string;
  targetText?: string;
  targetLabel?: string;
  targetFallbacks?: string[];
  instruction?: string | null;
  moreInfo?: StepMoreInfoItem[];
  advanceOn: 'click' | 'submit';
  waitForVisible?: boolean;
  validations?: StepValidationRule[];
  tableValidations?: TableValidationRule[];
}

export interface FlowDefinition {
  flowId: string;
  title: string;
  description?: string;
  framework?: string;
  steps: FlowStep[];
}

export interface ValidationViolation {
  field: string;
  label: string;
  message: string;
  consequence: string;
  source: 'instruction' | 'application';
}

export interface ConsequenceReport {
  stepId: string;
  stepTitle: string;
  violations: ValidationViolation[];
}

export interface MistakeRecord {
  stepId: string;
  stepTitle: string;
  kind: 'validation' | 'wrong-target';
  summary: string;
  timestamp: number;
}
