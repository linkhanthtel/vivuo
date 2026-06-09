const API_BASE = '/api';

let products = [];
let cart = [];
let editingProductId = null;
let filteredProducts = [];
let productImageFile = null;
let editProductImageFile = null;
/** When editing, keep existing image URL if user doesn't upload a new file */
let editCurrentImageUrl = null;

function apiFetch(url, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    return fetch(url, { ...options, headers });
}

/** Turn API error response (e.g. 422 validation) into a short message for the user. */
function getFriendlyErrorMessage(response, data, fallback) {
    if (data && data.detail) {
        if (Array.isArray(data.detail) && data.detail.length > 0) {
            const first = data.detail[0];
            const msg = first.msg || (typeof first === 'string' ? first : null);
            if (msg) return msg.replace(/^Value error,?\s*/i, '').trim();
        }
        if (typeof data.detail === 'string') return data.detail;
    }
    return fallback || 'Something went wrong. Please try again.';
}

// Notification system
function showNotification(message, type = 'info') {
    // Remove existing notification if any
    const existing = document.querySelector('.notification');
    if (existing) {
        existing.remove();
    }
    
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.textContent = message;
    document.body.appendChild(notification);
    
    // Show notification
    setTimeout(() => {
        notification.classList.add('show');
    }, 10);
    
    // Hide and remove after 4 seconds
    setTimeout(() => {
        notification.classList.remove('show');
        setTimeout(() => notification.remove(), 300);
    }, 4000);
}

// ---- Image upload only ----
function setupImageOptions() {
    const productFileInput = document.getElementById('productImageFile');
    if (productFileInput) {
        productFileInput.addEventListener('change', (e) => {
            const file = e.target.files?.[0];
            if (file && file.type.startsWith('image/')) {
                productImageFile = file;
                const wrap = document.getElementById('productImagePreviewWrap');
                const img = document.getElementById('productImagePreview');
                if (img) { img.src = URL.createObjectURL(file); img.onerror = () => { wrap.style.display = 'none'; }; }
                if (wrap) wrap.style.display = 'block';
                document.getElementById('productImageUploadZone').style.display = 'none';
            }
            e.target.value = '';
        });
    }
    const productRemovePreview = document.getElementById('productImagePreviewRemove');
    if (productRemovePreview) {
        productRemovePreview.addEventListener('click', () => {
            productImageFile = null;
            document.getElementById('productImageUploadZone').style.display = '';
            const wrap = document.getElementById('productImagePreviewWrap');
            if (wrap) { wrap.style.display = 'none'; const i = document.getElementById('productImagePreview'); if (i) i.src = ''; }
        });
    }

    const editFileInput = document.getElementById('editProductImageFile');
    if (editFileInput) {
        editFileInput.addEventListener('change', (e) => {
            const file = e.target.files?.[0];
            if (file && file.type.startsWith('image/')) {
                editProductImageFile = file;
                const wrap = document.getElementById('editProductImagePreviewWrap');
                const img = document.getElementById('editProductImagePreview');
                if (img) { img.src = URL.createObjectURL(file); img.onerror = () => { wrap.style.display = 'none'; }; }
                if (wrap) wrap.style.display = 'block';
                document.getElementById('editProductImageUploadZone').style.display = 'none';
            }
            e.target.value = '';
        });
    }
    const editRemovePreview = document.getElementById('editProductImagePreviewRemove');
    if (editRemovePreview) {
        editRemovePreview.addEventListener('click', () => {
            editProductImageFile = null;
            document.getElementById('editProductImageUploadZone').style.display = '';
            const wrap = document.getElementById('editProductImagePreviewWrap');
            if (wrap) { wrap.style.display = 'none'; const i = document.getElementById('editProductImagePreview'); if (i) i.src = ''; }
        });
    }
}

function clearProductImage() {
    productImageFile = null;
    document.getElementById('productImageUploadZone').style.display = '';
    const wrap = document.getElementById('productImagePreviewWrap');
    if (wrap) { wrap.style.display = 'none'; const i = document.getElementById('productImagePreview'); if (i) i.src = ''; }
}

async function resolveProductImageUrl(formPrefix) {
    const isEdit = formPrefix === 'edit';
    const file = isEdit ? editProductImageFile : productImageFile;
    if (file) {
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch(`${API_BASE}/upload/image`, { method: 'POST', body: formData });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || 'Image upload failed');
        }
        const data = await res.json();
        return data.url || null;
    }
    if (isEdit && editCurrentImageUrl) return editCurrentImageUrl;
    return null;
}

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
    loadProducts();
    loadOrders('home');
    setupImageOptions();

    // Form handlers
    const productForm = document.getElementById('productForm');
    if (productForm) {
        productForm.addEventListener('submit', handleAddProduct);
        productForm.addEventListener('reset', () => { clearProductImage(); });
    }

    const editProductForm = document.getElementById('editProductForm');
    if (editProductForm) {
        editProductForm.addEventListener('submit', handleUpdateProduct);
    }
    
    // Home page handlers
    const checkoutBtn = document.getElementById('checkoutBtn');
    if (checkoutBtn) {
        checkoutBtn.addEventListener('click', handleCheckout);
    }
    
    const refreshOrdersBtn = document.getElementById('refreshOrdersBtn');
    if (refreshOrdersBtn) {
        refreshOrdersBtn.addEventListener('click', () => loadOrders('home'));
    }

    const helpLink = document.getElementById('helpLink');
    if (helpLink) {
        helpLink.addEventListener('click', (e) => {
            e.preventDefault();
            openHelpModal();
            if (window.innerWidth <= 1024 && typeof closeSidebar === 'function') closeSidebar();
        });
    }
    
    // Cart sidebar handlers
    const mobileCartBtn = document.getElementById('mobileCartBtn');
    if (mobileCartBtn) {
        mobileCartBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            openCartSidebar();
        }, true);
    }
    
    const desktopCartBtn = document.getElementById('desktopCartBtn');
    if (desktopCartBtn) {
        desktopCartBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openCartSidebar();
        });
    }
    
    const cartSidebarToggle = document.getElementById('cartSidebarToggle');
    if (cartSidebarToggle) {
        cartSidebarToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            closeCartSidebar();
        });
    }
    
    // Close cart sidebar when clicking outside (handled by navigation.js overlay handler)
    
    const refreshOrdersPageBtn = document.getElementById('refreshOrdersPageBtn');
    if (refreshOrdersPageBtn) {
        refreshOrdersPageBtn.addEventListener('click', () => loadOrders('orders'));
    }
    
    // Product search/filter handlers (home page)
    const searchProducts = document.getElementById('searchProducts');
    if (searchProducts) {
        searchProducts.addEventListener('input', filterAndSortProducts);
    }
    
    const categoryFilter = document.getElementById('categoryFilter');
    if (categoryFilter) {
        categoryFilter.addEventListener('change', filterAndSortProducts);
    }
    
    const sortBy = document.getElementById('sortBy');
    if (sortBy) {
        sortBy.addEventListener('change', filterAndSortProducts);
    }
    
    // Products page handlers
    const searchProductsPage = document.getElementById('searchProductsPage');
    if (searchProductsPage) {
        searchProductsPage.addEventListener('input', () => filterAndSortProducts('page'));
    }
    
    const categoryFilterPage = document.getElementById('categoryFilterPage');
    if (categoryFilterPage) {
        categoryFilterPage.addEventListener('change', () => filterAndSortProducts('page'));
    }
    
    const sortByPage = document.getElementById('sortByPage');
    if (sortByPage) {
        sortByPage.addEventListener('change', () => filterAndSortProducts('page'));
    }
    
    // Management page handlers
    const searchProductsManagement = document.getElementById('searchProductsManagement');
    if (searchProductsManagement) {
        searchProductsManagement.addEventListener('input', () => filterAndSortProducts('management'));
    }
    
    const categoryFilterManagement = document.getElementById('categoryFilterManagement');
    if (categoryFilterManagement) {
        categoryFilterManagement.addEventListener('change', () => filterAndSortProducts('management'));
    }

    // Cart handlers
    const cartTaxRate = document.getElementById('cartTaxRate');
    if (cartTaxRate) {
        cartTaxRate.addEventListener('input', updateCartTotals);
    }
    
    const cartDiscountType = document.getElementById('cartDiscountType');
    if (cartDiscountType) {
        cartDiscountType.addEventListener('change', onDiscountTypeChange);
    }
    
    const cartDiscountValue = document.getElementById('cartDiscountValue');
    if (cartDiscountValue) {
        cartDiscountValue.addEventListener('input', updateCartTotals);
    }
    
    const cartPaymentMethod = document.getElementById('cartPaymentMethod');
    if (cartPaymentMethod) {
        cartPaymentMethod.addEventListener('change', onPaymentMethodChange);
    }
    
    const cartAmountTendered = document.getElementById('cartAmountTendered');
    if (cartAmountTendered) {
        cartAmountTendered.addEventListener('input', updateCartTotals);
    }
    
    // Receipt handlers
    const printReceiptBtn = document.getElementById('printReceiptBtn');
    if (printReceiptBtn) {
        printReceiptBtn.addEventListener('click', printReceipt);
    }
    
    const closeReceiptBtn = document.getElementById('closeReceiptBtn');
    if (closeReceiptBtn) {
        closeReceiptBtn.addEventListener('click', closeReceiptModal);
    }
    
    const refundForm = document.getElementById('refundForm');
    if (refundForm) refundForm.addEventListener('submit', handleRefundSubmit);
    const voidForm = document.getElementById('voidForm');
    if (voidForm) voidForm.addEventListener('submit', handleVoidSubmit);

    initPlansPage();
    
    // Page load handler
    window.onPageLoad = (pageName) => {
        if (pageName === 'home') {
            loadProducts();
            loadOrders('home');
        } else if (pageName === 'products') {
            loadProducts();
            filterAndSortProducts('page');
        } else if (pageName === 'orders') {
            loadOrders('orders');
        } else if (pageName === 'management') {
            loadProducts();
            filterAndSortProducts('management');
            updateCategoryFilter('management');
        }
    };
});

/** Plans page: billing toggle + demo CTA toasts */
function initPlansPage() {
    const page = document.getElementById('page-plans');
    const toggle = document.getElementById('plansBillingToggle');
    if (!page || !toggle) return;

    const monthlyBtns = toggle.querySelectorAll('.plans-billing-btn');
    const priceBlocks = page.querySelectorAll('.plan-price-block');
    const starterNote = document.getElementById('planStarterNote');
    const proNote = document.getElementById('planProNote');

    function applyPeriod(period) {
        monthlyBtns.forEach((btn) => {
            const on = btn.dataset.period === period;
            btn.classList.toggle('active', on);
            btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        priceBlocks.forEach((block) => {
            if (block.dataset.enterprise === 'true') return;
            const num = block.querySelector('.plan-price-number');
            if (!num) return;
            const val = period === 'monthly' ? block.dataset.monthly : block.dataset.annual;
            num.textContent = val;
        });
        if (starterNote) starterNote.hidden = period !== 'annual';
        if (proNote) proNote.hidden = period !== 'annual';
    }

    toggle.addEventListener('click', (e) => {
        const btn = e.target.closest('.plans-billing-btn');
        if (!btn) return;
        applyPeriod(btn.dataset.period);
    });

    page.querySelectorAll('button.plan-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            showNotification('This is a demo environment — use Support in the menu for real inquiries.', 'info');
        });
    });
}

// Product Management
async function loadProducts() {
    try {
        const response = await apiFetch(`${API_BASE}/products`);
        products = await response.json();
        updateCategoryFilter('home');
        updateCategoryFilter('page');
        updateCategoryFilter('management');
        filterAndSortProducts('home');
    } catch (error) {
        console.error('Error loading products:', error);
    }
}

function updateCategoryFilter(page = 'home') {
    const categories = [...new Set(products.map(p => p.category).filter(Boolean))];
    
    let filterSelect;
    if (page === 'management') {
        filterSelect = document.getElementById('categoryFilterManagement');
    } else if (page === 'page') {
        filterSelect = document.getElementById('categoryFilterPage');
    } else {
        filterSelect = document.getElementById('categoryFilter');
    }
    
    if (!filterSelect) return;
    
    const currentValue = filterSelect.value;
    filterSelect.innerHTML = '<option value="">All Categories</option>';
    categories.forEach(category => {
        const option = document.createElement('option');
        option.value = category;
        option.textContent = category;
        filterSelect.appendChild(option);
    });
    filterSelect.value = currentValue;
}

function filterAndSortProducts(page = 'home') {
    let categoryFilterEl, searchEl, sortByEl, containerEl;
    
    if (page === 'management') {
        categoryFilterEl = document.getElementById('categoryFilterManagement');
        searchEl = document.getElementById('searchProductsManagement');
        containerEl = document.getElementById('productsManagementContainer');
    } else if (page === 'page') {
        categoryFilterEl = document.getElementById('categoryFilterPage');
        searchEl = document.getElementById('searchProductsPage');
        sortByEl = document.getElementById('sortByPage');
        containerEl = document.getElementById('productsPageContainer');
    } else {
        categoryFilterEl = document.getElementById('categoryFilter');
        searchEl = document.getElementById('searchProducts');
        sortByEl = document.getElementById('sortBy');
        containerEl = document.getElementById('productsContainer');
    }
    
    const categoryFilter = categoryFilterEl ? categoryFilterEl.value : '';
    const searchQuery = searchEl ? searchEl.value.toLowerCase() : '';
    const sortBy = sortByEl ? sortByEl.value : 'name';
    
    // Filter products
    filteredProducts = products.filter(product => {
        const matchesCategory = !categoryFilter || product.category === categoryFilter;
        const matchesSearch = !searchQuery || 
            product.name.toLowerCase().includes(searchQuery) ||
            (product.description && product.description.toLowerCase().includes(searchQuery)) ||
            (product.category && product.category.toLowerCase().includes(searchQuery));
        return matchesCategory && matchesSearch;
    });
    
    // Sort products
    filteredProducts.sort((a, b) => {
        switch(sortBy) {
            case 'price-low':
                return a.price - b.price;
            case 'price-high':
                return b.price - a.price;
            case 'stock':
                return b.stock - a.stock;
            case 'name':
            default:
                return a.name.localeCompare(b.name);
        }
    });
    
    if (page === 'management') {
        renderProductsManagement(containerEl);
    } else if (page === 'page') {
        renderProducts(containerEl, 'catalog');
    } else {
        renderProducts(containerEl, 'shop');
    }
}

function refreshProductCardViews() {
    const homeContainer = document.getElementById('productsContainer');
    const catalogContainer = document.getElementById('productsPageContainer');
    if (homeContainer) renderProducts(homeContainer, 'shop');
    if (catalogContainer) renderProducts(catalogContainer, 'catalog');
}

async function handleAddProduct(e) {
    e.preventDefault();

    const name = document.getElementById('productName').value;
    const price = parseFloat(document.getElementById('productPrice').value);
    const stock = parseInt(document.getElementById('productStock').value);

    if (!name || !price || stock === undefined) {
        showNotification('Please fill in all required fields (Name, Price, and Stock)', 'error');
        return;
    }
    if (price <= 0) {
        showNotification('Price must be greater than 0', 'error');
        return;
    }
    if (stock < 0) {
        showNotification('Stock cannot be negative', 'error');
        return;
    }

    try {
        const image_url = await resolveProductImageUrl('product');
        const productData = {
            name,
            price,
            description: document.getElementById('productDescription').value || null,
            category: document.getElementById('productCategory').value || null,
            image_url,
            stock,
            sku: document.getElementById('productSku')?.value || null,
            barcode: document.getElementById('productBarcode')?.value || null,
            cost_price: parseFloat(document.getElementById('productCostPrice')?.value) || 0,
            reorder_point: parseInt(document.getElementById('productReorderPoint')?.value) || 0,
        };

        const response = await apiFetch(`${API_BASE}/products`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(productData),
        });

        if (response.ok) {
            const newProduct = await response.json();
            const form = document.getElementById('productForm');
            if (form) form.reset();
            clearProductImage();
            loadProducts();
            showNotification(`Product "${newProduct.name}" has been saved to the database!`, 'success');
            if (typeof navigateToPage === 'function') navigateToPage('management');
        } else {
            const errorData = await response.json().catch(() => ({}));
            showNotification(getFriendlyErrorMessage(response, errorData, 'Failed to add product'), 'error');
        }
    } catch (err) {
        console.error('Error adding product:', err);
        showNotification(err.message || 'Could not add product. If you chose an image, check size (max 5MB) and format.', 'error');
    }
}

function renderProducts(containerEl = null, mode = 'shop') {
    const container = containerEl || document.getElementById('productsContainer');
    if (!container) return;

    const isShop = mode === 'shop' || container.id === 'productsContainer';
    
    if (filteredProducts.length === 0) {
        const isHomeEmpty = (container.id === 'productsContainer' && products.length === 0);
        if (isHomeEmpty) {
            container.innerHTML = '<div class="empty-state"><p class="empty-state-title">Nothing to sell yet</p><p class="empty-state-text">Products will appear here once they are added in <strong>Management</strong>.</p></div>';
        } else if (isShop) {
            container.innerHTML = '<p class="empty-cart">No matching products. Try another search or category.</p>';
        } else {
            container.innerHTML = '<p class="empty-cart">No products found. Try a different search or filter.</p>';
        }
        return;
    }
    
    container.innerHTML = filteredProducts.map(product => {
        const cartItem = cart.find(item => item.product_id === product.id);
        const quantity = cartItem ? cartItem.quantity : 0;
        const inStock = product.stock > 0;
        const cardClass = isShop ? 'product-card product-card--shop' : 'product-card';
        const overlayHtml = isShop ? '' : `
                <div class="product-card-overlay">
                    <button class="control-btn edit-btn" onclick="openEditModal(${product.id})" title="Edit">
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                            <path d="M11.333 2a1.414 1.414 0 0 1 2 2L4.667 12.667 2 13.333l.667-2.667L9.333 3.333a1.414 1.414 0 0 1 2-2z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                    </button>
                    <button class="control-btn delete-btn" onclick="deleteProduct(${product.id})" title="Delete">
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                            <path d="M2 4h12M6 4V2a2 2 0 0 1 2-2h0a2 2 0 0 1 2 2v2m2 0v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4h8zM6 7.333v4M10 7.333v4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
                        </svg>
                    </button>
                </div>`;
        const stockHtml = isShop
            ? `<span class="stock-badge ${inStock ? 'stock-badge--available' : 'stock-badge--sold-out'}">${inStock ? 'In stock' : 'Sold out'}</span>`
            : `<div class="product-stock">
                        <span class="stock-label">Quantity:</span>
                        <span class="stock-value ${product.stock === 0 ? 'out-of-stock' : ''}">${product.stock}</span>
                    </div>`;
        const actionsHtml = isShop
            ? (quantity > 0
                ? `<div class="product-actions product-actions--shop">
                        <div class="shop-cart-row">
                            <span class="shop-in-cart-label">In your cart</span>
                            <div class="quantity-control quantity-control--shop">
                                <button type="button" aria-label="Remove one ${product.name}" onclick="updateCartQuantity(${product.id}, -1)">−</button>
                                <span aria-live="polite">${quantity}</span>
                                <button type="button" aria-label="Add one ${product.name}" onclick="updateCartQuantity(${product.id}, 1)" ${!inStock ? 'disabled' : ''}>+</button>
                            </div>
                        </div>
                   </div>`
                : `<div class="product-actions product-actions--shop">
                        <button type="button" class="add-to-cart-btn add-to-cart-btn--shop" onclick="addToCart(${product.id})" ${!inStock ? 'disabled' : ''} aria-label="Add ${product.name} to cart">
                            ${inStock ? 'Add to cart' : 'Sold out'}
                        </button>
                   </div>`)
            : `<div class="product-actions">
                        ${quantity > 0 ? `
                            <div class="quantity-control">
                                <button type="button" onclick="updateCartQuantity(${product.id}, -1)">-</button>
                                <span>${quantity}</span>
                                <button type="button" onclick="updateCartQuantity(${product.id}, 1)">+</button>
                            </div>
                        ` : ''}
                        <button type="button" class="add-to-cart-btn" onclick="addToCart(${product.id})" 
                                ${product.stock === 0 ? 'disabled' : ''}>
                            ${quantity > 0 ? 'Update Cart' : 'Add to Cart'}
                        </button>
                    </div>`;
        
        return `
            <div class="${cardClass}" data-product-id="${product.id}">
                ${overlayHtml}
                ${product.image_url ? `
                    <div class="product-image">
                        <img src="${product.image_url}" alt="${product.name}" onerror="this.style.display='none'">
                    </div>
                ` : '<div class="product-image placeholder"><span>No Image</span></div>'}
                <div class="product-content">
                    <div class="product-header">
                        <h4 class="product-name">${product.name}</h4>
                        ${product.category ? `<span class="product-category">${product.category}</span>` : ''}
                    </div>
                    <div class="product-price product-price--shop">$${product.price.toFixed(2)}</div>
                    ${product.description ? `<p class="product-description">${product.description}</p>` : ''}
                    ${stockHtml}
                    ${actionsHtml}
                </div>
            </div>
        `;
    }).join('');
}

function renderProductsManagement(containerEl) {
    if (!containerEl) return;
    
    if (filteredProducts.length === 0) {
        containerEl.innerHTML = '<p class="empty-cart">No products found</p>';
        return;
    }
    
    containerEl.innerHTML = filteredProducts.map(product => {
        return `
            <div class="product-card management-card" data-product-id="${product.id}">
                ${product.image_url ? `
                    <div class="product-image">
                        <img src="${product.image_url}" alt="${product.name}" onerror="this.style.display='none'">
                    </div>
                ` : '<div class="product-image placeholder"><span>No Image</span></div>'}
                <div class="product-content">
                    <div class="product-header">
                        <h4 class="product-name">${product.name}</h4>
                        ${product.category ? `<span class="product-category">${product.category}</span>` : ''}
                    </div>
                    ${product.sku ? `<div class="product-sku">SKU: ${product.sku}</div>` : ''}
                    <div class="product-price">$${product.price.toFixed(2)}${(product.cost_price != null && product.cost_price > 0) ? ` <span class="product-cost">cost $${product.cost_price.toFixed(2)}</span>` : ''}</div>
                    ${product.description ? `<p class="product-description">${product.description}</p>` : ''}
                    <div class="product-stock">
                        <span class="stock-label">Stock:</span>
                        <span class="stock-value ${product.stock === 0 ? 'out-of-stock' : ''}">${product.stock}</span>
                        ${stockBadge(product)}
                    </div>
                    <div class="product-actions">
                        <button class="edit-product-btn" onclick="openEditModal(${product.id})">Edit</button>
                        <button class="edit-product-btn" onclick="openAdjustModal(${product.id})">Adjust</button>
                        <button class="delete-product-btn" onclick="deleteProduct(${product.id})">Delete</button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

/** Small badge showing low-stock / out-of-stock status for a product. */
function stockBadge(product) {
    const stock = product.stock || 0;
    const reorder = product.reorder_point || 0;
    if (stock <= 0) return '<span class="stock-badge stock-badge-out">Out of stock</span>';
    if (reorder > 0 && stock <= reorder) return '<span class="stock-badge stock-badge-low">Low</span>';
    return '';
}
window.stockBadge = stockBadge;

async function openEditModal(productId) {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    editingProductId = productId;
    editProductImageFile = null;
    editCurrentImageUrl = product.image_url || null;
    document.getElementById('editProductId').value = productId;
    document.getElementById('editProductName').value = product.name;
    document.getElementById('editProductPrice').value = product.price;
    document.getElementById('editProductDescription').value = product.description || '';
    document.getElementById('editProductCategory').value = product.category || '';
    document.getElementById('editProductStock').value = product.stock;
    const editCost = document.getElementById('editProductCostPrice');
    if (editCost) editCost.value = product.cost_price != null ? product.cost_price : 0;
    const editSku = document.getElementById('editProductSku');
    if (editSku) editSku.value = product.sku || '';
    const editBarcode = document.getElementById('editProductBarcode');
    if (editBarcode) editBarcode.value = product.barcode || '';
    const editReorder = document.getElementById('editProductReorderPoint');
    if (editReorder) editReorder.value = product.reorder_point != null ? product.reorder_point : 0;

    const currentWrap = document.getElementById('editCurrentImageWrap');
    const currentImg = document.getElementById('editCurrentImage');
    if (product.image_url && currentWrap && currentImg) {
        currentImg.src = product.image_url;
        currentImg.onerror = () => { currentWrap.style.display = 'none'; };
        currentWrap.style.display = 'block';
    } else if (currentWrap) {
        currentWrap.style.display = 'none';
    }
    document.getElementById('editProductImagePreviewWrap').style.display = 'none';
    document.getElementById('editProductImageUploadZone').style.display = '';

    document.getElementById('editModal').style.display = 'flex';
}

function closeEditModal() {
    document.getElementById('editModal').style.display = 'none';
    editingProductId = null;
    editProductImageFile = null;
    editCurrentImageUrl = null;
    document.getElementById('editProductForm').reset();
    document.getElementById('editProductImagePreviewWrap').style.display = 'none';
    document.getElementById('editProductImageUploadZone').style.display = '';
    const cur = document.getElementById('editCurrentImageWrap');
    if (cur) cur.style.display = 'none';
}

// Close modals when clicking outside
document.addEventListener('click', (e) => {
    if (e.target === document.getElementById('editModal')) closeEditModal();
    if (e.target === document.getElementById('receiptModal')) closeReceiptModal();
    if (e.target === document.getElementById('refundModal')) closeRefundModal();
    if (e.target === document.getElementById('voidModal')) closeVoidModal();
    if (e.target === document.getElementById('helpModal')) closeHelpModal();
});

async function handleUpdateProduct(e) {
    e.preventDefault();

    const productId = parseInt(document.getElementById('editProductId').value);
    const name = document.getElementById('editProductName').value;
    const price = parseFloat(document.getElementById('editProductPrice').value);
    const stock = parseInt(document.getElementById('editProductStock').value);

    if (!name || !price || stock === undefined) {
        showNotification('Please fill in all required fields', 'error');
        return;
    }

    try {
        const image_url = await resolveProductImageUrl('edit');
        const productData = {
            name,
            price,
            description: document.getElementById('editProductDescription').value || null,
            category: document.getElementById('editProductCategory').value || null,
            image_url,
            stock,
            sku: document.getElementById('editProductSku')?.value || null,
            barcode: document.getElementById('editProductBarcode')?.value || null,
            cost_price: parseFloat(document.getElementById('editProductCostPrice')?.value) || 0,
            reorder_point: parseInt(document.getElementById('editProductReorderPoint')?.value) || 0,
        };

        const response = await apiFetch(`${API_BASE}/products/${productId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(productData),
        });

        if (response.ok) {
            const updatedProduct = await response.json();
            closeEditModal();
            loadProducts();
            showNotification(`Product "${updatedProduct.name}" has been updated in the database!`, 'success');
        } else {
            const errorData = await response.json().catch(() => ({}));
            showNotification(getFriendlyErrorMessage(response, errorData, 'Failed to update product'), 'error');
        }
    } catch (err) {
        console.error('Error updating product:', err);
        showNotification(err.message || 'Could not update product. If you chose an image, check size (max 5MB) and format.', 'error');
    }
}

async function deleteProduct(productId) {
    const product = products.find(p => p.id === productId);
    const productName = product ? product.name : 'this product';
    
    if (!confirm(`Are you sure you want to delete "${productName}"? This will permanently remove it from the database.`)) {
        return;
    }
    
    try {
        const response = await apiFetch(`${API_BASE}/products/${productId}`, {
            method: 'DELETE'
        });
        
        if (response.ok) {
            loadProducts();
            showNotification(`Product "${productName}" has been deleted from the database.`, 'success');
        } else {
            const errorData = await response.json().catch(() => ({}));
            showNotification(getFriendlyErrorMessage(response, errorData, 'Failed to delete product'), 'error');
        }
    } catch (error) {
        console.error('Error deleting product:', error);
        showNotification('Network error: Could not connect to server.', 'error');
    }
}

// Cart Management
function addToCart(productId) {
    const product = products.find(p => p.id === productId);
    if (!product) return;
    
    const existingItem = cart.find(item => item.product_id === productId);
    
    if (existingItem) {
        if (existingItem.quantity + 1 > product.stock) {
            alert('Insufficient stock');
            return;
        }
        existingItem.quantity += 1;
    } else {
        if (product.stock < 1) {
            alert('Insufficient stock');
            return;
        }
        cart.push({
            product_id: productId,
            quantity: 1
        });
    }
    
    renderCart();
    refreshProductCardViews();
}

function updateCartQuantity(productId, change) {
    const cartItem = cart.find(item => item.product_id === productId);
    if (!cartItem) return;
    
    const product = products.find(p => p.id === productId);
    
    cartItem.quantity += change;
    
    if (cartItem.quantity <= 0) {
        cart = cart.filter(item => item.product_id !== productId);
    } else if (cartItem.quantity > product.stock) {
        cartItem.quantity = product.stock;
        alert('Cannot exceed available stock');
    }
    
    renderCart();
    refreshProductCardViews();
}

function removeFromCart(productId) {
    cart = cart.filter(item => item.product_id !== productId);
    renderCart();
    refreshProductCardViews();
}

function getCartSubtotal() {
    let s = 0;
    cart.forEach(item => {
        const p = products.find(x => x.id === item.product_id);
        if (p) s += p.price * item.quantity;
    });
    return s;
}

function onDiscountTypeChange() {
    const type = document.getElementById('cartDiscountType').value;
    const valueEl = document.getElementById('cartDiscountValue');
    valueEl.style.display = (type === 'percent' || type === 'fixed') ? 'inline-block' : 'none';
    valueEl.placeholder = type === 'percent' ? 'e.g. 10' : 'e.g. 5.00';
    valueEl.value = '';
    updateCartTotals();
}

function onPaymentMethodChange() {
    const method = document.getElementById('cartPaymentMethod').value;
    const cashRow = document.getElementById('cartCashRow');
    const changeRow = document.getElementById('cartChangeRow');
    if (cashRow) cashRow.style.display = method === 'cash' ? 'flex' : 'none';
    if (changeRow) changeRow.style.display = method === 'cash' ? 'flex' : 'none';
    const tendered = document.getElementById('cartAmountTendered');
    if (tendered) tendered.value = '';
    updateCartTotals();
}

function updateCartTotals() {
    const block = document.getElementById('cartTotalsBlock');
    const checkoutBtn = document.getElementById('checkoutBtn');
    if (cart.length === 0) {
        block.style.display = 'none';
        checkoutBtn.disabled = true;
        return;
    }
    block.style.display = 'block';
    checkoutBtn.disabled = false;

    const subtotal = getCartSubtotal();
    const taxRate = parseFloat(document.getElementById('cartTaxRate').value) || 0;
    const discType = document.getElementById('cartDiscountType').value;
    const discVal = parseFloat(document.getElementById('cartDiscountValue').value) || 0;

    let discountAmount = 0;
    if (discType === 'percent' && discVal > 0) {
        discountAmount = Math.round(subtotal * (discVal / 100) * 100) / 100;
    } else if (discType === 'fixed' && discVal > 0) {
        discountAmount = Math.min(discVal, subtotal);
    }

    const taxable = Math.round((subtotal - discountAmount) * 100) / 100;
    const taxAmount = Math.round(taxable * (taxRate / 100) * 100) / 100;
    const total = Math.round((taxable + taxAmount) * 100) / 100;

    document.getElementById('cartSubtotal').textContent = '$' + subtotal.toFixed(2);
    document.getElementById('cartTaxAmount').textContent = '$' + taxAmount.toFixed(2);
    document.getElementById('cartTotal').textContent = total.toFixed(2);

    const method = document.getElementById('cartPaymentMethod').value;
    const cashRow = document.getElementById('cartCashRow');
    const changeRow = document.getElementById('cartChangeRow');
    const changeDueEl = document.getElementById('cartChangeDue');
    if (method === 'cash') {
        const tendered = parseFloat(document.getElementById('cartAmountTendered').value) || 0;
        const changeDue = Math.max(0, tendered - total);
        if (changeRow) {
            changeRow.style.display = 'flex';
            if (changeDueEl) changeDueEl.textContent = '$' + changeDue.toFixed(2);
        }
    } else {
        if (cashRow) cashRow.style.display = 'none';
        if (changeRow) changeRow.style.display = 'none';
    }

    const discRow = document.getElementById('cartDiscountDisplay');
    const discAmountEl = document.getElementById('cartDiscountAmount');
    if (discountAmount > 0) {
        discRow.style.display = 'flex';
        discAmountEl.textContent = '-$' + discountAmount.toFixed(2);
    } else {
        discRow.style.display = 'none';
    }
}

function renderCart() {
    const container = document.getElementById('cartContainer');
    const checkoutBtn = document.getElementById('checkoutBtn');
    const block = document.getElementById('cartTotalsBlock');
    const cartBadge = document.getElementById('cartBadge');
    const cartBadgeDesktop = document.getElementById('cartBadgeDesktop');

    // Update cart badges
    const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
    if (cartBadge) {
        if (totalItems > 0) {
            cartBadge.textContent = totalItems;
            cartBadge.style.display = 'flex';
        } else {
            cartBadge.style.display = 'none';
        }
    }
    if (cartBadgeDesktop) {
        if (totalItems > 0) {
            cartBadgeDesktop.textContent = totalItems;
            cartBadgeDesktop.style.display = 'flex';
        } else {
            cartBadgeDesktop.style.display = 'none';
        }
    }

    if (cart.length === 0) {
        container.innerHTML = '<p class="empty-cart">Cart is empty</p>';
        block.style.display = 'none';
        checkoutBtn.disabled = true;
        return;
    }

    container.innerHTML = cart.map(item => {
        const product = products.find(p => p.id === item.product_id);
        if (!product) return '';
        const subtotal = product.price * item.quantity;
        return `
            <div class="cart-item">
                ${product.image_url ? `
                    <div class="cart-item-image">
                        <img src="${product.image_url}" alt="${product.name}" onerror="this.style.display='none'">
                    </div>
                ` : ''}
                <div class="cart-item-info">
                    <h4>${product.name}</h4>
                    ${product.category ? `<span class="cart-category">${product.category}</span>` : ''}
                    <p>$${product.price.toFixed(2)} x ${item.quantity} = $${subtotal.toFixed(2)}</p>
                </div>
                <div class="cart-item-actions">
                    <button onclick="removeFromCart(${product.id})">Remove</button>
                </div>
            </div>
        `;
    }).join('');

    updateCartTotals();
}

function openCartSidebar() {
    const cartSidebar = document.getElementById('cartSidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (cartSidebar) {
        cartSidebar.classList.add('collapsed');
    }
    if (overlay) {
        overlay.classList.add('visible');
        overlay.setAttribute('aria-hidden', 'false');
    }
    document.body.classList.add('sidebar-open');
}

function closeCartSidebar() {
    const cartSidebar = document.getElementById('cartSidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (cartSidebar) {
        cartSidebar.classList.remove('collapsed');
    }
    // Only remove overlay if no other sidebar is open
    const leftSidebar = document.getElementById('sidebar');
    if (overlay && (!leftSidebar || !leftSidebar.classList.contains('collapsed'))) {
        overlay.classList.remove('visible');
        overlay.setAttribute('aria-hidden', 'true');
    }
    // Only remove body class if no sidebar is open
    if (!leftSidebar || !leftSidebar.classList.contains('collapsed')) {
        document.body.classList.remove('sidebar-open');
    }
}

// Export for use in navigation.js
window.openCartSidebar = openCartSidebar;
window.closeCartSidebar = closeCartSidebar;

async function handleCheckout() {
    if (cart.length === 0) return;

    const taxRate = parseFloat(document.getElementById('cartTaxRate').value) || 0;
    const discType = document.getElementById('cartDiscountType').value || null;
    const discValRaw = document.getElementById('cartDiscountValue').value;
    const discountValue = (discType === 'percent' || discType === 'fixed') && discValRaw
        ? parseFloat(discValRaw) : null;
    const paymentMethod = document.getElementById('cartPaymentMethod').value || 'cash';
    const amountTenderedEl = document.getElementById('cartAmountTendered');
    const amountTendered = paymentMethod === 'cash' && amountTenderedEl
        ? parseFloat(amountTenderedEl.value) : null;

    try {
        const response = await apiFetch(`${API_BASE}/orders`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                items: cart,
                tax_rate: taxRate,
                discount_type: discType || null,
                discount_value: discountValue,
                payment_method: paymentMethod,
                amount_tendered: amountTendered
            })
        });

        if (response.ok) {
            const order = await response.json();
            showNotification('Order #' + order.id + ' saved. Total: $' + order.total.toFixed(2), 'success');
            showReceipt(order);
            cart = [];
            renderCart();
            loadProducts();
            loadOrders('home');
            closeCartSidebar();
        } else {
            const err = await response.json().catch(() => ({}));
            showNotification(getFriendlyErrorMessage(response, err, 'Failed to create order'), 'error');
        }
    } catch (e) {
        console.error('Error creating order:', e);
        showNotification('Network error. Could not create order.', 'error');
    }
}

function showReceipt(order) {
    const d = order.created_at ? new Date(order.created_at) : new Date();
    document.getElementById('receiptOrderId').textContent = order.id;
    document.getElementById('receiptDate').textContent = d.toLocaleString();
    document.getElementById('receiptItems').innerHTML = (order.items || []).map(function (i) {
        return '<div class="receipt-item"><span>' + (i.product_name || 'Item') + ' x ' + i.quantity + '</span><span>$' + (i.subtotal || 0).toFixed(2) + '</span></div>';
    }).join('');
    const st = (order.subtotal != null ? order.subtotal : (order.items || []).reduce((s, i) => s + (i.subtotal || 0), 0));
    document.getElementById('receiptSubtotal').textContent = '$' + (st || 0).toFixed(2);
    const da = order.discount_amount != null ? order.discount_amount : 0;
    const dr = document.getElementById('receiptDiscountRow');
    if (da > 0) {
        dr.style.display = 'flex';
        document.getElementById('receiptDiscount').textContent = '-$' + da.toFixed(2);
    } else {
        dr.style.display = 'none';
    }
    document.getElementById('receiptTax').textContent = '$' + (order.tax_amount != null ? order.tax_amount : 0).toFixed(2);
    document.getElementById('receiptTotal').textContent = '$' + (order.total != null ? order.total : 0).toFixed(2);
    const payMethod = order.payment_method || 'cash';
    const payLabel = payMethod.charAt(0).toUpperCase() + payMethod.slice(1);
    const receiptPaymentEl = document.getElementById('receiptPayment');
    const receiptPaymentRow = document.getElementById('receiptPaymentRow');
    const receiptChangeRow = document.getElementById('receiptChangeRow');
    const receiptChangeEl = document.getElementById('receiptChange');
    if (receiptPaymentEl) receiptPaymentEl.textContent = payLabel;
    if (receiptPaymentRow) receiptPaymentRow.style.display = 'flex';
    if (payMethod === 'cash' && order.change_due != null && order.change_due > 0) {
        if (receiptChangeRow) receiptChangeRow.style.display = 'flex';
        if (receiptChangeEl) receiptChangeEl.textContent = '$' + order.change_due.toFixed(2);
    } else {
        if (receiptChangeRow) receiptChangeRow.style.display = 'none';
    }
    document.getElementById('receiptModal').style.display = 'flex';
}

function printReceipt() {
    window.print();
}

function closeReceiptModal() {
    document.getElementById('receiptModal').style.display = 'none';
}

function openRefundModal(orderId) {
    document.getElementById('refundOrderId').value = orderId;
    document.getElementById('refundReason').value = '';
    document.getElementById('refundModal').style.display = 'flex';
}

function closeRefundModal() {
    document.getElementById('refundModal').style.display = 'none';
}

function openHelpModal() {
    const modal = document.getElementById('helpModal');
    if (modal) modal.style.display = 'flex';
}

function closeHelpModal() {
    const modal = document.getElementById('helpModal');
    if (modal) modal.style.display = 'none';
}

function openVoidModal(orderId) {
    document.getElementById('voidOrderId').value = orderId;
    document.getElementById('voidReason').value = '';
    document.getElementById('voidModal').style.display = 'flex';
}

function closeVoidModal() {
    document.getElementById('voidModal').style.display = 'none';
}

async function handleRefundSubmit(e) {
    e.preventDefault();
    const orderId = parseInt(document.getElementById('refundOrderId').value);
    const reason = document.getElementById('refundReason').value.trim() || null;
    if (!confirm('Process full refund for this order? Stock will be restored.')) return;
    try {
        const res = await apiFetch(`${API_BASE}/orders/${orderId}/refund`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ full: true, reason: reason }),
        });
        if (res.ok) {
            const data = await res.json();
            closeRefundModal();
            showNotification('Refund processed: $' + (data.amount || 0).toFixed(2), 'success');
            loadProducts();
            loadOrders('home');
            loadOrders('orders');
        } else {
            const err = await res.json().catch(() => ({}));
            showNotification(getFriendlyErrorMessage(res, err, 'Refund failed'), 'error');
        }
    } catch (err) {
        showNotification('Network error.', 'error');
    }
}

async function handleVoidSubmit(e) {
    e.preventDefault();
    const orderId = parseInt(document.getElementById('voidOrderId').value);
    const reason = document.getElementById('voidReason').value.trim();
    if (!reason) {
        showNotification('Please enter a reason.', 'error');
        return;
    }
    if (!confirm('Void this order? Stock will be restored. This cannot be undone.')) return;
    try {
        const res = await apiFetch(`${API_BASE}/orders/${orderId}/void`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reason: reason }),
        });
        if (res.ok) {
            closeVoidModal();
            showNotification('Order voided.', 'success');
            loadProducts();
            loadOrders('home');
            loadOrders('orders');
        } else {
            const err = await res.json().catch(() => ({}));
            showNotification(getFriendlyErrorMessage(res, err, 'Void failed'), 'error');
        }
    } catch (err) {
        showNotification('Network error.', 'error');
    }
}

// Orders Management
async function loadOrders(page = 'home') {
    try {
        const response = await apiFetch(`${API_BASE}/orders`);
        const orders = await response.json();
        renderOrders(orders, page);
    } catch (error) {
        console.error('Error loading orders:', error);
    }
}

function renderOrders(orders, page = 'home') {
    const container = page === 'orders' 
        ? document.getElementById('ordersPageContainer')
        : document.getElementById('ordersContainer');
    
    if (!container) return;
    
    if (orders.length === 0) {
        container.innerHTML = '<p class="empty-cart">No orders yet</p>';
        return;
    }
    
    // Sort by date, newest first
    orders.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    
    container.innerHTML = orders.map(order => {
        const date = new Date(order.created_at);
        const dateStr = date.toLocaleString();
        const isVoided = order.status === 'voided';
        const paymentLabel = (order.payment_method || 'cash').charAt(0).toUpperCase() + (order.payment_method || 'cash').slice(1);
        
        return `
            <div class="order-item ${isVoided ? 'order-voided' : ''}" data-order-id="${order.id}">
                <div class="order-header">
                    <h4>Order #${order.id} ${isVoided ? '(Voided)' : ''}</h4>
                    <span class="order-total">$${order.total.toFixed(2)}</span>
                </div>
                <div class="order-meta">${dateStr} &middot; ${paymentLabel}</div>
                <div class="order-items">
                    ${(order.items || []).map(item => `
                        <div class="order-item-detail">
                            <span>${item.product_name} x ${item.quantity}</span>
                            <span>$${item.subtotal.toFixed(2)}</span>
                        </div>
                    `).join('')}
                </div>
                ${order.void_reason ? `<div class="order-void-reason">Void reason: ${order.void_reason}</div>` : ''}
                ${!isVoided ? `
                    <div class="order-actions">
                        <button type="button" class="btn-refund" onclick="openRefundModal(${order.id})">Refund</button>
                        <button type="button" class="btn-void" onclick="openVoidModal(${order.id})">Void</button>
                    </div>
                ` : ''}
            </div>
        `;
    }).join('');
}
