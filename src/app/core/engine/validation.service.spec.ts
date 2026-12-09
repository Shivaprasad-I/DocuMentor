import { ValidationService } from './validation.service';
import { FlowStep } from '../models/flow.model';

describe('ValidationService', () => {
  const service = new ValidationService();

  const poStep: FlowStep = {
    id: 'save-po',
    title: 'Save Purchase Order',
    target: '[data-id="po-save-btn"]',
    advanceOn: 'click',
    validations: [
      {
        field: 'po-vendor',
        label: 'Vendor',
        rule: 'required',
        message: 'Vendor is required',
        consequence: 'PO cannot route for approval.',
      },
      {
        field: 'po-qty',
        label: 'Quantity',
        rule: 'min',
        value: 1,
        message: 'Quantity must be at least 1',
        consequence: 'Zero quantity blocks replenishment.',
      },
    ],
  };

  it('returns violations with consequences when required or min rules fail', () => {
    const violations = service.evaluateStep(
      poStep,
      {
        'po-vendor': { key: 'po-vendor', selector: '[data-id="po-vendor"]', value: '' },
        'po-qty': { key: 'po-qty', selector: '[data-id="po-qty"]', value: '0' },
      },
      [],
    );

    expect(violations.length).toBe(2);
    expect(violations[0].label).toBe('Vendor');
    expect(violations[0].consequence).toContain('approval');
    expect(violations[1].label).toBe('Quantity');
  });

  it('passes when all rules are satisfied and no app errors exist', () => {
    const violations = service.evaluateStep(
      poStep,
      {
        'po-vendor': {
          key: 'po-vendor',
          selector: '[data-id="po-vendor"]',
          value: 'Apex Supply Co.',
        },
        'po-qty': { key: 'po-qty', selector: '[data-id="po-qty"]', value: '10' },
      },
      [],
    );

    expect(violations).toEqual([]);
  });

  it('merges application-level validation errors not already covered', () => {
    const violations = service.evaluateStep(
      poStep,
      {
        'po-vendor': {
          key: 'po-vendor',
          selector: '[data-id="po-vendor"]',
          value: 'Apex Supply Co.',
        },
        'po-qty': { key: 'po-qty', selector: '[data-id="po-qty"]', value: '5' },
      },
      [{ field: 'po-notes', message: 'Notes too long' }],
    );

    expect(violations.length).toBe(1);
    expect(violations[0].source).toBe('application');
    expect(violations[0].field).toBe('[data-id="po-notes"]');
  });

  describe('tableValidations', () => {
    const tableStep: FlowStep = {
      id: 'save-table-po',
      title: 'Save PO',
      target: '[data-id="po-save-btn"]',
      advanceOn: 'click',
      tableValidations: [
        {
          table: 'po-lines',
          label: 'Order Line Items',
          minRows: 1,
          emptyMessage: 'At least one item is required.',
          emptyConsequence: 'Empty PO cannot be approved.',
          rowRules: [
            {
              field: 'item',
              label: 'Item',
              rule: 'required',
              message: 'Item is required.',
              consequence: 'Warehouse cannot receive unknown SKU.',
            },
            {
              field: 'qty',
              label: 'Qty',
              rule: 'min',
              value: 1,
              message: 'Qty must be >= 1.',
              consequence: 'Zero qty blocks stock replenishment.',
            },
          ],
        },
      ],
    };

    it('reports empty table violation when minRows is not met', () => {
      const violations = service.evaluateStep(tableStep, {}, [], {
        'po-lines': [],
      });

      expect(violations.length).toBe(1);
      expect(violations[0].field).toBe('[data-table-group="po-lines"]');
      expect(violations[0].message).toBe('At least one item is required.');
    });

    it('validates every row independently and targets exact broken cells', () => {
      const violations = service.evaluateStep(tableStep, {}, [], {
        'po-lines': [
          {
            item: {
              key: 'item',
              selector: '[data-table-group="po-lines"] [data-row]:nth-child(1) [data-field="item"]',
              value: 'Scanner',
            },
            qty: {
              key: 'qty',
              selector: '[data-table-group="po-lines"] [data-row]:nth-child(1) [data-field="qty"]',
              value: '4',
            },
          },
          {
            item: {
              key: 'item',
              selector: '[data-table-group="po-lines"] [data-row]:nth-child(2) [data-field="item"]',
              value: '',
            },
            qty: {
              key: 'qty',
              selector: '[data-table-group="po-lines"] [data-row]:nth-child(2) [data-field="qty"]',
              value: '0',
            },
          },
        ],
      });

      expect(violations.length).toBe(2);
      expect(violations[0].label).toBe('Row 2 · Item');
      expect(violations[0].field).toContain(':nth-child(2) [data-field="item"]');
      expect(violations[1].label).toBe('Row 2 · Qty');
      expect(violations[1].field).toContain(':nth-child(2) [data-field="qty"]');
    });
  });
});
