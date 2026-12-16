import {
  collapseStateClassToken,
  isGenericGeneratedId,
  snapNativeInteractive,
} from '../element-locator';
import type { LocatorAdapter } from './adapter';

// Qooxdoo / legacy toolkit sequential ids (id_883, qx-12, ...) reassigned every load.
const QX_GENERATED_ID = /^(id|qx|ext|gwt|dijit|dojox?|yui)[-_]?\d+$/i;

// Named Qooxdoo form-field containers that wrap a bare inner <input>/<textarea>.
const QX_NAMED_FORM_WIDGET_SELECTOR =
  '[name][class*="textfield"], [name][class*="textarea"], [name][class*="combobox"], [name][class*="datefield"], [name][class*="spinner"], [name][class*="selectbox"]';

// Interactive action & form widgets rendered as <div>s without native/ARIA roles.
// Excludes layout containers (bar/pane/container) and decorative child labels/icons.
const QX_WIDGET_SELECTOR = [
  '[class*="toolbar-button"]:not([class*="button-label"]):not([class*="button-icon"])',
  '[class*="menu-button"]:not([class*="button-label"]):not([class*="button-icon"])',
  '[class*="tabview-page-button"]:not([class*="button-label"]):not([class*="button-icon"])',
  '[class*="button"]:not([class*="button-bar"]):not([class*="buttons"]):not([class*="button-label"]):not([class*="button-icon"]):not([class*="combobox-button"])',
  '[class*="Button"]:not([class*="ButtonBar"])',
  '[class*="header-cell"]:not([class*="header-cell-label"]):not([class*="header-cell-icon"])',
  '[class*="menu-item"]:not([class*="menu-item-label"]):not([class*="menu-item-icon"])',
  '[class*="checkbox"]:not([class*="checkbox-label"]):not([class*="checkbox-icon"])',
  '[class*="radiobutton"]:not([class*="radiobutton-label"]):not([class*="radiobutton-icon"])',
  '[class*="selectbox"]:not([class*="selectbox-label"]):not([class*="selectbox-icon"]):not([class*="selectbox-arrow"])',
  '[class*="combobox"]:not([class*="combobox-label"]):not([class*="combobox-icon"]):not([class*="combobox-button"])',
  '[class*="datefield"]:not([class*="datefield-icon"])',
  '[class*="textfield"]',
  '[class*="listitem"]:not([class*="listitem-label"])',
].join(', ');

/**
 * Adapter for WiseJ / Qooxdoo applications.
 * Keeps Qooxdoo sequential-id rules and widget snapping isolated from generic web apps.
 */
export const qooxdooAdapter: LocatorAdapter = {
  name: 'qooxdoo',
  priorityAttributes: ['name'],
  detect: (root) =>
    Boolean(
      root.querySelector?.(
        '[qxselectable], [qxkeepfocus], [class^="qx-"], [class*=" qx-"]',
      ),
    ),
  snapInteractiveTarget: (el) => {
    const nativeMatch = snapNativeInteractive(el);
    if (nativeMatch) {
      // If WiseJ wrapped an unnamed bare <input>/<textarea> inside a named Qooxdoo widget,
      // promote to that outer widget so both its input and dropdown button resolve to the same control.
      const tag = nativeMatch.tagName.toLowerCase();
      if (
        (tag === 'input' || tag === 'textarea') &&
        !nativeMatch.getAttribute('name') &&
        !nativeMatch.getAttribute('data-testid') &&
        !nativeMatch.getAttribute('aria-label')
      ) {
        const namedWrapper = nativeMatch.closest(QX_NAMED_FORM_WIDGET_SELECTOR);
        if (namedWrapper) return namedWrapper;
      }
      return nativeMatch;
    }
    return el.closest(QX_WIDGET_SELECTOR) ?? el;
  },
  isGeneratedId: (id) => isGenericGeneratedId(id) || QX_GENERATED_ID.test(id),
  classSelectorToken: (cls) => collapseStateClassToken(cls),
};
