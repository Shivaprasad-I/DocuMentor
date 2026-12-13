import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { EMPTY, map, of, switchMap, tap, withLatestFrom } from 'rxjs';
import { BridgeTransport } from '../../core/bridge/bridge-transport';
import { ValidationService } from '../../core/engine/validation.service';
import { PlayerActions } from './player.actions';
import { playerFeature } from './player.reducer';
import {
  selectActiveFlow,
  selectCurrentStep,
} from './player.selectors';

@Injectable()
export class PlayerEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly bridge = inject(BridgeTransport);
  private readonly validator = inject(ValidationService);

  bridgeReady$ = createEffect(() =>
    this.bridge.bridgeReady$.pipe(map(() => PlayerActions.bridgeReady())),
  );

  bridgeTargetRect$ = createEffect(() =>
    this.bridge.targetRect$.pipe(
      map((targetStatus) =>
        PlayerActions.bridgeTargetRectUpdated({ targetStatus }),
      ),
    ),
  );

  bridgeUserAction$ = createEffect(() =>
    this.bridge.userAction$.pipe(
      map((event) => PlayerActions.bridgeActionReceived({ event })),
    ),
  );

  /**
   * Whenever the active step changes or the iframe bridge finishes booting,
   * push the step's CSS selector to vd-bridge.js so dynamic CSS highlights it.
   */
  syncTargetHighlight$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(
          PlayerActions.bridgeReady,
          PlayerActions.startFlow,
          PlayerActions.clearFlow,
          PlayerActions.goToStep,
          PlayerActions.advanceStep,
          PlayerActions.flowCompleted,
          PlayerActions.dismissConsequenceToFix,
          PlayerActions.setMode,
        ),
        withLatestFrom(
          this.store.select(selectActiveFlow),
          this.store.select(selectCurrentStep),
          this.store.select(playerFeature.selectCurrentStepIndex),
          this.store.select(playerFeature.selectBridgeReady),
          this.store.select(playerFeature.selectMode),
        ),
        tap(([, flow, step, stepIndex, bridgeReady, mode]) => {
          if (!bridgeReady) return;
          const isTraining = mode === 'guided';
          this.bridge.sendCommand({
            type: 'VD_SET_TRAINING_MODE',
            enabled: isTraining,
          });
          this.bridge.sendCommand({
            type: 'VD_SET_TARGET',
            selector: isTraining ? (step?.target ?? null) : null,
            stepTarget: step?.target ?? null,
            targetText: step?.targetText,
            targetLabel: step?.targetLabel,
            targetFallbacks: step?.targetFallbacks,
            stepTitle: step?.title,
            stepInstruction: step?.instruction ?? null,
            stepIndex,
            totalSteps: flow?.steps.length ?? 0,
            hasValidation: Boolean(
              (step?.validations?.length ?? 0) > 0 ||
                (step?.tableValidations?.length ?? 0) > 0,
            ),
            fieldSelectors: step?.validations?.map((v) => v.field) ?? [],
            tableSelectors:
              step?.tableValidations?.map((tv) => ({
                groupKey: tv.table,
                rowSelector: `[data-table-group="${tv.table}"] [data-row], ${tv.table} tbody tr, ${tv.table} [data-row]`,
                fieldSelectors: (tv.rowRules ?? []).map((r) => ({
                  key: r.field,
                  selector: `[data-field="${r.field}"], ${r.field}`,
                })),
              })) ?? [],
          });
        }),
      ),
    { dispatch: false },
  );

  scrollToTarget$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(PlayerActions.scrollToTargetRequested),
        withLatestFrom(this.store.select(selectCurrentStep)),
        tap(([, step]) => {
          if (step?.target) {
            this.bridge.sendCommand({
              type: 'VD_SCROLL_TO_TARGET',
              selector: step.target,
              targetText: step.targetText,
              targetLabel: step.targetLabel,
              targetFallbacks: step.targetFallbacks,
            });
          }
        }),
      ),
    { dispatch: false },
  );

  clearErrorsOnProgress$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(
          PlayerActions.advanceStep,
          PlayerActions.clearFlow,
          PlayerActions.resetFlow,
          PlayerActions.flowCompleted,
        ),
        tap(() => {
          this.bridge.sendCommand({ type: 'VD_CLEAR_ERRORS' });
        }),
      ),
    { dispatch: false },
  );

  /**
   * Core event-driven handler: evaluates clicks/submits from application.html
   * against the current step's trigger and validation rules.
   */
  evaluateBridgeAction$ = createEffect(() =>
    this.actions$.pipe(
      ofType(PlayerActions.bridgeActionReceived),
      withLatestFrom(
        this.store.select(selectActiveFlow),
        this.store.select(selectCurrentStep),
        this.store.select(playerFeature.selectCurrentStepIndex),
        this.store.select(playerFeature.selectStatus),
      ),
      switchMap(([{ event }, flow, step, stepIndex, status]) => {
        if (!flow || !step || status !== 'playing') {
          return EMPTY;
        }

        if (event.eventType !== step.advanceOn) {
          return EMPTY;
        }

        const matchedExpectedTarget = event.matchedTargetSelector === step.target;
        if (!matchedExpectedTarget) {
          // Filling out form inputs or using in-form/table actions (e.g. + Add Row) is part of playing around
          if (event.isFormControl || event.isFormInteraction) {
            return EMPTY;
          }
          return of(
            PlayerActions.offPathClicked({
              clickedSelector: event.targetDataId || event.targetSelector,
              expectedTitle: step.title,
            }),
          );
        }

        const violations = this.validator.evaluateStep(
          step,
          event.formSnapshot,
          event.appErrors,
          event.tableGroups ?? {},
        );

        if (violations.length > 0) {
          this.bridge.sendCommand({ type: 'VD_ACTION_VERDICT', valid: false });
          this.bridge.sendCommand({
            type: 'VD_HIGHLIGHT_ERRORS',
            errors: violations.map((v) => ({
              selector: v.field,
              label: v.label,
              message: v.message,
              consequence: v.consequence,
            })),
          });

          return of(
            PlayerActions.validationFailed({
              consequence: {
                stepId: step.id,
                stepTitle: step.title,
                violations,
              },
            }),
          );
        }

        this.bridge.sendCommand({ type: 'VD_ACTION_VERDICT', valid: true });
        this.bridge.sendCommand({ type: 'VD_CLEAR_ERRORS' });
        const isLastStep = stepIndex + 1 >= flow.steps.length;
        return of(
          isLastStep
            ? PlayerActions.flowCompleted()
            : PlayerActions.advanceStep(),
        );
      }),
    ),
  );
}
