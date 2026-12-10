(function () {
  const screenTitles = {
    dashboard: 'Dashboard',
    stock: 'Inventory Management — Stock Levels',
    po: 'Inventory Management — Purchase Orders',
    accounting: 'Accounting & Payables',
    settings: 'Workspace Settings',
  };

  function showScreen(screenKey) {
    document.querySelectorAll('.screen').forEach((el) => el.classList.add('hidden'));
    const target = document.getElementById('screen-' + screenKey);
    if (target) target.classList.remove('hidden');

    const titleEl = document.getElementById('screen-title');
    if (titleEl) titleEl.textContent = screenTitles[screenKey] || 'Acme ERP';

    document.querySelectorAll('.nav-item, .sub-item').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-nav') === screenKey);
    });
  }

  // Toggle Inventory submenu
  const invBtn = document.querySelector('[data-id="menu-inventory"]');
  const invSubmenu = document.getElementById('inventory-submenu');
  const invChevron = document.getElementById('inv-chevron');

  if (invBtn && invSubmenu) {
    invBtn.addEventListener('click', () => {
      const willOpen = invSubmenu.classList.contains('hidden');
      invSubmenu.classList.toggle('hidden', !willOpen);
      if (invChevron) invChevron.textContent = willOpen ? '▾' : '▸';
    });
  }

  // Wire screen navigation buttons
  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const screenKey = btn.getAttribute('data-nav');
      if (screenKey) showScreen(screenKey);
    });
  });

  // Low stock filter
  let lowStockOnly = false;
  const filterLowBtn = document.getElementById('btn-filter-low');
  if (filterLowBtn) {
    filterLowBtn.addEventListener('click', () => {
      lowStockOnly = !lowStockOnly;
      filterLowBtn.textContent = lowStockOnly ? 'Show All Stock' : 'Show Low Stock Only';
      document.querySelectorAll('#stock-table tbody tr').forEach((row) => {
        const isLow = row.getAttribute('data-low') === 'true';
        row.classList.toggle('hidden', lowStockOnly && !isLow);
      });
    });
  }

  // Purchase Order Modal
  const poModal = document.getElementById('po-modal');
  const openPoBtn = document.getElementById('btn-new-po');
  const closePoBtn = document.getElementById('btn-close-po-modal');
  const cancelPoBtn = document.getElementById('btn-cancel-po');
  const savePoBtn = document.getElementById('btn-save-po');
  const poForm = document.getElementById('po-form');
  const poLinesBody = document.getElementById('po-lines-body');
  const addPoRowBtn = document.getElementById('btn-add-po-row');
  const poTableBody = document.getElementById('po-table-body');
  const poToast = document.getElementById('po-toast');
  const kpiPoCount = document.getElementById('kpi-po-count');

  let poCounter = 3;

  function createLineRowHtml() {
    return (
      '<td><input type="text" data-field="item" placeholder="e.g. Barcode Scanner" /></td>' +
      '<td><input type="number" data-field="qty" min="0" placeholder="0" /></td>' +
      '<td><input type="number" data-field="price" min="0" step="0.01" placeholder="0.00" /></td>' +
      '<td><button type="button" class="row-remove-btn" title="Remove row">×</button></td>'
    );
  }

  function resetLineRows() {
    if (!poLinesBody) return;
    poLinesBody.innerHTML = '';
    const tr = document.createElement('tr');
    tr.setAttribute('data-row', '');
    tr.innerHTML = createLineRowHtml();
    poLinesBody.appendChild(tr);
  }

  if (addPoRowBtn && poLinesBody) {
    addPoRowBtn.addEventListener('click', () => {
      const tr = document.createElement('tr');
      tr.setAttribute('data-row', '');
      tr.innerHTML = createLineRowHtml();
      poLinesBody.appendChild(tr);
    });
  }

  if (poLinesBody) {
    poLinesBody.addEventListener('click', (event) => {
      const removeBtn = event.target.closest('.row-remove-btn');
      if (!removeBtn) return;
      const row = removeBtn.closest('tr[data-row]');
      if (row) row.remove();
    });
  }

  function openModal() {
    if (poModal) poModal.classList.remove('hidden');
    if (poForm) poForm.scrollTop = 0;
  }

  function closeModal() {
    if (poModal) poModal.classList.add('hidden');
  }

  if (openPoBtn) openPoBtn.addEventListener('click', openModal);
  if (closePoBtn) closePoBtn.addEventListener('click', closeModal);
  if (cancelPoBtn) cancelPoBtn.addEventListener('click', closeModal);

  function performPoSave() {
    const vendor = document.getElementById('po-vendor').value.trim();
    const deliveryDate = document.getElementById('po-delivery-date').value.trim();

    const lineRows = poLinesBody
      ? Array.from(poLinesBody.querySelectorAll('tr[data-row]'))
      : [];

    let totalQty = 0;
    let anyInvalidLine = lineRows.length === 0;
    const itemNames = [];

    lineRows.forEach((tr) => {
      const itemVal = tr.querySelector('[data-field="item"]')?.value.trim() || '';
      const qtyVal = Number(tr.querySelector('[data-field="qty"]')?.value || 0);
      const priceVal = Number(tr.querySelector('[data-field="price"]')?.value || 0);
      if (!itemVal || qtyVal <= 0 || priceVal <= 0) {
        anyInvalidLine = true;
      }
      if (itemVal) itemNames.push(itemVal);
      if (qtyVal > 0) totalQty += qtyVal;
    });

    const poNumber = 'PO-2026-00' + poCounter++;
    const row = document.createElement('tr');
    const hasMissing = !vendor || !deliveryDate || anyInvalidLine;

    const summaryItem =
      itemNames.length > 1
        ? itemNames[0] + ' (+' + (itemNames.length - 1) + ' more)'
        : itemNames[0] || '<em>No items</em>';

    row.innerHTML =
      '<td>' + poNumber + '</td>' +
      '<td>' + (vendor || '<em>Unassigned</em>') + '</td>' +
      '<td>' + summaryItem + '</td>' +
      '<td>' + totalQty + '</td>' +
      '<td>' + (deliveryDate || '<em>Not set</em>') + '</td>' +
      '<td><span class="pill ' + (hasMissing ? 'draft' : 'ok') + '">' +
      (hasMissing ? 'Incomplete Draft' : 'Submitted') +
      '</span></td>';

    if (poTableBody) poTableBody.prepend(row);
    if (kpiPoCount) kpiPoCount.textContent = String(poCounter - 1);

    if (poToast) {
      poToast.textContent = 'Saved ' + poNumber + ' (' + lineRows.length + ' line item(s)) to Purchase Orders list.';
      poToast.classList.remove('hidden');
    }

    if (poForm) poForm.reset();
    resetLineRows();
    closeModal();
  }

  // In Training Mode (window.VD.trainingMode === true), wait for DocuMentor's validation verdict
  // so the modal stays open with red highlights & tooltips until the user fixes missed fields.
  // When opened standalone in a browser or in Sandbox/Test mode, behave like the original app.
  if (savePoBtn) {
    savePoBtn.addEventListener('click', () => {
      if (window.VD && window.VD.trainingMode && typeof window.VD.runIfValid === 'function') {
        window.VD.runIfValid(performPoSave);
      } else {
        performPoSave();
      }
    });
  }
})();
