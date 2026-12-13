import { Observable } from 'rxjs';
import {
  BridgeUserActionEvent,
  HostToBridgeCommand,
  PickedElementPayload,
  TargetRectPayload,
} from '../models/bridge.model';

/**
 * Transport abstraction between the DocuMentor Angular/NgRx Side Panel
 * and the active browser tab's injected content script.
 */
export abstract class BridgeTransport {
  abstract readonly bridgeReady$: Observable<void>;
  abstract readonly targetRect$: Observable<TargetRectPayload>;
  abstract readonly userAction$: Observable<BridgeUserActionEvent>;
  abstract readonly elementPicked$: Observable<PickedElementPayload>;
  abstract readonly pickerCancelled$: Observable<void>;

  abstract sendCommand(command: HostToBridgeCommand): void;
  abstract connectActiveTab(): void;
}
