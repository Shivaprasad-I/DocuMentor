import { CommonModule } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { ConsequenceReport } from '../../../core/models/flow.model';

@Component({
  selector: 'app-consequence-modal',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './consequence-modal.html',
  styleUrl: './consequence-modal.scss',
})
export class ConsequenceModalComponent {
  readonly consequence = input.required<ConsequenceReport>();

  readonly dismissToFix = output<void>();
  readonly restartFlow = output<void>();
  readonly continueAnyway = output<void>();
}
