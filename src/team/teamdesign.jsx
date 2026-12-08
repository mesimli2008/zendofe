import { useRef, useState } from 'react';
import { GeneratedAvatar as SharedGeneratedAvatar } from '../dahsboard/ProfileAvatar';
import Header from '../components/Header'; // Shares the team member heading structure.
import { formatBakuDateTimeSlash } from '../dateUtils';
import { getTaskCreatorName } from '../myTasks/taskDisplayDetails';
import { isTeamLeadUser } from '../myTasks/taskPermissions';

function readStoredCurrentUser() {
  for (const storageName of ['sessionStorage', 'localStorage']) {
    let storage;
    try {
      storage = window[storageName];
    } catch {
      continue;
    }
    for (const key of ['zendoUser', 'user']) {
      try {
        const user = JSON.parse(storage.getItem(key) || 'null');
        if (user && typeof user === 'object' && !Array.isArray(user)) return user;
      } catch {
        // Try the next supported auth key or storage area.
      }
    }
  }
  return null;
}

const taskDetailLabelStyle = { fontSize: '13px', marginBottom: '6px' };
const taskDetailValueStyle = {
  fontSize: '15px',
  fontWeight: 500,
  marginTop: '2px',
  overflowWrap: 'break-word',
  wordBreak: 'normal',
};

function GeneratedAvatar({ name }) {
  return (
    <SharedGeneratedAvatar
      name={name}
      role="img"
      aria-label={`${name} profile image`}
    />
  );
}

function TeamAvatar({
  name,
  profileImage,
  onProfileImageChange,
  isEditable = true,
}) {
  const fileInputRef = useRef(null);
  const avatar = profileImage ? (
    <img src={profileImage} alt="" />
  ) : (
    <GeneratedAvatar name={name} />
  );

  if (!isEditable) {
    return <div className="team-profile-photo team-profile-photo-static">{avatar}</div>;
  }

  return (
    <>
      <button
        className="team-profile-photo"
        type="button"
        aria-label={`Upload profile photo for ${name}`}
        onClick={() => fileInputRef.current?.click()}
      >
        {avatar}
        <span className="team-profile-photo-upload" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M4 8h3l1.5-2h7L17 8h3v11H4z" />
            <circle cx="12" cy="13" r="3.5" />
          </svg>
        </span>
      </button>
      <input
        ref={fileInputRef}
        className="team-profile-photo-input"
        type="file"
        accept="image/*"
        aria-label={`Choose profile photo for ${name}`}
        onChange={(event) => {
          const [file] = event.target.files || [];
          if (file) onProfileImageChange(name, file);
          event.target.value = '';
        }}
      />
    </>
  );
}

export default function TeamDesign({
  person,
  email,
  memberId,
  currentUser: authenticatedUser,
  isTeamLead, // Grants Team Leads full member-task access.
  canEditMemberTask, // Reuses the task ownership check for card actions.
  position,
  role,
  tasks = [],
  visibleTasks = tasks,
  profileImage,
  hasProfilePhotoSlot,
  profileError,
  onBackToTeam,
  onProfileImageChange,
  onNewTask,
  onNewProject,
  isMemberMenuOpen,
  onToggleMemberMenu,
  onEditMember,
  isMemberEditOpen,
  memberEditForm,
  setMemberEditForm,
  memberPositions,
  memberEditError,
  onMemberPhotoChange,
  onCloseMemberEdit,
  onSaveMemberEdit,
  onDeleteMember,
  isDeleteConfirmOpen,
  deleteTasks = [],
  deleteAssignees = [],
  selectedDeleteTaskIds = [],
  allDeleteTasksSelected = false,
  deleteAssignmentUserId = '',
  deleteMemberError = '',
  deleteAssignmentValidationError = '',
  isDeletingMember = false,
  canConfirmMemberDelete = true,
  onDeleteAssignmentUserChange,
  onDeleteTaskAssigneeChange,
  onToggleAllDeleteTasks,
  onToggleDeleteTask,
  onAssignSelectedDeleteTasks,
  onCancelDeleteMember,
  onConfirmDeleteMember,
  onEditTask,
  onDeleteTask,
  editingTask,
  editForm,
  isEditDateInvalid,
  minimumDate,
  setEditForm,
  editError,
  onCloseEdit,
  onSaveEdit,
  searchTerm,
  setSearchTerm,
  taskStats,
  hasAssignedTasks,
  isFilterOpen,
  activeFilterCount,
  draftFilters,
  setDraftFilters,
  onOpenFilters,
  onCloseFilters,
  onResetFilters,
  onApplyFilters,
}) {
  const [openFilterSection, setOpenFilterSection] = useState(null); // Tracks the one expanded filter section.
  const currentUser = authenticatedUser || readStoredCurrentUser();
  const isCurrentUserTeamLead = Boolean(isTeamLead || isTeamLeadUser(currentUser));
  const hasComparableIds = memberId != null && String(memberId) !== ''
    && currentUser?.id != null && String(currentUser.id) !== '';
  const isOwnMember = Boolean(currentUser && (hasComparableIds
    ? String(memberId) === String(currentUser.id)
    : person?.trim().toLowerCase() === String(currentUser.name || '').trim().toLowerCase()
      || (email && currentUser.email && email.trim().toLowerCase() === String(currentUser.email).trim().toLowerCase())));
  const isSelectedMemberTeamLead = [position, role]
    .some((value) => String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_') === 'team_lead'
      || String(value || '').trim().toLowerCase() === 'team lead');
  const canDeleteMember = Boolean(currentUser && isCurrentUserTeamLead && !isOwnMember && !isSelectedMemberTeamLead);
  const canEditTask = Boolean(editingTask && canEditMemberTask(editingTask)); // Applies the shared id-or-name ownership check to modal access.
  const selectedDeleteTaskIdSet = new Set(selectedDeleteTaskIds);

  return (
    <section className="team-page" aria-labelledby="team-page-title">
      {onBackToTeam && (
        <button
          className="team-back-button"
          type="button"
          onClick={onBackToTeam}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m15 18-6-6 6-6M9 12h11" />
          </svg>
          Back to Team
        </button>
      )}
      <Header
        className={'team-page-heading' /* Retains the member detail header layout. */}
        leadingContent={(
          <TeamAvatar
            name={person}
            profileImage={profileImage}
            onProfileImageChange={onProfileImageChange}
            isEditable={false}
          />
        )}
        title={person /* Supplies the selected member's name. */}
        subtitle={position || 'Team member' /* Preserves the existing position fallback. */}
        titleId={'team-page-title' /* Keeps the section's accessible heading reference. */}
        titleClassName={'team-member-intro' /* Retains the member intro styles. */}
        actions={(
          <div className="team-task-stats" aria-label={`${person} task summary`}>
            <div className="team-task-stat">
              <span>All-time tasks</span> {/* Labels this member's locally persisted lifetime task count. */}
              <strong>{taskStats.total}</strong>
            </div>
            <div className="team-task-stat">
              <span>To Do</span>
              <strong>{taskStats.todo}</strong>
            </div>
            <div className="team-task-stat">
              <span>In Progress</span>
              <strong>{taskStats.inProgress}</strong>
            </div>
            <div className="team-task-stat">
              <span>Completed</span>
              <strong>{taskStats.completed}</strong>
            </div>
          </div>
        )}
      />
      {profileError && <p className="team-profile-error" role="alert">{profileError}</p>}

      <section className="team-task-section" aria-label={`${person} task list`}>
        <style>{`
          .team-task-section .team-task-card-layout {
            display: flex;
            flex-direction: column;
            align-items: stretch;
            justify-content: space-between;
            gap: 16px;
          }

          .team-task-section .team-task-card-layout h2 {
            overflow-wrap: break-word;
            word-break: normal;
          }

          .team-task-section .team-task-details {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 12px;
          }

          @media (min-width: 768px) {
            .team-task-section .team-task-details {
              grid-template-columns: repeat(3, minmax(0, 1fr));
            }
          }

          @media (min-width: 1024px) {
            .team-task-section .team-task-card-layout {
              flex-direction: row;
              align-items: center;
              gap: 24px;
            }

            .team-task-section .team-task-details {
              grid-template-columns: repeat(6, minmax(0, 1fr));
            }

            .team-task-section .team-task-card-actions {
              transform: translateY(4px);
            }
          }
        `}</style>
        <div className="team-task-toolbar">
          <input
            className="team-task-search"
            type="search"
            aria-label="Search tasks by name"
            placeholder="Search task name"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />
          <div className="team-task-actions">
            <button
              className="team-filter-button"
              type="button"
              aria-haspopup="dialog"
              aria-expanded={isFilterOpen}
              onClick={onOpenFilters}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 5h16l-6.5 7.5V19l-3 1v-7.5L4 5Z" />
              </svg>
              Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </button>
            <button
              className="team-new-task-button"
              type="button"
              aria-label={`New task for ${person}`}
              onClick={onNewTask}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              New Task
            </button>
            {isTeamLead && ( // Shows member project creation only to Team Leads.
              <button
                className="team-new-project-button"
                type="button"
                onClick={onNewProject}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                New Project
              </button>
            )}
            {isCurrentUserTeamLead && ( // Gives Team Leads member options while preventing self-deletion.
              <div className="team-member-menu-container">
                <button
                  className="team-member-menu-button"
                  type="button"
                  aria-label={`More options for ${person}`}
                  aria-haspopup="menu"
                  aria-expanded={isMemberMenuOpen}
                  onClick={onToggleMemberMenu}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="5" r="1.5" />
                    <circle cx="12" cy="12" r="1.5" />
                    <circle cx="12" cy="19" r="1.5" />
                  </svg>
                </button>
                {isMemberMenuOpen && (
                  <div className="team-member-menu" role="menu">
                    <button type="button" role="menuitem" onClick={onEditMember}>
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="m4 16.5-.8 4.3 4.3-.8L19.7 7.8a2.1 2.1 0 0 0-3-3L4 16.5Z" />
                        <path d="m14.8 6.7 3 3" />
                      </svg>
                      Edit member
                    </button>
                    {canDeleteMember && <button type="button" role="menuitem" onClick={onDeleteMember}>
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M4 7h16M9 7V4h6v3m-9 0 1 14h10l1-14M10 11v6m4-6v6" />
                      </svg>
                      Delete
                    </button>}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        {visibleTasks.length > 0 ? (
          <ol className="team-task-list" aria-label={`${person} tasks`}>
              {visibleTasks.map((task) => {
                const taskRecord = task.record ?? task;
                const hasDeadlineTime = /[T ]\d{2}:\d{2}/.test(String(taskRecord.due_date || ''));
                const deadlineValue = hasDeadlineTime
                  ? taskRecord.due_date
                  : task.time
                    ? `${task.date} ${task.time}`
                    : taskRecord.due_date || task.date;

                return (
                  <li className="team-task-item" key={task.id}>
                    <article className="team-task-card-layout">
                      <div style={{ flex: '1 1 0%', minWidth: 0 }}>
                        <h2>{task.title}</h2>
                        <dl className="team-task-details">
                          <div>
                            <dt style={taskDetailLabelStyle}>Project</dt>
                            <dd style={taskDetailValueStyle}>{task.project || '-'}</dd>
                          </div>
                          <div>
                            <dt style={taskDetailLabelStyle}>Status</dt>
                            <dd style={taskDetailValueStyle}>
                              <span className={`team-task-status team-task-status-${task.statusCategory}`}>
                                {task.status}
                              </span>
                            </dd>
                          </div>
                          <div>
                            <dt style={taskDetailLabelStyle}>Priority</dt>
                            <dd style={taskDetailValueStyle}>
                              <span className={`team-task-priority${task.priorityCategory
                                ? ` team-task-priority-${task.priorityCategory}`
                                : ''}`}
                              >
                                {task.priority || '-'}
                              </span>
                            </dd>
                          </div>
                          <div>
                            <dt style={taskDetailLabelStyle}>Created By</dt>
                            <dd style={taskDetailValueStyle}>{getTaskCreatorName(taskRecord)}</dd>
                          </div>
                          <div>
                            <dt style={taskDetailLabelStyle}>Created At</dt>
                            <dd style={taskDetailValueStyle}>
                              {formatBakuDateTimeSlash(taskRecord.created_at) || '-'}
                            </dd>
                          </div>
                          <div>
                            <dt style={taskDetailLabelStyle}>Deadline</dt>
                            <dd style={taskDetailValueStyle}>{formatBakuDateTimeSlash(deadlineValue) || '-'}</dd>
                          </div>
                        </dl>
                    </div>

                      {(canEditMemberTask(task.record) || isTeamLead) && (
                        <div
                          className="team-task-card-actions"
                          role="group"
                          aria-label={`${task.title} actions`}
                          style={{
                            position: 'static',
                            display: 'flex',
                            flexShrink: 0,
                            alignItems: 'center',
                            justifyContent: 'flex-end',
                            gap: '8px',
                          }}
                        >
                          {canEditMemberTask(task.record) && (
                            <button
                              type="button"
                              aria-label={`Edit ${task.title}`}
                              onClick={() => onEditTask?.(task.record)}
                            >
                              <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path d="m4 16.5-.8 4.3 4.3-.8L19.7 7.8a2.1 2.1 0 0 0-3-3L4 16.5Z" />
                                <path d="m14.8 6.7 3 3" />
                              </svg>
                            </button>
                          )}
                          {isTeamLead && (
                            <button
                              type="button"
                              aria-label={`Delete ${task.title}`}
                              onClick={() => onDeleteTask?.(task.record)}
                            >
                              <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M4 7h16M9 7V4h6v3m-9 0 1 14h10l1-14M10 11v6m4-6v6" />
                              </svg>
                            </button>
                          )}
                        </div>
                      )}
                    </article>
                  </li>
              );
            })}
          </ol>
        ) : (
          <p className="dashboard-empty-state">
            {hasAssignedTasks
              ? 'No tasks match your search or filters.'
              : 'No tasks assigned to this person.'}
          </p>
        )}
      </section>

      {isFilterOpen && (
        <div className="team-filter-backdrop">
          <section
            className="team-filter-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="team-filter-title"
          >
            <div className="team-filter-modal-heading">
              <div>
                <h2 id="team-filter-title">Filter tasks</h2>
                <p>Choose task status, priority, or deadline order.</p>
              </div>
              <button
                className="team-filter-close"
                type="button"
                aria-label="Close filters"
                onClick={onCloseFilters}
              >
                &times;
              </button>
            </div>
            <div className="team-filter-fields">
              {/* Opens or closes the status choices and shows their selection count. */}
              <section className="team-filter-accordion">
                <button
                  className="team-filter-accordion-header"
                  type="button"
                  aria-expanded={openFilterSection === 'status'}
                  aria-controls="team-filter-status-panel"
                  onClick={() => setOpenFilterSection((current) => (current === 'status' ? null : 'status'))}
                >
                  <span>Statusa görə filter</span>
                  <span className="team-filter-accordion-trailing">
                    {draftFilters.status.length > 0 && (
                      <span className="team-filter-selection-count">{draftFilters.status.length}</span>
                    )}
                    <span aria-hidden="true">{openFilterSection === 'status' ? '▴' : '▾'}</span>
                  </span>
                </button>
                <div
                  id="team-filter-status-panel"
                  className={`team-filter-accordion-panel${openFilterSection === 'status' ? ' is-open' : ''}`}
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
                        className={`task-filter-status-option${draftFilters.status.includes(value) ? ' is-selected' : ''}`}
                        key={value}
                      >
                        <input
                          type="checkbox"
                          checked={draftFilters.status.includes(value)}
                          onChange={() => {
                            setDraftFilters((current) => ({
                              ...current,
                              status: current.status.includes(value)
                                ? current.status.filter((status) => status !== value)
                                : [...current.status, value],
                            }));
                          }}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </fieldset>
                </div>
              </section>

              {/* Opens or closes the priority choices and shows their selection count. */}
              <section className="team-filter-accordion">
                <button
                  className="team-filter-accordion-header"
                  type="button"
                  aria-expanded={openFilterSection === 'priority'}
                  aria-controls="team-filter-priority-panel"
                  onClick={() => setOpenFilterSection((current) => (current === 'priority' ? null : 'priority'))}
                >
                  <span>Prioritetə görə filter</span>
                  <span className="team-filter-accordion-trailing">
                    {draftFilters.priority.length > 0 && (
                      <span className="team-filter-selection-count">{draftFilters.priority.length}</span>
                    )}
                    <span aria-hidden="true">{openFilterSection === 'priority' ? '▴' : '▾'}</span>
                  </span>
                </button>
                <div
                  id="team-filter-priority-panel"
                  className={`team-filter-accordion-panel${openFilterSection === 'priority' ? ' is-open' : ''}`}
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
                        className={`task-filter-priority-option${draftFilters.priority.includes(value) ? ' is-selected' : ''}`}
                        key={value}
                      >
                        <input
                          type="checkbox"
                          checked={draftFilters.priority.includes(value)}
                          onChange={() => {
                            setDraftFilters((current) => ({
                              ...current,
                              priority: current.priority.includes(value)
                                ? current.priority.filter((priority) => priority !== value)
                                : [...current.priority, value],
                            }));
                          }}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </fieldset>
                </div>
              </section>

              {/* Opens or closes deadline ordering and shows whether it is active. */}
              <section className="team-filter-accordion">
                <button
                  className="team-filter-accordion-header"
                  type="button"
                  aria-expanded={openFilterSection === 'deadline'}
                  aria-controls="team-filter-deadline-panel"
                  onClick={() => setOpenFilterSection((current) => (current === 'deadline' ? null : 'deadline'))}
                >
                  <span>Deadline-a görə sıralama</span>
                  <span className="team-filter-accordion-trailing">
                    {draftFilters.deadlineSort !== 'none' && (
                      <span className="team-filter-selection-count">1</span>
                    )}
                    <span aria-hidden="true">{openFilterSection === 'deadline' ? '▴' : '▾'}</span>
                  </span>
                </button>
                <div
                  id="team-filter-deadline-panel"
                  className={`team-filter-accordion-panel${openFilterSection === 'deadline' ? ' is-open' : ''}`}
                  aria-hidden={openFilterSection !== 'deadline'}
                  inert={openFilterSection !== 'deadline'}
                >
                  {/* Provides two toggleable deadline orders inside the open section. */}
                  <div className="team-filter-deadline-options" role="group" aria-label="Deadline-a görə sıralama">
                      {[
                        ['ascending', 'Ən yaxın tarixdən'],
                        ['descending', 'Ən uzaq tarixdən'],
                      ].map(([value, label]) => ( // Renders each deadline order as a toggle button.
                        <button
                          className={`team-filter-deadline-option${draftFilters.deadlineSort === value ? ' is-selected' : ''}`}
                          type="button"
                          aria-pressed={draftFilters.deadlineSort === value}
                          key={value}
                          onClick={() => {
                            setDraftFilters((current) => ({
                              ...current,
                              deadlineSort: current.deadlineSort === value ? 'none' : value,
                            }));
                          }}
                        >
                          {/* Shows a radio-style marker for the selected deadline order. */}
                          <span className="team-filter-deadline-indicator" aria-hidden="true" />
                          {label}
                        </button>
                      ))}
                  </div>
                </div>
              </section>
            </div>
            <div className="team-filter-actions">
              <button type="button" className="team-filter-reset" onClick={onResetFilters}>
                Sıfırla
              </button>
              <button type="button" className="team-filter-apply" onClick={onApplyFilters}>
                Tətbiq et
              </button>
            </div>
          </section>
        </div>
      )}

      {isMemberEditOpen && (
        <div className="team-filter-backdrop">
          <section
            className="team-member-edit-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="team-member-edit-title"
          >
            <div className="team-filter-modal-heading">
              <div>
                <h2 id="team-member-edit-title">Edit member</h2>
                <p>Update this team member's profile details.</p>
              </div>
              <button
                className="team-filter-close"
                type="button"
                aria-label="Close edit member"
                onClick={onCloseMemberEdit}
              >
                &times;
              </button>
            </div>
            <form onSubmit={onSaveMemberEdit}>
              <div className="team-member-edit-photo">
                <TeamAvatar
                  name={`${memberEditForm.firstName} ${memberEditForm.lastName}`.trim()}
                  profileImage={memberEditForm.profileImage}
                  onProfileImageChange={(_, file) => onMemberPhotoChange(file)}
                />
                <span>Click the photo to change it</span>
              </div>
              <div className="team-task-edit-fields">
                <label>
                  <span>First name</span>
                  <input
                    value={memberEditForm.firstName}
                    onChange={(event) => {
                      setMemberEditForm((current) => ({
                        ...current,
                        firstName: event.target.value,
                      }));
                    }}
                  />
                </label>
                <label>
                  <span>Last name</span>
                  <input
                    value={memberEditForm.lastName}
                    onChange={(event) => {
                      setMemberEditForm((current) => ({
                        ...current,
                        lastName: event.target.value,
                      }));
                    }}
                  />
                </label>
                <label>
                  <span>Position</span>
                  <select
                    value={memberEditForm.position}
                    onChange={(event) => {
                      setMemberEditForm((current) => ({
                        ...current,
                        position: event.target.value,
                      }));
                    }}
                  >
                    <option value="">Select position</option>
                    {!memberPositions.includes(memberEditForm.position)
                      && memberEditForm.position && (
                        <option value={memberEditForm.position}>
                          {memberEditForm.position}
                        </option>
                    )}
                    {memberPositions.map((positionOption) => (
                      <option key={positionOption} value={positionOption}>
                        {positionOption}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {memberEditError && (
                <p className="team-profile-error" role="alert">{memberEditError}</p>
              )}
              <div className="team-filter-actions">
                <button
                  type="button"
                  className="team-filter-reset"
                  onClick={onCloseMemberEdit}
                >
                  Cancel
                </button>
                <button type="submit" className="team-filter-apply">
                  Save changes
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {isDeleteConfirmOpen && (
        <div className="team-filter-backdrop">
          <section
            className={`team-member-delete-modal${deleteTasks.length === 0 ? ' is-simple' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="team-member-delete-title"
          >
            <h2 id="team-member-delete-title">
              Bu işçini silmək istədiyinizə əminsiniz?
            </h2>
            {deleteTasks.length > 0 ? (
              <>
                <p className="team-member-delete-description">
                  Tapşırıqları aktiv işçilərə yenidən təyin edin.
                </p>
                <div className={`team-member-delete-toolbar${allDeleteTasksSelected ? ' has-selection' : ''}`}>
                  <label className="team-member-delete-select-all">
                    <input
                      type="checkbox"
                      aria-label="Hamısını seç"
                      checked={allDeleteTasksSelected}
                      onChange={onToggleAllDeleteTasks}
                    />
                    <span>Hamısını seç</span>
                    {selectedDeleteTaskIds.length > 0 && (
                      <span className="team-member-delete-selection-count" aria-live="polite">
                        {selectedDeleteTaskIds.length} seçilib
                      </span>
                    )}
                  </label>
                  {allDeleteTasksSelected && (
                    <>
                      <select
                        aria-label="İşçi seçin"
                        value={deleteAssignmentUserId}
                        onChange={(event) => onDeleteAssignmentUserChange(event.target.value)}
                      >
                        {deleteAssignees.length === 0 && <option value="">Aktiv işçi yoxdur</option>}
                        {deleteAssignees.map((assignee) => (
                          <option key={assignee.id} value={assignee.id}>
                            {assignee.name}{assignee.position ? ` — ${assignee.position}` : ''}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="team-delete-assign-button"
                        disabled={!deleteAssignmentUserId}
                        onClick={onAssignSelectedDeleteTasks}
                      >
                        Təyin et
                      </button>
                    </>
                  )}
                </div>
                <div
                  className="team-member-delete-task-list"
                  role="group"
                  aria-label={`${person} tapşırıqları`}
                >
                  <ul>
                    {deleteTasks.map((task) => (
                      <li key={task.id}>
                        <label className="team-member-delete-task-choice">
                          <input
                            type="checkbox"
                            aria-label={`Tapşırığı seç: ${task.title}`}
                            checked={selectedDeleteTaskIdSet.has(task.id)}
                            onChange={() => onToggleDeleteTask(task.id)}
                          />
                          <span className="team-member-delete-task-title">{task.title}</span>
                        </label>
                        <select
                          className="team-member-delete-task-assignee"
                          aria-label={`Tapşırığı kimə təyin et: ${task.title}`}
                          value={task.reassignToId}
                          onChange={(event) => onDeleteTaskAssigneeChange(task.id, event.target.value)}
                        >
                          {deleteAssignees.length === 0 && <option value="">Aktiv işçi yoxdur</option>}
                          {deleteAssignees.map((assignee) => (
                            <option key={assignee.id} value={assignee.id}>
                              {assignee.name}
                            </option>
                          ))}
                        </select>
                      </li>
                    ))}
                  </ul>
                </div>
                {deleteAssignmentValidationError && (
                  <p className="team-member-delete-error" role="alert">
                    {deleteAssignmentValidationError}
                  </p>
                )}
                {deleteMemberError && (
                  <p className="team-member-delete-error" role="alert">
                    {deleteMemberError}
                  </p>
                )}
              </>
              ) : null}
            <div className="team-filter-actions">
              <button
                type="button"
                className="team-filter-reset"
                disabled={isDeletingMember}
                onClick={onCancelDeleteMember}
              >
                {deleteTasks.length === 0 ? 'Cancel' : 'Ləğv et'}
              </button>
              <button
                type="button"
                className="team-member-delete-confirm"
                disabled={!canConfirmMemberDelete}
                onClick={onConfirmDeleteMember}
              >
                {isDeletingMember ? 'Silinir...' : 'Sil'}
              </button>
            </div>
          </section>
        </div>
      )}

      {editingTask && canEditTask && (
        <div className="team-filter-backdrop">
          <section
            className="team-filter-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="team-task-edit-title"
          >
            <div className="team-filter-modal-heading">
              <div>
                <h2 id="team-task-edit-title">Edit task</h2>
                <p>Update this task for {person}.</p>
              </div>
              <button
                className="team-filter-close"
                type="button"
                aria-label="Close edit task"
                onClick={onCloseEdit}
              >
                &times;
              </button>
            </div>
            <form noValidate onSubmit={onSaveEdit}>
              <div className="team-task-edit-fields">
                <label>
                  <span>Task name</span>
                  <input
                    disabled={!isTeamLead /* Locks task names for ordinary owners. */}
                    value={editForm.title}
                    onChange={(event) => setEditForm((current) => ({
                      ...current,
                      title: event.target.value,
                    }))}
                  />
                </label>
                <label>
                  <span>Project</span>
                  <input
                    disabled={!isTeamLead /* Locks project assignment for ordinary owners. */}
                    value={editForm.projectName}
                    onChange={(event) => setEditForm((current) => ({
                      ...current,
                      projectName: event.target.value,
                    }))}
                  />
                </label>
                <label>
                  <span>Priority</span>
                  <select
                    disabled={!isTeamLead /* Locks task priority for ordinary owners. */}
                    style={!isTeamLead ? { appearance: 'none', backgroundImage: 'none' } : undefined} // Hides the locked priority dropdown arrow for ordinary users.
                    value={editForm.priority}
                    onChange={(event) => setEditForm((current) => ({
                      ...current,
                      priority: event.target.value,
                    }))}
                  >
                    {['High', 'Urgent', 'Medium', 'Low'].map((priority) => (
                      <option key={priority} value={priority}>{priority}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Date</span>
                  <input
                    type="date"
                    disabled={!isTeamLead /* Locks task dates for ordinary owners. */}
                    className={`task-date-input${isEditDateInvalid ? ' date-invalid' : ''}`}
                    min={minimumDate}
                    value={editForm.date}
                    aria-invalid={isEditDateInvalid}
                    aria-describedby={isEditDateInvalid ? 'team-edit-date-error' : undefined}
                    onChange={(event) => setEditForm((current) => ({
                      ...current,
                      date: event.target.value,
                    }))}
                  />
                  {isEditDateInvalid && (
                    <span className="task-date-error" id="team-edit-date-error" role={"alert" /* Announces invalid dates accessibly. */}>
                      Please select today or a future date
                    </span>
                  )}
                </label>
                <label>
                  <span>Time</span>
                  <input
                    type="time"
                    disabled={!isTeamLead /* Locks task times for ordinary owners. */}
                    value={editForm.time}
                    onChange={(event) => setEditForm((current) => ({
                      ...current,
                      time: event.target.value,
                    }))}
                  />
                </label>
                <label>
                  <span>Status</span>
                  <select
                    disabled={!canEditTask /* Allows only leads and owners to update status. */}
                    style={!canEditTask ? { appearance: 'none', backgroundImage: 'none' } : undefined} // Hides the locked status dropdown arrow when editing is unauthorized.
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
                </label>
              </div>
              {editError && <p className="team-profile-error" role="alert">{editError}</p>}
              <div className="team-filter-actions">
                <button type="button" className="team-filter-reset" onClick={onCloseEdit}>
                  Cancel
                </button>
                <button type="submit" className="team-filter-apply">
                  Save changes
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
