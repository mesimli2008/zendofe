import SidebarDesign from './sidebardesign';

export default function Sidebar({ currentPage, setCurrentPage, onLogout }) {
  function navigateToPage(page) {
    setCurrentPage(page);
  }

  return (
    <SidebarDesign
      currentPage={currentPage}
      onNavigateToPage={navigateToPage}
      onLogout={onLogout}
    />
  );
}
