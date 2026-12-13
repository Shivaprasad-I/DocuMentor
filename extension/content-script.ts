import type {
  BridgeErrorDetail,
  BridgeToHostMessage,
  FormFieldSnapshot,
  HostToBridgeCommand,
  PickedElementPayload,
  TableRowSnapshot,
} from '../src/app/core/models/bridge.model';

declare const chrome: {
  runtime: {
    sendMessage(message: unknown, callback?: () => void): void;
    onMessage: {
      addListener(
        cb: (
          raw: unknown,
          sender: unknown,
          sendResponse: (resp?: unknown) => void,
        ) => void,
      ): void;
    };
  };
};

declare global {
  interface Window {
    __VD_EXT_BRIDGE_INSTALLED__?: boolean;
  }
}

(function () {
  if (window.__VD_EXT_BRIDGE_INSTALLED__) return;
  window.__VD_EXT_BRIDGE_INSTALLED__ = true;

  interface TargetSpec {
    selector: string;
    targetText?: string;
    targetLabel?: string;
    targetFallbacks?: string[];
  }

  let activeHighlightSpec: TargetSpec | null = null;
  let activeHighlightColor: string | undefined;
  let activeCalloutInfo: {
    title: string;
    instruction: string | null;
    stepIndex: number;
    totalSteps: number;
  } | null = null;
  let activeMatchSpec: TargetSpec | null = null;
  let trainingMode = true;
  let hasValidation = false;
  let fieldSelectors: string[] = [];
  let tableSelectors: Array<{
    groupKey: string;
    rowSelector: string;
    fieldSelectors: Array<{ key: string; selector: string }>;
  }> = [];

  let pickerActive = false;
  let pickerHoverEl: Element | null = null;

  let activeErrors: BridgeErrorDetail[] = [];
  let hoveredErrorTarget: Element | null = null;
  let pendingReplayElement: HTMLElement | null = null;
  let bypassGateElement: HTMLElement | null = null;
  let rectTimerId: number | null = null;
  let lastRectSignature = '';

  function vdLog(label: string, detail?: unknown): void {
    const t = Math.round(performance.now());
    if (detail !== undefined) {
      console.log(`[DocuMentor][Content ${t}ms] ${label}`, detail);
    } else {
      console.log(`[DocuMentor][Content ${t}ms] ${label}`);
    }
  }

  const baseCss = `
@keyframes vd-pulse {
  0%, 100% { box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.35), 0 0 18px rgba(37, 99, 235, 0.45); }
  50% { box-shadow: 0 0 0 8px rgba(37, 99, 235, 0.15), 0 0 26px rgba(37, 99, 235, 0.65); }
}
@keyframes vd-error-pulse {
  0%, 100% { box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.35); }
  50% { box-shadow: 0 0 0 6px rgba(220, 38, 38, 0.18); }
}
@keyframes vd-info-pulse {
  0%, 100% { box-shadow: 0 0 0 4px rgba(217, 119, 6, 0.34), 0 0 16px rgba(217, 119, 6, 0.42); }
  50% { box-shadow: 0 0 0 7px rgba(217, 119, 6, 0.16), 0 0 22px rgba(217, 119, 6, 0.62); }
}
#vd-error-tooltip {
  position: fixed;
  z-index: 2147483647;
  pointer-events: none;
  max-width: 290px;
  background: #0f172a;
  color: #f8fafc;
  border: 1px solid #ef4444;
  border-radius: 9px;
  padding: 9px 11px;
  box-shadow: 0 14px 30px rgba(15, 23, 42, 0.34);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 12px;
  line-height: 1.4;
  display: none;
}
#vd-error-tooltip .vd-err-title { font-weight: 700; color: #fca5a5; margin-bottom: 2px; }
#vd-error-tooltip .vd-err-msg { color: #f8fafc; margin-bottom: 5px; }
#vd-error-tooltip .vd-err-conseq {
  background: rgba(245, 158, 11, 0.16);
  border-left: 2px solid #f59e0b;
  padding: 4px 7px;
  border-radius: 4px;
  color: #fde68a;
  font-size: 11.5px;
}
[data-vd-picker-hover="true"] {
  outline: 3px dashed #7c3aed !important;
  outline-offset: 2px !important;
  background-color: rgba(124, 58, 237, 0.08) !important;
  cursor: crosshair !important;
}
#vd-picker-badge {
  position: fixed;
  z-index: 2147483647;
  pointer-events: none;
  background: #4c1d95;
  color: #f5f3ff;
  border: 1px solid #a78bfa;
  border-radius: 6px;
  padding: 4px 8px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 11px;
  font-weight: 600;
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.3);
  display: none;
}
#vd-step-callout {
  position: fixed;
  z-index: 2147483646;
  pointer-events: none;
  width: 260px;
  max-width: calc(100vw - 24px);
  background: rgba(15, 23, 42, 0.95);
  color: #f8fafc;
  border: 1px solid #334155;
  border-radius: 10px;
  padding: 10px 12px;
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.28);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  display: none;
}
#vd-step-callout .vd-callout-badge {
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #60a5fa;
  margin-bottom: 2px;
}
#vd-step-callout .vd-callout-title {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.3;
}
#vd-step-callout .vd-callout-desc {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.4;
  color: #cbd5e1;
}
#vd-scroll-hint {
  position: fixed;
  z-index: 2147483647;
  pointer-events: auto;
  display: none;
  align-items: center;
  gap: 8px;
  background: #1d4ed8;
  color: #ffffff;
  padding: 7px 12px;
  border-radius: 999px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 12px;
  white-space: nowrap;
  box-shadow: 0 10px 24px rgba(29, 78, 216, 0.38);
}
#vd-scroll-hint .vd-scroll-arrow {
  font-weight: 800;
  font-size: 14px;
}
#vd-scroll-hint .vd-scroll-btn {
  background: rgba(255, 255, 255, 0.2);
  color: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 999px;
  padding: 3px 9px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
#vd-scroll-hint .vd-scroll-btn:hover {
  background: rgba(255, 255, 255, 0.32);
}
`;

  function ensureStyleTag(id: string, initialText = ''): HTMLStyleElement {
    let el = document.getElementById(id) as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement('style');
      el.id = id;
      if (initialText) el.textContent = initialText;
      (document.head || document.documentElement).appendChild(el);
    }
    return el;
  }

  ensureStyleTag('vd-base-style', baseCss);
  const stepStyleEl = ensureStyleTag('vd-step-style');
  const errorStyleEl = ensureStyleTag('vd-error-style');
  const infoStyleEl = ensureStyleTag('vd-info-style');

  function post(message: BridgeToHostMessage): void {
    try {
      chrome.runtime.sendMessage({ source: 'vd-content', message }, () => {
        // Ignore when Side Panel is closed
      });
    } catch {
      // Extension context invalidated on reload
    }
  }

  function toDto(rect: DOMRect | null) {
    if (!rect) return null;
    return {
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
      right: rect.right,
      bottom: rect.bottom,
    };
  }

  function isElementVisible(el: Element | null): boolean {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      parseFloat(style.opacity) === 0
    ) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function findScrollableAncestors(el: Element) {
    const list: Array<{ el: HTMLElement; canScrollY: boolean; canScrollX: boolean }> = [];
    let parent = el.parentElement;
    while (
      parent &&
      parent !== document.body &&
      parent !== document.documentElement
    ) {
      const style = window.getComputedStyle(parent);
      const canScrollY =
        (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
        parent.scrollHeight > parent.clientHeight + 2;
      const canScrollX =
        (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
        parent.scrollWidth > parent.clientWidth + 2;
      if (canScrollY || canScrollX) {
        list.push({ el: parent, canScrollY, canScrollX });
      }
      parent = parent.parentElement;
    }
    return list;
  }

  function computeScrollInfo(el: Element) {
    const rect = el.getBoundingClientRect();
    const ancestors = findScrollableAncestors(el);

    for (const item of ancestors) {
      const cRect = item.el.getBoundingClientRect();
      if (item.canScrollY && rect.bottom > cRect.bottom - 4) {
        return {
          needsScroll: true,
          direction: 'down' as const,
          containerRect: toDto(cRect),
        };
      }
      if (item.canScrollY && rect.top < cRect.top + 4) {
        return {
          needsScroll: true,
          direction: 'up' as const,
          containerRect: toDto(cRect),
        };
      }
      if (item.canScrollX && rect.right > cRect.right - 4) {
        return {
          needsScroll: true,
          direction: 'right' as const,
          containerRect: toDto(cRect),
        };
      }
      if (item.canScrollX && rect.left < cRect.left + 4) {
        return {
          needsScroll: true,
          direction: 'left' as const,
          containerRect: toDto(cRect),
        };
      }
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const vpRect = {
      top: 0,
      left: 0,
      width: vw,
      height: vh,
      right: vw,
      bottom: vh,
    };
    if (rect.bottom > vh - 4) {
      return { needsScroll: true, direction: 'down' as const, containerRect: vpRect };
    }
    if (rect.top < 4) {
      return { needsScroll: true, direction: 'up' as const, containerRect: vpRect };
    }
    if (rect.right > vw - 4) {
      return { needsScroll: true, direction: 'right' as const, containerRect: vpRect };
    }
    if (rect.left < 4) {
      return { needsScroll: true, direction: 'left' as const, containerRect: vpRect };
    }

    return { needsScroll: false, direction: null, containerRect: null };
  }

  function normalizeText(value: string | null | undefined): string {
    return (value || '').replace(/\s+/g, ' ').trim();
  }

  function getAssociatedLabelText(el: Element): string {
    if (
      el instanceof HTMLInputElement ||
      el instanceof HTMLSelectElement ||
      el instanceof HTMLTextAreaElement
    ) {
      if (el.labels && el.labels.length > 0) {
        return normalizeText(el.labels[0].textContent);
      }
    }
    const wrappingLabel = el.closest('label');
    if (wrappingLabel) {
      return normalizeText(wrappingLabel.textContent);
    }
    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      const ref = document.getElementById(labelledBy);
      if (ref) return normalizeText(ref.textContent);
    }
    return '';
  }

  function matchesTargetConstraints(el: Element, spec: TargetSpec): boolean {
    if (spec.targetText) {
      const text = normalizeText(el.textContent);
      if (text !== spec.targetText && !text.toLowerCase().includes(spec.targetText.toLowerCase())) {
        return false;
      }
    }
    if (spec.targetLabel) {
      const label = getAssociatedLabelText(el);
      if (label !== spec.targetLabel && !label.toLowerCase().includes(spec.targetLabel.toLowerCase())) {
        return false;
      }
    }
    return true;
  }

  function resolveAllMatchingElements(spec: TargetSpec | null): Element[] {
    if (!spec || !spec.selector) return [];
    const candidates = [spec.selector, ...(spec.targetFallbacks ?? [])];
    for (const sel of candidates) {
      if (!sel) continue;
      try {
        const nodes = Array.from(document.querySelectorAll(sel));
        const filtered = nodes.filter((n) => matchesTargetConstraints(n, spec));
        if (filtered.length > 0) {
          return filtered;
        }
      } catch {
        // Ignore malformed selector and try next fallback
      }
    }
    return [];
  }

  function resolveTargetElement(spec: TargetSpec | null): Element | null {
    return resolveAllMatchingElements(spec)[0] ?? null;
  }

  function clearStepStamp(): void {
    document.querySelectorAll('[data-vd-active-target="true"]').forEach((el) => {
      el.removeAttribute('data-vd-active-target');
    });
  }

  function ensureStepCallout(): HTMLDivElement {
    let box = document.getElementById('vd-step-callout') as HTMLDivElement | null;
    if (!box) {
      box = document.createElement('div');
      box.id = 'vd-step-callout';
      const badge = document.createElement('div');
      badge.className = 'vd-callout-badge';
      const title = document.createElement('div');
      title.className = 'vd-callout-title';
      const desc = document.createElement('p');
      desc.className = 'vd-callout-desc';
      box.appendChild(badge);
      box.appendChild(title);
      box.appendChild(desc);
      (document.body || document.documentElement).appendChild(box);
    }
    return box;
  }

  function hideStepCallout(): void {
    const box = document.getElementById('vd-step-callout');
    if (box) box.style.display = 'none';
  }

  function hideScrollHint(): void {
    const hint = document.getElementById('vd-scroll-hint');
    if (hint) hint.style.display = 'none';
  }

  function ensureScrollHint(): HTMLDivElement {
    let hint = document.getElementById('vd-scroll-hint') as HTMLDivElement | null;
    if (!hint) {
      hint = document.createElement('div');
      hint.id = 'vd-scroll-hint';
      const arrow = document.createElement('span');
      arrow.className = 'vd-scroll-arrow';
      const text = document.createElement('span');
      text.className = 'vd-scroll-text';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vd-scroll-btn';
      btn.textContent = 'Auto-scroll';
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const target = resolveTargetElement(activeHighlightSpec);
        if (target) {
          target.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
            inline: 'center',
          });
          window.setTimeout(scheduleRectUpdate, 320);
        }
      });
      hint.appendChild(arrow);
      hint.appendChild(text);
      hint.appendChild(btn);
      (document.body || document.documentElement).appendChild(hint);
    }
    return hint;
  }

  function updateScrollHint(
    visible: boolean,
    scrollInfo: {
      needsScroll: boolean;
      direction: 'up' | 'down' | 'left' | 'right' | null;
      containerRect: {
        top: number;
        left: number;
        width: number;
        height: number;
        right: number;
        bottom: number;
      } | null;
    },
  ): void {
    if (
      !visible ||
      !scrollInfo.needsScroll ||
      !scrollInfo.containerRect ||
      !activeHighlightSpec ||
      pickerActive
    ) {
      hideScrollHint();
      return;
    }

    const hint = ensureScrollHint();
    const arrowEl = hint.querySelector('.vd-scroll-arrow') as HTMLElement;
    const textEl = hint.querySelector('.vd-scroll-text') as HTMLElement;
    const dir = scrollInfo.direction ?? 'down';

    const arrows: Record<string, string> = {
      up: '↑',
      down: '↓',
      left: '←',
      right: '→',
    };
    arrowEl.textContent = arrows[dir] || '↓';
    const stepLabel = activeCalloutInfo?.title
      ? ` to find: ${activeCalloutInfo.title}`
      : ' to view target';
    textEl.textContent = `Scroll ${dir}${stepLabel}`;

    hint.style.display = 'inline-flex';
    const cRect = scrollInfo.containerRect;
    const hRect = hint.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = cRect.left + cRect.width / 2 - hRect.width / 2;
    let top = cRect.bottom - hRect.height - 14;

    if (dir === 'up') {
      top = cRect.top + 12;
    } else if (dir === 'left') {
      left = cRect.left + 12;
      top = cRect.top + cRect.height / 2 - hRect.height / 2;
    } else if (dir === 'right') {
      left = cRect.right - hRect.width - 12;
      top = cRect.top + cRect.height / 2 - hRect.height / 2;
    }

    left = Math.max(12, Math.min(left, vw - hRect.width - 12));
    top = Math.max(12, Math.min(top, vh - hRect.height - 12));
    hint.style.left = `${left}px`;
    hint.style.top = `${top}px`;
  }

  function updateStepCallout(el: Element | null, visible: boolean, needsScroll: boolean): void {
    if (!el || !visible || needsScroll || !activeCalloutInfo || pickerActive) {
      hideStepCallout();
      return;
    }

    const box = ensureStepCallout();
    const badge = box.querySelector('.vd-callout-badge') as HTMLElement;
    const title = box.querySelector('.vd-callout-title') as HTMLElement;
    const desc = box.querySelector('.vd-callout-desc') as HTMLElement;

    badge.textContent =
      activeCalloutInfo.totalSteps > 0
        ? `Step ${activeCalloutInfo.stepIndex + 1} of ${activeCalloutInfo.totalSteps}`
        : 'Current Step';
    title.textContent = activeCalloutInfo.title;
    if (activeCalloutInfo.instruction) {
      desc.textContent = activeCalloutInfo.instruction;
      desc.style.display = 'block';
    } else {
      desc.textContent = '';
      desc.style.display = 'none';
    }

    box.style.display = 'block';
    const rect = el.getBoundingClientRect();
    const boxRect = box.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 14;

    let left = rect.right + gap;
    let top = Math.max(12, Math.min(rect.top, vh - boxRect.height - 12));

    if (left + boxRect.width > vw - 12) {
      // Try left side if room, otherwise below/above
      if (rect.left - gap - boxRect.width >= 12) {
        left = rect.left - gap - boxRect.width;
      } else {
        left = Math.max(12, Math.min(rect.left, vw - boxRect.width - 12));
        top = rect.bottom + gap;
        if (top + boxRect.height > vh - 12) {
          top = Math.max(12, rect.top - boxRect.height - gap);
        }
      }
    }

    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
  }

  function applyStepHighlight(spec: TargetSpec | null, color?: string): void {
    clearStepStamp();
    if (!spec) {
      vdLog('applyStepHighlight(null) -> clearing highlight & callout');
      stepStyleEl.textContent = '';
      hideStepCallout();
      hideScrollHint();
      return;
    }
    const targetEl = resolveTargetElement(spec);
    if (targetEl) {
      targetEl.setAttribute('data-vd-active-target', 'true');
      const visible = isElementVisible(targetEl);
      const scrollInfo = visible
        ? computeScrollInfo(targetEl)
        : { needsScroll: false, direction: null, containerRect: null };
      vdLog('applyStepHighlight matched', {
        selector: spec.selector,
        visible,
        needsScroll: scrollInfo.needsScroll,
        hasCalloutInfo: Boolean(activeCalloutInfo),
      });
      updateStepCallout(targetEl, visible, scrollInfo.needsScroll);
      updateScrollHint(visible, scrollInfo);
    } else {
      vdLog('applyStepHighlight target NOT FOUND', spec);
      hideStepCallout();
      hideScrollHint();
    }
    const accent = color || '#2563eb';
    stepStyleEl.textContent = `
[data-vd-active-target="true"] {
  outline: 3px solid ${accent} !important;
  outline-offset: 2px !important;
  animation: vd-pulse 1.6s ease-in-out infinite !important;
}`;
  }

  function clearInfoHighlight(): void {
    document.querySelectorAll('[data-vd-info-target="true"]').forEach((el) => {
      el.removeAttribute('data-vd-info-target');
    });
    infoStyleEl.textContent = '';
  }

  function applyInfoHighlight(spec: TargetSpec | null): void {
    clearInfoHighlight();
    if (!spec) return;
    const el = resolveTargetElement(spec);
    if (!el) return;
    el.setAttribute('data-vd-info-target', 'true');
    infoStyleEl.textContent = `
[data-vd-info-target="true"] {
  outline: 3px solid #d97706 !important;
  outline-offset: 2px !important;
  background-color: rgba(254, 243, 199, 0.35) !important;
  animation: vd-info-pulse 1.6s ease-in-out infinite !important;
}`;
    el.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
      inline: 'center',
    });
  }

  function applyErrorHighlight(errors: BridgeErrorDetail[]): void {
    activeErrors = Array.isArray(errors) ? errors : [];
    const selectors = activeErrors.map((e) => e.selector).filter(Boolean);
    if (!selectors.length) {
      errorStyleEl.textContent = '';
      hideErrorTooltip();
      return;
    }
    errorStyleEl.textContent = `
${selectors.join(', ')} {
  outline: 3px solid #dc2626 !important;
  outline-offset: 2px !important;
  background-color: rgba(254, 226, 226, 0.35) !important;
  animation: vd-error-pulse 1.4s ease-in-out infinite !important;
}`;
  }

  function ensureErrorTooltip(): HTMLDivElement {
    let tip = document.getElementById('vd-error-tooltip') as HTMLDivElement | null;
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'vd-error-tooltip';
      const titleEl = document.createElement('div');
      titleEl.className = 'vd-err-title';
      const msgEl = document.createElement('div');
      msgEl.className = 'vd-err-msg';
      const conseqEl = document.createElement('div');
      conseqEl.className = 'vd-err-conseq';
      tip.appendChild(titleEl);
      tip.appendChild(msgEl);
      tip.appendChild(conseqEl);
      (document.body || document.documentElement).appendChild(tip);
    }
    return tip;
  }

  function hideErrorTooltip(): void {
    hoveredErrorTarget = null;
    const tip = document.getElementById('vd-error-tooltip');
    if (tip) tip.style.display = 'none';
  }

  function findErrorMatch(
    target: Element | null,
  ): { el: Element; err: BridgeErrorDetail } | null {
    if (!target || !activeErrors.length) return null;
    for (const err of activeErrors) {
      if (!err.selector) continue;
      try {
        const matched = target.closest(err.selector);
        if (matched) return { el: matched, err };
      } catch {
        // Ignore malformed selector
      }
    }
    return null;
  }

  function showErrorTooltip(el: Element, err: BridgeErrorDetail): void {
    const tip = ensureErrorTooltip();
    const titleEl = tip.querySelector('.vd-err-title');
    const msgEl = tip.querySelector('.vd-err-msg');
    const conseqEl = tip.querySelector('.vd-err-conseq') as HTMLElement | null;
    if (titleEl) titleEl.textContent = err.label || 'Field issue';
    if (msgEl) msgEl.textContent = err.message || '';
    if (conseqEl) {
      conseqEl.textContent = err.consequence ? `Consequence: ${err.consequence}` : '';
      conseqEl.style.display = err.consequence ? 'block' : 'none';
    }

    tip.style.display = 'block';
    const rect = el.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    let left = rect.left;
    let top = rect.bottom + 8;
    if (left + tipRect.width > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - tipRect.width - 8);
    }
    if (top + tipRect.height > window.innerHeight - 8) {
      top = Math.max(8, rect.top - tipRect.height - 8);
    }
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  function readElementValue(el: Element): string | boolean {
    if (el instanceof HTMLInputElement) {
      if (el.type === 'checkbox' || el.type === 'radio') {
        return el.checked;
      }
      return el.value;
    }
    if (el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) {
      return el.value;
    }
    // Fallback for custom ARIA / React / MUI controls
    const ariaChecked = el.getAttribute('aria-checked');
    if (ariaChecked === 'true' || ariaChecked === 'false') {
      return ariaChecked === 'true';
    }
    const hiddenInput = el.querySelector(
      'input[type="hidden"], input',
    ) as HTMLInputElement | null;
    if (hiddenInput && hiddenInput.value) {
      return hiddenInput.value;
    }
    return (el.textContent || '').trim();
  }

  function collectFormSnapshot(): Record<string, FormFieldSnapshot> {
    const snapshot: Record<string, FormFieldSnapshot> = {};

    const capture = (key: string, selector: string, el: Element) => {
      const value = readElementValue(el);
      let validityMessage = '';
      if (
        el instanceof HTMLInputElement ||
        el instanceof HTMLSelectElement ||
        el instanceof HTMLTextAreaElement
      ) {
        validityMessage = el.validationMessage || '';
      }
      snapshot[key] = { key, selector, value, validityMessage };
    };

    // 1. Auto-discover [data-id] controls
    document
      .querySelectorAll('input[data-id], select[data-id], textarea[data-id]')
      .forEach((el) => {
        const key = el.getAttribute('data-id');
        if (key) {
          capture(key, `[data-id="${key}"]`, el);
        }
      });

    // 2. Capture arbitrary CSS selectors declared in step validations
    for (const selector of fieldSelectors) {
      try {
        const el = document.querySelector(selector);
        if (el) {
          capture(selector, selector, el);
        }
      } catch {
        // Ignore invalid selector
      }
    }

    return snapshot;
  }

  function collectTableGroups(): Record<string, TableRowSnapshot[]> {
    const groups: Record<string, TableRowSnapshot[]> = {};

    // 1. Declarative [data-table-group] / [data-vd-table] tables
    document
      .querySelectorAll('[data-table-group], [data-vd-table]')
      .forEach((tableEl) => {
        const groupKey =
          tableEl.getAttribute('data-table-group') ||
          tableEl.getAttribute('data-vd-table');
        if (!groupKey) return;
        const rows: TableRowSnapshot[] = [];
        tableEl
          .querySelectorAll('[data-row], [data-vd-row]')
          .forEach((rowEl) => {
            const rowSnapshot: TableRowSnapshot = {};
            rowEl
              .querySelectorAll('[data-field], [data-vd-col]')
              .forEach((cellEl) => {
                const colKey =
                  cellEl.getAttribute('data-field') ||
                  cellEl.getAttribute('data-vd-col');
                if (!colKey) return;
                rowSnapshot[colKey] = {
                  key: colKey,
                  selector: `[data-field="${colKey}"]`,
                  value: readElementValue(cellEl),
                };
              });
            if (Object.keys(rowSnapshot).length > 0) {
              rows.push(rowSnapshot);
            }
          });
        groups[groupKey] = rows;
      });

    // 2. Arbitrary table selectors declared in step.tableValidations
    for (const cfg of tableSelectors) {
      if (groups[cfg.groupKey]) continue;
      try {
        const rowEls = document.querySelectorAll(cfg.rowSelector);
        const rows: TableRowSnapshot[] = [];
        rowEls.forEach((rowEl) => {
          const rowSnapshot: TableRowSnapshot = {};
          for (const f of cfg.fieldSelectors) {
            const cellEl = rowEl.querySelector(f.selector);
            if (cellEl) {
              rowSnapshot[f.key] = {
                key: f.key,
                selector: f.selector,
                value: readElementValue(cellEl),
              };
            }
          }
          if (Object.keys(rowSnapshot).length > 0) {
            rows.push(rowSnapshot);
          }
        });
        groups[cfg.groupKey] = rows;
      } catch {
        // Ignore malformed selector
      }
    }

    return groups;
  }

  function collectAppErrors(): Array<{ field: string; message: string }> {
    const errors: Array<{ field: string; message: string }> = [];
    for (const selector of fieldSelectors) {
      try {
        const el = document.querySelector(selector);
        if (!el) continue;
        if (
          (el instanceof HTMLInputElement ||
            el instanceof HTMLSelectElement ||
            el instanceof HTMLTextAreaElement) &&
          !el.checkValidity()
        ) {
          errors.push({
            field: selector,
            message: el.validationMessage || 'Invalid value',
          });
        } else if (el.getAttribute('aria-invalid') === 'true') {
          errors.push({
            field: selector,
            message: el.getAttribute('aria-errormessage') || 'Invalid value',
          });
        }
      } catch {
        // Ignore invalid selector
      }
    }
    return errors;
  }

  function postTargetRect(payload: BridgeToHostMessage & { type: 'VD_TARGET_RECT' }): void {
    const p = payload.payload;
    const sig = JSON.stringify([
      p.selector,
      p.found,
      p.visible,
      p.needsScroll,
      p.scrollDirection,
      p.targetRect ? Math.round(p.targetRect.top) : null,
      p.targetRect ? Math.round(p.targetRect.left) : null,
      p.targetRect ? Math.round(p.targetRect.width) : null,
      p.targetRect ? Math.round(p.targetRect.height) : null,
    ]);
    if (sig === lastRectSignature) return;
    lastRectSignature = sig;
    post(payload);
  }

  function emitTargetRect(): void {
    const t0 = performance.now();
    const spec = activeHighlightSpec || activeMatchSpec;
    if (!spec) {
      postTargetRect({
        type: 'VD_TARGET_RECT',
        payload: {
          selector: '',
          found: false,
          visible: false,
          needsScroll: false,
          scrollDirection: null,
          targetRect: null,
          scrollContainerRect: null,
        },
      });
      return;
    }

    const el = resolveTargetElement(spec);
    if (activeHighlightSpec && el && el.getAttribute('data-vd-active-target') !== 'true') {
      clearStepStamp();
      el.setAttribute('data-vd-active-target', 'true');
    }

    if (!el) {
      hideStepCallout();
      hideScrollHint();
      postTargetRect({
        type: 'VD_TARGET_RECT',
        payload: {
          selector: spec.selector,
          found: false,
          visible: false,
          needsScroll: false,
          scrollDirection: null,
          targetRect: null,
          scrollContainerRect: null,
        },
      });
      return;
    }

    const visible = isElementVisible(el);
    const scrollInfo = visible
      ? computeScrollInfo(el)
      : { needsScroll: false, direction: null, containerRect: null };
    if (activeHighlightSpec) {
      updateStepCallout(el, visible, scrollInfo.needsScroll);
      updateScrollHint(visible, scrollInfo);
    } else {
      hideStepCallout();
      hideScrollHint();
    }

    postTargetRect({
      type: 'VD_TARGET_RECT',
      payload: {
        selector: spec.selector,
        found: true,
        visible,
        needsScroll: scrollInfo.needsScroll,
        scrollDirection: scrollInfo.direction,
        targetRect: toDto(el.getBoundingClientRect()),
        scrollContainerRect: scrollInfo.containerRect,
      },
    });
    const elapsed = Math.round(performance.now() - t0);
    if (elapsed > 15) {
      vdLog(`emitTargetRect slow (${elapsed}ms)`, { selector: spec.selector, visible });
    }
  }

  function scheduleRectUpdate(): void {
    if (!activeHighlightSpec && !activeMatchSpec) return;
    if (rectTimerId !== null) return;
    rectTimerId = window.setTimeout(() => {
      rectTimerId = null;
      emitTargetRect();
      if (hoveredErrorTarget) {
        const match = findErrorMatch(hoveredErrorTarget);
        if (match) showErrorTooltip(match.el, match.err);
      }
    }, 250);
  }

  function describeElement(el: Element): {
    targetSelector: string;
    targetDataId: string | null;
    targetClasses: string[];
  } {
    const dataId = el.getAttribute('data-id');
    const classes = Array.from(el.classList || []);
    let targetSelector = el.tagName.toLowerCase();
    if (dataId) {
      targetSelector = `[data-id="${dataId}"]`;
    } else if (el.id) {
      targetSelector = `#${el.id}`;
    } else if (classes.length) {
      targetSelector = `${targetSelector}.${classes[0]}`;
    }
    return { targetSelector, targetDataId: dataId, targetClasses: classes };
  }

  function resolveMatchedElement(rawTarget: Element): Element | null {
    if (!activeMatchSpec) return null;
    const matches = resolveAllMatchingElements(activeMatchSpec);
    for (const candidate of matches) {
      if (candidate === rawTarget || candidate.contains(rawTarget)) {
        return candidate;
      }
    }
    return null;
  }

  // ---- Visual Element Picker & Resilient Locator Generator ----

  function isGeneratedId(id: string): boolean {
    if (!id) return true;
    if (/^:r[0-9a-z]+:$/i.test(id)) return true;
    if (/^(mat|mui|ng|rc|radix|headlessui|ember|react)-?.*\d{2,}$/i.test(id)) return true;
    if (/[0-9a-f]{8}-[0-9a-f]{4}/i.test(id)) return true;
    if (/\d{4,}$/.test(id)) return true;
    return false;
  }

  function escapeAttr(val: string): string {
    return val.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  function isSemanticClass(cls: string): boolean {
    if (!cls || cls.startsWith('vd-')) return false;
    if (cls.length > 36) return false;
    // Skip CSS-in-JS / Tailwind arbitrary / hashed classes
    if (/^(css|sc|jss|makeStyles|Mui[A-Z].*-)-[a-zA-Z0-9]+$/.test(cls)) return false;
    if (/[\[\]:\/!]/.test(cls)) return false;
    return true;
  }

  function buildShortPath(el: Element): string {
    const parts: string[] = [];
    let cur: Element | null = el;
    let depth = 0;

    while (cur && cur !== document.body && cur !== document.documentElement && depth < 4) {
      const id = cur.id;
      if (id && !isGeneratedId(id)) {
        parts.unshift(`#${CSS.escape(id)}`);
        break;
      }
      const testId = cur.getAttribute('data-testid') || cur.getAttribute('data-id');
      if (testId && depth > 0) {
        const attr = cur.hasAttribute('data-testid') ? 'data-testid' : 'data-id';
        parts.unshift(`[${attr}="${escapeAttr(testId)}"]`);
        break;
      }

      const tag = cur.tagName.toLowerCase();
      let seg = tag;
      const parent = cur.parentElement;
      if (parent) {
        const sameTagSiblings = Array.from(parent.children).filter(
          (c) => c.tagName === cur!.tagName,
        );
        if (sameTagSiblings.length > 1) {
          seg += `:nth-of-type(${sameTagSiblings.indexOf(cur) + 1})`;
        }
      }
      parts.unshift(seg);
      cur = parent;
      depth++;
    }

    return parts.join(' > ');
  }

  function buildElementDescriptor(el: Element): PickedElementPayload {
    const tag = el.tagName.toLowerCase();
    const fallbacks: string[] = [];
    const candidates: Array<{ selector: string; targetText?: string; targetLabel?: string }> = [];

    // 1. Stable semantic/test attributes
    const priorityAttrs = [
      'data-testid',
      'data-cy',
      'data-test',
      'data-id',
      'formcontrolname',
      'name',
      'aria-label',
    ];
    for (const attr of priorityAttrs) {
      const val = el.getAttribute(attr);
      if (val) {
        candidates.push({ selector: `[${attr}="${escapeAttr(val)}"]` });
      }
    }

    if (el.id && !isGeneratedId(el.id)) {
      candidates.push({ selector: `#${CSS.escape(el.id)}` });
    }

    if (tag === 'a') {
      const href = el.getAttribute('href');
      if (href && href !== '#' && !href.startsWith('javascript:')) {
        candidates.push({ selector: `a[href="${escapeAttr(href)}"]` });
      }
    }

    // 2. Label-matched form control
    const labelText = getAssociatedLabelText(el);
    if (
      labelText &&
      labelText.length <= 60 &&
      (tag === 'input' || tag === 'select' || tag === 'textarea')
    ) {
      const typeAttr = el.getAttribute('type');
      const base = typeAttr ? `${tag}[type="${escapeAttr(typeAttr)}"]` : tag;
      candidates.push({ selector: base, targetLabel: labelText });
    }

    // 3. Reusable tag/semantic classes + visible text (skip form controls like <select> whose textContent is all <option>s)
    const isFormControlTag = tag === 'input' || tag === 'select' || tag === 'textarea';
    const visibleText = isFormControlTag ? '' : normalizeText(el.textContent);
    const semanticClasses = Array.from(el.classList || [])
      .filter(isSemanticClass)
      .slice(0, 2);
    const classSuffix = semanticClasses.map((c) => `.${CSS.escape(c)}`).join('');
    if (visibleText && visibleText.length <= 60) {
      candidates.push({
        selector: `${tag}${classSuffix}`,
        targetText: visibleText,
      });
    }

    // 4. Scoped structural path fallback
    const pathSelector = buildShortPath(el);
    if (pathSelector) {
      candidates.push({ selector: pathSelector });
    }

    // Pick first unique candidate as primary, keep up to 3 fallbacks
    let chosen = candidates[0] ?? { selector: pathSelector || tag };
    let bestCount = 999;

    for (const cand of candidates) {
      const matches = resolveAllMatchingElements({
        selector: cand.selector,
        targetText: cand.targetText,
        targetLabel: cand.targetLabel,
      });
      if (matches.length === 1 && matches[0] === el) {
        chosen = cand;
        bestCount = 1;
        break;
      }
      if (matches.length > 0 && matches.length < bestCount && matches.includes(el)) {
        chosen = cand;
        bestCount = matches.length;
      }
    }

    for (const cand of candidates) {
      if (cand.selector !== chosen.selector && !fallbacks.includes(cand.selector)) {
        fallbacks.push(cand.selector);
        if (fallbacks.length >= 3) break;
      }
    }

    const previewLabel =
      visibleText && visibleText.length <= 40
        ? `<${tag}> "${visibleText}"`
        : labelText
          ? `<${tag}> (${labelText})`
          : `<${tag}> ${chosen.selector}`;

    const isSubmit =
      tag === 'form' ||
      (tag === 'button' && el.getAttribute('type') === 'submit');

    return {
      target: chosen.selector,
      targetText: chosen.targetText,
      targetLabel: chosen.targetLabel,
      targetFallbacks: fallbacks,
      previewLabel,
      matchCount: bestCount === 999 ? 1 : bestCount,
      advanceOn: isSubmit ? 'submit' : 'click',
    };
  }

  function ensurePickerBadge(): HTMLDivElement {
    let badge = document.getElementById('vd-picker-badge') as HTMLDivElement | null;
    if (!badge) {
      badge = document.createElement('div');
      badge.id = 'vd-picker-badge';
      (document.body || document.documentElement).appendChild(badge);
    }
    return badge;
  }

  function clearPickerHover(): void {
    if (pickerHoverEl) {
      pickerHoverEl.removeAttribute('data-vd-picker-hover');
      pickerHoverEl = null;
    }
    const badge = document.getElementById('vd-picker-badge');
    if (badge) badge.style.display = 'none';
  }

  function startPicker(): void {
    pickerActive = true;
    clearStepStamp();
    hideStepCallout();
    hideScrollHint();
    stepStyleEl.textContent = '';
    vdLog('Picker started');
  }

  function stopPicker(): void {
    pickerActive = false;
    clearPickerHover();
    vdLog('Picker stopped');
  }

  function snapInteractiveTarget(rawTarget: Element): Element {
    const interactive = rawTarget.closest(
      'button, a, input, select, textarea, [role="button"], [role="menuitem"], [role="tab"], [role="combobox"], [role="listbox"], [role="checkbox"], [role="switch"], [role="radio"], [contenteditable="true"]',
    );
    if (interactive) return interactive;

    const labelEl = rawTarget.closest('label');
    if (labelEl?.control) return labelEl.control;

    return rawTarget;
  }

  function handleUserAction(
    eventType: 'click' | 'submit',
    rawTarget: EventTarget | null,
    event: Event,
  ): void {
    if (!(rawTarget instanceof Element)) return;
    if (rawTarget.closest('#vd-scroll-hint')) return;

    if (pickerActive) {
      if (eventType === 'click') {
        event.preventDefault();
        event.stopImmediatePropagation();
        const picked = snapInteractiveTarget(rawTarget);
        stopPicker();
        const descriptor = buildElementDescriptor(picked);
        activeHighlightSpec = {
          selector: descriptor.target,
          targetText: descriptor.targetText,
          targetLabel: descriptor.targetLabel,
          targetFallbacks: descriptor.targetFallbacks,
        };
        applyStepHighlight(activeHighlightSpec, '#2563eb');
        post({ type: 'VD_ELEMENT_PICKED', payload: descriptor });
      }
      return;
    }

    const t0 = performance.now();

    if (
      bypassGateElement &&
      (rawTarget === bypassGateElement || bypassGateElement.contains(rawTarget))
    ) {
      bypassGateElement = null;
      return;
    }

    const matchedEl = resolveMatchedElement(rawTarget);
    const matchedTargetSelector = matchedEl ? (activeMatchSpec?.selector ?? null) : null;
    const isFormControl = Boolean(
      rawTarget.closest('input, select, textarea, label'),
    );
    const isFormInteraction = Boolean(
      !matchedEl && rawTarget.closest('form, [data-vd-table], table'),
    );

    // In Guided Mode on a validated Save/Submit step, hold the live app's action
    // until DocuMentor verifies there are no mistakes.
    if (
      matchedEl instanceof HTMLElement &&
      trainingMode &&
      hasValidation
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      pendingReplayElement = matchedEl;
    }

    const shouldCollectValidationData =
      Boolean(matchedEl) && (hasValidation || eventType === 'submit');

    const desc = describeElement(matchedEl || rawTarget);
    post({
      type: 'VD_USER_ACTION',
      payload: {
        eventType,
        targetSelector: desc.targetSelector,
        matchedTargetSelector,
        targetDataId: desc.targetDataId,
        targetClasses: desc.targetClasses,
        isFormControl,
        isFormInteraction,
        formSnapshot: shouldCollectValidationData ? collectFormSnapshot() : {},
        tableGroups: shouldCollectValidationData ? collectTableGroups() : {},
        appErrors: shouldCollectValidationData ? collectAppErrors() : [],
      },
    });

    vdLog(`handleUserAction(${eventType}) in ${Math.round(performance.now() - t0)}ms`, {
      target: desc.targetSelector,
      matched: Boolean(matchedEl),
      shouldCollectValidationData,
    });
    window.setTimeout(scheduleRectUpdate, 80);
  }

  document.addEventListener(
    'pointerdown',
    (e) => {
      if (pickerActive) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  document.addEventListener(
    'mousedown',
    (e) => {
      if (pickerActive) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  document.addEventListener(
    'click',
    (e) => handleUserAction('click', e.target as Element | null, e),
    true,
  );
  document.addEventListener(
    'submit',
    (e) => handleUserAction('submit', e.target as Element | null, e),
    true,
  );
  document.addEventListener(
    'mouseover',
    (e) => {
      if (pickerActive && e.target instanceof Element) {
        if (e.target.id?.startsWith('vd-')) return;
        const candidate = snapInteractiveTarget(e.target);
        if (pickerHoverEl !== candidate) {
          clearPickerHover();
          pickerHoverEl = candidate;
          candidate.setAttribute('data-vd-picker-hover', 'true');
        }
        const badge = ensurePickerBadge();
        const txt = normalizeText(candidate.textContent);
        const tag = candidate.tagName.toLowerCase();
        badge.textContent = txt && txt.length <= 32 ? `<${tag}> "${txt}"` : `<${tag}>`;
        const rect = candidate.getBoundingClientRect();
        badge.style.display = 'block';
        badge.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - 180))}px`;
        badge.style.top = `${Math.max(8, rect.top - 26)}px`;
        return;
      }

      const match = findErrorMatch(e.target as Element | null);
      if (match) {
        hoveredErrorTarget = match.el;
        showErrorTooltip(match.el, match.err);
      } else if (hoveredErrorTarget) {
        hideErrorTooltip();
      }
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (pickerActive && e.key === 'Escape') {
        e.preventDefault();
        stopPicker();
        post({ type: 'VD_PICKER_CANCELLED' });
      }
    },
    true,
  );
  document.addEventListener(
    'focusin',
    (e) => {
      const match = findErrorMatch(e.target as Element | null);
      if (match) {
        hoveredErrorTarget = match.el;
        showErrorTooltip(match.el, match.err);
      }
    },
    true,
  );
  document.addEventListener('scroll', scheduleRectUpdate, true);
  window.addEventListener('resize', scheduleRectUpdate);

  const observer = new MutationObserver((mutations) => {
    const onlyVdInternal = mutations.every((m) => {
      const target = m.target as Element | null;
      return Boolean(
        target &&
          (target.id?.startsWith('vd-') ||
            target.closest?.('#vd-error-tooltip, #vd-step-callout, #vd-scroll-hint')),
      );
    });
    if (onlyVdInternal) return;
    scheduleRectUpdate();
  });
  if (document.body || document.documentElement) {
    observer.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'open'],
    });
  }

  chrome.runtime.onMessage.addListener((raw, _sender, sendResponse) => {
    const envelope = raw as
      | {
          source?: string;
          type?: string;
          command?: HostToBridgeCommand;
        }
      | undefined;
    if (!envelope || envelope.source !== 'vd-sidepanel') return;

    if (envelope.type === 'VD_HOST_PING') {
      vdLog('Received VD_HOST_PING');
      lastRectSignature = '';
      post({ type: 'VD_BRIDGE_READY' });
      scheduleRectUpdate();
      sendResponse({ ok: true });
      return;
    }

    const cmd = envelope.command;
    if (!cmd) {
      sendResponse({ ok: false });
      return;
    }
    vdLog(`Received command: ${cmd.type}`);

    switch (cmd.type) {
      case 'VD_SET_TARGET':
        lastRectSignature = '';
        clearInfoHighlight();
        activeHighlightColor = cmd.highlightColor;
        activeCalloutInfo =
          cmd.selector && cmd.stepTitle
            ? {
                title: cmd.stepTitle,
                instruction: cmd.stepInstruction ?? null,
                stepIndex: cmd.stepIndex ?? 0,
                totalSteps: cmd.totalSteps ?? 0,
              }
            : null;
        activeHighlightSpec = cmd.selector
          ? {
              selector: cmd.selector,
              targetText: cmd.targetText,
              targetLabel: cmd.targetLabel,
              targetFallbacks: cmd.targetFallbacks,
            }
          : null;
        activeMatchSpec =
          cmd.stepTarget || cmd.selector
            ? {
                selector: (cmd.stepTarget ?? cmd.selector) as string,
                targetText: cmd.targetText,
                targetLabel: cmd.targetLabel,
                targetFallbacks: cmd.targetFallbacks,
              }
            : null;
        hasValidation = Boolean(cmd.hasValidation);
        fieldSelectors = cmd.fieldSelectors ?? [];
        tableSelectors = cmd.tableSelectors ?? [];
        applyStepHighlight(activeHighlightSpec, activeHighlightColor);
        scheduleRectUpdate();
        break;
      case 'VD_START_PICKER':
        startPicker();
        break;
      case 'VD_STOP_PICKER':
        stopPicker();
        break;
      case 'VD_PREVIEW_TARGET':
        stopPicker();
        clearInfoHighlight();
        activeCalloutInfo = null;
        activeHighlightSpec = cmd.selector
          ? {
              selector: cmd.selector,
              targetText: cmd.targetText,
              targetLabel: cmd.targetLabel,
              targetFallbacks: cmd.targetFallbacks,
            }
          : null;
        applyStepHighlight(activeHighlightSpec, '#2563eb');
        if (activeHighlightSpec) {
          const previewEl = resolveTargetElement(activeHighlightSpec);
          previewEl?.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
            inline: 'center',
          });
        }
        break;
      case 'VD_HIGHLIGHT_INFO':
        applyInfoHighlight(
          cmd.selector
            ? {
                selector: cmd.selector,
                targetText: cmd.targetText,
                targetLabel: cmd.targetLabel,
                targetFallbacks: cmd.targetFallbacks,
              }
            : null,
        );
        break;
      case 'VD_SET_TRAINING_MODE':
        trainingMode = Boolean(cmd.enabled);
        break;
      case 'VD_ACTION_VERDICT':
        if (cmd.valid && pendingReplayElement) {
          const elToReplay = pendingReplayElement;
          pendingReplayElement = null;
          bypassGateElement = elToReplay;
          if (elToReplay instanceof HTMLFormElement) {
            elToReplay.requestSubmit();
          } else {
            elToReplay.click();
          }
        } else {
          pendingReplayElement = null;
        }
        break;
      case 'VD_HIGHLIGHT_ERRORS':
        applyErrorHighlight(cmd.errors || []);
        break;
      case 'VD_CLEAR_ERRORS':
        applyErrorHighlight([]);
        break;
      case 'VD_SCROLL_TO_TARGET':
        if (cmd.selector) {
          const target = resolveTargetElement({
            selector: cmd.selector,
            targetText: cmd.targetText,
            targetLabel: cmd.targetLabel,
            targetFallbacks: cmd.targetFallbacks,
          });
          if (target) {
            target.scrollIntoView({
              behavior: 'smooth',
              block: 'center',
              inline: 'center',
            });
            window.setTimeout(scheduleRectUpdate, 320);
          }
        }
        break;
    }
    sendResponse({ ok: true });
  });

  post({ type: 'VD_BRIDGE_READY' });
})();
