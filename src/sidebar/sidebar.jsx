import SidebarDesign from './sidebardesign';

export default function Sidebar({
  currentPage,
  currentUser,
  setCurrentPage,
  onLogout,
  mobileOpen,
  onMobileClose,
}) {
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
      currentUser={currentUser}
      onNavigateToPage={navigateToPage}
      onLogout={handleLogout}
      mobileOpen={mobileOpen}
      onMobileClose={onMobileClose}
    />
  );
}
