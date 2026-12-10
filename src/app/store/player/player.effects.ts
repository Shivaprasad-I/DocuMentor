import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { EMPTY, filter, map, of, switchMap, tap, withLatestFrom } from 'rxjs';
import { IframeBridgeService } from '../../core/bridge/iframe-bridge.service';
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
  private readonly bridge = inject(IframeBridgeService);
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
          PlayerActions.goToStep,
          PlayerActions.advanceStep,
          PlayerActions.flowCompleted,
          PlayerActions.dismissConsequenceToFix,
          PlayerActions.setMode,
        ),
        withLatestFrom(
          this.store.select(selectCurrentStep),
          this.store.select(playerFeature.selectBridgeReady),
          this.store.select(playerFeature.selectMode),
        ),
        tap(([, step, bridgeReady, mode]) => {
          if (!bridgeReady) return;
          this.bridge.sendCommand({
            type: 'VD_SET_TARGET',
            selector: mode === 'guided' ? (step?.target ?? null) : null,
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

  /**
   * When user clicks "Continue Anyway" after seeing consequences,
   * clear error highlights and advance to the next step (or complete).
   */
  continuePastConsequence$ = createEffect(() =>
    this.actions$.pipe(
      ofType(PlayerActions.continuePastConsequence),
      withLatestFrom(
        this.store.select(selectActiveFlow),
        this.store.select(playerFeature.selectCurrentStepIndex),
      ),
      filter(([_, flow]) => Boolean(flow)),
      map(([, flow, stepIndex]) => {
        this.bridge.sendCommand({ type: 'VD_CLEAR_ERRORS' });
        const isLastStep = stepIndex + 1 >= flow!.steps.length;
        return isLastStep
          ? PlayerActions.flowCompleted()
          : PlayerActions.advanceStep();
      }),
    ),
  );
}
