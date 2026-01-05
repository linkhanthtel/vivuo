// API Configuration
const API_BASE = window.location.origin;
let authToken = localStorage.getItem('authToken');
let currentUser = null;

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    setupEventListeners();
});

// Check authentication status
function checkAuth() {
    if (authToken) {
        showApp();
        loadUserData();
        loadGoals();
        loadStats();
    } else {
        showLogin();
    }
}

// Setup event listeners
function setupEventListeners() {
    // Login form
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);
    }

    // Register form
    const registerForm = document.getElementById('registerForm');
    if (registerForm) {
        registerForm.addEventListener('submit', handleRegister);
    }

    // Goal form
    const goalForm = document.getElementById('goalForm');
    if (goalForm) {
        goalForm.addEventListener('submit', handleCreateGoal);
    }

    // Progress form
    const progressForm = document.getElementById('progressForm');
    if (progressForm) {
        progressForm.addEventListener('submit', handleLogProgress);
    }

    // Modal close buttons
    document.querySelectorAll('.close').forEach(btn => {
        btn.addEventListener('click', closeModal);
    });

    // Logout button
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', handleLogout);
    }
}

// API Helper Functions
async function apiCall(endpoint, options = {}) {
    const headers = {
        'Content-Type': 'application/json',
        ...options.headers
    };

    if (authToken) {
        headers['Authorization'] = `Bearer ${authToken}`;
    }

    try {
        const response = await fetch(`${API_BASE}${endpoint}`, {
            ...options,
            headers
        });

        // Check if response has content
        const contentType = response.headers.get('content-type');
        let data;
        
        if (contentType && contentType.includes('application/json')) {
            try {
                data = await response.json();
            } catch (jsonError) {
                const text = await response.text();
                console.error('JSON parse error:', jsonError, 'Response text:', text);
                throw new Error(`Server returned invalid JSON: ${text.substring(0, 100)}`);
            }
        } else {
            const text = await response.text();
            data = { detail: text || `HTTP ${response.status}: ${response.statusText}` };
        }

        if (!response.ok) {
            const errorMessage = data.detail || data.message || `HTTP ${response.status}: ${response.statusText}`;
            throw new Error(errorMessage);
        }

        return data;
    } catch (error) {
        console.error('API Error:', error);
        const errorMessage = error.message || 'An error occurred';
        showAlert(errorMessage, 'error');
        throw error;
    }
}

// Authentication Functions
async function handleLogin(e) {
    e.preventDefault();
    const formData = new FormData(e.target);
    const username = formData.get('username');
    const password = formData.get('password');

    try {
        const formDataEncoded = new URLSearchParams();
        formDataEncoded.append('username', username);
        formDataEncoded.append('password', password);

        const response = await fetch(`${API_BASE}/api/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: formDataEncoded
        });

        const data = await response.json();

        if (response.ok) {
            authToken = data.access_token;
            localStorage.setItem('authToken', authToken);
            showApp();
            loadUserData();
            loadGoals();
            loadStats();
            closeModal('loginModal');
            showAlert('Login successful!', 'success');
        } else {
            showAlert(data.detail || 'Login failed', 'error');
        }
    } catch (error) {
        showAlert('Login failed: ' + error.message, 'error');
    }
}

async function handleRegister(e) {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = {
        email: formData.get('email'),
        username: formData.get('username'),
        password: formData.get('password')
    };

    try {
        await apiCall('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify(data)
        });
        showAlert('Registration successful! Please login.', 'success');
        closeModal('registerModal');
        document.getElementById('loginModal').classList.add('active');
    } catch (error) {
        // Error already shown by apiCall
    }
}

function handleLogout() {
    authToken = null;
    localStorage.removeItem('authToken');
    currentUser = null;
    showLogin();
    showAlert('Logged out successfully', 'success');
}

// UI Functions
function showLogin() {
    document.getElementById('appContent').classList.add('hidden');
    document.getElementById('loginSection').classList.remove('hidden');
    document.getElementById('logoutBtn').classList.add('hidden');
    document.getElementById('loginBtn').classList.remove('hidden');
    document.getElementById('registerBtn').classList.remove('hidden');
    document.getElementById('username').textContent = '';
}

function showApp() {
    document.getElementById('loginSection').classList.add('hidden');
    document.getElementById('appContent').classList.remove('hidden');
    document.getElementById('logoutBtn').classList.remove('hidden');
    document.getElementById('loginBtn').classList.add('hidden');
    document.getElementById('registerBtn').classList.add('hidden');
}

function showModal(modalId) {
    document.getElementById(modalId).classList.add('active');
}

function closeModal(modalId) {
    if (typeof modalId === 'string') {
        document.getElementById(modalId).classList.remove('active');
    } else {
        document.querySelectorAll('.modal').forEach(modal => {
            modal.classList.remove('active');
        });
    }
}

function showAlert(message, type = 'success') {
    const alertDiv = document.createElement('div');
    alertDiv.className = `alert alert-${type}`;
    alertDiv.textContent = message;
    
    const container = document.querySelector('.container');
    container.insertBefore(alertDiv, container.firstChild);
    
    setTimeout(() => {
        alertDiv.remove();
    }, 5000);
}

// Goal Functions
async function loadGoals() {
    try {
        const goals = await apiCall('/api/goals');
        displayGoals(goals);
    } catch (error) {
        console.error('Failed to load goals:', error);
    }
}

function displayGoals(goals) {
    const container = document.getElementById('goalsContainer');
    if (!container) return;

    if (goals.length === 0) {
        container.innerHTML = '<p class="loading">No goals yet. Create your first learning goal!</p>';
        return;
    }

    container.innerHTML = goals.map(goal => `
        <div class="goal-card">
            <div class="goal-title">${escapeHtml(goal.title)}</div>
            <div class="goal-meta">
                <span class="badge badge-${goal.status}">${goal.status}</span>
                ${goal.category ? `<span> • ${escapeHtml(goal.category)}</span>` : ''}
            </div>
            ${goal.description ? `<p style="color: var(--text-secondary); margin-bottom: 10px;">${escapeHtml(goal.description)}</p>` : ''}
            <div class="progress-bar">
                <div class="progress-fill" style="width: ${calculateProgress(goal)}%"></div>
            </div>
            <div style="font-size: 14px; color: var(--text-secondary); margin-bottom: 15px;">
                ${goal.current_hours.toFixed(1)} / ${goal.target_hours.toFixed(1)} hours
            </div>
            <div class="goal-actions">
                <button class="btn btn-primary" onclick="openProgressModal(${goal.id})">Log Progress</button>
                <button class="btn btn-secondary" onclick="openEditGoalModal(${goal.id})">Edit</button>
                <button class="btn btn-danger" onclick="deleteGoal(${goal.id})">Delete</button>
            </div>
        </div>
    `).join('');
}

function calculateProgress(goal) {
    if (goal.target_hours === 0) return 0;
    return Math.min((goal.current_hours / goal.target_hours) * 100, 100);
}

async function handleCreateGoal(e) {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = {
        title: formData.get('title'),
        description: formData.get('description') || null,
        category: formData.get('category') || null,
        target_hours: parseFloat(formData.get('target_hours')) || 0,
        priority: formData.get('priority') || 'medium',
        deadline: formData.get('deadline') || null
    };

    try {
        await apiCall('/api/goals', {
            method: 'POST',
            body: JSON.stringify(data)
        });
        closeModal('goalModal');
        e.target.reset();
        loadGoals();
        loadStats();
        showAlert('Goal created successfully!', 'success');
    } catch (error) {
        // Error already shown
    }
}

async function deleteGoal(goalId) {
    if (!confirm('Are you sure you want to delete this goal?')) return;

    try {
        await apiCall(`/api/goals/${goalId}`, {
            method: 'DELETE'
        });
        loadGoals();
        loadStats();
        showAlert('Goal deleted successfully', 'success');
    } catch (error) {
        // Error already shown
    }
}

// Progress Functions
function openProgressModal(goalId) {
    document.getElementById('progressGoalId').value = goalId;
    showModal('progressModal');
}

async function handleLogProgress(e) {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = {
        goal_id: parseInt(formData.get('goal_id')),
        hours_spent: parseFloat(formData.get('hours_spent')),
        notes: formData.get('notes') || null
    };

    try {
        await apiCall('/api/progress', {
            method: 'POST',
            body: JSON.stringify(data)
        });
        closeModal('progressModal');
        e.target.reset();
        loadGoals();
        loadStats();
        showAlert('Progress logged successfully!', 'success');
    } catch (error) {
        // Error already shown
    }
}

// Stats Functions
async function loadStats() {
    try {
        const stats = await apiCall('/api/progress/stats');
        displayStats(stats);
    } catch (error) {
        console.error('Failed to load stats:', error);
    }
}

function displayStats(stats) {
    const container = document.getElementById('statsContainer');
    if (!container) return;

    container.innerHTML = `
        <div class="stat-card">
            <div class="stat-value">${stats.total_goals}</div>
            <div class="stat-label">Total Goals</div>
        </div>
        <div class="stat-card">
            <div class="stat-value">${stats.active_goals}</div>
            <div class="stat-label">Active Goals</div>
        </div>
        <div class="stat-card">
            <div class="stat-value">${stats.total_hours_logged.toFixed(1)}</div>
            <div class="stat-label">Total Hours</div>
        </div>
        <div class="stat-card">
            <div class="stat-value">${stats.hours_this_week.toFixed(1)}</div>
            <div class="stat-label">Hours This Week</div>
        </div>
    `;
}

// User Functions
async function loadUserData() {
    try {
        currentUser = await apiCall('/api/auth/me');
        const usernameEl = document.getElementById('username');
        if (usernameEl) {
            usernameEl.textContent = currentUser.username;
        }
    } catch (error) {
        console.error('Failed to load user data:', error);
    }
}

// Utility Functions
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Global functions for onclick handlers
window.openProgressModal = openProgressModal;
window.deleteGoal = deleteGoal;
window.openEditGoalModal = (goalId) => {
    // Simple edit - just delete and recreate for now
    alert('Edit functionality coming soon! For now, delete and recreate the goal.');
};

