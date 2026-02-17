// Navigation and Page Routing
function navigateToPage(pageName) {
    console.log('Navigating to:', pageName);
    
    // Update active nav link
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
        if (link.getAttribute('data-page') === pageName) {
            link.classList.add('active');
        }
    });

    // Hide all pages first
    document.querySelectorAll('.page').forEach(page => {
        page.classList.remove('active');
        page.style.display = 'none';
    });

    // Show the target page
    const targetPage = document.querySelector(`.page[data-page="${pageName}"]`);
    if (targetPage) {
        targetPage.classList.add('active');
        targetPage.style.display = 'block';
        console.log('Showing page:', pageName);
    } else {
        console.error('Page not found:', pageName);
    }

    // Close sidebar on mobile/tablet after navigation
    if (window.innerWidth <= 1024) {
        closeSidebar();
    }

    // Trigger page-specific initialization if needed
    if (typeof window.onPageLoad === 'function') {
        window.onPageLoad(pageName);
    }
}

// Export for use in other scripts
window.navigateToPage = navigateToPage;

function openSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    const mobileMenuBtn = document.getElementById('mobileMenuBtn');
    if (sidebar) sidebar.classList.add('collapsed');
    if (overlay) overlay.classList.add('visible');
    document.body.classList.add('sidebar-open');
    if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-label', 'Close menu');
}

function closeSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    const mobileMenuBtn = document.getElementById('mobileMenuBtn');
    if (sidebar) sidebar.classList.remove('collapsed');
    if (overlay) overlay.classList.remove('visible');
    document.body.classList.remove('sidebar-open');
    if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-label', 'Open menu');
}

document.addEventListener('DOMContentLoaded', () => {
    const navLinks = document.querySelectorAll('.nav-link');
    const sidebar = document.getElementById('sidebar');
    const sidebarToggle = document.getElementById('sidebarToggle');
    const mobileMenuBtn = document.getElementById('mobileMenuBtn');
    const sidebarOverlay = document.getElementById('sidebarOverlay');
    const mainContent = document.getElementById('mainContent');

    // Handle navigation clicks
    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const targetPage = link.getAttribute('data-page');
            if (!targetPage) return;
            navigateToPage(targetPage);
            if (window.innerWidth <= 1024) {
                closeSidebar();
            }
        });
    });

    // Sidebar toggle (inside sidebar)
    if (sidebarToggle) {
        sidebarToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            closeSidebar();
        });
    }

    // Mobile header menu button - toggle sidebar (open/close) so it works as a switch on small screens
    if (mobileMenuBtn) {
        mobileMenuBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (sidebar && sidebar.classList.contains('collapsed')) {
                closeSidebar();
            } else {
                openSidebar();
            }
        }, true);
    }

    // Overlay click closes sidebars (only when overlay is visible and click is on the overlay itself)
    if (sidebarOverlay) {
        sidebarOverlay.addEventListener('click', (e) => {
            if (e.target !== sidebarOverlay) return;
            closeSidebar();
            if (typeof window.closeCartSidebar === 'function') {
                window.closeCartSidebar();
            }
        });
    }

    // Close sidebar when clicking outside on mobile/tablet
    document.addEventListener('click', (e) => {
        if (window.innerWidth <= 1024) {
            if (sidebar && sidebar.classList.contains('collapsed') &&
                !sidebar.contains(e.target) &&
                mobileMenuBtn && !mobileMenuBtn.contains(e.target) &&
                sidebarOverlay && !e.target.isSameNode(sidebarOverlay)) {
                closeSidebar();
            }
        }
    });

    // Update aria-hidden attributes based on screen size
    function updateAriaAttributes() {
        const mobileHeader = document.getElementById('mobileHeader');
        const sidebarOverlay = document.getElementById('sidebarOverlay');
        
        if (window.innerWidth <= 1024) {
            // Tablet/mobile: show mobile header
            if (mobileHeader) mobileHeader.setAttribute('aria-hidden', 'false');
            if (sidebarOverlay) sidebarOverlay.setAttribute('aria-hidden', 'false');
        } else {
            // Desktop: hide mobile header
            if (mobileHeader) mobileHeader.setAttribute('aria-hidden', 'true');
            if (sidebarOverlay) sidebarOverlay.setAttribute('aria-hidden', 'true');
        }
    }

    // Handle window resize
    window.addEventListener('resize', () => {
        updateAriaAttributes();
        
        // On desktop (> 1024px), sidebar should be always visible
        if (window.innerWidth > 1024) {
            const sidebar = document.getElementById('sidebar');
            if (sidebar) {
                sidebar.classList.remove('collapsed');
            }
            if (sidebarOverlay) {
                sidebarOverlay.classList.remove('visible');
            }
            document.body.classList.remove('sidebar-open');
            const mobileMenuBtn = document.getElementById('mobileMenuBtn');
            if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-label', 'Open menu');
        }
    });
    
    // Initialize aria attributes on load
    updateAriaAttributes();

    // Initialize: hide all pages, then show home
    setTimeout(() => {
        document.querySelectorAll('.page').forEach(page => {
            page.classList.remove('active');
            page.style.display = 'none';
        });
        
        const homePage = document.querySelector('.page[data-page="home"]');
        if (homePage) {
            homePage.classList.add('active');
            homePage.style.display = 'block';
        }
        
        // Set active nav link
        document.querySelectorAll('.nav-link').forEach(link => {
            link.classList.remove('active');
            if (link.getAttribute('data-page') === 'home') {
                link.classList.add('active');
            }
        });
        
    }, 100);
});

window.openSidebar = openSidebar;
window.closeSidebar = closeSidebar;
