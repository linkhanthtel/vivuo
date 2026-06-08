// Inventory management: dashboard, suppliers, purchasing, stock adjustments.
// Relies on helpers defined in app.js (apiFetch, showNotification,
// getFriendlyErrorMessage, loadProducts, the global `products` array).

let suppliers = [];
let editingSupplierId = null;

function money(n) {
    return '$' + (Number(n) || 0).toFixed(2);
}

function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ============================================================
// Dashboard
// ============================================================
async function loadDashboard() {
    try {
        const [summaryRes, lowRes, movesRes] = await Promise.all([
            apiFetch(`${API_BASE}/inventory/summary`),
            apiFetch(`${API_BASE}/inventory/low-stock`),
            apiFetch(`${API_BASE}/stock-movements?limit=25`),
        ]);
        const summary = await summaryRes.json();
        const lowStock = await lowRes.json();
        const movements = await movesRes.json();
        renderKpis(summary);
        renderLowStock(lowStock);
        renderMovements(movements);
    } catch (err) {
        console.error('Error loading dashboard:', err);
        showNotification('Could not load dashboard data.', 'error');
    }
}

function renderKpis(s) {
    const grid = document.getElementById('kpiGrid');
    if (!grid) return;
    const cards = [
        { label: 'Products', value: s.total_products },
        { label: 'Units in stock', value: s.total_units },
        { label: 'Stock value (cost)', value: money(s.inventory_cost_value) },
        { label: 'Stock value (retail)', value: money(s.inventory_retail_value) },
        { label: 'Potential profit', value: money(s.potential_profit) },
        { label: 'Low stock', value: s.low_stock, tone: s.low_stock > 0 ? 'warn' : '' },
        { label: 'Out of stock', value: s.out_of_stock, tone: s.out_of_stock > 0 ? 'bad' : '' },
        { label: 'Open POs', value: s.open_purchase_orders },
    ];
    grid.innerHTML = cards.map(c => `
        <div class="kpi-card ${c.tone ? 'kpi-' + c.tone : ''}">
            <div class="kpi-value">${c.value}</div>
            <div class="kpi-label">${c.label}</div>
        </div>
    `).join('');
}

function renderLowStock(items) {
    const container = document.getElementById('lowStockContainer');
    if (!container) return;
    if (!items || items.length === 0) {
        container.innerHTML = '<p class="empty-cart">Everything is well stocked.</p>';
        return;
    }
    container.innerHTML = `
        <table class="inv-table">
            <thead><tr><th>Product</th><th>Stock</th><th>Reorder</th><th></th></tr></thead>
            <tbody>
                ${items.map(p => `
                    <tr>
                        <td>${escapeHtml(p.name)}${p.sku ? `<span class="inv-sub">${escapeHtml(p.sku)}</span>` : ''}</td>
                        <td>${p.stock}</td>
                        <td>${p.reorder_point || '-'}</td>
                        <td>${stockBadge(p)}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>`;
}

const MOVEMENT_LABELS = {
    sale: 'Sale', refund: 'Refund', void: 'Void',
    adjustment: 'Adjustment', purchase: 'Received', initial: 'Initial',
};

function renderMovements(moves) {
    const container = document.getElementById('movementsContainer');
    if (!container) return;
    if (!moves || moves.length === 0) {
        container.innerHTML = '<p class="empty-cart">No stock movements yet.</p>';
        return;
    }
    container.innerHTML = `
        <table class="inv-table">
            <thead><tr><th>When</th><th>Product</th><th>Type</th><th>Change</th><th>Balance</th></tr></thead>
            <tbody>
                ${moves.map(m => {
                    const when = new Date(m.created_at).toLocaleString();
                    const sign = m.change > 0 ? '+' : '';
                    const cls = m.change > 0 ? 'mv-up' : 'mv-down';
                    return `<tr>
                        <td class="inv-when">${when}</td>
                        <td>${escapeHtml(m.product_name || ('#' + m.product_id))}</td>
                        <td><span class="mv-type mv-type-${m.type}">${MOVEMENT_LABELS[m.type] || m.type}</span></td>
                        <td class="${cls}">${sign}${m.change}</td>
                        <td>${m.balance_after}</td>
                    </tr>`;
                }).join('')}
            </tbody>
        </table>`;
}

// ============================================================
// Stock adjustments
// ============================================================
function openAdjustModal(productId) {
    const product = products.find(p => p.id === productId);
    if (!product) return;
    document.getElementById('adjustProductId').value = productId;
    document.getElementById('adjustProductLine').textContent =
        `${product.name} — current stock: ${product.stock}`;
    document.getElementById('adjustMode').value = 'add';
    document.getElementById('adjustQty').value = '';
    document.getElementById('adjustReason').value = '';
    document.getElementById('adjustModal').style.display = 'flex';
}
window.openAdjustModal = openAdjustModal;

function closeAdjustModal() {
    document.getElementById('adjustModal').style.display = 'none';
}
window.closeAdjustModal = closeAdjustModal;

async function handleAdjustSubmit(e) {
    e.preventDefault();
    const productId = parseInt(document.getElementById('adjustProductId').value);
    const product = products.find(p => p.id === productId);
    const mode = document.getElementById('adjustMode').value;
    const qty = parseInt(document.getElementById('adjustQty').value);
    const reason = document.getElementById('adjustReason').value || null;

    if (isNaN(qty) || qty < 0) {
        showNotification('Enter a valid quantity.', 'error');
        return;
    }

    let change;
    if (mode === 'add') change = qty;
    else if (mode === 'remove') change = -qty;
    else change = qty - (product ? product.stock : 0); // set-to-count

    if (change === 0) {
        showNotification('That would not change the stock.', 'info');
        return;
    }

    try {
        const res = await apiFetch(`${API_BASE}/products/${productId}/adjust`, {
            method: 'POST',
            body: JSON.stringify({ change, reason }),
        });
        if (res.ok) {
            closeAdjustModal();
            showNotification('Stock adjusted.', 'success');
            loadProducts();
            if (isPageActive('dashboard')) loadDashboard();
        } else {
            const err = await res.json().catch(() => ({}));
            showNotification(getFriendlyErrorMessage(res, err, 'Adjustment failed'), 'error');
        }
    } catch (err) {
        showNotification('Network error.', 'error');
    }
}

// ============================================================
// Suppliers
// ============================================================
async function loadSuppliers() {
    try {
        const res = await apiFetch(`${API_BASE}/suppliers`);
        suppliers = await res.json();
        renderSuppliers();
        populateSupplierSelect();
    } catch (err) {
        console.error('Error loading suppliers:', err);
    }
}

function renderSuppliers() {
    const container = document.getElementById('suppliersContainer');
    if (!container) return;
    if (suppliers.length === 0) {
        container.innerHTML = '<p class="empty-cart">No suppliers yet. Add one on the left.</p>';
        return;
    }
    container.innerHTML = suppliers.map(s => `
        <div class="supplier-card">
            <div class="supplier-card-main">
                <h4 class="supplier-name">${escapeHtml(s.name)}</h4>
                ${s.contact_name ? `<div class="supplier-line">${escapeHtml(s.contact_name)}</div>` : ''}
                <div class="supplier-meta">
                    ${s.email ? `<span>${escapeHtml(s.email)}</span>` : ''}
                    ${s.phone ? `<span>${escapeHtml(s.phone)}</span>` : ''}
                </div>
                ${s.address ? `<div class="supplier-line">${escapeHtml(s.address)}</div>` : ''}
                ${s.notes ? `<div class="supplier-notes">${escapeHtml(s.notes)}</div>` : ''}
            </div>
            <div class="product-actions">
                <button class="edit-product-btn" onclick="editSupplier(${s.id})">Edit</button>
                <button class="delete-product-btn" onclick="deleteSupplier(${s.id})">Delete</button>
            </div>
        </div>
    `).join('');
}

function editSupplier(id) {
    const s = suppliers.find(x => x.id === id);
    if (!s) return;
    editingSupplierId = id;
    document.getElementById('supplierId').value = id;
    document.getElementById('supplierName').value = s.name || '';
    document.getElementById('supplierContact').value = s.contact_name || '';
    document.getElementById('supplierEmail').value = s.email || '';
    document.getElementById('supplierPhone').value = s.phone || '';
    document.getElementById('supplierAddress').value = s.address || '';
    document.getElementById('supplierNotes').value = s.notes || '';
    document.getElementById('supplierSubmitBtn').textContent = 'Save supplier';
    document.getElementById('supplierCancelBtn').style.display = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.editSupplier = editSupplier;

function resetSupplierForm() {
    editingSupplierId = null;
    const form = document.getElementById('supplierForm');
    if (form) form.reset();
    document.getElementById('supplierId').value = '';
    document.getElementById('supplierSubmitBtn').textContent = 'Add supplier';
    document.getElementById('supplierCancelBtn').style.display = 'none';
}

async function handleSupplierSubmit(e) {
    e.preventDefault();
    const name = document.getElementById('supplierName').value.trim();
    if (!name) {
        showNotification('Supplier name is required.', 'error');
        return;
    }
    const payload = {
        name,
        contact_name: document.getElementById('supplierContact').value || null,
        email: document.getElementById('supplierEmail').value || null,
        phone: document.getElementById('supplierPhone').value || null,
        address: document.getElementById('supplierAddress').value || null,
        notes: document.getElementById('supplierNotes').value || null,
    };
    const url = editingSupplierId
        ? `${API_BASE}/suppliers/${editingSupplierId}`
        : `${API_BASE}/suppliers`;
    const method = editingSupplierId ? 'PUT' : 'POST';
    try {
        const res = await apiFetch(url, { method, body: JSON.stringify(payload) });
        if (res.ok) {
            showNotification(editingSupplierId ? 'Supplier updated.' : 'Supplier added.', 'success');
            resetSupplierForm();
            loadSuppliers();
        } else {
            const err = await res.json().catch(() => ({}));
            showNotification(getFriendlyErrorMessage(res, err, 'Could not save supplier'), 'error');
        }
    } catch (err) {
        showNotification('Network error.', 'error');
    }
}

async function deleteSupplier(id) {
    const s = suppliers.find(x => x.id === id);
    if (!confirm(`Delete supplier "${s ? s.name : ''}"?`)) return;
    try {
        const res = await apiFetch(`${API_BASE}/suppliers/${id}`, { method: 'DELETE' });
        if (res.ok) {
            showNotification('Supplier deleted.', 'success');
            loadSuppliers();
        } else {
            showNotification('Could not delete supplier.', 'error');
        }
    } catch (err) {
        showNotification('Network error.', 'error');
    }
}
window.deleteSupplier = deleteSupplier;

function populateSupplierSelect() {
    const select = document.getElementById('poSupplier');
    if (!select) return;
    const current = select.value;
    select.innerHTML = '<option value="">No supplier</option>' +
        suppliers.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
    select.value = current;
}

// ============================================================
// Purchasing (purchase orders)
// ============================================================
function poProductOptions(selectedId) {
    return '<option value="">Select product</option>' +
        products.map(p => `<option value="${p.id}" data-cost="${p.cost_price || 0}" ${p.id === selectedId ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('');
}

function addPoLine() {
    const container = document.getElementById('poLinesContainer');
    if (!container) return;
    const row = document.createElement('div');
    row.className = 'po-line';
    row.innerHTML = `
        <div class="po-line-field po-line-field-product">
            <span class="po-line-mobile-label">Product</span>
            <select class="po-line-product">${poProductOptions(null)}</select>
        </div>
        <div class="po-line-field po-line-field-qty">
            <span class="po-line-mobile-label">Qty</span>
            <input type="number" class="po-line-qty" min="1" step="1" placeholder="Qty" value="1">
        </div>
        <div class="po-line-field po-line-field-cost">
            <span class="po-line-mobile-label">Unit cost</span>
            <input type="number" class="po-line-cost" min="0" step="0.01" placeholder="Unit cost" value="0">
        </div>
        <button type="button" class="po-line-remove" aria-label="Remove line">&times;</button>
    `;
    container.appendChild(row);
    row.querySelector('.po-line-product').addEventListener('change', (e) => {
        const opt = e.target.selectedOptions[0];
        const cost = opt ? parseFloat(opt.dataset.cost) : 0;
        const costInput = row.querySelector('.po-line-cost');
        if (costInput && (!costInput.value || costInput.value === '0') && cost) costInput.value = cost;
        updatePoTotal();
    });
    row.querySelector('.po-line-qty').addEventListener('input', updatePoTotal);
    row.querySelector('.po-line-cost').addEventListener('input', updatePoTotal);
    row.querySelector('.po-line-remove').addEventListener('click', () => {
        row.remove();
        updatePoTotal();
    });
    updatePoTotal();
}

function updatePoTotal() {
    let total = 0;
    document.querySelectorAll('#poLinesContainer .po-line').forEach(row => {
        const qty = parseFloat(row.querySelector('.po-line-qty').value) || 0;
        const cost = parseFloat(row.querySelector('.po-line-cost').value) || 0;
        total += qty * cost;
    });
    const el = document.getElementById('poEstTotal');
    if (el) el.textContent = money(total);
}

function collectPoLines() {
    const items = [];
    document.querySelectorAll('#poLinesContainer .po-line').forEach(row => {
        const productId = parseInt(row.querySelector('.po-line-product').value);
        const qty = parseInt(row.querySelector('.po-line-qty').value);
        const cost = parseFloat(row.querySelector('.po-line-cost').value) || 0;
        if (productId && qty > 0) {
            items.push({ product_id: productId, quantity: qty, unit_cost: cost });
        }
    });
    return items;
}

async function handlePoSubmit(e) {
    e.preventDefault();
    const status = (e.submitter && e.submitter.name === 'ordered') ? 'ordered' : 'draft';
    const items = collectPoLines();
    if (items.length === 0) {
        showNotification('Add at least one item with a product and quantity.', 'error');
        return;
    }
    const supplierVal = document.getElementById('poSupplier').value;
    const payload = {
        supplier_id: supplierVal ? parseInt(supplierVal) : null,
        notes: document.getElementById('poNotes').value || null,
        status,
        items,
    };
    try {
        const res = await apiFetch(`${API_BASE}/purchase-orders`, {
            method: 'POST',
            body: JSON.stringify(payload),
        });
        if (res.ok) {
            showNotification(status === 'ordered' ? 'Purchase order placed.' : 'Draft saved.', 'success');
            resetPoForm();
            loadPurchaseOrders();
        } else {
            const err = await res.json().catch(() => ({}));
            showNotification(getFriendlyErrorMessage(res, err, 'Could not create purchase order'), 'error');
        }
    } catch (err) {
        showNotification('Network error.', 'error');
    }
}

function resetPoForm() {
    const form = document.getElementById('poForm');
    if (form) form.reset();
    const container = document.getElementById('poLinesContainer');
    if (container) container.innerHTML = '';
    addPoLine();
    updatePoTotal();
}

const PO_STATUS_LABELS = {
    draft: 'Draft', ordered: 'Ordered', received: 'Received', cancelled: 'Cancelled',
};

async function loadPurchaseOrders() {
    try {
        const res = await apiFetch(`${API_BASE}/purchase-orders`);
        const pos = await res.json();
        renderPurchaseOrders(pos);
    } catch (err) {
        console.error('Error loading purchase orders:', err);
    }
}

function renderPurchaseOrders(pos) {
    const container = document.getElementById('poListContainer');
    if (!container) return;
    if (!pos || pos.length === 0) {
        container.innerHTML = '<p class="empty-cart">No purchase orders yet.</p>';
        return;
    }
    container.innerHTML = pos.map(po => {
        const date = new Date(po.created_at).toLocaleDateString();
        const canReceive = po.status === 'draft' || po.status === 'ordered';
        return `
            <div class="po-card po-status-${po.status}">
                <div class="po-card-head">
                    <h4>PO #${po.id}</h4>
                    <span class="po-badge po-badge-${po.status}">${PO_STATUS_LABELS[po.status] || po.status}</span>
                </div>
                <div class="po-card-meta">
                    ${escapeHtml(po.supplier_name || 'No supplier')} &middot; ${date} &middot; ${money(po.total_cost)}
                </div>
                <div class="po-card-items">
                    ${(po.items || []).map(i => `
                        <div class="po-card-item">
                            <span>${escapeHtml(i.product_name || ('#' + i.product_id))} &times; ${i.quantity}</span>
                            <span>${money(i.unit_cost * i.quantity)}</span>
                        </div>
                    `).join('')}
                </div>
                ${po.notes ? `<div class="po-card-notes">${escapeHtml(po.notes)}</div>` : ''}
                ${canReceive ? `
                    <div class="po-card-actions">
                        <button class="save-btn" onclick="receivePo(${po.id})">Receive stock</button>
                        <button class="delete-product-btn" onclick="cancelPo(${po.id})">Cancel</button>
                    </div>
                ` : ''}
            </div>`;
    }).join('');
}

async function receivePo(id) {
    if (!confirm('Receive all items on this PO? Stock and cost prices will be updated.')) return;
    try {
        const res = await apiFetch(`${API_BASE}/purchase-orders/${id}/receive`, { method: 'POST' });
        if (res.ok) {
            showNotification('Stock received.', 'success');
            loadPurchaseOrders();
            loadProducts();
        } else {
            const err = await res.json().catch(() => ({}));
            showNotification(getFriendlyErrorMessage(res, err, 'Could not receive PO'), 'error');
        }
    } catch (err) {
        showNotification('Network error.', 'error');
    }
}
window.receivePo = receivePo;

async function cancelPo(id) {
    if (!confirm('Cancel this purchase order?')) return;
    try {
        const res = await apiFetch(`${API_BASE}/purchase-orders/${id}/cancel`, { method: 'POST' });
        if (res.ok) {
            showNotification('Purchase order cancelled.', 'success');
            loadPurchaseOrders();
        } else {
            const err = await res.json().catch(() => ({}));
            showNotification(getFriendlyErrorMessage(res, err, 'Could not cancel PO'), 'error');
        }
    } catch (err) {
        showNotification('Network error.', 'error');
    }
}
window.cancelPo = cancelPo;

// ============================================================
// Wiring
// ============================================================
function isPageActive(name) {
    const page = document.querySelector(`.page[data-page="${name}"]`);
    return page && page.style.display !== 'none' && page.classList.contains('active');
}

document.addEventListener('DOMContentLoaded', () => {
    const adjustForm = document.getElementById('adjustForm');
    if (adjustForm) adjustForm.addEventListener('submit', handleAdjustSubmit);

    const supplierForm = document.getElementById('supplierForm');
    if (supplierForm) supplierForm.addEventListener('submit', handleSupplierSubmit);
    const supplierCancel = document.getElementById('supplierCancelBtn');
    if (supplierCancel) supplierCancel.addEventListener('click', resetSupplierForm);

    const poForm = document.getElementById('poForm');
    if (poForm) poForm.addEventListener('submit', handlePoSubmit);
    const poAddLine = document.getElementById('poAddLineBtn');
    if (poAddLine) poAddLine.addEventListener('click', addPoLine);

    const refreshDashboard = document.getElementById('refreshDashboardBtn');
    if (refreshDashboard) refreshDashboard.addEventListener('click', loadDashboard);
    const refreshPos = document.getElementById('refreshPosBtn');
    if (refreshPos) refreshPos.addEventListener('click', loadPurchaseOrders);

    // Close adjust modal when clicking the backdrop
    document.addEventListener('click', (e) => {
        if (e.target === document.getElementById('adjustModal')) closeAdjustModal();
    });

    // Chain into app.js's page-load handler so inventory pages load their data
    const prevOnPageLoad = window.onPageLoad;
    window.onPageLoad = (pageName) => {
        if (typeof prevOnPageLoad === 'function') prevOnPageLoad(pageName);
        if (pageName === 'dashboard') {
            loadProducts();
            loadDashboard();
        } else if (pageName === 'suppliers') {
            loadSuppliers();
        } else if (pageName === 'purchasing') {
            loadProducts().then(() => {
                loadSuppliers();
                if (document.querySelectorAll('#poLinesContainer .po-line').length === 0) {
                    addPoLine();
                }
                loadPurchaseOrders();
            });
        }
    };
});
