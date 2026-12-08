import { useEffect, useRef, useState } from 'react';
import MyTasks from '../myTasks/myTask';
import Projects from '../project/projects';
import Team from '../team/team';
import TeamOverview from '../team/TeamOverview';
import ProfileAvatar from './ProfileAvatar';
import Header from '../components/Header'; // Shares the page header shell and common profile controls.
import Sidebar from '../sidebar/sidebar';
import { TEAM_POSITIONS } from '../sidebar/constants';
import { isTeamLeadUser } from '../myTasks/taskPermissions'; // Reuses the role check for manager-only controls.
import { getUsers } from '../api';
import { API_BASE_URL } from '../apiConfig';
import { getAuthHeaders } from '../api';
import {
  formatDayFirstDateInput,
  formatIsoDateAsDayFirst,
  getTodayDateInputValue,
  isDateBeforeToday,
  parseDayFirstDate,
} from '../dateUtils';

const REQUIRED_FIELD_MESSAGE = 'Bu xana mütləq doldurulmalıdır'; // Shares the required-field warning across create forms.

function getCalendarMonth(value) {
  const isoDate = parseDayFirstDate(value);
  const selectedDate = isoDate ? new Date(`${isoDate}T00:00:00`) : new Date();
  return new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
}

function DayFirstDatePicker({ id, value, onValueChange, minDate, invalid, describedBy, required = false }) {
  const [isOpen, setIsOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() => getCalendarMonth(value));
  const fieldRef = useRef(null);
  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const selectedDate = parseDayFirstDate(value);

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!fieldRef.current?.contains(event.target)) setIsOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  function openCalendar() {
    setVisibleMonth(getCalendarMonth(value));
    setIsOpen(true);
  }

  function moveMonth(offset) {
    setVisibleMonth((currentMonth) => new Date(currentMonth.getFullYear(), currentMonth.getMonth() + offset, 1));
  }

  function selectDay(day) {
    const isoDate = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    onValueChange(formatIsoDateAsDayFirst(isoDate));
    setIsOpen(false);
  }

  return (
    <div className={`date-picker-field${isOpen ? ' is-open' : ''}`} ref={fieldRef}>
      <input
        id={id}
        type="text"
        className={`task-date-input${invalid ? ' date-invalid' : ''}`}
        required={required}
        value={value}
        onChange={(event) => onValueChange(formatDayFirstDateInput(event.target.value))}
        placeholder="dd/mm/yyyy"
        inputMode="numeric"
        maxLength={10}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        aria-haspopup="dialog"
        aria-controls={`${id}-calendar`}
      />
      <button
        className="date-picker-trigger"
        type="button"
        aria-label={`Open ${id === 'new-task-date' ? 'task' : 'project'} deadline calendar`}
        onClick={() => (isOpen ? setIsOpen(false) : openCalendar())}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 3v3m10-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13H4V6a1 1 0 0 1 1-1Z" />
        </svg>
      </button>
      {isOpen && (
        <div className="date-picker-calendar" id={`${id}-calendar`} role="dialog" aria-label="Choose a deadline">
          <div className="date-picker-calendar-heading">
            <button type="button" aria-label="Previous month" onClick={() => moveMonth(-1)}>‹</button>
            <strong>{new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(visibleMonth)}</strong>
            <button type="button" aria-label="Next month" onClick={() => moveMonth(1)}>›</button>
          </div>
          <div className="date-picker-weekdays" aria-hidden="true">
            {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((day) => <span key={day}>{day}</span>)}
          </div>
          <div className="date-picker-days">
            {Array.from({ length: firstDayOffset }, (_, index) => (
              <span className="date-picker-empty-day" key={`empty-${index}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, index) => {
              const day = index + 1;
              const isoDate = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const isDisabled = Boolean(minDate && isoDate < minDate);
              const isSelected = selectedDate === isoDate;
              const accessibleDate = new Intl.DateTimeFormat('en', {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              }).format(new Date(year, month, day));
              return (
                <button
                  type="button"
                  key={isoDate}
                  aria-label={`Select ${accessibleDate}`}
                  aria-pressed={isSelected}
                  disabled={isDisabled}
                  className={isSelected ? 'selected' : undefined}
                  onClick={() => selectDay(day)}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function DashboardDesign({
  user,
  onLogout,
  onUpdateCurrentUser,
  currentPage,
  setCurrentPage,
  tasks,
  dashboardTasks = tasks,
  projects = [],
  projectsError,
  tasksError,
  handleDeleteTask,
  handleUpdateTaskStatus,
  handleEditTask,
  handleMarkNotificationsRead,
  isNewTaskModalOpen,
  setIsNewTaskModalOpen,
  newTaskTitle,
  setNewTaskTitle,
  newTaskProjectId = '',
  setNewTaskProjectId,
  newTaskPeople,
  setNewTaskPeople,
  availablePeople,
  teamMembers,
  teamProfileError,
  onTeamProfileImageChange,
  onDeleteTeamMember,
  onUpdateTeamMember,
  isNewPersonModalOpen,
  openNewPersonModal,
  closeNewPersonModal,
  newPersonFirstName,
  setNewPersonFirstName,
  newPersonLastName,
  setNewPersonLastName,
  newPersonEmail,
  setNewPersonEmail,
  newPersonPosition,
  setNewPersonPosition,
  newPersonError,
  setNewPersonError,
  newPersonNotice,
  isCreatingPerson,
  handleCreatePerson,
  newTaskPriority,
  setNewTaskPriority,
  newTaskStatus,
  setNewTaskStatus,
  newTaskDate,
  setNewTaskDate,
  newTaskTime,
  setNewTaskTime,
  newTaskError,
  setNewTaskError,
  isCreatingTask,
  handleCreateTask,
  closeNewTaskModal,
  completedTaskCount,
  completionRate,
  dueTodayCount,
  isNewProjectModalOpen,
  openNewProjectModal,
  closeNewProjectModal,
  newProjectName,
  setNewProjectName,
  newProjectDeadline,
  setNewProjectDeadline,
  newProjectError,
  setNewProjectError,
  isCreatingProject,
  handleCreateProject,
}) {
  const isTeamLead = isTeamLeadUser(user); // Normalizes the active user's role for page-level permissions.
  const [isMobileViewport, setIsMobileViewport] = useState(() => window.innerWidth < 1024);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [newPersonFieldErrors, setNewPersonFieldErrors] = useState({ // Stores validation errors for each person field.
    firstName: false, // Starts with the first-name field valid.
    lastName: false, // Starts with the last-name field valid.
    email: false,
    position: false, // Starts with the position field valid.
  });
  const [newTaskFieldErrors, setNewTaskFieldErrors] = useState({ // Tracks each required task field separately.
    title: false, project: false, assignee: false, priority: false, date: false, time: false, // Starts the new task form without errors.
  });
  const [newProjectFieldErrors, setNewProjectFieldErrors] = useState({ // Tracks required project fields separately.
    name: false, deadline: false, // Starts the new project form without errors.
  });
  useEffect(() => {
    function updateViewport() {
      const isMobile = window.innerWidth < 1024;
      setIsMobileViewport(isMobile);
      if (!isMobile) setIsMobileMenuOpen(false);
    }

    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);
  useEffect(() => { // Clears old field errors whenever the person modal opens.
    if (isNewPersonModalOpen) { // Resets validation for a fresh person form.
      setNewPersonFieldErrors({ firstName: false, lastName: false, email: false, position: false }); // Removes previous red borders and messages.
    }
  }, [isNewPersonModalOpen]); // Runs only when the modal visibility changes.
  useEffect(() => { // Clears task field errors whenever the task modal opens.
    if (isNewTaskModalOpen) { // Resets validation for a fresh task form.
      setNewTaskFieldErrors({ title: false, project: false, assignee: false, priority: false, date: false, time: false }); // Removes previous task validation.
    }
  }, [isNewTaskModalOpen]); // Runs only when the task modal visibility changes.
  useEffect(() => { // Clears project field errors whenever the project modal opens.
    if (isNewProjectModalOpen) { // Resets validation for a fresh project form.
      setNewProjectFieldErrors({ name: false, deadline: false }); // Removes previous project validation.
    }
  }, [isNewProjectModalOpen]); // Runs only when the project modal visibility changes.
  function openNewTaskModal({ status = 'todo', projectId = '' } = {}) { // Opens the shared task modal with optional board context.
    setNewTaskTitle(''); // Clears the previous task title.
    setNewTaskProjectId(projectId == null ? '' : String(projectId)); // Preselects a board project or awaits a selection.
    setNewTaskProjectQuery(projects.find((project) => String(project.id) === String(projectId))?.name || '');
    setIsNewTaskProjectOpen(false);
    setNewTaskPeople(''); // Starts with no assignee so the user must choose one.
    setNewTaskPriority('Medium'); // Restores the existing default priority.
    setNewTaskStatus(status); // Uses the selected board column or the default status.
    setNewTaskDate(''); // Clears the previous due date.
    setNewTaskTime(''); // Clears the previous due time.
    setNewTaskError(''); // Clears any prior submission error.
    setIsNewTaskModalOpen(true); // Opens the task creation modal.
  }
  function handleNewTaskSubmit(event) { // Checks task fields before invoking the API handler.
    event.preventDefault(); // Uses field-level feedback instead of native browser popups.
    const parsedDate = parseDayFirstDate(newTaskDate); // Parses the entered due date.
    const hasSelectedProject = projects.some((project) => String(project.id) === String(newTaskProjectId));
    const taskErrors = { // Builds individual validation states for the task fields.
      title: !newTaskTitle.trim(), // Requires a non-blank task title.
      project: !hasSelectedProject, // Requires choosing an existing project.
      assignee: !newTaskPeople.trim() || !availablePeople.some((person) => person.toLowerCase() === newTaskPeople.trim().toLowerCase()), // Requires an existing assignee selection.
      priority: !newTaskPriority.trim(), // Requires a selected priority.
      date: !parsedDate || isDateBeforeToday(parsedDate), // Requires a valid non-past due date.
      time: !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(newTaskTime) || newTaskTime === '00:00', // Requires a valid non-midnight due time.
    };
    setNewTaskFieldErrors(taskErrors); // Highlights only the invalid task fields.
    if (Object.values(taskErrors).some(Boolean)) return; // Prevents API submission while any required field is invalid.
    setNewTaskError(''); // Clears stale request errors before a valid retry.
    handleCreateTask(event); // Sends the validated task through the existing handler.
  }
  function handleNewProjectSubmit(event) { // Checks project fields before invoking the API handler.
    event.preventDefault(); // Uses field-level feedback instead of native browser popups.
    const parsedDeadline = parseDayFirstDate(newProjectDeadline);
    const projectErrors = { // Builds individual validation states for project fields.
      name: !newProjectName.trim(), // Requires a non-blank project name.
      deadline: Boolean(newProjectDeadline) && (!parsedDeadline || isDateBeforeToday(parsedDeadline)), // Allows an optional valid future deadline.
    };
    setNewProjectFieldErrors(projectErrors); // Highlights only the invalid project fields.
    if (Object.values(projectErrors).some(Boolean)) return; // Prevents API submission while a required field is invalid.
    setNewProjectError(''); // Clears stale request errors before a valid retry.
    handleCreateProject(event); // Sends the validated project through the existing handler.
  }
  function handleNewPersonSubmit(event) { // Validates each field before calling the API handler.
    event.preventDefault(); // Prevents the browser from submitting incomplete values.
    const firstNameMissing = !newPersonFirstName.trim(); // Checks the first name after trimming whitespace.
    const lastNameMissing = !newPersonLastName.trim(); // Checks the last name after trimming whitespace.
    const emailInvalid = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newPersonEmail.trim());
    const positionMissing = !newPersonPosition.trim(); // Checks that a real position was selected.
    setNewPersonFieldErrors({ firstName: firstNameMissing, lastName: lastNameMissing, email: emailInvalid, position: positionMissing }); // Marks only the invalid fields.
    if (firstNameMissing || lastNameMissing || emailInvalid || positionMissing) return; // Stops before any API request if a field is invalid.
    setNewPersonError(''); // Clears any previous submission error before retrying.
    handleCreatePerson(event); // Submits the complete form through the existing handler.
  }
  const [newTaskPeopleOptions, setNewTaskPeopleOptions] = useState(availablePeople || []);
  const [isNewTaskPeopleOpen, setIsNewTaskPeopleOpen] = useState(false);
  const [newTaskProjectQuery, setNewTaskProjectQuery] = useState('');
  const [isNewTaskProjectOpen, setIsNewTaskProjectOpen] = useState(false);
  useEffect(() => {
    setNewTaskPeopleOptions(availablePeople || []);
  }, [availablePeople]);
  useEffect(() => {
    if (!isNewTaskModalOpen || (teamMembers || []).length) return undefined;
    const controller = new AbortController();
    getUsers({ signal: controller.signal })
      .then((users) => {
        const names = users.map((person) => person.name || [person.first_name, person.last_name].filter(Boolean).join(' ')).filter(Boolean);
        setNewTaskPeopleOptions((current) => [...new Set([...names, ...current])]);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [isNewTaskModalOpen, teamMembers]);
  const parsedNewTaskDate = parseDayFirstDate(newTaskDate);
  const isNewTaskDateInvalid = Boolean(newTaskDate) && !parsedNewTaskDate;
  const isNewTaskDateBeforeToday = isDateBeforeToday(parsedNewTaskDate);
  const parsedNewProjectDeadline = parseDayFirstDate(newProjectDeadline);
  const isNewProjectDeadlineInvalid = Boolean(newProjectDeadline) && !parsedNewProjectDeadline;
  const isNewProjectDeadlineBeforeToday = isDateBeforeToday(parsedNewProjectDeadline);
  const profileImageInputRef = useRef(null);
  const [isProfilePanelOpen, setIsProfilePanelOpen] = useState(false);
  const [selectedTeamPerson, setSelectedTeamPerson] = useState(() => {
    try {
      return sessionStorage.getItem('zendoSelectedTeamPerson') || '';
    } catch {
      return '';
    }
  });

  function updateSelectedTeamPerson(name) {
    setSelectedTeamPerson(name);
    try {
      if (name) sessionStorage.setItem('zendoSelectedTeamPerson', name);
      else sessionStorage.removeItem('zendoSelectedTeamPerson');
    } catch {
      // The selected member still works for this session if storage is unavailable.
    }
  }

  const [taskToOpen, setTaskToOpen] = useState(null);
  const profileImage = user?.profileImage || user?.profile_image || user?.avatar || '';
  const profileName = user?.name || user?.full_name || user?.email || 'User';
  const profilePosition = user?.position || '';
  /*const [profileImage, setProfileImage] = useState(() => {
    //
    try {
      return localStorage.getItem('profileImage') || '';
    } catch (storageError) {
      console.error('Profil şəklini oxumaq mümkün olmadı.', storageError);
      return '';
    }
    // * /
    return '';
  });
  const [profileName, setProfileName] = useState(() => {
    //
    try {
      return localStorage.getItem('profileName')?.trim() || 'Esther Howard';
    } catch (storageError) {
      console.error('Profil adını oxumaq mümkün olmadı.', storageError);
      return 'Esther Howard';
    }
    // * /
    return 'Esther Howard';
  });*/
  const [isProfileEditing, setIsProfileEditing] = useState(false);
  const [draftProfileName, setDraftProfileName] = useState(profileName);
  const [draftProfilePosition, setDraftProfilePosition] = useState(profilePosition); // Keeps the selected profile role while editing.
  const [profilePositions, setProfilePositions] = useState([]); // Stores roles returned by the positions API.
  const availableProfilePositions = [...new Set([...TEAM_POSITIONS, ...profilePositions])]; // Combines standard positions with every API-provided position.
  const [draftProfileImage, setDraftProfileImage] = useState(profileImage); // Keeps the edited photo preview.
  const [profileImageError, setProfileImageError] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const projectGroups = projects
    .filter((project) => isTeamLead || dashboardTasks.some((task) => (
      String(task.project_id ?? task.project?.id ?? '') === String(project.id)
      || task.project?.name === project.name
    )))
    .map((project) => ({
      ...project,
      tasks: dashboardTasks.filter((task) => (
        String(task.project_id ?? task.project?.id ?? '') === String(project.id)
        || task.project?.name === project.name
      )),
    }));
  const recentTasks = dashboardTasks.slice(0, 3);
  useEffect(() => { // Loads fresh roles only while the profile drawer is open.
    if (!isProfilePanelOpen) return undefined; // Skips the request when the drawer is closed.
    const controller = new AbortController(); // Cancels the request when the drawer closes.
    fetch(`${API_BASE_URL}/positions`, { signal: controller.signal, headers: { Accept: 'application/json', ...getAuthHeaders() } }) // Reads roles with the active session token.
      .then((response) => { if (!response.ok) throw new Error('Could not load positions.'); return response.json(); }) // Rejects failed responses and parses JSON.
      .then((payload) => { const rows = payload.data || payload.positions || payload; setProfilePositions(Array.isArray(rows) ? rows.map((item) => typeof item === 'string' ? item : item.name || item.position).filter(Boolean) : []); }) // Normalizes API role formats.
      .catch((error) => { if (error.name !== 'AbortError') setProfilePositions([]); }); // Ignores cancellation and safely handles failures.
    return () => controller.abort(); // Prevents stale requests after the drawer closes.
  }, [isProfilePanelOpen]); // Refetches whenever the profile drawer is opened.

  useEffect(() => {
    if (!isNewProjectModalOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape') closeNewProjectModal();
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isNewProjectModalOpen, closeNewProjectModal]);

  function openProfilePanel() {
    setDraftProfileName(profileName);
    setDraftProfilePosition(profilePosition);
    setDraftProfileImage(profileImage);
    setIsProfileEditing(false);
    setProfileImageError('');
    setIsProfilePanelOpen(true);
  }

  function closeProfilePanel() {
    setDraftProfileName(profileName);
    setDraftProfilePosition(profilePosition);
    setDraftProfileImage(profileImage);
    setIsProfileEditing(false);
    setProfileImageError('');
    setIsProfilePanelOpen(false);
  }

  function startProfileEditing() {
    setDraftProfileName(profileName);
    setDraftProfilePosition(profilePosition);
    setDraftProfileImage(profileImage);
    setProfileImageError('');
    setIsProfileEditing(true);
  }

  function cancelProfileEditing() {
    setDraftProfileName(profileName);
    setDraftProfilePosition(profilePosition);
    setDraftProfileImage(profileImage);
    setProfileImageError('');
    setIsProfileEditing(false);
  }

  async function saveProfileChanges() {
    const name = draftProfileName.trim();
    if (!name) {
      setProfileImageError('Name is required.');
      return;
    }

    setProfileImageError('');
    setIsSavingProfile(true);
    try {
      await onUpdateCurrentUser({ name, position: draftProfilePosition.trim(), profileImage: draftProfileImage });
      setIsProfileEditing(false);
    } catch (saveError) {
      setProfileImageError(saveError.message || 'Could not save your profile. Please try again.');
    } finally {
      setIsSavingProfile(false);
    }
  }

  function handleProfileImageChange(event) {
    const [file] = event.target.files || [];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setProfileImageError('Şəkil faylı seçin.');
      return;
    }

    if (file.size > 1024 * 1024) {
      setProfileImageError('Şəkil 1 MB və ya daha kiçik olmalıdır.');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => setProfileImageError('Şəkli oxumaq mümkün olmadı.');
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setProfileImageError('Şəkli oxumaq mümkün olmadı.');
        return;
      }

      setDraftProfileImage(reader.result);
      setProfileImageError('');
    };

    try {
      reader.readAsDataURL(file);
    } catch (readError) {
      setProfileImageError(readError.message || 'Şəkli oxumaq mümkün olmadı.');
    }
  }

  function handleTeamMemberUpdate(person, updatedMember) {
    const updateSucceeded = onUpdateTeamMember?.(person, updatedMember);
    if (updateSucceeded && typeof updateSucceeded.then === 'function') {
      return updateSucceeded.then((succeeded) => {
        if (succeeded !== false) {
          updateSelectedTeamPerson(
            [updatedMember.firstName, updatedMember.lastName].filter(Boolean).join(' ')
          );
        }
        return succeeded;
      });
    }
    if (updateSucceeded !== false) {
      updateSelectedTeamPerson(
        [updatedMember.firstName, updatedMember.lastName].filter(Boolean).join(' ')
      );
    }
    return updateSucceeded;
  }

  async function handleTeamMemberDelete(person, taskAssignments) {
    const deletionSucceeded = await onDeleteTeamMember?.(person, taskAssignments);
    if (deletionSucceeded !== false) {
      updateSelectedTeamPerson('');
      setCurrentPage('team');
    }
    return deletionSucceeded;
  }

  function openTaskFromPersonalPanel(task) {
    setTaskToOpen(task);
    setCurrentPage('projects');
  }

  return (
    <>
      <div className="dashboard">
        {isMobileViewport && (
          <header className="mobile-header">
            <button
              className="mobile-menu-toggle"
              type="button"
              aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={isMobileMenuOpen}
              aria-controls="primary-navigation"
              onClick={() => setIsMobileMenuOpen((isOpen) => !isOpen)}
            >
              <span aria-hidden="true">☰</span>
            </button>
            <button
              className="mobile-brand"
              type="button"
              aria-label="zendo home"
              onClick={() => {
                setIsMobileMenuOpen(false);
                setCurrentPage('dashboard');
              }}
            >
              <span className="brand-mark" aria-hidden="true">Z</span>
              <span>zendo</span>
            </button>
            {!isTeamLead ? (
              <div className="mobile-header-identity">
                <div className="mobile-header-profile-details">
                  <strong>{profileName}</strong>
                  <span>{profilePosition || 'Team Member'}</span>
                </div>
                <ProfileAvatar
                  className="mobile-header-avatar"
                  imageSrc={profileImage}
                  name={profileName}
                  onClick={openProfilePanel}
                />
              </div>
            ) : (
              <ProfileAvatar
                className="mobile-header-avatar"
                imageSrc={profileImage}
                name={profileName}
                onClick={openProfilePanel}
              />
            )}
          </header>
        )}
        <Sidebar
          currentPage={currentPage}
          currentUser={user}
          setCurrentPage={setCurrentPage}
          onLogout={onLogout}
          mobileOpen={isMobileMenuOpen}
          onMobileClose={() => setIsMobileMenuOpen(false)}
        />
        
        {currentPage === 'dashboard' && (
          <Header
            className={'header' /* Retains the Dashboard header's original layout. */}
            searchContent={(
              <label className="header-search">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m16 16 4 4" />
                </svg>
              </label>
            )}
            profile={{
              className: 'projects-profile-avatar', // Preserves the existing avatar style.
              onClick: openProfilePanel, // Opens the existing profile panel.
              imageSrc: profileImage, // Supplies the signed-in user's photo.
              name: profileName, // Supplies the signed-in user's name.
            }}
            headerUserClassName={isTeamLead ? 'header-profile' : 'header-profile employee-header-profile'}
            userDetails={!isTeamLead ? {
              className: 'dashboard-profile-details',
              name: profileName,
              position: profilePosition || 'Team Member',
            } : undefined}
          />
        )}
            
        <div className="main-content">
          {newPersonNotice && <p className="new-person-success-notice" role="status">{newPersonNotice}</p>}
          {currentPage === 'tasks' ? (
            <MyTasks
              tasks={dashboardTasks}
              currentUser={user /* Provides role and ownership data for task delete controls. */}
              currentUserId={user?.id}
              onMarkNotificationsRead={handleMarkNotificationsRead}
              error={tasksError}
              onOpenProfile={openProfilePanel}
              profileImage={profileImage}
              profileName={profileName}
              profilePosition={profilePosition || 'Team Member'}
              onOpenTask={(task) => {
                openTaskFromPersonalPanel(task);
              }}
              onNewTask={() => openNewTaskModal() /* Opens the shared required-fields task form. */}
              onDeleteTask={handleDeleteTask}
              onUpdateTaskStatus={handleUpdateTaskStatus}
            />
          ) : currentPage === 'projects' ? (
            <Projects
              tasks={tasks}
              currentUser={user /* Provides role and ownership data for board delete controls. */}
              users={teamMembers}
              projects={projects}
              currentUserId={user?.id}
              onMarkNotificationsRead={handleMarkNotificationsRead}
              error={tasksError || projectsError}
              taskToOpen={taskToOpen}
              onTaskOpenHandled={() => setTaskToOpen(null)}
              onOpenProfile={openProfilePanel}
              profileImage={profileImage}
              profileName={profileName}
              onNewTask={(status, projectId) => openNewTaskModal({ status, projectId }) /* Prefills the active board project and status. */}
              people={availablePeople}
              onUpdateTaskStatus={handleUpdateTaskStatus}
              onDeleteTask={handleDeleteTask}
              onEditTask={handleEditTask}
            />
          ) : currentPage === 'team' ? (
            <TeamOverview
              members={teamMembers}
              tasks={isTeamLead ? tasks : dashboardTasks}
              currentUser={user}
              error={teamProfileError || tasksError}
              currentUserId={user?.id}
              onMarkNotificationsRead={handleMarkNotificationsRead}
              onOpenTask={openTaskFromPersonalPanel}
              canAddMember={isTeamLead /* Restricts member creation to Team Leads. */}
              onAddMember={openNewPersonModal}
              onSelectMember={(person) => {
                updateSelectedTeamPerson(person);
                setCurrentPage('team-member');
              }}
            />
          ) : currentPage === 'team-member' ? (
            <Team
              person={isTeamLead ? selectedTeamPerson : profileName}
              currentUser={user /* Provides role and ownership data for member task delete controls. */}
              members={teamMembers}
              tasks={isTeamLead ? tasks : dashboardTasks}
              currentUserId={user?.id}
              onMarkNotificationsRead={handleMarkNotificationsRead}
              onOpenTask={openTaskFromPersonalPanel}
              canManageMember={isTeamLead /* Shows member management and delete menus only to Team Leads. */}
              profileError={teamProfileError || tasksError}
              onBackToTeam={isTeamLead ? () => setCurrentPage('team') : undefined}
              onProfileImageChange={onTeamProfileImageChange}
              onDeleteMember={handleTeamMemberDelete}
              onUpdateMember={handleTeamMemberUpdate}
              onEditTask={handleEditTask}
              onDeleteTask={handleDeleteTask}
              onNewTask={() => openNewTaskModal({ person: selectedTeamPerson }) /* Prefills the member assignee. */}
              onNewProject={openNewProjectModal}
            />
          ) : (
            <>
              <div className="dashboard-content">
            {(tasksError || projectsError) && (
              <p className="dashboard-empty-state" role="alert">{tasksError || projectsError}</p>
            )}
            <div className="welcome">
              <h1>Welcome back, <span className="user-name">{user?.name || 'there'}!</span></h1>
              <p>Here's what's happening with your tasks today.</p>
            </div>
            <div className="content-actions">
              {isTeamLead && (
                <button
                  className="content-button light"
                  type="button"
                  onClick={openNewPersonModal}
                >
                  <span>+</span> New People
                </button>
              )}
              <button
                className="content-button dark"
                type="button"
                onClick={() => openNewTaskModal() /* Opens a blank task form for an explicit project choice. */}
              >
                <span>+</span> New Task
              </button>
              {isTeamLead && ( // Restricts project creation to Team Leads.
                <button
                  className="content-button light"
                  type="button"
                  onClick={openNewProjectModal}
                >
                  <span>+</span> New project
                </button>
              )}
            </div>
          </div>

          <div className="content-cards">
            <div className="content-card">
              <div className="content-card-heading">
                <h2>Total Tasks</h2>
                <span className="content-card-icons" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="m8 12 2.5 2.5L16 9"/></svg>
                </span>
                <h1>{dashboardTasks.length}</h1> {/* Shows the signed-in user's task count for ordinary employees. */}
              </div>
              <p>{completedTaskCount} completed</p>
            </div>
            
            <div className="content-card">
              <div className="content-card-heading">
                <h2>Active Projects</h2>
                <span className="content-card-icons" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                </span>
                <h1>{projectGroups.length}</h1>
              </div>
              <p>Across all workspaces</p>
            </div>

            <div className="content-card">
              <div className="content-card-heading">
                <h2>Completion Rate</h2>
                <span className="content-card-icons" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/></svg>
                </span>
                <h1>{completionRate}%</h1>
              </div>
              <div
                className="progress-bar"
                role="progressbar"
                aria-label="Task completion rate"
                aria-valuemin="0"
                aria-valuemax="100"
                aria-valuenow={completionRate}
              >
                <div className="progress-bar-fill" style={{ width: `${completionRate}%` }}></div>
              </div>
            </div>

            <div className="content-card">
              <div className="content-card-heading">
                <h2>Due Today</h2>
                <span className="content-card-icons" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
                </span>
                <h1>{dueTodayCount}</h1>
              </div>
              <p>Tasks need attention</p>
            </div>
          </div>

          <div className="dashboard-sections">
            <section className="section-card">
              <div className="section-heading">
                <h2>Recent Tasks</h2>
                <p>Your latest task activity</p>
              </div>
              {recentTasks.map((task) => {
                const status = String(task.status || '').toLowerCase();
                const isDone = ['done', 'complete', 'completed'].includes(status);
                return (
                  <div className="task-item" key={task.id}>
                    <span className={`item-dot ${isDone ? 'green' : 'blue'}`} />
                    <div className="item-copy">
                      <h3>{task.title}</h3>
                      <p>{task.project?.name || 'No project assigned'}</p>
                    </div>
                    <div className={`status-badge ${isDone ? 'completed' : 'in-progress'}`}>
                      {isDone ? 'Completed' : status || 'In Progress'}
                    </div>
                  </div>
                );
              })}
              {recentTasks.length === 0 && (
                <p className="dashboard-empty-state">No tasks yet.</p>
              )}
            </section>

            <section className="section-card activeProjects" aria-labelledby="active-projects-heading">
              <div className="section-heading">
                <h2 id="active-projects-heading">Active Projects</h2>
                <p>Your current project overview</p>
              </div>
              <div className="active-projects-list">
                {projectsError && <p className="dashboard-empty-state" role="alert">{projectsError}</p>}
                {projectGroups.map((project) => {
                  const inProgressCount = project.tasks.filter((task) => {
                    const status = String(task.status || '').toLowerCase().replace(/[\s_-]+/g, '-');
                    return status !== 'done' && status !== 'completed';
                  }).length;
                  return (
                    <div className="project-item" key={project.id ?? project.name}>
                      <div className="item-copy">
                        <h3>{project.name}</h3>
                        <p className="item-meta">Total tasks: {project.tasks.length}</p>
                        <p className="item-meta">In-progress tasks: {inProgressCount}</p>
                      </div>
                      <div className="project-status-wrapper">
                        <span className="status-badge active">Active</span>
                      </div>
                    </div>
                  );
                })}
                {projectGroups.length === 0 && <p className="dashboard-empty-state">No projects yet.</p>}
              </div>
            </section>
          </div>
            </>
          )}
        </div>
      </div>
      {isProfilePanelOpen && (
        <div className="profile-panel-backdrop">
          <aside
            className="profile-panel"
            role="dialog"
            aria-modal="true"
            aria-label={isProfileEditing ? 'Edit profile' : undefined}
            aria-labelledby={isProfileEditing ? undefined : 'profile-panel-name'}
          >
            <button
              className="profile-panel-close"
              type="button"
              aria-label="Close profile"
              onClick={closeProfilePanel}
            >
              &times;
            </button>
            <ProfileAvatar
              className={`profile-panel-avatar${isProfileEditing ? ' profile-panel-avatar-editable' : ''}`}
              imageSrc={isProfileEditing ? draftProfileImage : profileImage}
              name={profileName}
              onClick={isProfileEditing ? () => profileImageInputRef.current?.click() : undefined}
              ariaLabel="Change profile photo"
              showEditOverlay={isProfileEditing}
            />
            {isProfileEditing ? (
              <label className="profile-panel-name-field" htmlFor="profile-panel-name-input">
                <span>Name</span>
                <input
                  id="profile-panel-name-input"
                  type="text"
                  value={draftProfileName}
                  onChange={(event) => {
                    setDraftProfileName(event.target.value);
                    if (profileImageError) setProfileImageError('');
                  }}
                  aria-invalid={Boolean(profileImageError)}
                  aria-describedby={profileImageError ? 'profile-panel-error' : undefined}
                  autoFocus
                />
              </label>
            ) : (
              <h2 id="profile-panel-name">{profileName}</h2>
            )}
            {isProfileEditing ? (
              <label className="profile-panel-name-field" htmlFor="profile-panel-position-input">
                <span>Position</span>
                {/* Dropdown keeps profile positions consistent with backend roles. */}
                <select
                  id="profile-panel-position-input"
                  value={draftProfilePosition}
                  onChange={(event) => {
                    setDraftProfilePosition(event.target.value); // Stores the selected role in the profile draft.
                    if (profileImageError) setProfileImageError(''); // Clears stale save or validation errors.
                  }}
                >
                  {/* Keeps an existing role available if the API no longer returns it. */}
                  {!profilePositions.includes(draftProfilePosition) && draftProfilePosition && <option value={draftProfilePosition}>{draftProfilePosition}</option>}
                  {/* Keeps every backend role selectable. */}
                  {availableProfilePositions.map((position) => <option key={position} value={position}>{position}</option>)} {/* Shows all standard and API-provided positions. */}
                </select>
              </label>
            ) : (
              <p className="profile-panel-position">{profilePosition || 'Team Member'}</p>
            )}
            <input
              ref={profileImageInputRef}
              className="profile-panel-image-input"
              type="file"
              accept="image/*"
              aria-label="Choose profile image"
              onChange={handleProfileImageChange}
            />
            {profileImageError && (
              <p className="profile-panel-error" id="profile-panel-error" role="alert">
                {profileImageError}
              </p>
            )}
            {isProfileEditing ? (
              <div className="profile-panel-edit-actions">
                <button
                  className="profile-panel-save"
                  type="button"
                  onClick={saveProfileChanges}
                  disabled={isSavingProfile}
                >
                  {isSavingProfile ? 'Saving…' : 'Save changes'}
                </button>
                <button
                  className="profile-panel-cancel"
                  type="button"
                  onClick={cancelProfileEditing}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <>
                <button
                  className="profile-panel-edit"
                  type="button"
                  onClick={startProfileEditing}
                >
                  Edit profile
                </button>
                <button className="profile-panel-logout" type="button" onClick={onLogout}>
                  Log out
                </button>
              </>
            )}
          </aside>
        </div>
      )}
      {isNewProjectModalOpen && (
        <div className="new-task-modal-backdrop">
          <section
            className="new-task-modal new-project-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-project-modal-title"
          >
            <div className="new-task-modal-heading">
              <div>
                <h2 id="new-project-modal-title">Create a new project</h2>
                <p>Add a project to your workspace.</p>
              </div>
              <button
                className="new-task-modal-close"
                type="button"
                aria-label="Close"
                onClick={closeNewProjectModal}
              >
                &times;
              </button>
            </div>
            <form noValidate onSubmit={handleNewProjectSubmit}> {/* Validates project fields before the API handler. */}
              <label htmlFor="new-project-name">Project name</label>
              <input
                id="new-project-name"
                type="text"
                autoFocus
                required={true /* Requires a project name before submission. */}
                value={newProjectName}
                onChange={(event) => {
                  setNewProjectName(event.target.value);
                  setNewProjectFieldErrors((errors) => ({ ...errors, name: false })); // Clears the project-name error while typing.
                  if (newProjectError) setNewProjectError('');
                }}
                aria-invalid={newProjectFieldErrors.name} // Exposes project-name validation state accessibly.
                aria-describedby={newProjectFieldErrors.name ? 'new-project-name-error' : undefined} // Associates the warning with its input.
                style={newProjectFieldErrors.name ? { border: '1.5px solid #ef4444' } : undefined} // Highlights an empty project name in red.
              />
              {newProjectFieldErrors.name && ( // Shows an error directly below an empty project name.
                <p className="new-task-modal-error" id="new-project-name-error" role="alert">
                  {REQUIRED_FIELD_MESSAGE} {/* Explains that project name is required. */}
                </p>
              )}
              <label htmlFor="new-project-deadline">Deadline</label>
              <DayFirstDatePicker
                id="new-project-deadline"
                value={newProjectDeadline}
                minDate={getTodayDateInputValue()}
                invalid={newProjectFieldErrors.deadline || isNewProjectDeadlineInvalid || isNewProjectDeadlineBeforeToday}
                describedBy={isNewProjectDeadlineInvalid || isNewProjectDeadlineBeforeToday ? 'new-project-deadline-error' : undefined}
                onValueChange={(value) => {
                    setNewProjectDeadline(value);
                    setNewProjectFieldErrors((errors) => ({ ...errors, deadline: false }));
                    if (newProjectError) setNewProjectError('');
                }}
              />
              {(isNewProjectDeadlineInvalid || isNewProjectDeadlineBeforeToday) && (
                <span className="task-date-error" id="new-project-deadline-error">
                  {isNewProjectDeadlineInvalid
                    ? 'Enter a valid date as DD/MM/YYYY'
                    : 'Please select today or a future deadline'}
                </span>
              )}
              {newProjectError && (
                <p className="new-task-modal-error" id="new-project-error" role="alert">
                  {newProjectError}
                </p>
              )}
              <div className="new-task-modal-actions">
                <button
                  type="button"
                  className="new-task-cancel"
                  onClick={closeNewProjectModal}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="new-task-submit"
                  disabled={isCreatingProject}
                >
                  {isCreatingProject ? 'Creating...' : 'Create project'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {isNewTaskModalOpen && (
        <div className="new-task-modal-backdrop">
          <section
            className="new-task-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-task-modal-title"
          >
            <div className="new-task-modal-heading">
              <div>
                <h2 id="new-task-modal-title">Create a new task</h2>
                <p>Add a task to your workspace.</p>
              </div>
              <button
                className="new-task-modal-close"
                type="button"
                aria-label="Close"
                onClick={closeNewTaskModal}
              >
                &times;
              </button>
            </div>
            <form noValidate onSubmit={handleNewTaskSubmit}> {/* Validates every task field before the API handler. */}
              <label htmlFor="new-task-title">Task title</label>
              <input
                id="new-task-title"
                type="text"
                autoFocus
                required={true /* Requires a task title before submission. */}
                value={newTaskTitle}
                onChange={(event) => {
                  setNewTaskTitle(event.target.value);
                  setNewTaskFieldErrors((errors) => ({ ...errors, title: false })); // Clears the title error while typing.
                  if (newTaskError) setNewTaskError('');
                }}
                placeholder="Enter task title"
                aria-invalid={newTaskFieldErrors.title} // Exposes task-title validation state accessibly.
                aria-describedby={newTaskFieldErrors.title ? 'new-task-title-error' : undefined} // Links the title warning to its input.
                style={newTaskFieldErrors.title ? { border: '1.5px solid #ef4444' } : undefined} // Highlights an empty task title in red.
              />
              {newTaskFieldErrors.title && ( // Shows an error directly below an empty task title.
                <p className="new-task-modal-error" id="new-task-title-error" role="alert">
                  {REQUIRED_FIELD_MESSAGE} {/* Explains that task title is required. */}
                </p>
              )}
              <label htmlFor="new-task-project">Project</label>
              <div className="new-task-project-combobox" style={{ position: 'relative', zIndex: isNewTaskProjectOpen ? 60 : 1 }}>
                <input
                  id="new-task-project"
                  type="text"
                  role="combobox"
                  required
                  value={newTaskProjectQuery || projects.find((project) => String(project.id) === String(newTaskProjectId))?.name || ''}
                  placeholder="Select a project"
                  autoComplete="off"
                  aria-autocomplete="list"
                  aria-expanded={isNewTaskProjectOpen}
                  aria-controls="new-task-project-options"
                  aria-invalid={newTaskFieldErrors.project}
                  aria-describedby={newTaskFieldErrors.project ? 'new-task-project-error' : undefined}
                  onFocus={() => setIsNewTaskProjectOpen(true)}
                  onBlur={() => setIsNewTaskProjectOpen(false)}
                  onChange={(event) => {
                    setNewTaskProjectQuery(event.target.value);
                    setNewTaskProjectId('');
                    setNewTaskFieldErrors((errors) => ({ ...errors, project: false }));
                    if (newTaskError) setNewTaskError('');
                    setIsNewTaskProjectOpen(true);
                  }}
                  style={{
                    paddingRight: '38px',
                    ...(newTaskFieldErrors.project ? { border: '1.5px solid #ef4444' } : {}),
                  }}
                />
                <button
                  type="button"
                  aria-label={isNewTaskProjectOpen ? 'Close project list' : 'Open project list'}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setIsNewTaskProjectOpen((open) => !open)}
                  style={{
                    position: 'absolute',
                    top: 0,
                    right: 0,
                    width: '38px',
                    height: '42px',
                    display: 'grid',
                    placeItems: 'center',
                    padding: 0,
                    border: 0,
                    background: 'transparent',
                    color: '#667085',
                    cursor: 'pointer',
                  }}
                >
                  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                    <path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                {isNewTaskProjectOpen && (
                  <ul
                    id="new-task-project-options"
                    role="listbox"
                    aria-label="Projects"
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 4px)',
                      left: 0,
                      right: 0,
                      zIndex: 60,
                      maxHeight: '200px',
                      overflowY: 'auto',
                      margin: 0,
                      padding: '4px 0',
                      listStyle: 'none',
                      background: '#fff',
                      border: '1px solid #dfe1e8',
                      borderRadius: '8px',
                      boxShadow: '0 8px 20px rgb(16 24 40 / 12%)',
                    }}
                  >
                    {projects.filter((project) => project.id != null && String(project.name || '').toLowerCase().includes(newTaskProjectQuery.trim().toLowerCase())).map((project) => (
                      <li key={project.id} role="option" aria-selected={String(project.id) === String(newTaskProjectId)}>
                        <button
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setNewTaskProjectId(String(project.id));
                            setNewTaskProjectQuery(project.name || '');
                            setNewTaskFieldErrors((errors) => ({ ...errors, project: false }));
                            if (newTaskError) setNewTaskError('');
                            setIsNewTaskProjectOpen(false);
                          }}
                          style={{
                            display: 'block',
                            width: '100%',
                            padding: '9px 12px',
                            border: 0,
                            background: String(project.id) === String(newTaskProjectId) ? '#f5f3ff' : '#fff',
                            color: '#242a36',
                            textAlign: 'left',
                            font: 'inherit',
                            fontSize: '14px',
                            cursor: 'pointer',
                          }}
                        >
                          {project.name}
                        </button>
                      </li>
                    ))}
                    {projects.filter((project) => project.id != null && String(project.name || '').toLowerCase().includes(newTaskProjectQuery.trim().toLowerCase())).length === 0 && (
                      <li role="status" style={{ padding: '9px 12px', color: '#667085', fontSize: '14px' }}>
                        No matching projects
                      </li>
                    )}
                  </ul>
                )}
              </div>
              {newTaskFieldErrors.project && (
                <p className="new-task-modal-error" id="new-task-project-error" role="alert">
                  Zəhmət olmasa layihə seçin
                </p>
              )}
              <div
                className="new-task-people-picker"
                style={{ display: 'grid', gap: '9px', position: 'relative', zIndex: 50 }}
              >
                <style>{`
                  .new-task-people-picker > label {
                    color: #343a46;
                    font-size: 13px;
                    font-weight: 600;
                  }
                `}</style>
                <label htmlFor="new-task-people">People</label>
                <div className="new-task-people-combobox" style={{ position: 'relative' }}>
                  <input
                    id="new-task-people"
                    type="text"
                    role="combobox"
                    required
                    value={newTaskPeople}
                    placeholder="Select a person"
                    autoComplete="off"
                    aria-autocomplete="list"
                    aria-expanded={isNewTaskPeopleOpen}
                    aria-controls="new-task-people-options"
                    aria-invalid={newTaskFieldErrors.assignee}
                    aria-describedby={newTaskFieldErrors.assignee ? 'new-task-people-error' : undefined}
                    onFocus={() => setIsNewTaskPeopleOpen(true)}
                    onBlur={() => setIsNewTaskPeopleOpen(false)}
                    onChange={(event) => {
                      setNewTaskPeople(event.target.value);
                      setNewTaskFieldErrors((errors) => ({ ...errors, assignee: false }));
                      if (newTaskError) setNewTaskError('');
                      setIsNewTaskPeopleOpen(true);
                    }}
                    style={{
                      paddingRight: '38px',
                      ...(newTaskFieldErrors.assignee ? { border: '1.5px solid #ef4444' } : {}),
                    }}
                  />
                  <button
                    type="button"
                    aria-label={isNewTaskPeopleOpen ? 'Close people list' : 'Open people list'}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => setIsNewTaskPeopleOpen((open) => !open)}
                    style={{
                      position: 'absolute',
                      top: 0,
                      right: 0,
                      width: '38px',
                      height: '42px',
                      display: 'grid',
                      placeItems: 'center',
                      padding: 0,
                      border: 0,
                      background: 'transparent',
                      color: '#667085',
                      cursor: 'pointer',
                    }}
                  >
                    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                      <path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                  {isNewTaskPeopleOpen && (
                    <ul
                      id="new-task-people-options"
                      role="listbox"
                      aria-label="People"
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 4px)',
                        left: 0,
                        right: 0,
                        zIndex: 60,
                        maxHeight: '200px',
                        overflowY: 'auto',
                        margin: 0,
                        padding: '4px 0',
                        listStyle: 'none',
                        background: '#fff',
                        border: '1px solid #dfe1e8',
                        borderRadius: '8px',
                        boxShadow: '0 8px 20px rgb(16 24 40 / 12%)',
                      }}
                    >
                      {newTaskPeopleOptions
                        .filter((person) => person.toLowerCase().includes(newTaskPeople.trim().toLowerCase()))
                        .map((person) => (
                          <li key={person} role="option" aria-selected={newTaskPeople === person}>
                            <button
                              type="button"
                              onMouseDown={(event) => event.preventDefault()}
                              onClick={() => {
                                setNewTaskPeople(person);
                                setNewTaskFieldErrors((errors) => ({ ...errors, assignee: false }));
                                if (newTaskError) setNewTaskError('');
                                setIsNewTaskPeopleOpen(false);
                              }}
                              style={{
                                display: 'block',
                                width: '100%',
                                padding: '9px 12px',
                                border: 0,
                                background: newTaskPeople === person ? '#f5f3ff' : '#fff',
                                color: '#242a36',
                                textAlign: 'left',
                                font: 'inherit',
                                fontSize: '14px',
                                cursor: 'pointer',
                              }}
                            >
                              {person}
                            </button>
                          </li>
                        ))}
                      {newTaskPeopleOptions.filter((person) => person.toLowerCase().includes(newTaskPeople.trim().toLowerCase())).length === 0 && (
                        <li role="status" style={{ padding: '9px 12px', color: '#667085', fontSize: '14px' }}>
                          No matching people
                        </li>
                      )}
                    </ul>
                  )}
                </div>
                {newTaskFieldErrors.assignee && (
                  <p className="new-task-modal-error" id="new-task-people-error" role="alert">
                    {REQUIRED_FIELD_MESSAGE}
                  </p>
                )}
              </div>
              <label htmlFor="new-task-priority">Priority</label>
              <select
                id="new-task-priority"
                required={true /* Requires a selected task priority. */}
                value={newTaskPriority}
                onChange={(event) => {
                  setNewTaskPriority(event.target.value);
                  setNewTaskFieldErrors((errors) => ({ ...errors, priority: false })); // Clears the priority error after selection.
                }}
                aria-invalid={newTaskFieldErrors.priority} // Exposes priority validation state accessibly.
                aria-describedby={newTaskFieldErrors.priority ? 'new-task-priority-error' : undefined} // Links the priority warning to its selector.
                style={newTaskFieldErrors.priority ? { border: '1.5px solid #ef4444' } : undefined} // Highlights an empty priority in red.
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
              {newTaskFieldErrors.priority && ( // Shows an error directly below a missing priority.
                <p className="new-task-modal-error" id="new-task-priority-error" role="alert">
                  {REQUIRED_FIELD_MESSAGE} {/* Explains that priority is required. */}
                </p>
              )}
              <div className="task-date-time-fields">
                <div>
                  <label htmlFor="new-task-date">Deadline</label>
                  <DayFirstDatePicker
                    id="new-task-date"
                    value={newTaskDate}
                    minDate={getTodayDateInputValue()}
                    required
                    invalid={newTaskFieldErrors.date || isNewTaskDateInvalid || isNewTaskDateBeforeToday}
                    describedBy={newTaskFieldErrors.date ? 'new-task-required-date-error' : isNewTaskDateInvalid || isNewTaskDateBeforeToday ? 'new-task-date-error' : undefined}
                    onValueChange={(value) => {
                      const parsedDate = parseDayFirstDate(value);
                      if (parsedDate && isDateBeforeToday(parsedDate)) {
                        const today = getTodayDateInputValue();
                        setNewTaskDate(`${today.slice(8, 10)}/${today.slice(5, 7)}/${today.slice(0, 4)}`);
                        setNewTaskFieldErrors((errors) => ({ ...errors, date: false }));
                        setNewTaskError('Past dates are not allowed. The date was changed to today.');
                        return;
                      }
                      setNewTaskDate(value);
                      setNewTaskFieldErrors((errors) => ({ ...errors, date: false }));
                      if (newTaskError) setNewTaskError('');
                    }}
                  />
                  {newTaskFieldErrors.date && !newTaskDate.trim() && ( // Shows an error directly below a missing due date.
                    <p className="new-task-modal-error" id="new-task-required-date-error" role="alert">
                      {REQUIRED_FIELD_MESSAGE} {/* Explains that due date is required. */}
                    </p>
                  )}
                  {(isNewTaskDateInvalid || isNewTaskDateBeforeToday) && (
                    <span className="task-date-error" id="new-task-date-error">
                      {isNewTaskDateInvalid
                        ? 'Enter a valid date as DD/MM/YYYY'
                        : 'Please select today or a future date'}
                    </span>
                  )}
                </div>
                <div>
                  <label htmlFor="new-task-time">Time</label>
                  <input
                    id="new-task-time"
                    type="text"
                    required={true /* Requires a time alongside the due date. */}
                    value={newTaskTime}
                    onChange={(event) => {
                      const digits = event.target.value.replace(/\D/g, '').slice(0, 4);
                      const formattedTime = digits.length > 2
                        ? `${digits.slice(0, 2)}:${digits.slice(2)}`
                        : digits.length === 2
                          ? `${digits}:`
                          : digits;
                      setNewTaskTime(formattedTime);
                      setNewTaskFieldErrors((errors) => ({ ...errors, time: false })); // Clears the time error while typing.
                      if (newTaskError) setNewTaskError('');
                    }}
                    placeholder="HH:MM"
                    inputMode="numeric"
                    maxLength={5}
                    aria-invalid={newTaskFieldErrors.time} // Exposes due-time validation state accessibly.
                    aria-describedby={newTaskFieldErrors.time ? 'new-task-time-error' : undefined} // Links the time warning to its input.
                    style={newTaskFieldErrors.time ? { border: '1.5px solid #ef4444' } : undefined} // Highlights a missing or invalid due time in red.
                  />
                  {newTaskFieldErrors.time && ( // Shows an error directly below a missing or invalid due time.
                    <p className="new-task-modal-error" id="new-task-time-error" role="alert">
                      {REQUIRED_FIELD_MESSAGE} {/* Explains that due time is required. */}
                    </p>
                  )}
                </div>
              </div>
              {newTaskError && (
                <p className="new-task-modal-error" id="new-task-error" role="alert">
                  {newTaskError}
                </p>
              )}
              <div className="new-task-modal-actions">
                <button
                  type="button"
                  className="new-task-cancel"
                  onClick={closeNewTaskModal}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="new-task-submit"
                  disabled={isCreatingTask}
                >
                  {isCreatingTask ? 'Creating...' : 'Create task'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {isTeamLead && isNewPersonModalOpen && (
        <div className="new-task-modal-backdrop">
          <section
            className="new-task-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-person-modal-title"
          >
            <div className="new-task-modal-heading">
              <div>
                <h2 id="new-person-modal-title">Add a new person</h2>
                <p>An invitation link will be sent to their email.</p>
              </div>
              <button
                className="new-task-modal-close"
                type="button"
                aria-label="Close"
                onClick={closeNewPersonModal}
              >
                &times;
              </button>
            </div>
            <form noValidate onSubmit={handleNewPersonSubmit}> {/* Uses per-field validation before the shared submit handler. */}
              <label htmlFor="new-person-first-name">First name</label>
              <input
                id="new-person-first-name"
                type="text"
                autoFocus
                required={true /* Prevents submitting without a first name. */}
                value={newPersonFirstName}
                onChange={(event) => {
                  setNewPersonFirstName(event.target.value);
                  setNewPersonFieldErrors((errors) => ({ ...errors, firstName: false })); // Clears the first-name error while typing.
                  if (newPersonError) setNewPersonError('');
                }}
                aria-invalid={newPersonFieldErrors.firstName} // Exposes first-name validation state accessibly.
                aria-describedby={newPersonFieldErrors.firstName ? 'new-person-first-name-error' : undefined} // Links the first-name warning to its input.
                style={newPersonFieldErrors.firstName ? { border: '1.5px solid #ef4444' } : undefined} // Colors an empty first-name border red.
              />
              {newPersonFieldErrors.firstName && ( // Shows an error directly below an empty first name.
                <p className="new-task-modal-error" id="new-person-first-name-error" role="alert">
                  Bu xana mütləq doldurulmalıdır {/* Explains that first name is required. */}
                </p>
              )}
              <label htmlFor="new-person-last-name">Last name</label>
              <input
                id="new-person-last-name"
                type="text"
                required={true /* Prevents submitting without a last name. */}
                value={newPersonLastName}
                onChange={(event) => {
                  setNewPersonLastName(event.target.value);
                  setNewPersonFieldErrors((errors) => ({ ...errors, lastName: false })); // Clears the last-name error while typing.
                  if (newPersonError) setNewPersonError('');
                }}
                aria-invalid={newPersonFieldErrors.lastName} // Exposes last-name validation state accessibly.
                aria-describedby={newPersonFieldErrors.lastName ? 'new-person-last-name-error' : undefined} // Links the last-name warning to its input.
                style={newPersonFieldErrors.lastName ? { border: '1.5px solid #ef4444' } : undefined} // Colors an empty last-name border red.
              />
              {newPersonFieldErrors.lastName && ( // Shows an error directly below an empty last name.
                <p className="new-task-modal-error" id="new-person-last-name-error" role="alert">
                  Bu xana mütləq doldurulmalıdır {/* Explains that last name is required. */}
                </p>
              )}
              <label htmlFor="new-person-email">Email</label>
              <input
                id="new-person-email"
                type="email"
                autoComplete="email"
                required
                value={newPersonEmail}
                onChange={(event) => {
                  setNewPersonEmail(event.target.value);
                  setNewPersonFieldErrors((errors) => ({ ...errors, email: false }));
                  if (newPersonError) setNewPersonError('');
                }}
                aria-invalid={newPersonFieldErrors.email}
                aria-describedby={newPersonFieldErrors.email ? 'new-person-email-error' : undefined}
                style={newPersonFieldErrors.email ? { border: '1.5px solid #ef4444' } : undefined}
              />
              {newPersonFieldErrors.email && (
                <p className="new-task-modal-error" id="new-person-email-error" role="alert">
                  Zəhmət olmasa düzgün email daxil edin
                </p>
              )}
              <label htmlFor="new-person-position">Position</label>
              <select
                id="new-person-position"
                required={true /* Requires a non-empty position selection. */}
                value={newPersonPosition}
                onChange={(event) => {
                  setNewPersonPosition(event.target.value);
                  setNewPersonFieldErrors((errors) => ({ ...errors, position: false })); // Clears the position error after a selection.
                  if (newPersonError) setNewPersonError('');
                }}
                aria-invalid={newPersonFieldErrors.position} // Exposes position validation state accessibly.
                aria-describedby={newPersonFieldErrors.position ? 'new-person-position-error' : undefined} // Links the position warning to its selector.
                style={newPersonFieldErrors.position ? { border: '1.5px solid #ef4444' } : undefined} // Colors an unselected position border red.
              >
                <option value="">Select position</option>
                {(isTeamLead ? [...TEAM_POSITIONS, 'Team Lead'] : TEAM_POSITIONS).map((position) => (
                  <option
                    key={position}
                    value={position}
                  >
                    {position}
                  </option>
                ))}
              </select>
              {newPersonFieldErrors.position && ( // Shows an error directly below an unselected position.
                <p className="new-task-modal-error" id="new-person-position-error" role="alert">
                  Zəhmət olmasa vəzifə seçin {/* Asks the user to select a position. */}
                </p>
              )}
              {newPersonError && ( // Shows duplicate-person or API submission errors.
                <p className="new-task-modal-error" id="new-person-error" role="alert">
                  {newPersonError} {/* Displays the existing submission error. */}
                </p>
              )}
              <div className="new-task-modal-actions">
                <button
                  type="button"
                  className="new-task-cancel"
                  onClick={closeNewPersonModal}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="new-task-submit"
                  disabled={isCreatingPerson} // Disables the button only while a valid request is running.
                >
                  {isCreatingPerson ? 'Adding...' : 'Add person'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
