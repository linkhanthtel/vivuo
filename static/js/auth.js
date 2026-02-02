const AUTH_TOKEN_KEY = 'pos_token';
const AUTH_USER_KEY = 'pos_user';

function getToken() {
    return localStorage.getItem(AUTH_TOKEN_KEY);
}

function setToken(token) {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
}

function getUser() {
    try {
        const u = localStorage.getItem(AUTH_USER_KEY);
        return u ? JSON.parse(u) : null;
    } catch (_) {
        return null;
    }
}

function setUser(user) {
    if (user) localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(AUTH_USER_KEY);
}

function getAuthHeaders() {
    const token = getToken();
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = 'Bearer ' + token;
    return headers;
}

function logout() {
    setToken(null);
    setUser(null);
    document.getElementById('loginScreen').style.display = 'flex';
    document.getElementById('appWrap').style.display = 'none';
    document.getElementById('loginError').textContent = '';
    document.getElementById('loginForm').reset();
}

async function checkAuth() {
    const token = getToken();
    if (!token) {
        logout();
        return;
    }
    try {
        const res = await fetch('/api/auth/me', { headers: getAuthHeaders() });
        if (res.status === 401) {
            logout();
            return;
        }
        if (!res.ok) {
            logout();
            return;
        }
        const user = await res.json();
        setUser(user);
        document.getElementById('loginScreen').style.display = 'none';
        document.getElementById('appWrap').style.display = 'block';
        if (user.role === 'manager' || user.role === 'admin') {
            const nav = document.getElementById('navManagement');
            if (nav) nav.style.display = 'block';
        }
        if (typeof loadProducts === 'function') loadProducts();
        if (typeof loadOrders === 'function') loadOrders('home');
    } catch (_) {
        logout();
    }
}

async function login(username, password) {
    const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Login failed');
    }
    const data = await res.json();
    setToken(data.access_token);
    setUser(data.user);
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appWrap').style.display = 'block';
    if (data.user.role === 'manager' || data.user.role === 'admin') {
        const nav = document.getElementById('navManagement');
        if (nav) nav.style.display = 'block';
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('loginForm');
    const errEl = document.getElementById('loginError');
    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            errEl.textContent = '';
            const username = document.getElementById('loginUsername').value.trim();
            const password = document.getElementById('loginPassword').value;
            try {
                await login(username, password);
                if (typeof loadProducts === 'function') loadProducts();
                if (typeof loadOrders === 'function') loadOrders('home');
            } catch (err) {
                errEl.textContent = err.message || 'Login failed';
            }
        });
    }
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', (e) => {
            e.preventDefault();
            logout();
        });
    }
    checkAuth();
});

window.getToken = getToken;
window.getAuthHeaders = getAuthHeaders;
window.getUser = getUser;
window.logout = logout;
window.checkAuth = checkAuth;
