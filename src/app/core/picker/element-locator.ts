import type { PickedElementPayload } from '../models/bridge.model';
import type { LocatorAdapter } from './adapters/adapter';

export interface TargetSpec {
  selector: string;
  targetText?: string;
  targetLabel?: string;
  targetFallbacks?: string[];
}

export const NATIVE_INTERACTIVE_SELECTOR =
  'button, a, input, select, textarea, [role="button"], [role="menuitem"], [role="tab"], [role="combobox"], [role="listbox"], [role="checkbox"], [role="switch"], [role="radio"], [role="textbox"], [contenteditable="true"], [onclick]:not(body):not(html)';

export const DEFAULT_PRIORITY_ATTRIBUTES: readonly string[] = [
  'data-testid',
  'data-cy',
  'data-test',
  'data-id',
  'formcontrolname',
  'name',
  'aria-label',
];

const STANDALONE_STATE_CLASS =
  /^(is|has)-(active|selected|hover|hovered|focus|focused|pressed|open|opened|checked|expanded|collapsed|disabled|highlighted)$|^(active|selected|hover|hovered|focus|focused|pressed|open|opened|checked|expanded|collapsed|disabled|highlighted)$/i;

const DEFAULT_STATE_SUFFIX =
  /-(selected|hovered|hover|active|focused|focus|pressed|open|opened|checked|expanded|collapsed|disabled|highlighted)$/i;

const TOO_GENERIC_BASES = new Set([
  'item',
  'button',
  'btn',
  'box',
  'cell',
  'row',
  'menu',
  'label',
  'icon',
  'panel',
  'tab',
  'field',
  'text',
  'group',
  'container',
  'wrapper',
  'content',
  'header',
  'footer',
]);

export function normalizeText(value: string | null | undefined): string {
  return (value || '').replace(/\s+/g, ' ').trim();
}

export function escapeAttr(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function getAssociatedLabelText(el: Element): string {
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
    const doc = el.ownerDocument ?? document;
    const ref = doc.getElementById(labelledBy);
    if (ref) return normalizeText(ref.textContent);
  }
  return '';
}

export function matchesTargetConstraints(
  el: Element,
  spec: TargetSpec,
): boolean {
  if (spec.targetText) {
    const text = normalizeText(el.textContent);
    if (
      text !== spec.targetText &&
      !text.toLowerCase().includes(spec.targetText.toLowerCase())
    ) {
      return false;
    }
  }
  if (spec.targetLabel) {
    const label = getAssociatedLabelText(el);
    if (
      label !== spec.targetLabel &&
      !label.toLowerCase().includes(spec.targetLabel.toLowerCase())
    ) {
      return false;
    }
  }
  return true;
}

export function resolveAllMatchingElements(
  spec: TargetSpec | null,
  root: ParentNode = document,
): Element[] {
  if (!spec || !spec.selector) return [];
  const candidates = [spec.selector, ...(spec.targetFallbacks ?? [])];
  for (const sel of candidates) {
    if (!sel) continue;
    try {
      const nodes = Array.from(root.querySelectorAll(sel));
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

export function resolveTargetElement(
  spec: TargetSpec | null,
  root: ParentNode = document,
): Element | null {
  return resolveAllMatchingElements(spec, root)[0] ?? null;
}

/**
 * Generated-id rules shared across frameworks (React/MUI/Angular synthetic ids,
 * UUIDs, long numeric suffixes). Framework adapters may layer additional rules.
 */
export function isGenericGeneratedId(id: string): boolean {
  if (!id) return true;
  if (/^:r[0-9a-z]+:$/i.test(id)) return true;
  if (/^(mat|mui|ng|rc|radix|headlessui|ember|react)-?.*\d{2,}$/i.test(id)) {
    return true;
  }
  if (/[0-9a-f]{8}-[0-9a-f]{4}/i.test(id)) return true;
  if (/\d{4,}$/.test(id)) return true;
  return false;
}

export function isSemanticClass(cls: string): boolean {
  if (!cls || cls.startsWith('vd-')) return false;
  if (cls.length > 36) return false;
  // Skip CSS-in-JS / Tailwind arbitrary / hashed classes
  if (/^(css|sc|jss|makeStyles|Mui[A-Z].*-)-[a-zA-Z0-9]+$/.test(cls)) {
    return false;
  }
  if (/[\[\]:\/!]/.test(cls)) return false;
  return true;
}

/**
 * Converts a class name to a stable CSS selector token.
 * Collapses trailing transient state segments (e.g. `qx-menu-item-selected` -> `[class*="qx-menu-item"]`)
 * and skips pure state noise or overly generic collapsed bases.
 */
export function collapseStateClassToken(
  cls: string,
  stateSuffixPattern: RegExp = DEFAULT_STATE_SUFFIX,
): string | null {
  if (!isSemanticClass(cls)) return null;
  if (STANDALONE_STATE_CLASS.test(cls)) return null;

  if (stateSuffixPattern.test(cls)) {
    const base = cls.replace(stateSuffixPattern, '');
    if (base.length < 4 || TOO_GENERIC_BASES.has(base.toLowerCase())) {
      return null;
    }
    return `[class*="${escapeAttr(base)}"]`;
  }

  return `.${CSS.escape(cls)}`;
}

/**
 * Framework-agnostic snapping: native + ARIA interactive ancestor, `[onclick]`,
 * or a `<label>`'s associated control. Returns null when nothing native matches.
 */
export function snapNativeInteractive(rawTarget: Element): Element | null {
  const interactive = rawTarget.closest(NATIVE_INTERACTIVE_SELECTOR);
  if (interactive) return interactive;

  const labelEl = rawTarget.closest('label') as HTMLLabelElement | null;
  if (labelEl?.control) return labelEl.control;

  return null;
}

export function buildShortPath(el: Element, adapter: LocatorAdapter): string {
  const parts: string[] = [];
  const doc = el.ownerDocument ?? document;
  let cur: Element | null = el;
  let depth = 0;

  while (
    cur &&
    cur !== doc.body &&
    cur !== doc.documentElement &&
    depth < 4
  ) {
    const id = cur.id;
    if (id && !adapter.isGeneratedId(id)) {
      parts.unshift(`#${CSS.escape(id)}`);
      break;
    }
    const testId =
      cur.getAttribute('data-testid') || cur.getAttribute('data-id');
    if (testId && depth > 0) {
      const attr = cur.hasAttribute('data-testid')
        ? 'data-testid'
        : 'data-id';
      parts.unshift(`[${attr}="${escapeAttr(testId)}"]`);
      break;
    }

    const tag = cur.tagName.toLowerCase();
    let seg = tag;
    const parent: Element | null = cur.parentElement;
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

export function buildElementDescriptor(
  el: Element,
  adapter: LocatorAdapter,
): PickedElementPayload {
  const tag = el.tagName.toLowerCase();
  const doc = el.ownerDocument ?? document;
  const fallbacks: string[] = [];
  const candidates: Array<{
    selector: string;
    targetText?: string;
    targetLabel?: string;
  }> = [];

  // 1. Stable semantic/test attributes (adapter priority attrs first, deduped)
  const priorityAttrs = Array.from(
    new Set([
      ...(adapter.priorityAttributes ?? []),
      ...DEFAULT_PRIORITY_ATTRIBUTES,
    ]),
  );
  for (const attr of priorityAttrs) {
    const val = el.getAttribute(attr);
    if (val) {
      candidates.push({ selector: `[${attr}="${escapeAttr(val)}"]` });
    }
  }

  if (el.id && !adapter.isGeneratedId(el.id)) {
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

  // 3. Reusable tag/semantic classes + visible text
  // Skip form controls like <select> whose textContent concatenates all <option> labels.
  const isFormControlTag =
    tag === 'input' || tag === 'select' || tag === 'textarea';
  const visibleText = isFormControlTag ? '' : normalizeText(el.textContent);
  const rawClassTokens = Array.from(el.classList || [])
    .map((cls) => adapter.classSelectorToken(cls))
    .filter((token): token is string => Boolean(token));
  const exactClassSet = new Set(rawClassTokens.filter((t) => t.startsWith('.')));
  const classTokens = Array.from(
    new Set(
      rawClassTokens.filter((token) => {
        if (token.startsWith('[class*="') && token.endsWith('"]')) {
          const base = token.slice(9, -2);
          return !exactClassSet.has(`.${CSS.escape(base)}`);
        }
        return true;
      }),
    ),
  ).slice(0, 2);
  const classSuffix = classTokens.join('');

  if (visibleText && visibleText.length <= 60) {
    candidates.push({
      selector: `${tag}${classSuffix}`,
      targetText: visibleText,
    });
  } else if (classSuffix) {
    candidates.push({
      selector: `${tag}${classSuffix}`,
    });
  }

  // 4. Scoped structural path fallback
  const pathSelector = buildShortPath(el, adapter);
  if (pathSelector) {
    candidates.push({ selector: pathSelector });
  }

  // Pick first unique candidate as primary, keep up to 3 fallbacks
  let chosen = candidates[0] ?? { selector: pathSelector || tag };
  let bestCount = 999;

  for (const cand of candidates) {
    const matches = resolveAllMatchingElements(
      {
        selector: cand.selector,
        targetText: cand.targetText,
        targetLabel: cand.targetLabel,
      },
      doc,
    );
    if (matches.length === 1 && matches[0] === el) {
      chosen = cand;
      bestCount = 1;
      break;
    }
    const topLevelMatches = matches.filter(
      (m) => !matches.some((other) => other !== m && other.contains(m)),
    );
    if (topLevelMatches.length === 1 && topLevelMatches[0] === el) {
      chosen = cand;
      bestCount = 1;
      break;
    }
    if (
      topLevelMatches.length > 0 &&
      topLevelMatches.length < bestCount &&
      matches.includes(el)
    ) {
      chosen = cand;
      bestCount = topLevelMatches.length;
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
    framework: adapter.name,
  };
}
