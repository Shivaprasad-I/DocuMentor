import { afterEach, describe, expect, it } from 'vitest';
import { genericAdapter } from './adapters/generic.adapter';
import {
  buildElementDescriptor,
  buildShortPath,
  collapseStateClassToken,
  isGenericGeneratedId,
  isSemanticClass,
  resolveTargetElement,
  snapNativeInteractive,
} from './element-locator';

function mount(html: string): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.appendChild(host);
  return host;
}

describe('element-locator shared primitives', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  describe('isGenericGeneratedId', () => {
    it('flags framework synthetic ids, UUIDs, and long numeric suffixes', () => {
      expect(isGenericGeneratedId('')).toBe(true);
      expect(isGenericGeneratedId(':r3:')).toBe(true);
      expect(isGenericGeneratedId('mat-button-1234')).toBe(true);
      expect(isGenericGeneratedId('550e8400-e29b-41d4-a716-446655440000')).toBe(
        true,
      );
      expect(isGenericGeneratedId('row1234')).toBe(true);
    });

    it('preserves semantic and toolkit-specific ids outside generic rules', () => {
      expect(isGenericGeneratedId('po-save-btn')).toBe(false);
      expect(isGenericGeneratedId('id_883')).toBe(false);
      expect(isGenericGeneratedId('qx-42')).toBe(false);
    });
  });

  describe('isSemanticClass & collapseStateClassToken', () => {
    it('keeps semantic classes and rejects internal/utility noise', () => {
      expect(isSemanticClass('po-save-btn')).toBe(true);
      expect(isSemanticClass('vd-active')).toBe(false);
      expect(isSemanticClass('css-1a2b3c')).toBe(false);
      expect(isSemanticClass('w-[120px]')).toBe(false);
      expect(isSemanticClass('a'.repeat(40))).toBe(false);
    });

    it('collapses trailing transient state segments and skips noise or overly generic bases', () => {
      expect(collapseStateClassToken('qx-menu-item-selected')).toBe(
        '[class*="qx-menu-item"]',
      );
      expect(collapseStateClassToken('po-save-btn')).toBe('.po-save-btn');
      expect(collapseStateClassToken('item-selected')).toBeNull();
      expect(collapseStateClassToken('active')).toBeNull();
      expect(collapseStateClassToken('is-hovered')).toBeNull();
      expect(collapseStateClassToken('vd-highlight')).toBeNull();
    });
  });

  describe('snapNativeInteractive', () => {
    it('snaps inner text/spans to native buttons, ARIA controls, [onclick], and label controls', () => {
      const root = mount(`
        <button id="save-btn"><span>Save Order</span></button>
        <label for="vendor-input"><span>Vendor</span></label>
        <input id="vendor-input" type="text" />
        <div id="custom-trigger" onclick="runAction()"><em>Run</em></div>
        <div id="plain-box"><p>Static copy</p></div>
      `);

      const btnSpan = root.querySelector('#save-btn span')!;
      expect(snapNativeInteractive(btnSpan)?.id).toBe('save-btn');

      const labelSpan = root.querySelector('label span')!;
      expect(snapNativeInteractive(labelSpan)?.id).toBe('vendor-input');

      const onclickEm = root.querySelector('#custom-trigger em')!;
      expect(snapNativeInteractive(onclickEm)?.id).toBe('custom-trigger');

      const plainP = root.querySelector('#plain-box p')!;
      expect(snapNativeInteractive(plainP)).toBeNull();
    });

    it('never treats document.body onclick as an interactive snap target', () => {
      document.body.setAttribute('onclick', 'noop()');
      const root = mount(`<div id="plain-cell"><span>Hello</span></div>`);
      const span = root.querySelector('#plain-cell span')!;
      expect(snapNativeInteractive(span)).toBeNull();
      document.body.removeAttribute('onclick');
    });
  });

  describe('buildShortPath & buildElementDescriptor', () => {
    it('skips <select> option textContent and preserves associated label matching', () => {
      const root = mount(`
        <form>
          <label for="vendor-select">Vendor</label>
          <select id="vendor-select">
            <option value="a">Apex Supply</option>
            <option value="b">NorthStar</option>
          </select>
        </form>
      `);
      const select = root.querySelector('#vendor-select')!;
      const descriptor = buildElementDescriptor(select, genericAdapter);

      expect(descriptor.target).toBe('#vendor-select');
      expect(descriptor.targetText).toBeUndefined();
      expect(descriptor.targetLabel).toBeUndefined();
      expect(descriptor.framework).toBe('generic');
      expect(resolveTargetElement({ selector: descriptor.target }, root)).toBe(
        select,
      );
    });

    it('avoids synthetic ids in buildShortPath and picks nth-of-type segments', () => {
      const root = mount(`
        <section id="app-shell">
          <div id=":r9:">
            <button type="button">First</button>
            <button type="button">Second</button>
          </div>
        </section>
      `);
      const secondBtn = root.querySelectorAll('button')[1];
      const path = buildShortPath(secondBtn, genericAdapter);

      expect(path).toContain('#app-shell');
      expect(path).not.toContain(':r9:');
      expect(path).toContain('button:nth-of-type(2)');
    });
  });
});
