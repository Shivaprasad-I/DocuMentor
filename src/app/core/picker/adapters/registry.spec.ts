import { beforeEach, describe, expect, it } from 'vitest';
import { resetAdapterCache, resolveAdapter } from './registry';

describe('adapter registry', () => {
  beforeEach(() => {
    resetAdapterCache();
  });

  it('selects qooxdoo when qx markers exist and generic on plain DOM', () => {
    const qxRoot = document.createElement('div');
    qxRoot.innerHTML = '<div qxselectable="on" class="qx-button">Save</div>';
    expect(resolveAdapter(qxRoot).name).toBe('qooxdoo');

    resetAdapterCache();

    const plainRoot = document.createElement('div');
    plainRoot.innerHTML = '<button class="btn-primary">Save</button>';
    expect(resolveAdapter(plainRoot).name).toBe('generic');
  });

  it('memoizes specific framework matches while keeping generic uncached for late renders', () => {
    const root = document.createElement('div');
    root.innerHTML = '<div class="shell-loading">Loading...</div>';

    // Initially generic — must NOT cache
    expect(resolveAdapter(root).name).toBe('generic');

    // App hydrates into Qooxdoo — should now detect and cache qooxdoo
    root.innerHTML = '<div class="qx-root" qxkeepfocus="true"></div>';
    expect(resolveAdapter(root).name).toBe('qooxdoo');

    // Once qooxdoo is cached, removing markers keeps returning qooxdoo until reset
    root.innerHTML = '<div>Empty</div>';
    expect(resolveAdapter(root).name).toBe('qooxdoo');

    resetAdapterCache();
    expect(resolveAdapter(root).name).toBe('generic');
  });
});
