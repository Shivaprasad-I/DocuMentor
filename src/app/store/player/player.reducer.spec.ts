import { AppBundle } from '../../core/models/bundle.model';
import { BundlesActions } from '../bundles/bundles.actions';
import { PlayerActions } from './player.actions';
import { playerFeature } from './player.reducer';

describe('playerFeature reducer', () => {
  const sampleBundle: AppBundle = {
    id: 'erp',
    title: 'Acme ERP',
    source: 'static',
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

  it('defaults activeFlowId to null when a bundle loads and starts on startFlow', () => {
    const initial = playerFeature.reducer(undefined, { type: '@@INIT' });
    const loaded = playerFeature.reducer(
      initial,
      BundlesActions.loadBundleSuccess({ bundle: sampleBundle }),
    );

    expect(loaded.activeFlowId).toBeNull();
    expect(loaded.status).toBe('idle');

    const started = playerFeature.reducer(
      loaded,
      PlayerActions.startFlow({ flowId: 'create-po' }),
    );

    expect(started.activeFlowId).toBe('create-po');
    expect(started.status).toBe('playing');
    expect(started.currentStepIndex).toBe(0);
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
