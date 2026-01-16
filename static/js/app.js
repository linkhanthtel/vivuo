const API_BASE = '/api';

let products = [];
let cart = [];
let editingProductId = null;
let filteredProducts = [];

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

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
    loadProducts();
    loadOrders();
    
    document.getElementById('productForm').addEventListener('submit', handleAddProduct);
    document.getElementById('editProductForm').addEventListener('submit', handleUpdateProduct);
    document.getElementById('checkoutBtn').addEventListener('click', handleCheckout);
    document.getElementById('refreshOrdersBtn').addEventListener('click', loadOrders);
    document.getElementById('categoryFilter').addEventListener('change', filterAndSortProducts);
    document.getElementById('sortBy').addEventListener('change', filterAndSortProducts);
    document.getElementById('searchProducts').addEventListener('input', filterAndSortProducts);
    
    // Toggle management section
    const toggleBtn = document.getElementById('toggleManagement');
    const managementContent = document.getElementById('managementContent');
    toggleBtn.addEventListener('click', () => {
        const isVisible = managementContent.style.display !== 'none';
        managementContent.style.display = isVisible ? 'none' : 'block';
        toggleBtn.textContent = isVisible ? 'Show Management' : 'Hide Management';
    });
});

// Product Management
async function loadProducts() {
    try {
        const response = await fetch(`${API_BASE}/products`);
        products = await response.json();
        updateCategoryFilter();
        filterAndSortProducts();
    } catch (error) {
        console.error('Error loading products:', error);
    }
}

function updateCategoryFilter() {
    const categories = [...new Set(products.map(p => p.category).filter(Boolean))];
    const filterSelect = document.getElementById('categoryFilter');
    const currentValue = filterSelect.value;
    
    // Clear and add options
    filterSelect.innerHTML = '<option value="">All Categories</option>';
    categories.forEach(category => {
        const option = document.createElement('option');
        option.value = category;
        option.textContent = category;
        filterSelect.appendChild(option);
    });
    
    // Restore previous selection
    filterSelect.value = currentValue;
}

function filterAndSortProducts() {
    const categoryFilter = document.getElementById('categoryFilter').value;
    const searchQuery = document.getElementById('searchProducts').value.toLowerCase();
    const sortBy = document.getElementById('sortBy').value;
    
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
    
    renderProducts();
}

async function handleAddProduct(e) {
    e.preventDefault();
    
    const productData = {
        name: document.getElementById('productName').value,
        price: parseFloat(document.getElementById('productPrice').value),
        description: document.getElementById('productDescription').value || null,
        category: document.getElementById('productCategory').value || null,
        image_url: document.getElementById('productImageUrl').value || null,
        stock: parseInt(document.getElementById('productStock').value)
    };
    
    // Validate required fields
    if (!productData.name || !productData.price || productData.stock === undefined) {
        alert('Please fill in all required fields (Name, Price, and Stock)');
        return;
    }
    
    if (productData.price <= 0) {
        alert('Price must be greater than 0');
        return;
    }
    
    if (productData.stock < 0) {
        alert('Stock cannot be negative');
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/products`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(productData)
        });
        
        if (response.ok) {
            const newProduct = await response.json();
            document.getElementById('productForm').reset();
            loadProducts();
            // Show success message
            showNotification(`Product "${newProduct.name}" has been saved to the database!`, 'success');
            // Scroll to products section
            document.querySelector('.products-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
            const errorData = await response.json().catch(() => ({ detail: 'Failed to add product' }));
            showNotification(`Error: ${errorData.detail || 'Failed to add product'}`, 'error');
        }
    } catch (error) {
        console.error('Error adding product:', error);
        showNotification('Network error: Could not connect to server. Please check if the server is running.', 'error');
    }
}

function renderProducts() {
    const container = document.getElementById('productsContainer');
    
    if (filteredProducts.length === 0) {
        container.innerHTML = '<p class="empty-cart">No products found</p>';
        return;
    }
    
    container.innerHTML = filteredProducts.map(product => {
        const cartItem = cart.find(item => item.product_id === product.id);
        const quantity = cartItem ? cartItem.quantity : 0;
        
        return `
            <div class="product-card" data-product-id="${product.id}">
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
                </div>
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
                    <div class="product-price">$${product.price.toFixed(2)}</div>
                    ${product.description ? `<p class="product-description">${product.description}</p>` : ''}
                    <div class="product-stock">
                        <span class="stock-label">Quantity:</span>
                        <span class="stock-value ${product.stock === 0 ? 'out-of-stock' : ''}">${product.stock}</span>
                    </div>
                    <div class="product-actions">
                        ${quantity > 0 ? `
                            <div class="quantity-control">
                                <button onclick="updateCartQuantity(${product.id}, -1)">-</button>
                                <span>${quantity}</span>
                                <button onclick="updateCartQuantity(${product.id}, 1)">+</button>
                            </div>
                        ` : ''}
                        <button class="add-to-cart-btn" onclick="addToCart(${product.id})" 
                                ${product.stock === 0 ? 'disabled' : ''}>
                            ${quantity > 0 ? 'Update Cart' : 'Add to Cart'}
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

async function openEditModal(productId) {
    const product = products.find(p => p.id === productId);
    if (!product) return;
    
    editingProductId = productId;
    document.getElementById('editProductId').value = productId;
    document.getElementById('editProductName').value = product.name;
    document.getElementById('editProductPrice').value = product.price;
    document.getElementById('editProductDescription').value = product.description || '';
    document.getElementById('editProductCategory').value = product.category || '';
    document.getElementById('editProductImageUrl').value = product.image_url || '';
    document.getElementById('editProductStock').value = product.stock;
    
    document.getElementById('editModal').style.display = 'flex';
}

function closeEditModal() {
    document.getElementById('editModal').style.display = 'none';
    editingProductId = null;
    document.getElementById('editProductForm').reset();
}

// Close modal when clicking outside
document.addEventListener('click', (e) => {
    const modal = document.getElementById('editModal');
    if (e.target === modal) {
        closeEditModal();
    }
});

async function handleUpdateProduct(e) {
    e.preventDefault();
    
    const productId = parseInt(document.getElementById('editProductId').value);
    const productData = {
        name: document.getElementById('editProductName').value,
        price: parseFloat(document.getElementById('editProductPrice').value),
        description: document.getElementById('editProductDescription').value || null,
        category: document.getElementById('editProductCategory').value || null,
        image_url: document.getElementById('editProductImageUrl').value || null,
        stock: parseInt(document.getElementById('editProductStock').value)
    };
    
    // Validate
    if (!productData.name || !productData.price || productData.stock === undefined) {
        alert('Please fill in all required fields');
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/products/${productId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(productData)
        });
        
        if (response.ok) {
            const updatedProduct = await response.json();
            closeEditModal();
            loadProducts();
            showNotification(`Product "${updatedProduct.name}" has been updated in the database!`, 'success');
        } else {
            const errorData = await response.json().catch(() => ({ detail: 'Failed to update product' }));
            showNotification(`Error: ${errorData.detail || 'Failed to update product'}`, 'error');
        }
    } catch (error) {
        console.error('Error updating product:', error);
        showNotification('Network error: Could not connect to server.', 'error');
    }
}

async function deleteProduct(productId) {
    const product = products.find(p => p.id === productId);
    const productName = product ? product.name : 'this product';
    
    if (!confirm(`Are you sure you want to delete "${productName}"? This will permanently remove it from the database.`)) {
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/products/${productId}`, {
            method: 'DELETE'
        });
        
        if (response.ok) {
            loadProducts();
            showNotification(`Product "${productName}" has been deleted from the database.`, 'success');
        } else {
            const errorData = await response.json().catch(() => ({ detail: 'Failed to delete product' }));
            showNotification(`Error: ${errorData.detail || 'Failed to delete product'}`, 'error');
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
    renderProducts();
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
    renderProducts();
}

function removeFromCart(productId) {
    cart = cart.filter(item => item.product_id !== productId);
    renderCart();
    renderProducts();
}

function renderCart() {
    const container = document.getElementById('cartContainer');
    const totalElement = document.getElementById('cartTotal');
    const checkoutBtn = document.getElementById('checkoutBtn');
    
    if (cart.length === 0) {
        container.innerHTML = '<p class="empty-cart">Cart is empty</p>';
        totalElement.textContent = '0.00';
        checkoutBtn.disabled = true;
        return;
    }
    
    let total = 0;
    
    container.innerHTML = cart.map(item => {
        const product = products.find(p => p.id === item.product_id);
        if (!product) return '';
        
        const subtotal = product.price * item.quantity;
        total += subtotal;
        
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
    
    totalElement.textContent = total.toFixed(2);
    checkoutBtn.disabled = false;
}

async function handleCheckout() {
    if (cart.length === 0) return;
    
    try {
        const response = await fetch(`${API_BASE}/orders`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                items: cart
            })
        });
        
        if (response.ok) {
            const order = await response.json();
            showNotification(`Order #${order.id} completed and saved to database! Total: $${order.total.toFixed(2)}`, 'success');
            cart = [];
            renderCart();
            loadProducts();
            loadOrders();
        } else {
            const error = await response.json();
            showNotification(`Error: ${error.detail || 'Failed to create order'}`, 'error');
        }
    } catch (error) {
        console.error('Error creating order:', error);
        alert('Error creating order');
    }
}

// Orders Management
async function loadOrders() {
    try {
        const response = await fetch(`${API_BASE}/orders`);
        const orders = await response.json();
        renderOrders(orders);
    } catch (error) {
        console.error('Error loading orders:', error);
    }
}

function renderOrders(orders) {
    const container = document.getElementById('ordersContainer');
    
    if (orders.length === 0) {
        container.innerHTML = '<p class="empty-cart">No orders yet</p>';
        return;
    }
    
    // Sort by date, newest first
    orders.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    
    container.innerHTML = orders.map(order => {
        const date = new Date(order.created_at);
        const dateStr = date.toLocaleString();
        
        return `
            <div class="order-item">
                <div class="order-header">
                    <h4>Order #${order.id}</h4>
                    <span class="order-total">$${order.total.toFixed(2)}</span>
                </div>
                <div class="order-items">
                    ${order.items.map(item => `
                        <div class="order-item-detail">
                            <span>${item.product_name} x ${item.quantity}</span>
                            <span>$${item.subtotal.toFixed(2)}</span>
                        </div>
                    `).join('')}
                </div>
                <div class="order-date">${dateStr}</div>
            </div>
        `;
    }).join('');
}
