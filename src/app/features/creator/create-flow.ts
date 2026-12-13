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
import { FlowDefinition, FlowStep } from '../../core/models/flow.model';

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
  readonly flowTitle = signal('');
  readonly flowDescription = signal('');

  readonly stepName = signal('');
  readonly stepDescription = signal('');
  readonly stepNameError = signal<string | null>(null);
  readonly targetError = signal<string | null>(null);

  readonly isPicking = signal(false);
  readonly pickedElement = signal<PickedElementPayload | null>(null);
  readonly editingStepIndex = signal<number | null>(null);
  readonly steps = signal<FlowStep[]>([]);

  constructor() {
    effect(() => {
      const flow = this.initialFlow();
      this.editingStepIndex.set(null);
      this.stepName.set('');
      this.stepDescription.set('');
      this.stepNameError.set(null);
      this.targetError.set(null);
      this.pickedElement.set(null);

      if (flow) {
        this.existingFlowId = flow.flowId;
        this.flowTitle.set(flow.title);
        this.flowDescription.set(flow.description ?? '');
        this.steps.set(flow.steps.map((s) => ({ ...s })));
      } else {
        this.existingFlowId = null;
        this.flowTitle.set('');
        this.flowDescription.set('');
        this.steps.set([]);
      }
    });

    this.subs.add(
      this.bridge.elementPicked$.subscribe((payload) => {
        this.isPicking.set(false);
        this.pickedElement.set(payload);
        this.targetError.set(null);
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
    this.subs.unsubscribe();
  }

  togglePicker(): void {
    if (this.isPicking()) {
      this.isPicking.set(false);
      this.bridge.sendCommand({ type: 'VD_STOP_PICKER' });
      return;
    }
    this.isPicking.set(true);
    this.targetError.set(null);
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

  clearSelection(): void {
    if (this.isPicking()) {
      this.isPicking.set(false);
      this.bridge.sendCommand({ type: 'VD_STOP_PICKER' });
    }
    this.pickedElement.set(null);
    this.targetError.set(null);
    this.bridge.sendCommand({ type: 'VD_PREVIEW_TARGET', selector: null });
  }

  startEditStep(index: number): void {
    const step = this.steps()[index];
    if (!step) return;

    this.editingStepIndex.set(index);
    this.stepName.set(step.title);
    this.stepDescription.set(step.instruction ?? '');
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
    this.stepNameError.set(null);
    this.clearSelection();
  }

  saveStep(): void {
    const trimmedName = this.stepName().trim();
    if (!trimmedName) {
      this.stepNameError.set('Step name is required.');
      return;
    }

    const picked = this.pickedElement();
    if (!picked) {
      this.targetError.set('Select a highlight target on the page first.');
      return;
    }

    this.stepNameError.set(null);
    this.targetError.set(null);

    const desc = this.stepDescription().trim();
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
        advanceOn: picked.advanceOn,
      };
      this.steps.update((list) => [...list, newStep]);
    }

    this.stepName.set('');
    this.stepDescription.set('');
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
      steps: this.steps(),
    };
  }

  testFlowNow(): void {
    if (this.steps().length === 0) return;
    if (this.isPicking()) {
      this.isPicking.set(false);
      this.bridge.sendCommand({ type: 'VD_STOP_PICKER' });
    }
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
