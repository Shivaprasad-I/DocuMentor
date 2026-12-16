import { afterEach, describe, expect, it } from 'vitest';
import {
  buildElementDescriptor,
  resolveTargetElement,
} from '../element-locator';
import { qooxdooAdapter } from './qooxdoo.adapter';

function mount(html: string): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.appendChild(host);
  return host;
}

describe('qooxdooAdapter', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('snaps toolbar buttons, main-menu buttons, and table header cells instead of inner icons/labels', () => {
    const root = mount(`
      <div class="qx-toolbar-button-bar">
        <div id="id_101" name="btnAdd" class="qx-toolbar-button">
          <img alt="add" />
        </div>
      </div>
      <div id="id_102" class="qx-menu-button">
        <div class="qx-button-label">Orders</div>
      </div>
      <div id="id_103" name="colPoNo" class="qx-table-header-cell">
        <div class="qx-table-header-cell-label">PO #</div>
      </div>
    `);

    const toolbarImg = root.querySelector('img')!;
    const snappedToolbar = qooxdooAdapter.snapInteractiveTarget(toolbarImg);
    expect(snappedToolbar.getAttribute('name')).toBe('btnAdd');
    expect(buildElementDescriptor(snappedToolbar, qooxdooAdapter).target).toBe(
      '[name="btnAdd"]',
    );

    const menuLabel = root.querySelector('.qx-button-label')!;
    expect(
      qooxdooAdapter
        .snapInteractiveTarget(menuLabel)
        .classList.contains('qx-menu-button'),
    ).toBe(true);

    const headerLabel = root.querySelector('.qx-table-header-cell-label')!;
    const snappedHeader = qooxdooAdapter.snapInteractiveTarget(headerLabel);
    expect(snappedHeader.getAttribute('name')).toBe('colPoNo');
    expect(buildElementDescriptor(snappedHeader, qooxdooAdapter).target).toBe(
      '[name="colPoNo"]',
    );
  });

  it('snaps Qooxdoo menu items and collapses transient state classes so playback resolves at rest', () => {
    const root = mount(`
      <div class="qx-menu">
        <div id="id_404" class="qx-menu-item qx-menu-item-selected">
          <div class="qx-menu-item-label">Export CSV</div>
        </div>
        <div id="id_405" class="qx-menu-item-selected">
          <div class="qx-menu-item-label">Export PDF</div>
        </div>
      </div>
    `);

    const itemWithBase = qooxdooAdapter.snapInteractiveTarget(
      root.querySelector('#id_404 .qx-menu-item-label')!,
    );
    expect(itemWithBase.classList.contains('qx-menu-item')).toBe(true);

    const baseDescriptor = buildElementDescriptor(itemWithBase, qooxdooAdapter);
    expect(baseDescriptor.target).toBe('div.qx-menu-item');
    expect(baseDescriptor.targetText).toBe('Export CSV');
    expect(baseDescriptor.framework).toBe('qooxdoo');

    // Simulate resting state (transient state class removed)
    itemWithBase.classList.remove('qx-menu-item-selected');
    expect(
      resolveTargetElement(
        {
          selector: baseDescriptor.target,
          targetText: baseDescriptor.targetText,
          targetFallbacks: baseDescriptor.targetFallbacks,
        },
        root,
      ),
    ).toBe(itemWithBase);

    // State-only variant collapses to [class*="qx-menu-item"] and still resolves after resetting to qx-menu-item
    const stateOnlyItem = qooxdooAdapter.snapInteractiveTarget(
      root.querySelector('#id_405 .qx-menu-item-label')!,
    );
    const collapsedDescriptor = buildElementDescriptor(
      stateOnlyItem,
      qooxdooAdapter,
    );
    expect(collapsedDescriptor.target).toBe('div[class*="qx-menu-item"]');
    expect(collapsedDescriptor.targetText).toBe('Export PDF');

    stateOnlyItem.className = 'qx-menu-item';
    expect(
      resolveTargetElement(
        {
          selector: collapsedDescriptor.target,
          targetText: collapsedDescriptor.targetText,
          targetFallbacks: collapsedDescriptor.targetFallbacks,
        },
        root,
      ),
    ).toBe(stateOnlyItem);
  });

  it('snaps custom Qooxdoo form widgets (selectbox, checkbox, wrapped textfield)', () => {
    const root = mount(`
      <div id="id_501" name="ddlStatus" class="qx-selectbox">
        <div class="qx-selectbox-label">Pending</div>
        <div class="qx-selectbox-arrow"></div>
      </div>
      <div id="id_502" name="chkApprove" class="qx-checkbox">
        <div class="qx-checkbox-icon"></div>
        <div class="qx-checkbox-label">Auto Approve</div>
      </div>
      <div id="id_503" name="txtRemarks" class="qx-textfield">
        <input id="id_504" type="text" />
      </div>
      <input id="nativeField" name="vendorCode" type="text" />
    `);

    expect(
      qooxdooAdapter
        .snapInteractiveTarget(root.querySelector('.qx-selectbox-arrow')!)
        .getAttribute('name'),
    ).toBe('ddlStatus');

    expect(
      qooxdooAdapter
        .snapInteractiveTarget(root.querySelector('.qx-checkbox-label')!)
        .getAttribute('name'),
    ).toBe('chkApprove');

    expect(
      qooxdooAdapter
        .snapInteractiveTarget(root.querySelector('#id_504')!)
        .getAttribute('name'),
    ).toBe('txtRemarks');

    expect(
      qooxdooAdapter.snapInteractiveTarget(root.querySelector('#nativeField')!)
        .id,
    ).toBe('nativeField');
  });

  it('does NOT snap onto qxkeepfocus containers or layout panes', () => {
    const root = mount(`
      <div qxkeepfocus="true" class="qx-table">
        <div class="qx-pane"><span id="cell-text">Line Item 1</span></div>
      </div>
    `);

    const span = root.querySelector('#cell-text')!;
    expect(qooxdooAdapter.snapInteractiveTarget(span)).toBe(span);
  });

  it('flags Qooxdoo and toolkit sequential ids alongside generic generated ids', () => {
    for (const unstable of [
      'id_883',
      'id_161',
      'qx-42',
      'ext_99',
      'dijit_7',
      'yui-3',
      ':r3:',
      '550e8400-e29b-41d4-a716-446655440000',
      'row1234',
      'mat-button-1234',
    ]) {
      expect(qooxdooAdapter.isGeneratedId(unstable)).toBe(true);
    }

    for (const stable of ['po-save-btn', 'colPoNo', 'content']) {
      expect(qooxdooAdapter.isGeneratedId(stable)).toBe(false);
    }
  });
});
