import type { LocatorAdapter } from './adapter';
import { genericAdapter } from './generic.adapter';
import { qooxdooAdapter } from './qooxdoo.adapter';

// Framework-specific adapters first; genericAdapter (detect() === true) MUST be last.
const ADAPTERS: readonly LocatorAdapter[] = [qooxdooAdapter, genericAdapter];

let cachedAdapter: LocatorAdapter | null = null;

/**
 * Detects and returns the matching LocatorAdapter for `root`.
 * Specific framework matches are memoized; `genericAdapter` is never memoized
 * so late-hydrating SPAs/WiseJ apps can still be recognized once rendered.
 */
export function resolveAdapter(root: ParentNode = document): LocatorAdapter {
  if (cachedAdapter) return cachedAdapter;
  const found = ADAPTERS.find((adapter) => adapter.detect(root)) ?? genericAdapter;
  if (found !== genericAdapter) {
    cachedAdapter = found;
  }
  return found;
}

/** Clears the memoized framework adapter (used in tests and explicit resets). */
export function resetAdapterCache(): void {
  cachedAdapter = null;
}
