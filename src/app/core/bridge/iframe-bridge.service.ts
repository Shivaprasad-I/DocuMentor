import { Injectable, NgZone, inject } from '@angular/core';
import { Subject } from 'rxjs';
import { AppBundle } from '../models/bundle.model';
import {
  BridgeToHostMessage,
  BridgeUserActionEvent,
  HostToBridgeCommand,
  TargetRectPayload,
} from '../models/bridge.model';
import { VD_BRIDGE_SCRIPT } from './vd-bridge.script';

@Injectable({ providedIn: 'root' })
export class IframeBridgeService {
  private readonly ngZone = inject(NgZone);

  private iframeEl: HTMLIFrameElement | null = null;

  private readonly readySubject = new Subject<void>();
  private readonly targetRectSubject = new Subject<TargetRectPayload>();
  private readonly userActionSubject = new Subject<BridgeUserActionEvent>();

  readonly bridgeReady$ = this.readySubject.asObservable();
  readonly targetRect$ = this.targetRectSubject.asObservable();
  readonly userAction$ = this.userActionSubject.asObservable();

  constructor() {
    window.addEventListener('message', (event: MessageEvent) => {
      if (this.iframeEl && event.source !== this.iframeEl.contentWindow) {
        return;
      }

      const msg = event.data as BridgeToHostMessage | undefined;
      if (!msg || typeof msg !== 'object' || !('type' in msg)) {
        return;
      }

      this.ngZone.run(() => {
        switch (msg.type) {
          case 'VD_BRIDGE_READY':
            this.readySubject.next();
            break;
          case 'VD_TARGET_RECT':
            this.targetRectSubject.next(msg.payload);
            break;
          case 'VD_USER_ACTION':
            this.userActionSubject.next(msg.payload);
            break;
        }
      });
    });
  }

  attachIframe(iframe: HTMLIFrameElement | null): void {
    this.iframeEl = iframe;
  }

  sendCommand(command: HostToBridgeCommand): void {
    const win = this.iframeEl?.contentWindow;
    if (!win) {
      return;
    }
    win.postMessage(command, '*');
  }

  /**
   * Combines separated application.html, application.css, application.js and vd-bridge.js
   * into a single self-contained HTML document for <iframe [srcdoc]>.
   */
  stitchBundleHtml(bundle: AppBundle): string {
    const cleanedHtml = bundle.html
      // Remove relative links/scripts to application.css / application.js when already stitched
      .replace(/<link[^>]*href=["'][^"']*application\.css["'][^>]*>/gi, '')
      .replace(/<script[^>]*src=["'][^"']*application\.js["'][^>]*><\/script>/gi, '');

    const baseTag = bundle.baseHref ? `<base href="${bundle.baseHref}">` : '';
    const styleBlock = `${baseTag}\n<style>\n${bundle.css}\n</style>`;
    const scriptBlock = [
      `<script>\n${bundle.js}\n//# sourceURL=${bundle.id}-application.js\n</script>`,
      `<script>\n${VD_BRIDGE_SCRIPT}\n//# sourceURL=vd-bridge.js\n</script>`,
    ].join('\n');

    const hasHtmlShell = /<html[\s>]/i.test(cleanedHtml) && /<body[\s>]/i.test(cleanedHtml);
    if (hasHtmlShell) {
      let result = cleanedHtml;
      if (/<\/head>/i.test(result)) {
        result = result.replace(/<\/head>/i, `${styleBlock}\n</head>`);
      } else {
        result = result.replace(/<body/i, `<head>${styleBlock}</head>\n<body`);
      }

      if (/<\/body>/i.test(result)) {
        result = result.replace(/<\/body>/i, `${scriptBlock}\n</body>`);
      } else {
        result += `\n${scriptBlock}`;
      }
      return result;
    }

    return [
      '<!DOCTYPE html>',
      '<html lang="en">',
      '<head>',
      '  <meta charset="utf-8">',
      '  <meta name="viewport" content="width=device-width, initial-scale=1">',
      styleBlock,
      '</head>',
      '<body>',
      cleanedHtml,
      scriptBlock,
      '</body>',
      '</html>',
    ].join('\n');
  }
}
