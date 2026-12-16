import {
  collapseStateClassToken,
  isGenericGeneratedId,
  snapNativeInteractive,
} from '../element-locator';
import type { LocatorAdapter } from './adapter';

/**
 * Conservative fallback adapter for standard HTML / ARIA web applications.
 * detect() is always true, so it must be registered LAST in the adapter registry.
 */
export const genericAdapter: LocatorAdapter = {
  name: 'generic',
  detect: () => true,
  snapInteractiveTarget: (el) => snapNativeInteractive(el) ?? el,
  isGeneratedId: isGenericGeneratedId,
  classSelectorToken: (cls) => collapseStateClassToken(cls),
};
