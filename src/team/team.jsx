import { useEffect, useRef, useState } from 'react'; // Tracks the newest task-list request.
import { getTasks } from '../api'; // Loads member tasks using Laravel query parameters.
import { getTaskDisplayDetails } from '../myTasks/taskDisplayDetails';
import { isTaskOwner, isTeamLeadUser } from '../myTasks/taskPermissions';
import { TEAM_POSITIONS } from '../sidebar/constants';
import { getTodayDateInputValue, isDateBeforeToday } from '../dateUtils';
import TeamDesign from './teamdesign';

function getTaskCategory(task) {
  const status = String(task.status || '').toLowerCase().replace(/[\s_-]+/g, '-');
  if (task.completed || ['done', 'complete', 'completed'].includes(status)) return 'completed';
  if (status === 'todo' || status === 'to-do') return 'todo';
  return 'in-progress';
}

function getTaskFilterStatus(task) {
  const status = String(task.status || '').toLowerCase().replace(/[\s_-]/g, '');
  if (task.completed || status === 'done' || status === 'completed') return 'done';
  if (status === 'todo') return 'todo';
  return 'in-progress';
}

function getDateInputValue(value) {
  const datePart = String(value || '').match(/^\d{4}-\d{2}-\d{2}/);
  if (datePart) return datePart[0];

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getTimeInputValue(value) {
  const time = String(value || '').trim();
  const twelveHourTime = time.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (twelveHourTime) {
    let hours = Number(twelveHourTime[1]) % 12;
    if (twelveHourTime[3].toUpperCase() === 'PM') hours += 12;
    return `${String(hours).padStart(2, '0')}:${twelveHourTime[2]}`;
  }

  return /^\d{2}:\d{2}$/.test(time) ? time : '';
}

function normalizePersonName(name) {
  return String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function getNameEditDistance(first, second) {
  if (Math.abs(first.length - second.length) > 1) return 2;

  const previousRow = Array.from({ length: second.length + 1 }, (_, index) => index);
  for (let firstIndex = 1; firstIndex <= first.length; firstIndex += 1) {
    const currentRow = [firstIndex];
    for (let secondIndex = 1; secondIndex <= second.length; secondIndex += 1) {
      const substitutionCost = first[firstIndex - 1] === second[secondIndex - 1] ? 0 : 1;
      currentRow[secondIndex] = Math.min(
        currentRow[secondIndex - 1] + 1,
        previousRow[secondIndex] + 1,
        previousRow[secondIndex - 1] + substitutionCost
      );
    }
    previousRow.splice(0, previousRow.length, ...currentRow);
  }
  return previousRow[second.length];
}

function isTaskAssignedToPerson(taskPerson, normalizedPerson, candidateNames) {
  const normalizedTaskPerson = normalizePersonName(taskPerson);
  if (!normalizedTaskPerson) return false;
  if (normalizedTaskPerson === normalizedPerson) return true;

  const [taskFirstName, ...taskLastNameParts] = normalizedTaskPerson.split(' ');
  const taskLastName = taskLastNameParts.join(' ');
  const matchingNames = candidateNames.filter((candidateName) => {
    const [candidateFirstName, ...candidateLastNameParts] = candidateName.split(' ');
    const candidateLastName = candidateLastNameParts.join(' ');
    return (
      taskFirstName === candidateFirstName
      && getNameEditDistance(taskLastName, candidateLastName) === 1
    ) || (
      taskLastName === candidateLastName
      && getNameEditDistance(taskFirstName, candidateFirstName) === 1
    );
  });

  return matchingNames.length === 1 && matchingNames[0] === normalizedPerson;
}

function getMemberName(member) {
  if (typeof member === 'string') return member.trim();
  return String(member?.name || member?.full_name || [
    member?.firstName || member?.first_name,
    member?.lastName || member?.last_name,
  ].filter(Boolean).join(' ')).trim();
}

function isActiveMember(member) {
  const status = String(member?.status || '').trim().toLowerCase();
  return member?.is_active !== false
    && member?.is_active !== 0
    && member?.active !== false
    && member?.active !== 0
    && !member?.deleted_at
    && !member?.deletedAt
    && !['inactive', 'disabled', 'deleted', 'deactivated'].includes(status);
}

export default function Team({
  person,
  currentUser, // Supplies role and ownership data for member task delete controls.
  members = [],
  tasks = [],
  canManageMember = false,
  profileError,
  onBackToTeam,
  onProfileImageChange,
  onNewTask,
  onNewProject,
  onDeleteMember,
  onUpdateMember,
  onEditTask,
  onDeleteTask,
}) {
  const isTeamLead = isTeamLeadUser(currentUser);
  const currentUserName = getMemberName(currentUser);
  const profilePerson = !isTeamLead && currentUser ? currentUserName || person : person;
  const normalizedPerson = normalizePersonName(profilePerson);
  const member = members.find((candidate) => (
    normalizePersonName(getMemberName(candidate)) === normalizedPerson
  )) || (!isTeamLead && currentUser ? currentUser : null);
  const memberId = member?.id; // Reads the viewed member's id for profile ownership.
  const currentUserId = currentUser?.id; // Reads the signed-in user's id for profile ownership.
  const idsMatch = memberId != null && currentUserId != null // Avoids treating missing profile ids as equal.
    && Number.isFinite(Number(memberId)) && Number.isFinite(Number(currentUserId)) // Requires numeric ids before comparison.
    && Number(memberId) === Number(currentUserId); // Matches ids with different JSON types.
  const namesMatch = normalizedPerson !== '' // Requires a resolved member name.
    && normalizedPerson === normalizePersonName(currentUserName); // Supports profile ownership when only names match.
  const isOwnProfile = idsMatch || namesMatch; // Recognizes the active user's own profile by id or name.
  function canEditMemberTask(task) { // Shares the card, modal, and save permission check.
    return isTeamLead || (isOwnProfile && isTaskOwner(task, currentUser)); // Allows leads or profile owners matching task id or assignee name.
  }
  const candidateNames = Array.from(new Set([
    normalizedPerson,
    ...members.map(getMemberName).map(normalizePersonName),
  ].filter(Boolean)));
  const assignedTaskRecords = tasks.filter((task) => (
    !isTeamLead && currentUser
      ? isTaskOwner(task, currentUser)
      : (member && isTaskOwner(task, member)) || isTaskAssignedToPerson(
        task.user?.name || task.assignee?.name || task.people || getTaskDisplayDetails(task).person, // Uses backend names and legacy assignee fields.
        normalizedPerson,
        candidateNames
      )
  ));
  const deleteTaskRows = assignedTaskRecords.map((task, index) => ({
    key: String(task.id ?? task._rowKey ?? `member-task-${index}`),
    task,
  }));
  const assignmentMembersById = new Map();
  [currentUser, ...members].forEach((candidate) => {
    const candidateId = candidate?.id == null ? '' : String(candidate.id).trim();
    if (
      candidateId
      && isActiveMember(candidate)
      && (member?.id == null || candidateId !== String(member.id))
      && normalizePersonName(getMemberName(candidate)) !== normalizedPerson
      && !assignmentMembersById.has(candidateId)
    ) {
      assignmentMembersById.set(candidateId, candidate);
    }
  });
  const assignmentMembers = Array.from(assignmentMembersById.values());
  const assignmentMemberIds = new Set(assignmentMembersById.keys());
  const teamLeadAssignee = assignmentMembers.find(isTeamLeadUser);
  const defaultAssigneeId = teamLeadAssignee?.id == null ? '' : String(teamLeadAssignee.id);
  const memberTaskCountKey = member?.id == null ? null : `memberAllTimeTasks_v2_${member.id}`; // Isolates the corrected lifetime count for each member.
  const [memberAllTimeTasks, setMemberAllTimeTasks] = useState(assignedTaskRecords.length); // Starts from this member's currently assigned tasks.
  const [serverTaskRecords, setServerTaskRecords] = useState(null); // Holds task rows returned for the member's active search and filters.
  const [taskFilterError, setTaskFilterError] = useState(''); // Displays failures from member task requests.
  const taskRequestId = useRef(0); // Prevents older task responses from overwriting newer results.
  const searchDebounceTimer = useRef(null); // Tracks the 300 ms member task-search debounce timer.
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isMemberMenuOpen, setIsMemberMenuOpen] = useState(false);
  const [isMemberEditOpen, setIsMemberEditOpen] = useState(false);
  const [memberEditForm, setMemberEditForm] = useState({
    firstName: '',
    lastName: '',
    position: '',
    profileImage: '',
  });
  const [memberEditError, setMemberEditError] = useState('');
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [deleteTaskAssignments, setDeleteTaskAssignments] = useState({});
  const [selectedDeleteTaskIds, setSelectedDeleteTaskIds] = useState([]);
  const [deleteAssignmentUserId, setDeleteAssignmentUserId] = useState('');
  const [deleteMemberError, setDeleteMemberError] = useState('');
  const [isDeletingMember, setIsDeletingMember] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [editError, setEditError] = useState('');
  const [editForm, setEditForm] = useState({
    title: '',
    projectName: '',
    priority: 'Medium',
    date: '',
    time: '',
    status: 'todo',
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState({
    status: [],
    priority: [], // An empty selection means every priority is visible.
    deadlineSort: 'none',
  });
  const [draftFilters, setDraftFilters] = useState(filters);
  const selectedDeleteTaskIdSet = new Set(selectedDeleteTaskIds);
  const allDeleteTasksSelected = deleteTaskRows.length > 0
    && selectedDeleteTaskIdSet.size === deleteTaskRows.length;
  const deleteAssignmentValidationError = deleteTaskRows.some(({ task }) => task.id == null)
    ? 'Server ID-si olmayan tapşırığı yenidən təyin etmək mümkün deyil.'
    : deleteTaskRows.some(({ key }) => {
      const assigneeId = deleteTaskAssignments[key] ?? defaultAssigneeId;
      return !assignmentMemberIds.has(String(assigneeId));
    })
      ? 'Hər tapşırıq üçün aktiv işçi seçin.'
      : '';
  const canConfirmMemberDelete = !isDeletingMember && !deleteAssignmentValidationError;
  useEffect(() => { // Persists this member's maximum task count independently of other users.
    const currentCount = assignedTaskRecords.length; // Counts the member's current assigned task records.
    if (!memberTaskCountKey) { // Avoids sharing counts when the member has no database ID.
      setMemberAllTimeTasks(currentCount); // Displays the current count without persistence.
      return; // Skips localStorage without a stable member ID.
    }
    try { // Reads or updates the versioned per-member maximum.
      const savedValue = localStorage.getItem(memberTaskCountKey); // Reads the corrected key and ignores older wrong totals.
      if (savedValue === null) { // Initializes a new key from the current assigned task count.
        localStorage.setItem(memberTaskCountKey, String(currentCount)); // Stores this member's starting count.
        setMemberAllTimeTasks(currentCount); // Displays the initialized count.
        return; // Skips maximum comparison until the next task-list change.
      }
      const parsedCount = Number(savedValue); // Parses this member's previously stored count.
      const savedMax = Number.isFinite(parsedCount) && parsedCount >= 0 ? parsedCount : 0; // Uses only valid non-negative saved values.
      const nextMax = Math.max(currentCount, savedMax); // Keeps the displayed count from decreasing after deletion.
      if (currentCount > savedMax || !Number.isFinite(parsedCount) || parsedCount < 0) { // Writes new or repaired maximum values.
        localStorage.setItem(memberTaskCountKey, String(nextMax)); // Persists this member's latest maximum.
      }
      setMemberAllTimeTasks(nextMax); // Displays the greater current or saved count.
    } catch (storageError) { // Handles browsers where localStorage is unavailable.
      console.error('Üzvün all-time tapşırıq sayını localStorage-da yeniləmək mümkün olmadı.', storageError); // Reports storage failures.
      setMemberAllTimeTasks((savedMax) => Math.max(savedMax, currentCount)); // Preserves the maximum for this page session.
    }
  }, [memberTaskCountKey, assignedTaskRecords.length]); // Rechecks when the member or assigned task count changes.

  async function loadMemberTasks(search = searchTerm, nextFilters = filters) { // Sends current member search and filter values to Laravel.
    const taskUserId = member?.id ?? (!isTeamLead ? currentUser?.id : null);
    if (taskUserId == null) { // Requires a database member id for the member-scoped endpoint.
      setTaskFilterError('Üzvün server ID-si tapılmadı; tapşırıqları axtarmaq mümkün olmadı.'); // Reports why a scoped request cannot run.
      return; // Avoids issuing a request that could return unrelated task rows.
    }
    const requestId = taskRequestId.current + 1; // Creates a unique id for this request.
    taskRequestId.current = requestId; // Marks this request as the newest task request.
    try { // Captures API errors for the task page alert.
      const results = await getTasks({ // Retrieves task rows scoped to this member.
        user_id: taskUserId, // Sends the member database id.
        search, // Sends the task-name search text.
        status: nextFilters.status, // Sends selected task statuses.
        priority: nextFilters.priority, // Sends selected task priorities.
        sort_deadline: nextFilters.deadlineSort === 'ascending' ? 'asc' : nextFilters.deadlineSort === 'descending' ? 'desc' : 'none', // Converts the selected deadline order to asc/desc.
      });
      if (requestId !== taskRequestId.current) return; // Ignores a stale response if a newer query has started.
      setServerTaskRecords(isTeamLead || !currentUser ? results : results.filter((task) => isTaskOwner(task, currentUser))); // Prevents employee queries returning another user's task.
      setTaskFilterError(''); // Clears previous request errors after success.
    } catch (requestError) { // Keeps existing rows and reports the failed API request.
      if (requestId === taskRequestId.current) setTaskFilterError(requestError.message || 'Tapşırıqları yükləmək mümkün olmadı.'); // Shows only the newest request error.
    }
  }

  const assignedTasks = (serverTaskRecords ?? assignedTaskRecords).map((task, index) => { // Maps the backend rows without filtering or sorting them again.
    const details = getTaskDisplayDetails(task);
    const id = task.id ?? task._rowKey ?? `team-task-${index}`;
    const priority = task.priority;
    const normalizedPriority = String(priority || '').toLowerCase();
    const statusCategory = getTaskFilterStatus(task);

    return {
      id,
      record: task,
      title: task.title || 'Untitled task',
      project: task.project?.name || '',
      status: statusCategory === 'todo'
        ? 'To Do'
        : statusCategory === 'done'
          ? 'Done'
          : 'In progress',
      statusCategory,
      priority: priority ? String(priority) : '',
      priorityCategory: priority
        ? ['high', 'urgent', 'medium', 'low'].includes(normalizedPriority)
          ? normalizedPriority
          : 'medium'
        : '',
      date: details.date,
      time: details.time,
    };
  });
  const filteredTasks = assignedTasks; // Displays backend rows directly without browser-side filtering or sorting.
  const activeFilterCount = [
    filters.status.length > 0,
    filters.priority.length > 0, // Counts priority choices as one active filter.
    filters.deadlineSort !== 'none',
  ].filter(Boolean).length;
  const originalEditDate = editingTask
    ? getDateInputValue(getTaskDisplayDetails(editingTask).date)
    : '';
  const isEditDateInvalid = Boolean(
    editingTask
    && isDateBeforeToday(editForm.date)
    && editForm.date !== originalEditDate
  );

  useEffect(() => {
    if (searchDebounceTimer.current) window.clearTimeout(searchDebounceTimer.current); // Cancels a pending search for the previous profile.
    taskRequestId.current += 1; // Invalidates any response started for the previous profile.
    setServerTaskRecords(null); // Restores this member's initial assigned rows.
    setTaskFilterError(''); // Clears errors belonging to the previous member.
    setIsFilterOpen(false);
    setIsMemberMenuOpen(false);
    setIsMemberEditOpen(false);
    setIsDeleteConfirmOpen(false);
    setMemberEditError('');
    setSearchTerm('');
    const defaultFilters = { status: [], priority: [], deadlineSort: 'none' }; // Clears all selection arrays for the next member.
    setFilters(defaultFilters);
    setDraftFilters(defaultFilters);
  }, [profilePerson]);

  useEffect(() => () => { // Cancels pending member searches when changing pages or members.
    if (searchDebounceTimer.current) window.clearTimeout(searchDebounceTimer.current); // Prevents stale delayed task requests.
  }, []);

  useEffect(() => {
    if (!isMemberMenuOpen && !isMemberEditOpen && !isDeleteConfirmOpen) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setIsMemberMenuOpen(false);
        setIsMemberEditOpen(false);
        setIsDeleteConfirmOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMemberMenuOpen, isMemberEditOpen, isDeleteConfirmOpen]);

  useEffect(() => {
    if (!isFilterOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape') setIsFilterOpen(false);
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFilterOpen]);

  useEffect(() => {
    if (!editingTask) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape') setEditingTask(null);
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingTask]);

  function openTaskEditor(task) {
    if (!canEditMemberTask(task)) return; // Prevents opening an edit modal without task permission.
    const details = getTaskDisplayDetails(task);
    const rawPriority = String(task.priority ?? 'Medium').toLowerCase();
    const priority = ['high', 'urgent', 'medium', 'low']
      .find((candidate) => candidate === rawPriority);
    setEditingTask(task);
    setEditForm({
      title: task.title || '',
      projectName: task.project?.name || '',
      priority: priority
        ? priority.charAt(0).toUpperCase() + priority.slice(1)
        : 'Medium',
      date: getDateInputValue(details.date),
      time: getTimeInputValue(details.time),
      status: getTaskFilterStatus(task),
    });
    setEditError('');
  }

  function saveTaskEdit(event) {
    event.preventDefault();
    if (!editingTask || !canEditMemberTask(editingTask)) { // Rechecks permission before saving.
      setEditError('You are not allowed to edit this task.'); // Explains why the task cannot be saved.
      return; // Blocks an unauthorized task update.
    }
    const title = editForm.title.trim();
    if (!title) {
      setEditError('Task title is required.');
      return;
    }
    if (isEditDateInvalid) return;

    onEditTask?.(editingTask.id ?? editingTask._rowKey, { // Sends only fields the active role may change.
      title: isTeamLead ? title : editingTask.title, // Keeps task name locked for ordinary owners.
      projectName: isTeamLead ? editForm.projectName.trim() : editingTask.project?.name ?? editingTask.projectName ?? editForm.projectName, // Keeps project locked for ordinary owners.
      priority: isTeamLead ? editForm.priority : editingTask.priority ?? editForm.priority, // Keeps priority locked for ordinary owners.
      due_date: isTeamLead ? editForm.date : editingTask.due_date ?? editingTask.deadline ?? editForm.date, // Keeps date locked for ordinary owners.
      status: editForm.status, // Allows owners and leads to update status.
    });
    setEditingTask(null);
    setEditError('');
  }

  function openFilters() {
    setDraftFilters({
      ...filters,
      status: [...filters.status],
      priority: [...filters.priority], // Copies applied priorities into the modal draft.
    });
    setIsFilterOpen(true);
  }

  function handleSearchTermChange(value) { // Sends each typed task-name query to the backend.
    setSearchTerm(value); // Keeps the input synchronized with the user's text.
    if (searchDebounceTimer.current) window.clearTimeout(searchDebounceTimer.current); // Restarts the debounce on each keystroke.
    searchDebounceTimer.current = window.setTimeout(() => { // Waits for 300 ms without typing before searching.
      loadMemberTasks(value, filters); // Requests this member's rows with the active filters.
      searchDebounceTimer.current = null; // Marks this debounce as completed.
    }, 300); // Uses the requested 300 ms debounce.
  }

  function resetFilters() {
    setDraftFilters({ status: [], priority: [], deadlineSort: 'none' }); // Clears statuses and priorities for the reset action.
  }

  function applyFilters() {
    if (searchDebounceTimer.current) window.clearTimeout(searchDebounceTimer.current); // Prevents a prior search from using stale filters.
    const appliedFilters = { // Copies the draft values that will be sent to the backend.
      ...draftFilters,
      status: [...draftFilters.status],
      priority: [...draftFilters.priority], // Applies a separate copy of the selected priorities.
    };
    setFilters(appliedFilters); // Updates the active filter indicators and modal state.
    loadMemberTasks(searchTerm, appliedFilters); // Reloads member tasks from Laravel with the applied filters.
    setIsFilterOpen(false);
  }

  function openMemberDeleteConfirmation() {
    const initialAssignments = {};
    deleteTaskRows.forEach(({ key }) => {
      initialAssignments[key] = defaultAssigneeId;
    });
    setDeleteTaskAssignments(initialAssignments);
    setSelectedDeleteTaskIds([]);
    setDeleteAssignmentUserId(defaultAssigneeId);
    setDeleteMemberError('');
    setIsDeletingMember(false);
    setIsDeleteConfirmOpen(true);
  }

  function toggleAllDeleteTasks() {
    setSelectedDeleteTaskIds(allDeleteTasksSelected
      ? []
      : deleteTaskRows.map(({ key }) => key));
  }

  function toggleDeleteTask(taskKey) {
    setSelectedDeleteTaskIds((selectedIds) => (
      selectedIds.includes(taskKey)
        ? selectedIds.filter((selectedId) => selectedId !== taskKey)
        : [...selectedIds, taskKey]
    ));
  }

  function assignSelectedDeleteTasks() {
    if (!selectedDeleteTaskIds.length || !deleteAssignmentUserId) return;
    setDeleteTaskAssignments((assignments) => {
      const updatedAssignments = { ...assignments };
      selectedDeleteTaskIds.forEach((taskKey) => {
        updatedAssignments[taskKey] = deleteAssignmentUserId;
      });
      return updatedAssignments;
    });
    setSelectedDeleteTaskIds([]);
    setDeleteMemberError('');
  }

  function changeDeleteTaskAssignee(taskKey, assigneeId) {
    setDeleteTaskAssignments((assignments) => ({
      ...assignments,
      [taskKey]: assigneeId,
    }));
    setDeleteMemberError('');
  }

  async function confirmDeleteMember() {
    if (!canConfirmMemberDelete) {
      setDeleteMemberError(deleteAssignmentValidationError);
      return;
    }

    const taskAssignments = deleteTaskRows.map(({ task, key }) => {
      const assigneeId = deleteTaskAssignments[key] ?? defaultAssigneeId;
      const assignee = assignmentMembersById.get(String(assigneeId));
      return { task_id: task.id, new_user_id: assignee.id };
    });

    setIsDeletingMember(true);
    setDeleteMemberError('');
    try {
      const deletionSucceeded = await onDeleteMember?.(person, taskAssignments);
      if (deletionSucceeded !== false) {
        setIsDeleteConfirmOpen(false);
        setIsMemberMenuOpen(false);
      } else {
        setDeleteMemberError('İşçini silmək mümkün olmadı. Yenidən cəhd edin.');
      }
    } catch (deleteError) {
      setDeleteMemberError(deleteError.message || 'İşçini silmək mümkün olmadı.');
    } finally {
      setIsDeletingMember(false);
    }
  }

  function openMemberEditor() {
    const [firstName, ...lastNameParts] = person.trim().split(/\s+/);
    setMemberEditForm({
      firstName: member?.firstName || firstName || '',
      lastName: member?.lastName || lastNameParts.join(' '),
      position: member?.position || '',
      profileImage: member?.profileImage || '',
    });
    setMemberEditError('');
    setIsMemberMenuOpen(false);
    setIsMemberEditOpen(true);
  }

  function handleMemberPhotoChange(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setMemberEditError('Choose an image file for the profile photo.');
      return;
    }
    if (file.size > 1024 * 1024) {
      setMemberEditError('The profile photo must be 1 MB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => setMemberEditError('The selected profile photo could not be read.');
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setMemberEditError('The selected profile photo could not be read.');
        return;
      }

      setMemberEditForm((current) => ({ ...current, profileImage: reader.result }));
      setMemberEditError('');
    };

    try {
      reader.readAsDataURL(file);
    } catch (readError) {
      setMemberEditError(readError.message || 'The selected profile photo could not be read.');
    }
  }

  async function saveMemberEdit(event) {
    event.preventDefault();
    const firstName = memberEditForm.firstName.trim();
    const lastName = memberEditForm.lastName.trim();
    if (!firstName || !lastName) {
      setMemberEditError('First name and last name are required.');
      return;
    }

    const updatedName = `${firstName} ${lastName}`;
    const hasDuplicateName = members.some((candidate) => (
      getMemberName(candidate).toLowerCase() !== normalizedPerson
      && getMemberName(candidate).toLowerCase() === updatedName.toLowerCase()
    ));
    if (hasDuplicateName) {
      setMemberEditError('A team member with this name already exists.');
      return;
    }

    try {
      const updateSucceeded = await onUpdateMember?.(person, {
        ...memberEditForm,
        firstName,
        lastName,
        position: memberEditForm.position.trim(),
      });
      if (updateSucceeded === false) {
        setMemberEditError('Üzv məlumatlarını yeniləmək mümkün olmadı.');
        return;
      }
    } catch (updateError) {
      setMemberEditError(updateError.message || 'Üzv məlumatlarını yeniləmək mümkün olmadı.');
      return;
    }

    setIsMemberEditOpen(false);
    setMemberEditError('');
  }

  const taskStats = assignedTaskRecords.reduce((stats, task) => {
    const category = getTaskCategory(task);
    if (category === 'todo') stats.todo += 1;
    if (category === 'completed') stats.completed += 1;
    if (category === 'in-progress') stats.inProgress += 1;
    return stats;
  }, {
    total: memberAllTimeTasks, // Uses the per-member locally persisted maximum.
    todo: 0,
    inProgress: 0,
    completed: 0,
  });

  return (
    <TeamDesign
      person={profilePerson}
      memberId={memberId}
      currentUser={currentUser}
      isTeamLead={isTeamLead} // Passes the Team Lead permission to the task UI.
      canEditMemberTask={canEditMemberTask} // Shares task ownership checks with each task card.
      position={member?.position || ''}
      role={member?.role || member?.user_role || ''}
      email={member?.email || currentUser?.email || ''}
      tasks={tasks}
      canManageMember={canManageMember}
      profileImage={member?.profileImage || currentUser?.profileImage || currentUser?.profile_image || ''}
      profileError={taskFilterError || profileError /* Exposes a task query failure in the member detail page. */}
      onBackToTeam={onBackToTeam}
      onProfileImageChange={onProfileImageChange}
      onNewTask={onNewTask}
      onNewProject={onNewProject}
      isMemberMenuOpen={isMemberMenuOpen}
      onToggleMemberMenu={() => setIsMemberMenuOpen((isOpen) => !isOpen)}
      onEditMember={openMemberEditor}
      isMemberEditOpen={isMemberEditOpen}
      memberEditForm={memberEditForm}
      setMemberEditForm={setMemberEditForm}
      memberPositions={TEAM_POSITIONS}
      memberEditError={memberEditError}
      onMemberPhotoChange={handleMemberPhotoChange}
      onCloseMemberEdit={() => setIsMemberEditOpen(false)}
      onSaveMemberEdit={saveMemberEdit}
      onDeleteMember={() => {
        setIsMemberMenuOpen(false);
        openMemberDeleteConfirmation();
      }}
      isDeleteConfirmOpen={isDeleteConfirmOpen}
      deleteTasks={deleteTaskRows.map(({ task, key }) => ({
        id: key,
        title: String(task.title || 'Untitled task'),
        reassignToId: String(deleteTaskAssignments[key] ?? defaultAssigneeId),
      }))}
      deleteAssignees={assignmentMembers.map((candidate) => ({
        id: String(candidate.id),
        name: getMemberName(candidate),
        position: candidate.position || '',
      }))}
      selectedDeleteTaskIds={selectedDeleteTaskIds}
      allDeleteTasksSelected={allDeleteTasksSelected}
      deleteAssignmentUserId={deleteAssignmentUserId}
      deleteMemberError={deleteMemberError}
      deleteAssignmentValidationError={deleteAssignmentValidationError}
      isDeletingMember={isDeletingMember}
      canConfirmMemberDelete={canConfirmMemberDelete}
      onDeleteAssignmentUserChange={setDeleteAssignmentUserId}
      onDeleteTaskAssigneeChange={changeDeleteTaskAssignee}
      onToggleAllDeleteTasks={toggleAllDeleteTasks}
      onToggleDeleteTask={toggleDeleteTask}
      onAssignSelectedDeleteTasks={assignSelectedDeleteTasks}
      onCancelDeleteMember={() => setIsDeleteConfirmOpen(false)}
      onConfirmDeleteMember={confirmDeleteMember}
      onEditTask={openTaskEditor}
      onDeleteTask={onDeleteTask}
      editingTask={editingTask}
      editForm={editForm}
      isEditDateInvalid={isEditDateInvalid}
      minimumDate={getTodayDateInputValue()}
      setEditForm={setEditForm}
      editError={editError}
      onCloseEdit={() => setEditingTask(null)}
      onSaveEdit={saveTaskEdit}
      searchTerm={searchTerm}
      setSearchTerm={handleSearchTermChange /* Routes task-name input changes through the backend request. */}
      taskStats={taskStats}
      hasAssignedTasks={assignedTaskRecords.length > 0}
      visibleTasks={filteredTasks}
      isFilterOpen={isFilterOpen}
      activeFilterCount={activeFilterCount}
      draftFilters={draftFilters}
      setDraftFilters={setDraftFilters}
      onOpenFilters={openFilters}
      onCloseFilters={() => setIsFilterOpen(false)}
      onResetFilters={resetFilters}
      onApplyFilters={applyFilters}
    />
  );
}
