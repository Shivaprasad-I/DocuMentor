import { AppBundle } from '../../core/models/bundle.model';
import { BundlesActions } from '../bundles/bundles.actions';
import { PlayerActions } from './player.actions';
import { playerFeature } from './player.reducer';

describe('playerFeature reducer', () => {
  const sampleBundle: AppBundle = {
    id: 'erp',
    title: 'Acme ERP',
    source: 'static',
    html: '<button data-id="a">A</button>',
    css: '',
    js: '',
    flows: [
      {
        flowId: 'create-po',
        title: 'Create PO',
        steps: [
          {
            id: 'step-1',
            title: 'Step 1',
            target: '[data-id="a"]',
            advanceOn: 'click',
          },
          {
            id: 'step-2',
            title: 'Step 2',
            target: '[data-id="b"]',
            advanceOn: 'click',
          },
        ],
      },
    ],
  };

  it('initializes active flow and playing status when a bundle loads', () => {
    const initial = playerFeature.reducer(undefined, { type: '@@INIT' });
    const next = playerFeature.reducer(
      initial,
      BundlesActions.loadBundleSuccess({ bundle: sampleBundle }),
    );

    expect(next.activeFlowId).toBe('create-po');
    expect(next.status).toBe('playing');
    expect(next.currentStepIndex).toBe(0);
    expect(next.iframeRevision).toBe(1);
  });

  it('records mistakes and pauses on validation failure', () => {
    const initial = playerFeature.reducer(
      undefined,
      BundlesActions.loadBundleSuccess({ bundle: sampleBundle }),
    );
    const failed = playerFeature.reducer(
      initial,
      PlayerActions.validationFailed({
        consequence: {
          stepId: 'step-2',
          stepTitle: 'Save PO',
          violations: [
            {
              field: '[data-id="po-vendor"]',
              label: 'Vendor',
              message: 'Missing vendor',
              consequence: 'Cannot route approval',
              source: 'instruction',
            },
          ],
        },
      }),
    );

    expect(failed.status).toBe('paused_on_error');
    expect(failed.mistakes.length).toBe(1);
    expect(failed.activeConsequence?.stepTitle).toBe('Save PO');
  });

  it('completes flow cleanly on flowCompleted', () => {
    const initial = playerFeature.reducer(
      undefined,
      BundlesActions.loadBundleSuccess({ bundle: sampleBundle }),
    );
    const done = playerFeature.reducer(initial, PlayerActions.flowCompleted());

    expect(done.status).toBe('completed');
    expect(done.activeConsequence).toBeNull();
  });
});
