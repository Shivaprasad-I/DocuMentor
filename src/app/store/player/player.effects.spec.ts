import { TestBed } from '@angular/core/testing';
import { provideMockActions } from '@ngrx/effects/testing';
import { Action, Store, provideStore } from '@ngrx/store';
import { Subject, firstValueFrom, take } from 'rxjs';
import { BridgeTransport } from '../../core/bridge/bridge-transport';
import {
  BridgeUserActionEvent,
  HostToBridgeCommand,
  PickedElementPayload,
  TargetRectPayload,
} from '../../core/models/bridge.model';
import { AppBundle } from '../../core/models/bundle.model';
import { BundlesActions } from '../bundles/bundles.actions';
import { bundlesFeature } from '../bundles/bundles.reducer';
import { PlayerActions } from './player.actions';
import { PlayerEffects } from './player.effects';
import { playerFeature } from './player.reducer';

class MockBridgeTransport extends BridgeTransport {
  readonly readySubject = new Subject<void>();
  readonly rectSubject = new Subject<TargetRectPayload>();
  readonly actionSubject = new Subject<BridgeUserActionEvent>();
  readonly pickedSubject = new Subject<PickedElementPayload>();
  readonly cancelledSubject = new Subject<void>();

  readonly bridgeReady$ = this.readySubject.asObservable();
  readonly targetRect$ = this.rectSubject.asObservable();
  readonly userAction$ = this.actionSubject.asObservable();
  readonly elementPicked$ = this.pickedSubject.asObservable();
  readonly pickerCancelled$ = this.cancelledSubject.asObservable();

  readonly sentCommands: HostToBridgeCommand[] = [];
  connectCount = 0;

  sendCommand(command: HostToBridgeCommand): void {
    this.sentCommands.push(command);
  }

  connectActiveTab(): void {
    this.connectCount++;
  }
}

describe('PlayerEffects', () => {
  let actions$: Subject<Action>;
  let effects: PlayerEffects;
  let bridge: MockBridgeTransport;
  let store: Store;

  const bundle: AppBundle = {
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
            title: 'Open Menu',
            target: '[data-id="menu"]',
            targetText: 'Purchase Order',
            instruction: 'Click Purchase Order',
            advanceOn: 'click',
          },
          {
            id: 'step-2',
            title: 'Save PO',
            target: '[data-id="save"]',
            advanceOn: 'click',
            validations: [
              {
                field: '[data-id="vendor"]',
                label: 'Vendor',
                rule: 'required',
                message: 'Vendor is required',
                consequence: 'PO cannot be routed',
              },
            ],
          },
        ],
      },
    ],
  };

  beforeEach(() => {
    actions$ = new Subject<Action>();
    bridge = new MockBridgeTransport();

    TestBed.configureTestingModule({
      providers: [
        PlayerEffects,
        provideMockActions(() => actions$),
        provideStore({
          bundles: bundlesFeature.reducer,
          player: playerFeature.reducer,
        }),
        { provide: BridgeTransport, useValue: bridge },
      ],
    });

    effects = TestBed.inject(PlayerEffects);
    store = TestBed.inject(Store);
    store.dispatch(BundlesActions.loadBundleSuccess({ bundle }));
    store.dispatch(PlayerActions.startFlow({ flowId: 'create-po' }));
    store.dispatch(PlayerActions.bridgeReady());
  });

  it('syncs step highlight and callout metadata when bridgeReady is true', () => {
    const sub = effects.syncTargetHighlight$.subscribe();
    actions$.next(PlayerActions.startFlow({ flowId: 'create-po' }));

    expect(bridge.sentCommands).toContainEqual({
      type: 'VD_SET_TRAINING_MODE',
      enabled: true,
    });
    expect(bridge.sentCommands).toContainEqual(
      expect.objectContaining({
        type: 'VD_SET_TARGET',
        selector: '[data-id="menu"]',
        stepTitle: 'Open Menu',
        stepInstruction: 'Click Purchase Order',
        stepIndex: 0,
        totalSteps: 2,
      }),
    );
    sub.unsubscribe();
  });

  it('advances step on valid target click and ignores form-control clicks', async () => {
    const sub = effects.evaluateBridgeAction$.subscribe();

    // Form control click should emit nothing
    let emitted = false;
    const checkSub = effects.evaluateBridgeAction$.subscribe(() => {
      emitted = true;
    });
    actions$.next(
      PlayerActions.bridgeActionReceived({
        event: {
          eventType: 'click',
          targetSelector: '[data-id="vendor"]',
          matchedTargetSelector: null,
          targetDataId: 'vendor',
          targetClasses: [],
          isFormControl: true,
          formSnapshot: {},
          appErrors: [],
        },
      }),
    );
    expect(emitted).toBe(false);
    checkSub.unsubscribe();

    // Expected target click should advance
    const nextActionPromise = firstValueFrom(
      effects.evaluateBridgeAction$.pipe(take(1)),
    );
    actions$.next(
      PlayerActions.bridgeActionReceived({
        event: {
          eventType: 'click',
          targetSelector: '[data-id="menu"]',
          matchedTargetSelector: '[data-id="menu"]',
          targetDataId: 'menu',
          targetClasses: [],
          formSnapshot: {},
          appErrors: [],
        },
      }),
    );
    const result = await nextActionPromise;
    expect(result).toEqual(PlayerActions.advanceStep());
    expect(bridge.sentCommands).toContainEqual({
      type: 'VD_ACTION_VERDICT',
      valid: true,
    });
    sub.unsubscribe();
  });

  it('dispatches validationFailed and sends VD_HIGHLIGHT_ERRORS when validation fails', async () => {
    store.dispatch(PlayerActions.advanceStep()); // move to step-2 (Save PO)

    const nextActionPromise = firstValueFrom(
      effects.evaluateBridgeAction$.pipe(take(1)),
    );
    actions$.next(
      PlayerActions.bridgeActionReceived({
        event: {
          eventType: 'click',
          targetSelector: '[data-id="save"]',
          matchedTargetSelector: '[data-id="save"]',
          targetDataId: 'save',
          targetClasses: [],
          formSnapshot: {
            vendor: {
              key: 'vendor',
              selector: '[data-id="vendor"]',
              value: '',
            },
          },
          appErrors: [],
        },
      }),
    );

    const result = await nextActionPromise;
    expect(result.type).toBe(PlayerActions.validationFailed.type);
    expect(bridge.sentCommands).toContainEqual({
      type: 'VD_ACTION_VERDICT',
      valid: false,
    });
    expect(bridge.sentCommands).toContainEqual({
      type: 'VD_HIGHLIGHT_ERRORS',
      errors: [
        {
          selector: '[data-id="vendor"]',
          label: 'Vendor',
          message: 'Vendor is required',
          consequence: 'PO cannot be routed',
        },
      ],
    });
  });

  it('sends VD_SCROLL_TO_TARGET with resilient locator metadata', () => {
    const sub = effects.scrollToTarget$.subscribe();
    actions$.next(PlayerActions.scrollToTargetRequested());

    expect(bridge.sentCommands).toContainEqual({
      type: 'VD_SCROLL_TO_TARGET',
      selector: '[data-id="menu"]',
      targetText: 'Purchase Order',
      targetLabel: undefined,
      targetFallbacks: undefined,
    });
    sub.unsubscribe();
  });
});
