const API_BASE = '/api';

let products = [];
let cart = [];

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
    loadProducts();
    loadOrders();
    
    document.getElementById('productForm').addEventListener('submit', handleAddProduct);
    document.getElementById('checkoutBtn').addEventListener('click', handleCheckout);
    document.getElementById('refreshOrdersBtn').addEventListener('click', loadOrders);
});

// Product Management
async function loadProducts() {
    try {
        const response = await fetch(`${API_BASE}/products`);
        products = await response.json();
        renderProducts();
    } catch (error) {
        console.error('Error loading products:', error);
    }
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
    
    try {
        const response = await fetch(`${API_BASE}/products`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(productData)
        });
        
        if (response.ok) {
            document.getElementById('productForm').reset();
            loadProducts();
        } else {
            alert('Error adding product');
        }
    } catch (error) {
        console.error('Error adding product:', error);
        alert('Error adding product');
    }
}

function renderProducts() {
    const container = document.getElementById('productsContainer');
    
    if (products.length === 0) {
        container.innerHTML = '<p class="empty-cart">No products available</p>';
        return;
    }
    
    container.innerHTML = products.map(product => {
        const cartItem = cart.find(item => item.product_id === product.id);
        const quantity = cartItem ? cartItem.quantity : 0;
        
        return `
            <div class="product-card">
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
            alert(`Order #${order.id} completed! Total: $${order.total.toFixed(2)}`);
            cart = [];
            renderCart();
            loadProducts();
            loadOrders();
        } else {
            const error = await response.json();
            alert(`Error: ${error.detail || 'Failed to create order'}`);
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
