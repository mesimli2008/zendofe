import { useEffect, useRef, useState } from 'react'; // Supports scoped Activity styling and the combined deadline field.
import ProjectActivity from './project.activty';
import ProjectFiles from './project.files';
import Header from '../components/Header'; // Reuses the shared header and profile controls.
import {
  formatBakuDateTimeSlash,
  formatIsoDateAsDayFirst,
  parseDayFirstDate,
} from '../dateUtils';
import { isTaskOwner } from '../myTasks/taskPermissions';
import { getTaskCreatorName } from '../myTasks/taskDisplayDetails';

function formatDeadlineInputValue(date, time) {
  const formattedDate = formatIsoDateAsDayFirst(date);
  return formattedDate ? `${formattedDate} ${time || '00:00'}` : '';
}

function parseDeadlineInputValue(value) {
  const match = String(value).match(/^(\d{2}\/\d{2}\/\d{4})\s+(\d{2}):(\d{2})$/);
  if (!match) return null;

  const date = parseDayFirstDate(match[1]);
  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  if (!date || hours > 23 || minutes > 59) return null;
  return { date, time: `${match[2]}:${match[3]}` };
}

function ProjectDesign({
  tasks,
  projects = [],
  projectId,
  projectTasksForFiles, // Supplies all backend tasks for the Files tab.
  projectTasksError, // Reports failures loading project-scoped tasks.
  currentUserId,
  currentUser, // Provides identity and role data for task permissions.
  onMarkNotificationsRead,
  error,
  boardSearchLoading, // Indicates an active backend Board search.
  boardSearchError, // Reports failed backend Board searches.
  columns,
  activeView,
  setActiveView,
  activities,
  activityLoading,
  activityError,
  onOpenActivity,
  onOpenProfile,
  profileImage,
  profileName,
  searchTerm,
  setSearchTerm,
  editingTask,
  editForm,
  pendingAttachments, // Shows only image files selected in this modal session.
  setPendingAttachments, // Removes selected images without mutating existing task files.
  noteInput, // Holds the note before it is saved.
  setNoteInput, // Updates the pending note text.
  isReadingAttachments, // Prevents submitting before selected images finish Base64 conversion.
  isSaving, // Prevents duplicate Save changes submissions.
  isEditDateInvalid,
  setEditForm,
  editError,
  setEditError,
  peoplePicker,
  getTaskId,
  getTaskPriority,
  getPriorityClass,
  formatDeadline,
  getColumnTasks,
  getColumnTaskCount,
  handleTaskDragStart,
  handleColumnDragOver,
  handleColumnDrop,
  onNewTask,
  onDeleteTask,
  openEditModal,
  closeEditModal,
  handleEditSubmit,
  handleAttachmentChange,
}) {
const attachmentInputRef = useRef(null);
const projectPageRef = useRef(null); // Scopes Activity badge styling to this Projects page.
const [deadlineInputValue, setDeadlineInputValue] = useState('');
const [isDeadlineInputInvalid, setIsDeadlineInputInvalid] = useState(false);
const [isDesktopBoard, setIsDesktopBoard] = useState(() => (
  typeof window === 'undefined'
  || typeof window.matchMedia !== 'function'
  || window.matchMedia('(min-width: 1024px)').matches
));
const isTeamLead = currentUser?.position?.toLowerCase().trim() === 'team lead'; // Enables full task editing only for Team Leads.
const normalizedSearchTerm = searchTerm.trim().toLowerCase();
const matchingActivities = activities.filter((activity) => (
  String(activity.taskTitle ?? '').toLowerCase().includes(normalizedSearchTerm)
));
const projectFileTasks = (projectTasksForFiles ?? tasks).filter((task) => ( // Uses every project task for Files, regardless of board search.
  projectTasksForFiles != null || projectId == null || String(task.project_id ?? task.project?.id) === String(projectId) // Keeps fallback rows scoped to the current project.
));
useEffect(() => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
  const desktopQuery = window.matchMedia('(min-width: 1024px)');
  const updateDesktopBoard = (event) => setIsDesktopBoard(event.matches);
  if (desktopQuery.addEventListener) desktopQuery.addEventListener('change', updateDesktopBoard);
  else desktopQuery.addListener(updateDesktopBoard);
  return () => {
    if (desktopQuery.removeEventListener) desktopQuery.removeEventListener('change', updateDesktopBoard);
    else desktopQuery.removeListener(updateDesktopBoard);
  };
}, []);
useEffect(() => {
  setDeadlineInputValue(formatDeadlineInputValue(editForm.deadline, editForm.time));
  setIsDeadlineInputInvalid(false);
}, [editingTask?.id, editForm.deadline, editForm.time]);

function handleDeadlineInputChange(event) {
  const value = event.target.value;
  setDeadlineInputValue(value);
  setEditError('');

  if (!value) {
    setIsDeadlineInputInvalid(false);
    setEditForm((current) => ({ ...current, deadline: '', time: '' }));
    return;
  }

  const parsedValue = parseDeadlineInputValue(value);
  setIsDeadlineInputInvalid(!parsedValue);
  if (!parsedValue) return;

  setEditForm((current) => ({
    ...current,
    deadline: parsedValue.date,
    time: parsedValue.time,
  }));
}

function handleTaskDetailsSubmit(event) {
  if (deadlineInputValue && !parseDeadlineInputValue(deadlineInputValue)) {
    event.preventDefault();
    setIsDeadlineInputInvalid(true);
    return;
  }

  handleEditSubmit(event);
}

useEffect(() => { // Applies the same status colors to both sides of Activity transitions.
  const activityStatusColors = { // Defines Activity badge colors by displayed status.
    'to do': { backgroundColor: '#f1f3f7', color: '#667085' }, // Gives To Do a light-gray background and gray text.
    'in progress': { backgroundColor: '#dbeafe', color: '#1d4ed8' }, // Gives In Progress a light-blue background and blue text.
    done: { backgroundColor: '#dcfce7', color: '#15803d' }, // Gives Done a light-green background and green text.
  };
  const activityBadges = projectPageRef.current?.querySelectorAll('.project-activity-badge-from, .project-activity-badge-to') ?? []; // Finds old and new status badges in Activity.
  activityBadges.forEach((badge) => { // Applies status-based colors regardless of transition side.
    const statusLabel = badge.textContent?.trim().toLowerCase(); // Normalizes the status label for color lookup.
    const statusStyle = activityStatusColors[statusLabel]; // Selects the shared style for this status.
    badge.style.backgroundColor = statusStyle?.backgroundColor || ''; // Applies the matching background and clears unmatched styles.
    badge.style.color = statusStyle?.color || ''; // Applies the matching text color and clears unmatched styles.
  });
}, [activeView, activities]); // Reapplies colors whenever Activity entries change.

return (
    <section className="projects-page" ref={projectPageRef}>
      <style>{`
        @media (max-width: 1023px) {
          .projects-page .project-columns {
            display: flex !important;
            flex-direction: column !important;
            gap: 24px !important;
            position: relative !important;
            height: auto !important;
            min-height: fit-content !important;
            max-height: none !important;
            overflow: visible !important;
          }

          .projects-page .project-column {
            position: relative !important;
            width: 100% !important;
            box-sizing: border-box !important;
            flex: 0 0 auto !important;
            align-self: stretch !important;
            height: auto !important;
            min-height: fit-content !important;
            max-height: none !important;
            overflow: visible !important;
          }

          .projects-page .project-column-tasks {
            max-height: 260px;
            overflow-x: hidden;
            overflow-y: auto;
            padding-right: 4px;
            overscroll-behavior: contain;
          }

          .projects-page .project-column-tasks > .project-task {
            touch-action: auto;
            user-select: none;
            -webkit-user-select: none;
          }
        }

        @media (min-width: 1024px) {
          .projects-page .project-column-tasks {
            max-height: none;
            overflow: visible;
            padding-right: 0;
          }
        }

        .projects-page .project-column-tasks > .project-task {
          position: relative;
          display: flex;
          flex-direction: column;
          gap: 15px;
          min-height: 142px;
          margin-bottom: 12px;
          padding: 20px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.9);
          border-radius: 16px;
          background:
            radial-gradient(ellipse at top right, rgba(219, 234, 254, 0.58), transparent 58%),
            linear-gradient(145deg, #fff 0%, #fbfcff 62%, #f7f8ff 100%);
          box-shadow: 0 7px 20px rgba(31, 41, 55, 0.07), 0 1px 3px rgba(31, 41, 55, 0.05);
          cursor: grab;
          transition: transform 160ms ease, box-shadow 160ms ease, border-color 160ms ease;
        }

        .projects-page .project-column-tasks > .project-task-static {
          cursor: default;
        }

        .projects-page .project-column-tasks > .project-task:hover {
          transform: translateY(-2px);
          border-color: #dbe5f4;
          box-shadow: 0 12px 26px rgba(31, 41, 55, 0.11), 0 2px 5px rgba(31, 41, 55, 0.05);
        }

        .projects-page .project-column-tasks > .project-task.project-task-draggable:active {
          cursor: grabbing;
        }
      `}</style>
      <Header
        className={'projects-header' /* Retains the original Projects header styling. */}
        searchContent={(
          <label className="projects-header-search">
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
          </label>
        )}
        headerUserClassName={'projects-header-user' /* Keeps the existing controls aligned. */}
        notifications={{
          tasks, // Supplies project tasks to the notification panel.
          currentUserId, // Scopes notifications to the signed-in user.
          onMarkNotificationsRead, // Keeps the existing mark-read action.
          onOpenTask: openEditModal, // Opens the existing task details modal.
        }}
        profile={{
          className: 'projects-profile-avatar', // Preserves the original Projects avatar style.
          onClick: onOpenProfile, // Opens the existing profile panel.
          imageSrc: profileImage, // Supplies the signed-in user's photo.
          name: profileName, // Supplies the signed-in user's name.
        }}
      />

      <div className="projects-container">
        <div className="website">
          <h2>Website Redesign</h2>
          <p>Complete redesign of company website.</p>
          <div className="project-buttons">
            <button
              className={`project-button ${activeView === 'board' ? 'project-button-board' : 'project-button-orange'}`}
              type="button"
              aria-pressed={activeView === 'board'}
              onClick={() => setActiveView('board')}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="8" height="7" rx="1"/><rect x="13" y="4" width="8" height="7" rx="1"/><rect x="3" y="13" width="8" height="7" rx="1"/><rect x="13" y="13" width="8" height="7" rx="1"/></svg>
              Board
            </button>
            <button
              className={`project-button project-button-orange${activeView === 'activity' ? ' project-button-active' : ''}`}
              type="button"
              aria-pressed={activeView === 'activity'}
              onClick={onOpenActivity || (() => setActiveView('activity'))}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
              Activity
            </button>
            <button
              className={`project-button project-button-orange${activeView === 'files' ? ' project-button-active' : ''}`}
              type="button"
              aria-pressed={activeView === 'files'}
              onClick={() => setActiveView('files')}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2h8.5A1.5 1.5 0 0 1 21 9.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/><path d="M3.5 11h17"/></svg>
              Files
            </button>
          </div>
          {error && <p className="project-task-error" role="alert">{error}</p>}
        </div>

        {activeView === 'board' && boardSearchError && <p className="project-task-error" role="alert">{boardSearchError}</p>} {/* Surfaces backend search errors without changing other tabs. */}
        {activeView === 'board' && boardSearchLoading && <p className="project-search-status" role="status">Searching tasks...</p>} {/* Announces the active Board search. */}
        {activeView === 'activity' ? (
          <ProjectActivity
            activities={matchingActivities}
            loading={activityLoading}
            error={activityError}
          />
        ) : activeView === 'files' ? (
          <>
            {projectTasksError && <p className="project-task-error" role="alert">{projectTasksError}</p>} {/* Reports failed project task refreshes. */}
            <ProjectFiles tasks={projectFileTasks} /> {/* Shows all notes and images across the project tasks. */}
          </>
        ) : (
          <>
            <div className="project-columns">
              {columns.map((column) => (
                <div
                  className="project-column"
                  key={column.status}
                  draggable={false}
                  onDragOver={isDesktopBoard ? handleColumnDragOver : undefined}
                  onDrop={isDesktopBoard ? (event) => handleColumnDrop(event, column.status) : undefined}
                >
                  <p className="project-column-heading">
                    <span>{column.title}</span>
                    <span className="project-column-count">{getColumnTaskCount(column.status)}</span>
                  </p>
                  <div className="project-column-tasks">
                    {getColumnTasks(column.status).map((task) => {
                      const index = tasks.indexOf(task);
                      const canDragTask = isDesktopBoard && (isTeamLead || isTaskOwner(task, currentUser)); // Allows only desktop leads and owners to drag cards.
                      const priority = getTaskPriority(task);

                      return (
                        <div
                          className={`project-task${canDragTask ? ' project-task-draggable' : ' project-task-static'}`} // Uses the correct card cursor for its permission.
                          key={getTaskId(task, index)}
                          draggable={canDragTask} // Blocks dragging cards for unauthorized users or on mobile.
                          onDragStart={canDragTask ? (event) => handleTaskDragStart(event, task, index) : undefined} // Omits drag start for unauthorized cards or on mobile.
                        >
                          <button
                            className="project-task-main"
                            type="button"
                            onClick={() => openEditModal(task)}
                            aria-label={`View details for ${task.title}`}
                          >
                            <span className="project-task-meta">
                              <span className="project-task-deadline">
                                <span aria-hidden="true">▦</span> {formatDeadline(task.due_date)}
                              </span>
                              <span className={`project-task-priority priority-${getPriorityClass(priority)}`}>
                                {priority.toUpperCase()}
                              </span>
                            </span>
                            <span className="project-task-title">{task.title}</span>
                          </button>
                          <div className="project-task-actions">
                            {isTeamLead && ( // Renders the board delete icon only for Team Leads.
                              <button
                                className="project-task-action"
                                type="button"
                                aria-label={`Delete ${task.title}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  onDeleteTask?.(task);
                                }}
                              >
                                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 14h12l1-14M9 7V4h6v3"/></svg>
                              </button>
                            )}
                            <button
                              className="project-task-action"
                              type="button"
                              aria-label={`Edit ${task.title}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                openEditModal(task);
                              }}
                            >
                              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16.5-.8 4.3 4.3-.8L19.7 7.8a2.1 2.1 0 0 0-3-3L4 16.5Z"/><path d="m14.8 6.7 3 3"/></svg>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

      </div>

      {editingTask && (
        <div className="project-modal-backdrop">
          <section
            className="project-edit-modal project-details-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-edit-title"
          >
            <div className="project-edit-modal-header">
              <div>
                <span className="project-edit-eyebrow">TASK DETAILS</span>
                <h2 id="project-edit-title">{editingTask.title || 'Untitled task'}</h2>
                <p>Update the details for this task.</p>
              </div>
              <button
                className="project-modal-close"
                type="button"
                onClick={closeEditModal}
                aria-label="Close dialog"
              >
                ×
              </button>
            </div>

            <form noValidate className="project-edit-form" onSubmit={handleTaskDetailsSubmit}>
              {(editingTask.project?.name || editingTask.projectName) && (
                <div className="project-edit-project-name">
                  <span className="project-edit-eyebrow">PROJECT NAME</span>
                  <strong>{editingTask.project?.name || editingTask.projectName}</strong>
                </div>
              )}
              {!isTeamLead && (
                <p className="project-edit-permission-note">Adi işçilər yalnız tapşırığın statusunu dəyişə bilər</p>
              )}
              <label htmlFor="project-edit-task-title">Task Name</label>
              <input
                id="project-edit-task-title"
                disabled={!isTeamLead /* Locks task names for ordinary users. */}
                readOnly={!isTeamLead}
                value={editForm.title}
                onChange={(event) => {
                  setEditForm((current) => ({ ...current, title: event.target.value }));
                  setEditError('');
                }}
                autoFocus
              />

              {peoplePicker}

              <div>
                <label htmlFor="project-edit-created-by">Created People</label>
                <input
                  id="project-edit-created-by"
                  value={getTaskCreatorName(editingTask)}
                  readOnly
                  disabled
                />
              </div>

              <div className="project-edit-form-row">
                <div>
                  <label htmlFor="project-edit-created-at">Created At</label>
                  <input
                    id="project-edit-created-at"
                    value={formatBakuDateTimeSlash(editingTask?.created_at)}
                    readOnly
                    disabled
                  />
                </div>
                <div>
                  <label htmlFor="project-edit-deadline">Deadline</label>
                  <input
                    id="project-edit-deadline"
                    value={deadlineInputValue}
                    onChange={handleDeadlineInputChange}
                    placeholder="dd/mm/yyyy hh:mm"
                    disabled={!isTeamLead}
                    readOnly={!isTeamLead}
                    aria-invalid={isDeadlineInputInvalid || isEditDateInvalid}
                    aria-describedby={
                      isDeadlineInputInvalid
                        ? 'project-edit-deadline-error'
                        : isEditDateInvalid
                          ? 'project-edit-date-error'
                          : undefined
                    }
                  />
                  {isDeadlineInputInvalid && (
                    <span className="task-date-error" id="project-edit-deadline-error" role="alert">
                      Enter the deadline as DD/MM/YYYY HH:mm.
                    </span>
                  )}
                  {isEditDateInvalid && (
                    <span className="task-date-error" id="project-edit-date-error" role="alert">
                      Please select today or a future date
                    </span>
                  )}
                </div>
              </div>

              <div className="project-edit-form-row">
                <div>
                  <label htmlFor="project-edit-priority">Priority</label>
                  <select
                    id="project-edit-priority"
                    disabled={!isTeamLead /* Locks priorities for ordinary users. */}
                    style={!isTeamLead ? { appearance: 'none', backgroundImage: 'none' } : undefined} // Hides the locked priority dropdown arrow for ordinary users.
                    value={editForm.priority}
                    onChange={(event) => setEditForm((current) => ({
                      ...current,
                      priority: event.target.value,
                    }))}
                  >
                    <option>High</option>
                    <option>Medium</option>
                    <option>Low</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="project-edit-status">Status</label>
                  <select
                    id="project-edit-status"
                    value={editForm.status}
                    onChange={(event) => setEditForm((current) => ({
                      ...current,
                      status: event.target.value,
                    }))}
                  >
                    <option value="todo">To Do</option>
                    <option value="in-progress">In Progress</option>
                    <option value="done">Done</option>
                  </select>
                </div>
              </div>

              {isTeamLead && (
                <>
                  <div className="project-edit-note-heading">
                    <label htmlFor="project-edit-notes">Note about this task</label>
                    <button
                      className="project-image-button"
                      type="button"
                      disabled={isSaving}
                      aria-label="Upload an image"
                      title="Upload an image"
                      onClick={() => attachmentInputRef.current?.click()}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <rect x="3" y="4" width="18" height="16" rx="2" />
                        <circle cx="8.5" cy="9" r="1.5" />
                        <path d="m4 17 5-5 3 3 3-4 5 6" />
                      </svg>
                    </button>
                  </div>
                  <textarea
                    id="project-edit-notes"
                    rows="4"
                    disabled={isSaving}
                    value={noteInput}
                    onChange={(event) => setNoteInput(event.target.value)}
                  />
                  <input
                    id="project-edit-attachment"
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={isSaving}
                    ref={attachmentInputRef}
                    className="project-image-input"
                    aria-hidden="true"
                    tabIndex="-1"
                    onChange={handleAttachmentChange}
                  />
                  {pendingAttachments.map((attachment, index) => (
                    <div className="project-edit-attachment-preview" key={`${attachment.name}-${index}`}>
                      <img
                        src={attachment.dataUrl}
                        alt={attachment.name || 'Task attachment'}
                      />
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => setPendingAttachments((current) => current.filter((_, attachmentIndex) => attachmentIndex !== index))}
                      >
                        {/* Removes this image from the pending upload batch. */}
                        Remove image
                      </button>
                    </div>
                  ))}
                </>
              )}

              {editError && <p className="project-task-error" role="alert">{editError}</p>}

              <div className="project-edit-actions">
                <button className="project-edit-cancel" type="button" onClick={closeEditModal}>
                  Cancel
                </button>
                <button className="project-edit-save" type="submit" disabled={isSaving || isReadingAttachments}>{isSaving ? 'Saving...' : isReadingAttachments ? 'Preparing images...' : 'Save changes'}</button> {/* Blocks repeated saves and incomplete image conversion. */}
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

export default ProjectDesign;
