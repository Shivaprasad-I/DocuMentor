import { Injectable, NgZone, inject } from '@angular/core';
import { Subject } from 'rxjs';
import {
  BridgeToHostMessage,
  BridgeUserActionEvent,
  HostToBridgeCommand,
  PickedElementPayload,
  TargetRectPayload,
} from '../models/bridge.model';
import { BridgeTransport } from './bridge-transport';

interface ChromeTabLike {
  id?: number;
  url?: string;
}

interface ChromeMessageSender {
  tab?: ChromeTabLike;
}

interface ChromeGlobal {
  runtime?: {
    id?: string;
    lastError?: { message?: string };
    onMessage: {
      addListener(
        cb: (
          message: unknown,
          sender: ChromeMessageSender,
          sendResponse: (response?: unknown) => void,
        ) => void,
      ): void;
    };
  };
  tabs?: {
    query(
      queryInfo: { active: boolean; currentWindow: boolean },
      callback: (tabs: ChromeTabLike[]) => void,
    ): void;
    sendMessage(
      tabId: number,
      message: unknown,
      callback?: (response?: unknown) => void,
    ): void;
    onActivated: {
      addListener(cb: (activeInfo: { tabId: number }) => void): void;
    };
    onUpdated: {
      addListener(
        cb: (
          tabId: number,
          changeInfo: { status?: string },
          tab: ChromeTabLike,
        ) => void,
      ): void;
    };
  };
  scripting?: {
    executeScript(
      injection: { target: { tabId: number }; files: string[] },
      callback?: () => void,
    ): void;
  };
}

declare const chrome: ChromeGlobal | undefined;

export function isChromeExtensionRuntime(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome?.runtime?.id);
}

/**
 * Browser-extension transport that connects the Angular Side Panel
 * to the active tab's injected content-script.js via chrome.tabs messaging.
 */
@Injectable({ providedIn: 'root' })
export class ExtensionBridgeService extends BridgeTransport {
  private readonly ngZone = inject(NgZone);

  private activeTabId: number | null = null;
  private pendingCommands: HostToBridgeCommand[] = [];
  private lastConnectAttemptAt = 0;

  private readonly readySubject = new Subject<void>();
  private readonly targetRectSubject = new Subject<TargetRectPayload>();
  private readonly userActionSubject = new Subject<BridgeUserActionEvent>();
  private readonly elementPickedSubject = new Subject<PickedElementPayload>();
  private readonly pickerCancelledSubject = new Subject<void>();

  readonly bridgeReady$ = this.readySubject.asObservable();
  readonly targetRect$ = this.targetRectSubject.asObservable();
  readonly userAction$ = this.userActionSubject.asObservable();
  readonly elementPicked$ = this.elementPickedSubject.asObservable();
  readonly pickerCancelled$ = this.pickerCancelledSubject.asObservable();

  constructor() {
    super();
    if (!isChromeExtensionRuntime()) {
      return;
    }

    chrome?.runtime?.onMessage.addListener((raw: unknown, sender) => {
      const envelope = raw as
        | { source?: string; message?: BridgeToHostMessage }
        | undefined;
      if (!envelope || envelope.source !== 'vd-content' || !envelope.message) {
        return;
      }

      if (
        this.activeTabId !== null &&
        sender.tab?.id !== undefined &&
        sender.tab.id !== this.activeTabId
      ) {
        return;
      }

      const msg = envelope.message;
      console.log(`[DocuMentor][SidePanel ${Math.round(performance.now())}ms] <- ${msg.type}`);
      this.ngZone.run(() => {
        switch (msg.type) {
          case 'VD_BRIDGE_READY':
            this.flushPendingCommands();
            this.readySubject.next();
            break;
          case 'VD_TARGET_RECT':
            this.targetRectSubject.next(msg.payload);
            break;
          case 'VD_USER_ACTION':
            this.userActionSubject.next(msg.payload);
            break;
          case 'VD_ELEMENT_PICKED':
            this.elementPickedSubject.next(msg.payload);
            break;
          case 'VD_PICKER_CANCELLED':
            this.pickerCancelledSubject.next();
            break;
        }
      });
    });

    chrome?.tabs?.onActivated.addListener(({ tabId }) => {
      this.activeTabId = tabId;
      this.ensureConnected(tabId);
    });

    chrome?.tabs?.onUpdated.addListener((tabId, changeInfo) => {
      if (tabId === this.activeTabId && changeInfo.status === 'complete') {
        this.ensureConnected(tabId);
      }
    });

    this.connectActiveTab();
  }

  override connectActiveTab(): void {
    if (!isChromeExtensionRuntime()) return;
    chrome?.tabs?.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs?.[0];
      if (tab?.id !== undefined) {
        this.activeTabId = tab.id;
        this.ensureConnected(tab.id, tab.url);
      }
    });
  }

  override sendCommand(command: HostToBridgeCommand): void {
    if (!isChromeExtensionRuntime()) return;

    if (this.activeTabId === null) {
      this.pendingCommands.push(command);
      this.connectActiveTab();
      return;
    }

    const tabId = this.activeTabId;
    console.log(`[DocuMentor][SidePanel ${Math.round(performance.now())}ms] -> ${command.type}`, {
      tabId,
      selector: 'selector' in command ? command.selector : undefined,
    });
    chrome?.tabs?.sendMessage(tabId, { source: 'vd-sidepanel', command }, () => {
      if (chrome?.runtime?.lastError) {
        console.warn('[DocuMentor][SidePanel] sendMessage error:', chrome.runtime.lastError.message);
      }
    });
  }

  private ensureConnected(tabId: number, url?: string): void {
    if (url && /^(chrome|edge|about|chrome-extension):/i.test(url)) {
      return;
    }

    const now = Date.now();
    if (now - this.lastConnectAttemptAt < 1000) {
      return;
    }
    this.lastConnectAttemptAt = now;

    chrome?.tabs?.sendMessage(
      tabId,
      { source: 'vd-sidepanel', type: 'VD_HOST_PING' },
      () => {
        if (!chrome?.runtime?.lastError) {
          this.flushPendingCommands();
          return;
        }

        // Fallback: inject content-script.js into already-open tabs
        chrome?.scripting?.executeScript(
          { target: { tabId }, files: ['content-script.js'] },
          () => {
            if (chrome?.runtime?.lastError) {
              return;
            }
            chrome?.tabs?.sendMessage(tabId, {
              source: 'vd-sidepanel',
              type: 'VD_HOST_PING',
            });
          },
        );
      },
    );
  }

  private flushPendingCommands(): void {
    if (this.activeTabId === null || this.pendingCommands.length === 0) return;
    const queued = this.pendingCommands.splice(0);
    for (const cmd of queued) {
      chrome?.tabs?.sendMessage(this.activeTabId, {
        source: 'vd-sidepanel',
        command: cmd,
      });
    }
  }
}
