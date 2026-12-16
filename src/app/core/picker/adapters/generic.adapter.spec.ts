import { afterEach, describe, expect, it } from 'vitest';
import { genericAdapter } from './generic.adapter';

function mount(html: string): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.appendChild(host);
  return host;
}

describe('genericAdapter', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('detects any root as the fallback adapter', () => {
    expect(genericAdapter.name).toBe('generic');
    expect(genericAdapter.detect(document)).toBe(true);
  });

  it('snaps native buttons, labels, and [onclick] wrappers, but leaves plain elements raw', () => {
    const root = mount(`
      <button id="submit-btn"><span>Submit</span></button>
      <label for="qty"><span>Quantity</span></label>
      <input id="qty" type="number" />
      <div id="row-action" onclick="openRow()"><span>Open</span></div>
      <div id="plain-wrapper"><span id="plain-leaf">Plain</span></div>
    `);

    expect(
      genericAdapter.snapInteractiveTarget(
        root.querySelector('#submit-btn span')!,
      ).id,
    ).toBe('submit-btn');

    expect(
      genericAdapter.snapInteractiveTarget(root.querySelector('label span')!)
        .id,
    ).toBe('qty');

    expect(
      genericAdapter.snapInteractiveTarget(
        root.querySelector('#row-action span')!,
      ).id,
    ).toBe('row-action');

    const plainLeaf = root.querySelector('#plain-leaf')!;
    expect(genericAdapter.snapInteractiveTarget(plainLeaf)).toBe(plainLeaf);
  });

  it('does NOT snap Qooxdoo custom menu-item divs (generic has no toolkit rules)', () => {
    const root = mount(`
      <div class="qx-menu-item qx-menu-item-selected">
        <div class="qx-menu-item-label">Export CSV</div>
      </div>
    `);

    const label = root.querySelector('.qx-menu-item-label')!;
    expect(genericAdapter.snapInteractiveTarget(label)).toBe(label);
  });

  it('keeps toolkit sequential ids intact while flagging generic synthetic ids', () => {
    expect(genericAdapter.isGeneratedId('id_883')).toBe(false);
    expect(genericAdapter.isGeneratedId('qx-42')).toBe(false);

    expect(genericAdapter.isGeneratedId(':r3:')).toBe(true);
    expect(
      genericAdapter.isGeneratedId('123e4567-e89b-12d3-a456-426614174000'),
    ).toBe(true);
    expect(genericAdapter.isGeneratedId('row1234')).toBe(true);
  });
});
