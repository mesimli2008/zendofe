import { useState } from 'react';
import TaskTable from './TaskTable';
import Header from '../components/Header'; // Reuses the shared header and profile controls.
import { isTaskOwner, isTeamLeadUser } from './taskPermissions'; // Reuses the table's task-change permission rules.
import { API_BASE_URL } from '../apiConfig';
import { getAuthHeaders } from '../api';

export default function MyTasksDesign({
  tasks,
  currentUserId,
  currentUser, // Supplies the signed-in user for task delete authorization.
  onMarkNotificationsRead,
  error,
  onNewTask,
  onDeleteTask,
  onUpdateTaskStatus,
  onOpenTask,
  onOpenProfile,
  profileImage,
  profileName,
  profilePosition,
  searchTerm,
  setSearchTerm,
  isFilterModalOpen,
  setIsFilterModalOpen,
  selectedStatuses,
  selectedPriorities,
  deadlineSort,
  draftSelectedStatuses,
  setDraftSelectedStatuses,
  draftSelectedPriorities,
  setDraftSelectedPriorities,
  draftDeadlineSort,
  setDraftDeadlineSort,
  completedTaskCount,
  overdueTaskCount,
  completionRate,
  filteredTasks,
  activeFilterCount,
  resetFilters,
  openFilterModal,
  applyFilters,
}) {
  const [openFilterSection, setOpenFilterSection] = useState(null); // Tracks the one expanded filter section.
  const [statusOverrides, setStatusOverrides] = useState({}); // Keeps successful status changes visible in filtered rows.
  const [statusUpdateError, setStatusUpdateError] = useState(''); // Shows errors from direct status PUT requests.
  const taskPageTitle = isTeamLeadUser(currentUser) ? 'All Tasks' : 'My Tasks';
  const tasksWithStatusOverrides = filteredTasks.map((task) => { // Applies successful local status changes to visible rows.
    const status = statusOverrides[String(task.id)]; // Resolves a local status by backend task id.
    return status ? { ...task, status } : task; // Preserves all task fields other than the displayed status.
  });

  async function handleTableStatusUpdate(task, newStatus) { // Sends the direct status PUT when a table status button is clicked.
    if (task?.id == null) { // Requires the backend task id for the endpoint.
      setStatusUpdateError('Tapşırığın server ID-si tapılmadı; status dəyişdirilmədi.'); // Explains why no request can be sent.
      return; // Avoids sending a request to an invalid task URL.
    }
    if (!isTeamLeadUser(currentUser) && !isTaskOwner(task, currentUser)) { // Prevents direct requests for another user's task.
      setStatusUpdateError('Yalnız öz tapşırıqlarınızın statusunu dəyişə bilərsiniz.'); // Reports the permission failure.
      return; // Stops before sending an unauthorized request.
    }
    try { // Handles failed HTTP and network requests visibly.
      const response = await fetch(`${API_BASE_URL}/tasks/${task.id}`, { // Sends directly to the task resource.
        method: 'PUT', // Uses the requested update method.
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-User-Id': String(currentUser?.id || ''), ...getAuthHeaders() }, // Sends JSON headers, the active user's id, and session token.
        body: JSON.stringify({ status: newStatus }), // Sends only the new task status.
      });
      if (!response.ok) throw new Error(`Status dəyişdirilə bilmədi (${response.status}).`); // Reports non-success backend responses.
      setStatusOverrides((current) => ({ ...current, [String(task.id)]: newStatus })); // Updates the table after backend success.
      setStatusUpdateError(''); // Clears any previous status request error.
      await onUpdateTaskStatus?.(task, newStatus, null, null, true); // Updates shared state without issuing a second PUT.
    } catch (requestError) { // Keeps request failures explicit in the page UI.
      setStatusUpdateError(requestError.message || 'Tapşırığın statusunu dəyişmək mümkün olmadı.'); // Displays the direct request failure.
    }
  }

  return (
    <div className="tasks-page">
      <aside className="tasks-sidebar" aria-label="Taskly menyusu">
        <div className="tasks-brand">
          <span className="tasks-brand-mark" aria-hidden="true">T</span>
          <span>Taskly</span>
        </div>

        <nav className="tasks-navigation" aria-label="Əsas menyu">
          <a href="/">
            <span className="tasks-nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
                <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
                <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
                <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
              </svg>
            </span>
            <span>Dashboard</span>
          </a>
          <div className="active" aria-current="page">
            <span className="tasks-nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <rect x="5" y="4" width="14" height="17" rx="2" />
                <path d="M9 4V3h6v1M8 10l1.5 1.5L12 9M14 11h2M8 16l1.5 1.5L12 15M14 17h2" />
              </svg>
            </span>
            <span>{taskPageTitle}</span>
          </div>
          <div>
            <span className="tasks-nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <rect x="4" y="4" width="16" height="17" rx="2" />
                <path d="M8 2v4M16 2v4M4 9h16M8 14l2 2 4-4" />
              </svg>
            </span>
            <span>Check-ins</span>
          </div>
          <div>
            <span className="tasks-nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
                <path d="M10 21h4" />
              </svg>
            </span>
            <span>Notifications</span>
          </div>
          <div>
            <span className="tasks-nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z" />
              </svg>
            </span>
            <span>Communication</span>
          </div>
        </nav>

        <nav className="tasks-navigation tasks-navigation-bottom" aria-label="Yardım və parametrlər">
          <div>
            <span className="tasks-nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M3 14v-3a9 9 0 0 1 18 0v3" />
                <path d="M5 14h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H6a3 3 0 0 1-3-3v-2a2 2 0 0 1 2-2ZM19 14h-2a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h1a3 3 0 0 0 3-3v-2a2 2 0 0 0-2-2Z" />
              </svg>
            </span>
            <span>Help &amp; Support</span>
          </div>
        </nav>
      </aside>

      <section className="my-tasks" aria-labelledby="my-tasks-heading">
        <Header
          className={'tasks-header' /* Retains the original My Tasks header styling. */}
          searchContent={(
            <label className="tasks-search">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="10.8" cy="10.8" r="6.8" />
                <path d="m16 16 4 4" />
              </svg>
              <input
                type="search"
                placeholder="Search task names..."
                aria-label="Search task names"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
              />
              <kbd aria-label="Command key">⌘</kbd>
            </label>
          )}
          headerUserClassName={'tasks-user' /* Preserves the existing user-controls layout. */}
          notifications={{
            tasks, // Supplies task details to the notification panel.
            currentUserId, // Scopes notifications to the signed-in user.
            onMarkNotificationsRead, // Keeps the existing mark-read action.
            onOpenTask, // Keeps task notification navigation unchanged.
          }}
          profile={{
            className: 'tasks-avatar', // Preserves the original My Tasks avatar style.
            onClick: onOpenProfile, // Opens the existing profile panel.
            imageSrc: profileImage, // Supplies the signed-in user's photo.
            name: profileName, // Supplies the signed-in user's name.
          }}
          userDetails={{
            className: 'tasks-user-details', // Retains the original name and role styles.
            name: profileName, // Displays the signed-in user's name.
            position: profilePosition || 'Team Member', // Displays the existing role fallback.
          }}
        />

        <div className="myTasks">
          <div className="tasks-content">
            <div className="tasks-content-copy">
              <h1>{taskPageTitle}</h1>
              <p>Manage daily, weekly and monthly tasks</p>
            </div>
            <div className="tasks-content-actions">
              <button
                className="tasks-filter-button"
                type="button"
                aria-haspopup="dialog"
                aria-expanded={isFilterModalOpen}
                onClick={openFilterModal}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 5h16l-6.5 7.5V19l-3 1v-7.5L4 5Z" />
                </svg>
                Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </button>
              <button className="tasks-new-button" type="button" onClick={onNewTask}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                New Task
              </button>
            </div>
          </div>

          <div className="cards">
            <div className="card">
              <div className="card-main">
                <span className="card-icon card-icon-purple" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <rect x="5" y="4" width="14" height="17" rx="2" />
                    <path d="M9 4V3h6v1M8 10l1.5 1.5L12 9M14 11h2M8 16l1.5 1.5L12 15M14 17h2" />
                  </svg>
                </span>
                <div className="card-summary">
                  <h2>Total Tasks</h2>
                  <strong>{tasks.length}</strong>
                </div>
              </div>
              <p className="card-footer">Across all periods</p>
            </div>

            <div className="card">
              <div className="card-main">
                <span className="card-icon card-icon-green" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <path d="m5 12 4 4L19 6" />
                    <circle cx="12" cy="12" r="9" />
                  </svg>
                </span>
                <div className="card-summary">
                  <h2>Completed Tasks</h2>
                  <strong>{completedTaskCount}</strong>
                </div>
              </div>
              <p className="card-footer">{completionRate}% completion rate</p>
            </div>

            <div className="card">
              <div className="card-main">
                <span className="card-icon card-icon-orange" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" />
                  </svg>
                </span>
                <div className="card-summary">
                  <h2>Overdue Tasks</h2>
                  <strong>{overdueTaskCount}</strong>
                </div>
              </div>
              <p className="card-footer">
                {overdueTaskCount === 0 ? 'No overdue tasks' : `${overdueTaskCount} tasks overdue`}
              </p>
            </div>
          </div>

          {error && <p className="task-table-message task-table-error" role="alert">{error}</p>}
          {statusUpdateError && <p className="task-table-message task-table-error" role="alert">{statusUpdateError}</p>} {/* Shows direct status request failures. */}
          
          <TaskTable
            tasks={tasksWithStatusOverrides} // Displays status changes without altering other task fields.
            paginationResetKey={`${searchTerm}|${selectedStatuses.join(',')}|${selectedPriorities.join(',')}|${deadlineSort}`}
            currentUser={currentUser /* Restricts delete to task owners and team leads. */}
            onDeleteTask={onDeleteTask}
            onUpdateTaskStatus={handleTableStatusUpdate} // Sends the direct status-only PUT from the task table.
            onOpenTask={onOpenTask}
          />
        </div>
      </section>

      {isFilterModalOpen && (
        <div className="task-filter-backdrop">
          <section
            className="task-filter-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="task-filter-title"
          >
            <div className="task-filter-modal-heading">
              <div>
                <h2 id="task-filter-title">Filter tasks</h2>
                <p>Choose task status, priority, or deadline order.</p>
              </div>
              <button
                className="task-filter-close"
                type="button"
                aria-label="Close filters"
                onClick={() => setIsFilterModalOpen(false)}
              >
                &times;
              </button>
            </div>

            <div className="task-filter-fields">
              {/* Opens or closes the status choices and shows their selection count. */}
              <section className="task-filter-accordion">
                <button
                  className="task-filter-accordion-header"
                  type="button"
                  aria-expanded={openFilterSection === 'status'}
                  aria-controls="task-filter-status-panel"
                  onClick={() => setOpenFilterSection((current) => (current === 'status' ? null : 'status'))}
                >
                  <span>Statusa görə filter</span>
                  <span className="task-filter-accordion-trailing">
                    {draftSelectedStatuses.length > 0 && (
                      <span className="task-filter-selection-count">{draftSelectedStatuses.length}</span>
                    )}
                    <span aria-hidden="true">{openFilterSection === 'status' ? '▴' : '▾'}</span>
                  </span>
                </button>
                <div
                  id="task-filter-status-panel"
                  className={`task-filter-accordion-panel${openFilterSection === 'status' ? ' is-open' : ''}`}
                  aria-hidden={openFilterSection !== 'status'}
                  inert={openFilterSection !== 'status'}
                >
                  <fieldset className="task-filter-status-options" aria-label="Status seçimləri">
                    {[
                      ['todo', 'To Do'],
                      ['in-progress', 'In progress'],
                      ['done', 'Done'],
                    ].map(([value, label]) => ( // Renders each available status as a checkbox.
                      <label
                        className={`task-filter-status-option${draftSelectedStatuses.includes(value) ? ' is-selected' : ''}`}
                        key={value}
                      >
                        <input
                          type="checkbox"
                          checked={draftSelectedStatuses.includes(value)}
                          onChange={() => {
                            setDraftSelectedStatuses((current) => (
                              current.includes(value)
                                ? current.filter((status) => status !== value)
                                : [...current, value]
                            ));
                          }}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </fieldset>
                </div>
              </section>

              {/* Opens or closes the priority choices and shows their selection count. */}
              <section className="task-filter-accordion">
                <button
                  className="task-filter-accordion-header"
                  type="button"
                  aria-expanded={openFilterSection === 'priority'}
                  aria-controls="task-filter-priority-panel"
                  onClick={() => setOpenFilterSection((current) => (current === 'priority' ? null : 'priority'))}
                >
                  <span>Prioritetə görə filter</span>
                  <span className="task-filter-accordion-trailing">
                    {draftSelectedPriorities.length > 0 && (
                      <span className="task-filter-selection-count">{draftSelectedPriorities.length}</span>
                    )}
                    <span aria-hidden="true">{openFilterSection === 'priority' ? '▴' : '▾'}</span>
                  </span>
                </button>
                <div
                  id="task-filter-priority-panel"
                  className={`task-filter-accordion-panel${openFilterSection === 'priority' ? ' is-open' : ''}`}
                  aria-hidden={openFilterSection !== 'priority'}
                  inert={openFilterSection !== 'priority'}
                >
                  <fieldset className="task-filter-priority-options" aria-label="Prioritet seçimləri">
                    {[
                      ['high', 'High'],
                      ['medium', 'Medium'],
                      ['low', 'Low'],
                    ].map(([value, label]) => ( // Renders each available priority as a checkbox.
                      <label
                        className={`task-filter-priority-option${draftSelectedPriorities.includes(value) ? ' is-selected' : ''}`}
                        key={value}
                      >
                        <input
                          type="checkbox"
                          checked={draftSelectedPriorities.includes(value)}
                          onChange={() => {
                            setDraftSelectedPriorities((current) => (
                              current.includes(value)
                                ? current.filter((priority) => priority !== value)
                                : [...current, value]
                            ));
                          }}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </fieldset>
                </div>
              </section>

              {/* Opens or closes deadline ordering and shows whether it is active. */}
              <section className="task-filter-accordion">
                <button
                  className="task-filter-accordion-header"
                  type="button"
                  aria-expanded={openFilterSection === 'deadline'}
                  aria-controls="task-filter-deadline-panel"
                  onClick={() => setOpenFilterSection((current) => (current === 'deadline' ? null : 'deadline'))}
                >
                  <span>Deadline-a görə sıralama</span>
                  <span className="task-filter-accordion-trailing">
                    {draftDeadlineSort !== 'none' && (
                      <span className="task-filter-selection-count">1</span>
                    )}
                    <span aria-hidden="true">{openFilterSection === 'deadline' ? '▴' : '▾'}</span>
                  </span>
                </button>
                <div
                  id="task-filter-deadline-panel"
                  className={`task-filter-accordion-panel${openFilterSection === 'deadline' ? ' is-open' : ''}`}
                  aria-hidden={openFilterSection !== 'deadline'}
                  inert={openFilterSection !== 'deadline'}
                >
                  {/* Provides two toggleable deadline orders inside the open section. */}
                  <div className="task-filter-deadline-options" role="group" aria-label="Deadline-a görə sıralama">
                      {[
                        ['ascending', 'Ən yaxın tarixdən'],
                        ['descending', 'Ən uzaq tarixdən'],
                      ].map(([value, label]) => ( // Renders each deadline order as a toggle button.
                        <button
                          className={`task-filter-deadline-option${draftDeadlineSort === value ? ' is-selected' : ''}`}
                          type="button"
                          aria-pressed={draftDeadlineSort === value}
                          key={value}
                          onClick={() => setDraftDeadlineSort(
                            draftDeadlineSort === value ? 'none' : value
                          )}
                        >
                          {/* Shows a radio-style marker for the selected deadline order. */}
                          <span className="task-filter-deadline-indicator" aria-hidden="true" />
                          {label}
                        </button>
                      ))}
                  </div>
                </div>
              </section>
            </div>

            <div className="task-filter-actions">
              <button type="button" className="task-filter-reset" onClick={resetFilters}>
                Sıfırla
              </button>
              <button
                type="button"
                className="task-filter-apply"
                onClick={applyFilters}
              >
                Tətbiq et
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
