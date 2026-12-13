import { CommonModule } from '@angular/common';
import {
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { Store } from '@ngrx/store';
import { BridgeTransport } from '../../../core/bridge/bridge-transport';
import {
  FlowDefinition,
  StepMoreInfoItem,
} from '../../../core/models/flow.model';
import { SimpleMarkdownPipe } from '../../../shared/pipes/markdown.pipe';
import { BundlesActions } from '../../../store/bundles/bundles.actions';
import { bundlesFeature } from '../../../store/bundles/bundles.reducer';
import { PlayerActions, PlayerMode } from '../../../store/player/player.actions';
import { playerFeature } from '../../../store/player/player.reducer';
import {
  selectActiveFlow,
  selectCurrentStep,
  selectProgressPercent,
} from '../../../store/player/player.selectors';
import { CreateFlowComponent } from '../../creator/create-flow';
import { ConsequenceModalComponent } from '../consequence-modal/consequence-modal';

@Component({
  selector: 'app-player-shell',
  standalone: true,
  imports: [
    CommonModule,
    ConsequenceModalComponent,
    CreateFlowComponent,
    SimpleMarkdownPipe,
  ],
  templateUrl: './player-shell.html',
  styleUrl: './player-shell.scss',
})
export class PlayerShellComponent implements OnInit {
  private readonly store = inject(Store);
  private readonly bridge = inject(BridgeTransport);

  readonly showLogDrawer = signal(false);
  readonly activeTab = signal<'play' | 'create'>('play');
  readonly flowToEdit = signal<FlowDefinition | null>(null);
  readonly isTestingCustomFlow = signal(false);
  readonly expandedDetailsStepIds = signal<Set<string>>(new Set());
  readonly activeInfoItemId = signal<string | null>(null);

  // Bundles store signals
  readonly demos = this.store.selectSignal(bundlesFeature.selectDemos);
  readonly activeBundle = this.store.selectSignal(bundlesFeature.selectActiveBundle);
  readonly loading = this.store.selectSignal(bundlesFeature.selectLoading);
  readonly bundleError = this.store.selectSignal(bundlesFeature.selectError);

  // Player store signals
  readonly activeFlow = this.store.selectSignal(selectActiveFlow);
  readonly currentStep = this.store.selectSignal(selectCurrentStep);
  readonly currentStepIndex = this.store.selectSignal(
    playerFeature.selectCurrentStepIndex,
  );
  readonly progressPercent = this.store.selectSignal(selectProgressPercent);
  readonly status = this.store.selectSignal(playerFeature.selectStatus);
  readonly mode = this.store.selectSignal(playerFeature.selectMode);
  readonly targetStatus = this.store.selectSignal(
    playerFeature.selectTargetStatus,
  );
  readonly bridgeReady = this.store.selectSignal(
    playerFeature.selectBridgeReady,
  );
  readonly activeConsequence = this.store.selectSignal(
    playerFeature.selectActiveConsequence,
  );
  readonly mistakes = this.store.selectSignal(playerFeature.selectMistakes);
  readonly activityLog = this.store.selectSignal(
    playerFeature.selectActivityLog,
  );

  ngOnInit(): void {
    this.store.dispatch(BundlesActions.loadDemosList());
  }

  onSelectDemo(event: Event): void {
    const demoId = (event.target as HTMLSelectElement).value;
    this.isTestingCustomFlow.set(false);
    if (demoId) {
      this.store.dispatch(BundlesActions.loadStaticDemo({ demoId }));
    } else {
      this.store.dispatch(PlayerActions.clearFlow());
    }
  }

  onSelectFlow(event: Event): void {
    const flowId = (event.target as HTMLSelectElement).value;
    if (flowId) {
      this.store.dispatch(PlayerActions.startFlow({ flowId }));
    } else {
      this.store.dispatch(PlayerActions.clearFlow());
    }
  }

  onLocalFolderPicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.isTestingCustomFlow.set(false);
      this.store.dispatch(BundlesActions.loadLocalFolder({ files: input.files }));
      input.value = '';
    }
  }

  setMode(mode: PlayerMode): void {
    this.store.dispatch(PlayerActions.setMode({ mode }));
  }

  resetFlow(): void {
    this.store.dispatch(PlayerActions.resetFlow());
  }

  onScrollToTarget(): void {
    this.store.dispatch(PlayerActions.scrollToTargetRequested());
  }

  onDismissConsequence(): void {
    this.store.dispatch(PlayerActions.dismissConsequenceToFix());
  }

  toggleLogDrawer(): void {
    this.showLogDrawer.update((v) => !v);
  }

  isStepDetailsExpanded(stepId: string): boolean {
    return this.expandedDetailsStepIds().has(stepId);
  }

  toggleStepDetails(stepId: string): void {
    const currentlyExpanded = this.expandedDetailsStepIds().has(stepId);
    this.expandedDetailsStepIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(stepId)) {
        next.delete(stepId);
      } else {
        next.add(stepId);
      }
      return next;
    });
    if (currentlyExpanded) {
      this.clearInfoHighlight();
    }
  }

  inspectMoreInfoItem(item: StepMoreInfoItem): void {
    if (this.activeInfoItemId() === item.id) {
      this.clearInfoHighlight();
      return;
    }
    this.activeInfoItemId.set(item.id);
    this.bridge.sendCommand({
      type: 'VD_HIGHLIGHT_INFO',
      selector: item.target,
      targetText: item.targetText,
      targetLabel: item.targetLabel,
      targetFallbacks: item.targetFallbacks,
    });
  }

  clearInfoHighlight(): void {
    this.activeInfoItemId.set(null);
    this.bridge.sendCommand({ type: 'VD_HIGHLIGHT_INFO', selector: null });
  }

  reconnectExtensionTab(): void {
    this.bridge.connectActiveTab();
  }

  switchShellTab(tab: 'play' | 'create'): void {
    this.activeTab.set(tab);
    if (tab === 'create') {
      this.flowToEdit.set(null);
      this.store.dispatch(PlayerActions.clearFlow());
      this.bridge.sendCommand({ type: 'VD_SET_TARGET', selector: null });
      this.bridge.sendCommand({ type: 'VD_CLEAR_ERRORS' });
    } else {
      const step = this.currentStep();
      const flow = this.activeFlow();
      const isTraining = this.mode() === 'guided';
      this.bridge.sendCommand({
        type: 'VD_SET_TARGET',
        selector: isTraining ? (step?.target ?? null) : null,
        stepTarget: step?.target ?? null,
        targetText: step?.targetText,
        targetLabel: step?.targetLabel,
        targetFallbacks: step?.targetFallbacks,
        stepTitle: step?.title,
        stepInstruction: step?.instruction ?? null,
        stepIndex: this.currentStepIndex(),
        totalSteps: flow?.steps.length ?? 0,
      });
    }
  }

  editCurrentFlow(): void {
    const flow = this.activeFlow();
    if (!flow) return;
    this.flowToEdit.set(flow);
    this.activeTab.set('create');
    this.store.dispatch(PlayerActions.clearFlow());
    this.bridge.sendCommand({ type: 'VD_SET_TARGET', selector: null });
    this.bridge.sendCommand({ type: 'VD_CLEAR_ERRORS' });
  }

  onTestCreatedFlow(flow: FlowDefinition): void {
    this.isTestingCustomFlow.set(true);
    this.activeTab.set('play');
    const existing = this.activeBundle();
    const updatedFlows = existing
      ? existing.flows.some((f) => f.flowId === flow.flowId)
        ? existing.flows.map((f) => (f.flowId === flow.flowId ? flow : f))
        : [...existing.flows, flow]
      : [flow];

    this.store.dispatch(
      BundlesActions.loadBundleSuccess({
        bundle: {
          id: existing?.id ?? `custom-${flow.flowId}`,
          title: existing?.title ?? flow.title,
          description: existing?.description ?? flow.description,
          source: existing?.source ?? 'local-folder',
          flows: updatedFlows,
        },
      }),
    );
    this.store.dispatch(PlayerActions.startFlow({ flowId: flow.flowId }));
  }
}
