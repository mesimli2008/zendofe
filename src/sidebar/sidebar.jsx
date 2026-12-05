import SidebarDesign from './sidebardesign';

export default function Sidebar({ currentPage, setCurrentPage, onLogout, mobileOpen, onMobileClose }) {
  function navigateToPage(page) {
    setCurrentPage(page);
    onMobileClose?.();
  }

  function handleLogout() {
    onMobileClose?.();
    onLogout();
  }

  return (
    <SidebarDesign
      currentPage={currentPage}
      onNavigateToPage={navigateToPage}
      onLogout={handleLogout}
      mobileOpen={mobileOpen}
      onMobileClose={onMobileClose}
    />
  );
}
