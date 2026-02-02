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

    // Close sidebar on mobile after navigation
    if (window.innerWidth <= 768) {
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
    if (sidebar) sidebar.classList.add('collapsed');
    if (overlay) overlay.classList.add('visible');
    document.body.classList.add('sidebar-open');
}

function closeSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (sidebar) sidebar.classList.remove('collapsed');
    if (overlay) overlay.classList.remove('visible');
    document.body.classList.remove('sidebar-open');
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
            if (!targetPage || link.classList.contains('nav-logout')) return;
            navigateToPage(targetPage);
            if (window.innerWidth <= 768) {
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

    // Mobile header menu button
    if (mobileMenuBtn) {
        mobileMenuBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openSidebar();
        });
    }

    // Overlay click closes sidebar
    if (sidebarOverlay) {
        sidebarOverlay.addEventListener('click', closeSidebar);
    }

    // Close sidebar when clicking outside on mobile
    document.addEventListener('click', (e) => {
        if (window.innerWidth <= 768) {
            if (sidebar && sidebar.classList.contains('collapsed') &&
                !sidebar.contains(e.target) &&
                mobileMenuBtn && !mobileMenuBtn.contains(e.target) &&
                sidebarOverlay && !e.target.isSameNode(sidebarOverlay)) {
                closeSidebar();
            }
        }
    });

    // Handle window resize
    window.addEventListener('resize', () => {
        if (window.innerWidth > 768) {
            closeSidebar();
            if (sidebarOverlay) sidebarOverlay.classList.remove('visible');
        }
    });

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
