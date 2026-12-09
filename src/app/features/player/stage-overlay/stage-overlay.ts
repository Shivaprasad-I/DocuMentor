import { CommonModule } from '@angular/common';
import {
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { TargetRectPayload } from '../../../core/models/bridge.model';
import { FlowStep } from '../../../core/models/flow.model';
import { PlayerMode } from '../../../store/player/player.actions';

@Component({
  selector: 'app-stage-overlay',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './stage-overlay.html',
  styleUrl: './stage-overlay.scss',
})
export class StageOverlayComponent {
  readonly step = input<FlowStep | null>(null);
  readonly stepIndex = input<number>(0);
  readonly totalSteps = input<number>(0);
  readonly mode = input<PlayerMode>('guided');
  readonly targetStatus = input<TargetRectPayload | null>(null);
  readonly stageWidth = input<number>(0);
  readonly stageHeight = input<number>(0);

  readonly scrollToTarget = output<void>();

  readonly calloutPosition = computed(() => {
    const status = this.targetStatus();
    const rect = status?.targetRect;
    if (
      this.mode() !== 'guided' ||
      !status?.visible ||
      status.needsScroll ||
      !rect
    ) {
      return null;
    }

    const maxW = Math.max(this.stageWidth(), 640);
    const maxH = Math.max(this.stageHeight(), 480);
    const cardWidth = 260;
    const estimatedHeight = 104;
    const gap = 14;

    // Prefer placing to the right when space allows so form inputs stay uncovered
    if (rect.right + gap + cardWidth <= maxW - 16) {
      return {
        top: Math.max(12, Math.min(rect.top, maxH - estimatedHeight - 16)),
        left: rect.right + gap,
      };
    }

    // Otherwise place below target; flip above if near bottom
    let top = rect.bottom + gap;
    if (top + estimatedHeight > maxH - 16) {
      top = Math.max(12, rect.top - estimatedHeight - gap);
    }

    let left = rect.left;
    if (left + cardWidth > maxW - 16) {
      left = Math.max(12, maxW - cardWidth - 16);
    }
    left = Math.max(12, left);

    return { top, left };
  });

  readonly scrollHintPosition = computed(() => {
    const status = this.targetStatus();
    const cRect = status?.scrollContainerRect;
    if (this.mode() !== 'guided' || !status?.needsScroll || !cRect) {
      return null;
    }

    const dir = status.scrollDirection ?? 'down';
    const top =
      dir === 'up'
        ? Math.max(12, cRect.top + 12)
        : Math.max(12, cRect.bottom - 56);
    const left = Math.max(12, cRect.left + cRect.width / 2);

    return { top, left, direction: dir };
  });
}
