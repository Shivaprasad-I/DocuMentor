import { Injectable } from '@angular/core';
import {
  FormFieldSnapshot,
  TableRowSnapshot,
} from '../models/bridge.model';
import {
  FlowStep,
  StepValidationRule,
  ValidationViolation,
} from '../models/flow.model';

@Injectable({ providedIn: 'root' })
export class ValidationService {
  evaluateStep(
    step: FlowStep,
    formSnapshot: Record<string, FormFieldSnapshot>,
    appErrors: Array<{ field: string; message: string }>,
    tableGroups: Record<string, TableRowSnapshot[]> = {},
  ): ValidationViolation[] {
    const violations: ValidationViolation[] = [];
    const rules = step.validations ?? [];

    for (const rule of rules) {
      const snapshot = this.resolveFieldSnapshot(rule.field, formSnapshot);
      const passed = this.evaluateRule(rule, snapshot?.value);
      if (!passed) {
        violations.push({
          field: snapshot?.selector ?? this.toSelector(rule.field),
          label: rule.label,
          message: rule.message,
          consequence: rule.consequence,
          source: 'instruction',
        });
      }
    }

    for (const tableRule of step.tableValidations ?? []) {
      const rows = tableGroups[tableRule.table] ?? [];
      const minRows = tableRule.minRows ?? 0;

      if (rows.length < minRows) {
        violations.push({
          field: `[data-table-group="${tableRule.table}"]`,
          label: tableRule.label,
          message:
            tableRule.emptyMessage ??
            `At least ${minRows} row(s) are required in ${tableRule.label}.`,
          consequence:
            tableRule.emptyConsequence ??
            'Submitting without line items leaves the transaction empty.',
          source: 'instruction',
        });
      }

      const rowRules = tableRule.rowRules ?? [];
      rows.forEach((rowSnapshot, index) => {
        for (const rule of rowRules) {
          const cell = this.resolveFieldSnapshot(rule.field, rowSnapshot);
          const passed = this.evaluateRule(rule, cell?.value);
          if (!passed) {
            violations.push({
              field:
                cell?.selector ??
                `[data-table-group="${tableRule.table}"] [data-row]:nth-child(${index + 1})`,
              label: `Row ${index + 1} · ${rule.label}`,
              message: rule.message,
              consequence: rule.consequence,
              source: 'instruction',
            });
          }
        }
      });
    }

    // Merge built-in application.html errors if not already covered by an instruction rule
    for (const appErr of appErrors) {
      const selector = this.toSelector(appErr.field);
      const alreadyReported = violations.some(
        (v) => v.field === selector || v.field === appErr.field,
      );
      if (!alreadyReported) {
        violations.push({
          field: selector,
          label: appErr.field,
          message: appErr.message,
          consequence:
            'The application flagged this field as invalid before continuing.',
          source: 'application',
        });
      }
    }

    return violations;
  }

  private resolveFieldSnapshot(
    fieldKeyOrSelector: string,
    formSnapshot: Record<string, FormFieldSnapshot>,
  ): FormFieldSnapshot | undefined {
    if (formSnapshot[fieldKeyOrSelector]) {
      return formSnapshot[fieldKeyOrSelector];
    }

    const stripped = fieldKeyOrSelector
      .replace(/^\[data-id=["']?/, '')
      .replace(/["']?\]$/, '')
      .replace(/^#/, '');

    return (
      formSnapshot[stripped] ??
      Object.values(formSnapshot).find(
        (entry) => entry.selector === fieldKeyOrSelector || entry.key === stripped,
      )
    );
  }

  private evaluateRule(
    rule: StepValidationRule,
    rawValue: string | boolean | undefined,
  ): boolean {
    const strVal =
      typeof rawValue === 'boolean'
        ? rawValue
          ? 'true'
          : ''
        : String(rawValue ?? '').trim();

    switch (rule.rule) {
      case 'required':
        return strVal.length > 0;
      case 'min': {
        const num = Number(strVal);
        const min = Number(rule.value ?? 0);
        return strVal.length > 0 && !Number.isNaN(num) && num >= min;
      }
      case 'max': {
        const num = Number(strVal);
        const max = Number(rule.value ?? 0);
        return strVal.length > 0 && !Number.isNaN(num) && num <= max;
      }
      case 'pattern': {
        if (!rule.value) return true;
        const regex = new RegExp(String(rule.value));
        return regex.test(strVal);
      }
      default:
        return true;
    }
  }

  private toSelector(field: string): string {
    if (
      field.startsWith('[') ||
      field.startsWith('#') ||
      field.startsWith('.')
    ) {
      return field;
    }
    return `[data-id="${field}"]`;
  }
}
