import { CommonModule } from '@angular/common';
import {
  Component,
  OnDestroy,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { BridgeTransport } from '../../core/bridge/bridge-transport';
import { PickedElementPayload } from '../../core/models/bridge.model';
import {
  FlowDefinition,
  FlowStep,
  StepMoreInfoItem,
} from '../../core/models/flow.model';

@Component({
  selector: 'app-create-flow',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './create-flow.html',
  styleUrl: './create-flow.scss',
})
export class CreateFlowComponent implements OnDestroy {
  private readonly bridge = inject(BridgeTransport);
  private readonly subs = new Subscription();

  readonly initialFlow = input<FlowDefinition | null>(null);
  readonly flowReadyToTest = output<FlowDefinition>();

  private existingFlowId: string | null = null;
  private lastFramework: string | undefined;
  readonly flowTitle = signal('');
  readonly flowDescription = signal('');

  readonly stepName = signal('');
  readonly stepDescription = signal('');
  readonly stepNameError = signal<string | null>(null);
  readonly targetError = signal<string | null>(null);

  readonly isPicking = signal(false);
  readonly pickerMode = signal<'step' | 'info'>('step');
  readonly pickedElement = signal<PickedElementPayload | null>(null);
  readonly editingStepIndex = signal<number | null>(null);
  readonly steps = signal<FlowStep[]>([]);

  // Separate "More Info" sub-menu state for the active step
  readonly showMoreInfoMenu = signal(false);
  readonly stepMoreInfoItems = signal<StepMoreInfoItem[]>([]);
  readonly infoTitle = signal('');
  readonly infoDescription = signal('');
  readonly infoTitleError = signal<string | null>(null);
  readonly infoTargetError = signal<string | null>(null);
  readonly infoPickedElement = signal<PickedElementPayload | null>(null);
  readonly editingInfoIndex = signal<number | null>(null);

  constructor() {
    effect(() => {
      const flow = this.initialFlow();
      this.editingStepIndex.set(null);
      this.stepName.set('');
      this.stepDescription.set('');
      this.stepNameError.set(null);
      this.targetError.set(null);
      this.pickedElement.set(null);
      this.resetMoreInfoEditor();
      this.stepMoreInfoItems.set([]);
      this.showMoreInfoMenu.set(false);

      if (flow) {
        this.existingFlowId = flow.flowId;
        this.lastFramework = flow.framework;
        this.flowTitle.set(flow.title);
        this.flowDescription.set(flow.description ?? '');
        this.steps.set(
          flow.steps.map((s) => ({
            ...s,
            moreInfo: s.moreInfo ? s.moreInfo.map((m) => ({ ...m })) : undefined,
          })),
        );
      } else {
        this.existingFlowId = null;
        this.lastFramework = undefined;
        this.flowTitle.set('');
        this.flowDescription.set('');
        this.steps.set([]);
      }
    });

    this.subs.add(
      this.bridge.elementPicked$.subscribe((payload) => {
        this.isPicking.set(false);
        if (payload.framework) {
          this.lastFramework = payload.framework;
        }
        if (this.pickerMode() === 'info') {
          this.infoPickedElement.set(payload);
          this.infoTargetError.set(null);
          this.previewInfoTarget(payload);
        } else {
          this.pickedElement.set(payload);
          this.targetError.set(null);
        }
      }),
    );

    this.subs.add(
      this.bridge.pickerCancelled$.subscribe(() => {
        this.isPicking.set(false);
      }),
    );
  }

  ngOnDestroy(): void {
    if (this.isPicking()) {
      this.bridge.sendCommand({ type: 'VD_STOP_PICKER' });
    }
    this.bridge.sendCommand({ type: 'VD_HIGHLIGHT_INFO', selector: null });
    this.subs.unsubscribe();
  }

  togglePicker(mode: 'step' | 'info' = 'step'): void {
    if (this.isPicking() && this.pickerMode() === mode) {
      this.isPicking.set(false);
      this.bridge.sendCommand({ type: 'VD_STOP_PICKER' });
      return;
    }
    this.pickerMode.set(mode);
    this.isPicking.set(true);
    if (mode === 'info') {
      this.infoTargetError.set(null);
    } else {
      this.targetError.set(null);
    }
    this.bridge.sendCommand({ type: 'VD_START_PICKER' });
  }

  previewStepTarget(step: PickedElementPayload | FlowStep): void {
    this.bridge.sendCommand({
      type: 'VD_PREVIEW_TARGET',
      selector: step.target,
      targetText: step.targetText,
      targetLabel: step.targetLabel,
      targetFallbacks: step.targetFallbacks,
    });
  }

  previewInfoTarget(item: PickedElementPayload | StepMoreInfoItem): void {
    this.bridge.sendCommand({ type: 'VD_PREVIEW_TARGET', selector: null });
    this.bridge.sendCommand({
      type: 'VD_HIGHLIGHT_INFO',
      selector: item.target,
      targetText: item.targetText,
      targetLabel: item.targetLabel,
      targetFallbacks: item.targetFallbacks,
    });
  }

  clearSelection(): void {
    if (this.isPicking()) {
      this.isPicking.set(false);
      this.bridge.sendCommand({ type: 'VD_STOP_PICKER' });
    }
    this.pickedElement.set(null);
    this.targetError.set(null);
    this.bridge.sendCommand({ type: 'VD_PREVIEW_TARGET', selector: null });
  }

  clearInfoSelection(): void {
    if (this.isPicking()) {
      this.isPicking.set(false);
      this.bridge.sendCommand({ type: 'VD_STOP_PICKER' });
    }
    this.infoPickedElement.set(null);
    this.infoTargetError.set(null);
    this.bridge.sendCommand({ type: 'VD_HIGHLIGHT_INFO', selector: null });
  }

  openMoreInfoMenu(): void {
    this.showMoreInfoMenu.set(true);
    this.resetMoreInfoEditor();
  }

  closeMoreInfoMenu(): void {
    if (this.isPicking()) {
      this.isPicking.set(false);
      this.bridge.sendCommand({ type: 'VD_STOP_PICKER' });
    }
    this.bridge.sendCommand({ type: 'VD_HIGHLIGHT_INFO', selector: null });
    this.showMoreInfoMenu.set(false);
    this.resetMoreInfoEditor();
  }

  private resetMoreInfoEditor(): void {
    this.editingInfoIndex.set(null);
    this.infoTitle.set('');
    this.infoDescription.set('');
    this.infoTitleError.set(null);
    this.infoTargetError.set(null);
    this.infoPickedElement.set(null);
  }

  cancelInfoEdit(): void {
    this.bridge.sendCommand({ type: 'VD_HIGHLIGHT_INFO', selector: null });
    this.resetMoreInfoEditor();
  }

  startEditInfoItem(index: number): void {
    const item = this.stepMoreInfoItems()[index];
    if (!item) return;
    this.editingInfoIndex.set(index);
    this.infoTitle.set(item.title);
    this.infoDescription.set(item.description);
    this.infoTitleError.set(null);
    this.infoTargetError.set(null);
    this.infoPickedElement.set({
      target: item.target,
      targetText: item.targetText,
      targetLabel: item.targetLabel,
      targetFallbacks: item.targetFallbacks,
      previewLabel: item.targetText
        ? `${item.target} ("${item.targetText}")`
        : item.target,
      matchCount: 1,
      advanceOn: 'click',
    });
    this.previewInfoTarget(item);
  }

  saveInfoItem(): void {
    const title = this.infoTitle().trim();
    if (!title) {
      this.infoTitleError.set('Option / field title is required.');
      return;
    }
    this.infoTitleError.set(null);
    const picked = this.infoPickedElement();
    if (!picked) {
      this.infoTargetError.set('Select the button or form field on the page.');
      return;
    }
    this.infoTargetError.set(null);

    const desc = this.infoDescription().trim();
    const editIdx = this.editingInfoIndex();
    if (editIdx !== null) {
      const existing = this.stepMoreInfoItems()[editIdx];
      const updated: StepMoreInfoItem = {
        id: existing?.id ?? `info-${Date.now().toString(36)}`,
        title,
        target: picked.target,
        targetText: picked.targetText,
        targetLabel: picked.targetLabel,
        targetFallbacks: picked.targetFallbacks,
        description: desc,
      };
      this.stepMoreInfoItems.update((list) =>
        list.map((m, idx) => (idx === editIdx ? updated : m)),
      );
    } else {
      const created: StepMoreInfoItem = {
        id: `info-${this.stepMoreInfoItems().length + 1}-${Date.now().toString(36)}`,
        title,
        target: picked.target,
        targetText: picked.targetText,
        targetLabel: picked.targetLabel,
        targetFallbacks: picked.targetFallbacks,
        description: desc,
      };
      this.stepMoreInfoItems.update((list) => [...list, created]);
    }

    this.bridge.sendCommand({ type: 'VD_HIGHLIGHT_INFO', selector: null });
    this.resetMoreInfoEditor();
  }

  removeInfoItem(index: number): void {
    if (this.editingInfoIndex() === index) {
      this.resetMoreInfoEditor();
    }
    this.stepMoreInfoItems.update((list) => list.filter((_, i) => i !== index));
  }

  startEditStep(index: number): void {
    const step = this.steps()[index];
    if (!step) return;

    this.editingStepIndex.set(index);
    this.stepName.set(step.title);
    this.stepDescription.set(step.instruction ?? '');
    this.stepMoreInfoItems.set(
      step.moreInfo ? step.moreInfo.map((m) => ({ ...m })) : [],
    );
    this.stepNameError.set(null);
    this.targetError.set(null);
    this.pickedElement.set({
      target: step.target,
      targetText: step.targetText,
      targetLabel: step.targetLabel,
      targetFallbacks: step.targetFallbacks,
      previewLabel: step.targetText
        ? `${step.target} ("${step.targetText}")`
        : step.target,
      matchCount: 1,
      advanceOn: step.advanceOn,
    });
    this.previewStepTarget(step);
  }

  cancelStepEdit(): void {
    this.editingStepIndex.set(null);
    this.stepName.set('');
    this.stepDescription.set('');
    this.stepMoreInfoItems.set([]);
    this.stepNameError.set(null);
    this.clearSelection();
  }

  saveStep(): void {
    const trimmedName = this.stepName().trim();
    if (!trimmedName) {
      this.stepNameError.set('Step name is required.');
      return;
    }
    this.stepNameError.set(null);

    const picked = this.pickedElement();
    if (!picked) {
      this.targetError.set('Select a highlight target on the page first.');
      return;
    }
    this.targetError.set(null);

    const desc = this.stepDescription().trim();
    const moreInfo = this.stepMoreInfoItems();
    const editIdx = this.editingStepIndex();

    if (editIdx !== null) {
      const existing = this.steps()[editIdx];
      const updatedStep: FlowStep = {
        ...existing,
        id: existing?.id ?? `step-${editIdx + 1}-${Date.now().toString(36)}`,
        title: trimmedName,
        target: picked.target,
        targetText: picked.targetText,
        targetLabel: picked.targetLabel,
        targetFallbacks: picked.targetFallbacks,
        instruction: desc || null,
        moreInfo: moreInfo.length > 0 ? moreInfo : undefined,
        advanceOn: picked.advanceOn,
      };
      this.steps.update((list) =>
        list.map((s, idx) => (idx === editIdx ? updatedStep : s)),
      );
      this.editingStepIndex.set(null);
    } else {
      const index = this.steps().length + 1;
      const newStep: FlowStep = {
        id: `step-${index}-${Date.now().toString(36)}`,
        title: trimmedName,
        target: picked.target,
        targetText: picked.targetText,
        targetLabel: picked.targetLabel,
        targetFallbacks: picked.targetFallbacks,
        instruction: desc || null,
        moreInfo: moreInfo.length > 0 ? moreInfo : undefined,
        advanceOn: picked.advanceOn,
      };
      this.steps.update((list) => [...list, newStep]);
    }

    this.stepName.set('');
    this.stepDescription.set('');
    this.stepMoreInfoItems.set([]);
    this.pickedElement.set(null);
    this.bridge.sendCommand({ type: 'VD_PREVIEW_TARGET', selector: null });
  }

  removeStep(index: number): void {
    if (this.editingStepIndex() === index) {
      this.cancelStepEdit();
    }
    this.steps.update((list) => list.filter((_, i) => i !== index));
  }

  moveStep(index: number, delta: -1 | 1): void {
    const list = [...this.steps()];
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    [list[index], list[targetIdx]] = [list[targetIdx], list[index]];
    this.steps.set(list);
  }

  buildFlowDefinition(): FlowDefinition {
    const title = this.flowTitle().trim() || 'Custom Walkthrough';
    const desc = this.flowDescription().trim();
    const slug =
      this.existingFlowId ||
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') ||
      'custom-flow';
    return {
      flowId: slug,
      title,
      description: desc || undefined,
      ...(this.lastFramework ? { framework: this.lastFramework } : {}),
      steps: this.steps(),
    };
  }

  testFlowNow(): void {
    if (this.steps().length === 0) return;
    if (this.isPicking()) {
      this.isPicking.set(false);
      this.bridge.sendCommand({ type: 'VD_STOP_PICKER' });
    }
    this.bridge.sendCommand({ type: 'VD_HIGHLIGHT_INFO', selector: null });
    this.flowReadyToTest.emit(this.buildFlowDefinition());
  }

  exportFlowJson(): void {
    if (this.steps().length === 0) return;
    const flow = this.buildFlowDefinition();
    const blob = new Blob([JSON.stringify(flow, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${flow.flowId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
