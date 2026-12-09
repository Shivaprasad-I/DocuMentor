import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Store } from '@ngrx/store';
import { IframeBridgeService } from '../../../core/bridge/iframe-bridge.service';
import { BundlesActions } from '../../../store/bundles/bundles.actions';
import { bundlesFeature } from '../../../store/bundles/bundles.reducer';
import { PlayerActions, PlayerMode } from '../../../store/player/player.actions';
import { playerFeature } from '../../../store/player/player.reducer';
import {
  selectActiveFlow,
  selectCurrentStep,
  selectProgressPercent,
  selectTotalSteps,
} from '../../../store/player/player.selectors';
import { ConsequenceModalComponent } from '../consequence-modal/consequence-modal';
import { StageOverlayComponent } from '../stage-overlay/stage-overlay';

@Component({
  selector: 'app-player-shell',
  standalone: true,
  imports: [CommonModule, StageOverlayComponent, ConsequenceModalComponent],
  templateUrl: './player-shell.html',
  styleUrl: './player-shell.scss',
})
export class PlayerShellComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly store = inject(Store);
  private readonly bridge = inject(IframeBridgeService);
  private readonly sanitizer = inject(DomSanitizer);

  @ViewChild('stageContainer') stageContainerRef?: ElementRef<HTMLDivElement>;
  @ViewChild('appIframe') set appIframeRef(
    ref: ElementRef<HTMLIFrameElement> | undefined,
  ) {
    this.bridge.attachIframe(ref?.nativeElement ?? null);
  }

  private resizeObserver: ResizeObserver | null = null;

  readonly showLogDrawer = signal(false);
  readonly stageWidth = signal(900);
  readonly stageHeight = signal(640);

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
  readonly totalSteps = this.store.selectSignal(selectTotalSteps);
  readonly progressPercent = this.store.selectSignal(selectProgressPercent);
  readonly status = this.store.selectSignal(playerFeature.selectStatus);
  readonly mode = this.store.selectSignal(playerFeature.selectMode);
  readonly iframeRevision = this.store.selectSignal(
    playerFeature.selectIframeRevision,
  );
  readonly targetStatus = this.store.selectSignal(
    playerFeature.selectTargetStatus,
  );
  readonly activeConsequence = this.store.selectSignal(
    playerFeature.selectActiveConsequence,
  );
  readonly mistakes = this.store.selectSignal(playerFeature.selectMistakes);
  readonly activityLog = this.store.selectSignal(
    playerFeature.selectActivityLog,
  );

  readonly safeSrcDoc = computed<SafeHtml | null>(() => {
    const bundle = this.activeBundle();
    if (!bundle) return null;
    const stitched = this.bridge.stitchBundleHtml(bundle);
    return this.sanitizer.bypassSecurityTrustHtml(stitched);
  });

  ngOnInit(): void {
    this.store.dispatch(BundlesActions.loadDemosList());
  }

  ngAfterViewInit(): void {
    const container = this.stageContainerRef?.nativeElement;
    if (!container) return;

    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        this.stageWidth.set(entry.contentRect.width);
        this.stageHeight.set(entry.contentRect.height);
      }
    });
    this.resizeObserver.observe(container);
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.bridge.attachIframe(null);
  }

  onSelectDemo(event: Event): void {
    const demoId = (event.target as HTMLSelectElement).value;
    if (demoId) {
      this.store.dispatch(BundlesActions.loadStaticDemo({ demoId }));
    }
  }

  onSelectFlow(event: Event): void {
    const flowId = (event.target as HTMLSelectElement).value;
    if (flowId) {
      this.store.dispatch(PlayerActions.startFlow({ flowId }));
    }
  }

  onLocalFolderPicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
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

  onContinueAnyway(): void {
    this.store.dispatch(PlayerActions.continuePastConsequence());
  }

  toggleLogDrawer(): void {
    this.showLogDrawer.update((v) => !v);
  }
}
