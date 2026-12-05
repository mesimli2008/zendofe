import './sidebar.css';
import { isTeamLeadUser } from '../myTasks/taskPermissions';

export default function SidebarDesign({
  currentPage,
  currentUser,
  onNavigateToPage,
  onLogout,
  mobileOpen = false,
  onMobileClose,
}) {
  const isTeamPage = currentPage === 'team' || currentPage === 'team-member';
  const isTeamLead = isTeamLeadUser(currentUser);

  return (
    <>
      {mobileOpen && (
        <button
          className="sidebar-backdrop"
          type="button"
          aria-label="Close navigation drawer"
          onClick={onMobileClose}
        />
      )}
      <aside
        className={`sidebar${mobileOpen ? ' mobile-open' : ''}`}
        id="primary-navigation"
        aria-label="Əsas menyu"
      >
        <button
          className="brand"
          type="button"
          aria-label="zendo ana səhifə"
          onClick={() => onNavigateToPage('dashboard')}
        >
          <span className="brand-mark" aria-hidden="true">Z</span>
          <span>zendo</span>
        </button>
        <nav className="navigation" aria-label="Main navigation">
          <button
            className={`nav-link${currentPage === 'dashboard' ? ' active' : ''}`}
            type="button"
            aria-current={currentPage === 'dashboard' ? 'page' : undefined}
            onClick={() => onNavigateToPage('dashboard')}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
              <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
              <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
              <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
            </svg>
            <span>Dashboard</span>
          </button>
          <button
            className={`nav-link${currentPage === 'tasks' ? ' active' : ''}`}
            type="button"
            aria-current={currentPage === 'tasks' ? 'page' : undefined}
            onClick={() => onNavigateToPage('tasks')}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="5" y="4" width="14" height="17" rx="2" />
              <path d="M9 4V3h6v1M8 10l1.5 1.5L12 9M14 11h2M8 16l1.5 1.5L12 15M14 17h2" />
            </svg>
            <span>{isTeamLead ? 'All Tasks' : 'My Tasks'}</span>
          </button>
          <button
            className={`nav-link${currentPage === 'projects' ? ' active' : ''}`}
            type="button"
            aria-current={currentPage === 'projects' ? 'page' : undefined}
            onClick={() => onNavigateToPage('projects')}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2h8.5A1.5 1.5 0 0 1 21 9.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z" />
              <path d="M3.5 11h17" />
            </svg>
            <span>Projects</span>
          </button>
          <button
            className={`nav-link${isTeamPage ? ' active' : ''}`}
            type="button"
            aria-current={isTeamPage ? 'page' : undefined}
            onClick={() => onNavigateToPage('team')}
          >
            {isTeamLead ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="9" cy="8" r="3" />
                <path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5.2a3 3 0 0 1 0 5.6M18 14a5 5 0 0 1 3 4.6V20" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="8" r="3.5" />
                <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
              </svg>
            )}
            <span>{isTeamLead ? (mobileOpen ? 'People' : 'Team') : 'My Profile'}</span>
          </button>
        </nav>
        <button className="nav-link sidebar-logout" type="button" onClick={onLogout}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 17l5-5-5-5M15 12H3M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></svg>
          <span>Log out</span>
        </button>
      </aside>
    </>
  );
}
