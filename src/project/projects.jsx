import './projects.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import ProjectDesign from './projectdizayn';
import { getTaskDisplayDetails } from '../myTasks/taskDisplayDetails';
import { isTaskOwner, isTeamLeadUser } from '../myTasks/taskPermissions';
import PeoplePicker from '../myTasks/PeoplePicker';
import { getTodayDateInputValue, isDateBeforeToday } from '../dateUtils';
import { getProjectActivities, getTasks } from '../api'; // Loads all project tasks and their activity history.

const columns = [
  { status: 'todo', title: 'To Do' },
  { status: 'in-progress', title: 'In Progress' },
  { status: 'done', title: 'Done' },
];

function getTaskStatus(task) {
  const status = String(task.status || '').toLowerCase().replace(/[\s_]+/g, '-');

  if (status === 'todo' || status === 'to-do') return 'todo';
  if (status === 'inprogress' || status === 'in-progress') return 'in-progress';
  if (status === 'done' || status === 'complete' || status === 'completed') return 'done';

  return task.completed ? 'done' : 'in-progress';
}

function getTaskId(task, index) {
  return task.id ?? task._rowKey ?? `task-${index}`;
}

function getTaskPriority(task) {
  const priority = task.priority;
  if (typeof priority === 'string' && priority.trim()) {
    return priority.trim();
  }

  return 'Medium';
}

function getPriorityClass(priority) {
  const normalizedPriority = priority.toLowerCase();
  if (normalizedPriority === 'high' || normalizedPriority === 'urgent') return 'high';
  if (normalizedPriority === 'medium') return 'medium';
  return 'low';
}

function getDateInputValue(value) {
  if (!value) return '';
  const datePart = String(value).match(/^\d{4}-\d{2}-\d{2}/);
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

function getTaskNotes(notes) {
  if (Array.isArray(notes)) {
    return notes
      .map((note, index) => (
        typeof note === 'string'
          ? { id: `legacy-note-${index}`, text: note }
          : note && typeof (note.text ?? note.note ?? note.content ?? note.description) === 'string'
            ? {
              ...note,
              id: note.id ?? `legacy-note-${index}`,
              text: note.text ?? note.note ?? note.content ?? note.description,
            }
            : null
      ))
      .filter((note) => note && note.text.trim());
  }

  if (typeof notes !== 'string' || !notes.trim()) return [];
  try {
    const parsedNotes = JSON.parse(notes);
    if (Array.isArray(parsedNotes)) return getTaskNotes(parsedNotes);
    if (parsedNotes && typeof parsedNotes === 'object') return getTaskNotes([parsedNotes]);
    if (typeof parsedNotes === 'string' && parsedNotes !== notes) return getTaskNotes(parsedNotes);
  } catch {
    // Treat plain text as a single legacy note.
  }
  return [{ id: 'legacy-note', text: notes }];
}

function normalizeActivity(activity, index, tasks) {
  const taskId = activity.task_id ?? activity.taskId ?? activity.task?.id;
  const task = activity.task ?? tasks.find((candidate) => (
    taskId != null && String(candidate.id) === String(taskId)
  ));
  return {
    id: activity.id ?? `${taskId ?? 'activity'}-${activity.changed_at ?? activity.created_at ?? index}`,
    description: activity.description ?? activity.text ?? activity.message ?? '', // Displays whichever activity text field the backend supplies.
    taskTitle: activity.task_title ?? activity.taskTitle ?? task?.title ?? 'Untitled task',
    actorName: activity.user?.name ?? activity.user_name ?? activity.userName ?? activity.changed_by?.name ?? activity.changed_by ?? activity.actor?.name ?? activity.actor_name ?? activity.employee?.name ?? activity.employee_name ?? '', // Resolves the employee name from common activity payload fields.
    fromStatus: activity.from_status ?? activity.fromStatus ?? activity.old_status ?? activity.status_old ?? activity.previous_status ?? '',
    toStatus: activity.to_status ?? activity.toStatus ?? activity.new_status ?? activity.status_new ?? activity.status ?? '',
    changedAt: activity.created_at ?? activity.changed_at ?? activity.changedAt ?? activity.activity_date ?? activity.date ?? activity.createdAt ?? activity.updated_at ?? '', // Prefers the backend creation timestamp for activity rows.
  };
}

function formatDeadline(value) {
  if (!value) return 'Set deadline';
  const inputValue = getDateInputValue(value);
  if (!inputValue) return 'Set deadline';

  const date = new Date(`${inputValue}T12:00:00`);
  const today = new Date();
  const isToday = date.getFullYear() === today.getFullYear()
    && date.getMonth() === today.getMonth()
    && date.getDate() === today.getDate();
  const label = isToday
    ? 'Today'
    : date.toLocaleDateString(undefined, { weekday: 'long' });

  return `${label}, ${date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
}

function Projects({
  tasks = [],
  users = [],
  projects = [],
  currentUserId,
  currentUser, // Provides the active user's role and identity for task permissions.
  onMarkNotificationsRead,
  error,
  taskToOpen,
  onTaskOpenHandled,
  people = [],
  onNewTask,
  onUpdateTaskStatus,
  onDeleteTask,
  onEditTask,
  onOpenProfile,
  profileImage,
  profileName = 'Esther Howard',
}) {
  const isTeamLead = isTeamLeadUser(currentUser); // Uses the shared Team Lead permission rule.
  const [searchTerm, setSearchTerm] = useState('');
  const [boardTasks, setBoardTasks] = useState(null); // Holds only the backend results for the current Board search.
  const [boardSearchLoading, setBoardSearchLoading] = useState(false); // Tracks the debounced Board search request.
  const [boardSearchError, setBoardSearchError] = useState(''); // Shows backend search failures to the user.
  const [activeView, setActiveView] = useState('board');
  const [projectActivities, setProjectActivities] = useState([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState('');
  const activityRequestId = useRef(0);
  const boardSearchRequestId = useRef(0); // Prevents stale Board search responses replacing current results.
  const activityTasksRef = useRef(tasks); // Keeps activity title fallback data current without refetch loops.
  const projectTaskRequestId = useRef(0); // Prevents stale project-task responses replacing newer data.
  const attachmentReadId = useRef(0); // Invalidates pending image reads when the modal session changes.
  const pendingAttachmentReadCount = useRef(0); // Tracks FileReader work so Save cannot race an unfinished selection.
  const [projectTaskCache, setProjectTaskCache] = useState({ projectId: null, tasks: [] }); // Stores project-scoped tasks for Files.
  const [projectTasksError, setProjectTasksError] = useState(''); // Exposes project task refresh failures.
  const [editingTask, setEditingTask] = useState(null);
  const [pendingAttachments, setPendingAttachments] = useState([]); // Holds only images selected during this modal session.
  const [noteInput, setNoteInput] = useState(''); // Holds only the unsaved note text.
  const [isReadingAttachments, setIsReadingAttachments] = useState(false); // Tracks Base64 conversion before submission.
  const [isSaving, setIsSaving] = useState(false); // Prevents duplicate updates while a PUT is pending.
  const [editForm, setEditForm] = useState({
    title: '',
    people: '',
    priority: 'Medium',
    deadline: '',
    time: '',
    status: 'in-progress',
    notes: '',
  });
  const [editError, setEditError] = useState('');
  const availablePeople = tasks.reduce((existingPeople, task, index) => {
    const details = getTaskDisplayDetails(task, index);
    const person = task.user || details.defaults.people;
    const name = typeof person === 'string' ? person : person?.name;

    if (name && !existingPeople.some((candidate) => candidate.name.toLowerCase() === name.toLowerCase())) {
      existingPeople.push({ name, value: person });
    }

    return existingPeople;
  }, []);
  users.forEach((user) => {
    const name = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
    if (name && !availablePeople.some((candidate) => candidate.name.toLowerCase() === name.toLowerCase())) {
      availablePeople.push({ name, value: user });
    }
  });
  people.forEach((name) => {
    if (!availablePeople.some((person) => person.name.toLowerCase() === name.toLowerCase())) {
      availablePeople.push({ name, value: name });
    }
  });
  const projectId = projects[0]?.id;
  const boardTaskSource = searchTerm.trim() ? boardTasks ?? [] : tasks;

  function handleSearchTermChange(nextSearchTerm) { // Updates the input while clearing stale Board results.
    setSearchTerm(nextSearchTerm); // Keeps the header input and Activity filter in sync.
    setBoardTasks(null); // Prevents results for an older query from remaining on the Board.
    setBoardSearchError(''); // Clears an error when the user starts a new query.
    setBoardSearchLoading(false); // Resets loading during the debounce delay.
  } // Ends the shared search input handler.

  useEffect(() => { // Sends debounced Board searches to the project tasks endpoint.
    if (activeView !== 'board') { // Leaves Activity and Files search behavior unchanged.
      setBoardSearchLoading(false); // Hides Board search progress while another tab is open.
      return undefined; // Skips Board API calls outside the Board view.
    } // Ends the non-Board guard.
    const normalizedSearch = searchTerm.trim(); // Trims whitespace before making a backend request.
    if (!normalizedSearch) { // Restores the original Board when the search is cleared.
      setBoardTasks(null); // Selects the unfiltered prop tasks again.
      setBoardSearchError(''); // Clears errors from the previous search.
      setBoardSearchLoading(false); // Resets the loading state.
      return undefined; // Skips an unnecessary empty-search request.
    } // Ends the empty-search reset.
    if (projectId == null) { // Avoids sending a project-scoped request without an id.
      setBoardTasks([]); // Prevents local task filtering from acting as a search fallback.
      setBoardSearchError('Project ID is unavailable, so tasks could not be searched.'); // Reports the missing project scope.
      setBoardSearchLoading(false); // Keeps the loading state accurate.
      return undefined; // Stops before constructing an invalid request.
    } // Ends the missing-project guard.
    const controller = new AbortController(); // Cancels the request when the query changes.
    const requestId = ++boardSearchRequestId.current; // Identifies this search response.
    setBoardTasks(null); // Clears results while the current request is pending.
    setBoardSearchError(''); // Clears any error from an earlier request.
    const timeoutId = setTimeout(async () => { // Waits briefly before querying the backend.
      setBoardSearchLoading(true); // Announces that the debounced request has started.
      try { // Handles and displays API failures explicitly.
        const records = await getTasks({ project_id: projectId, search: normalizedSearch, signal: controller.signal }); // Searches within this project on the backend.
        if (requestId !== boardSearchRequestId.current) return; // Ignores a stale response for an older query.
        setBoardTasks(records); // Uses backend results as the Board's searched task source.
      } catch (loadError) { // Reports a failed request instead of silently using client filtering.
        if (controller.signal.aborted || requestId !== boardSearchRequestId.current) return; // Ignores expected cancellation and stale failures.
        setBoardTasks([]); // Clears outdated results after a failed search.
        setBoardSearchError(loadError.message || 'Tasks could not be searched.'); // Makes the API failure visible.
      } finally { // Resets loading only for the latest request.
        if (requestId === boardSearchRequestId.current) setBoardSearchLoading(false); // Keeps newer requests from being marked complete early.
      } // Ends the request handling.
    }, 300); // Debounces typing to avoid a request for every keystroke.
    return () => { // Cancels pending work when the query or project changes.
      clearTimeout(timeoutId); // Stops a request that has not started yet.
      controller.abort(); // Cancels an in-flight fetch when supported.
      if (requestId === boardSearchRequestId.current) boardSearchRequestId.current += 1; // Invalidates the canceled response.
    }; // Ends search cleanup.
  }, [activeView, projectId, searchTerm]); // Runs for Board queries, view changes, and project changes.

  useEffect(() => { // Updates the task snapshot used to normalize activity entries.
    activityTasksRef.current = tasks; // Keeps activity display data aligned with the latest task state.
  }, [tasks]); // Tracks global task refreshes.

  const loadProjectTasks = useCallback(async () => { // Fetches every task assigned to this project.
    if (projectId == null) return; // Waits for the project id to be available.
    const requestId = ++projectTaskRequestId.current; // Identifies this project task request.
    try {
      const records = await getTasks({ project_id: projectId }); // Requests project tasks without a user filter.
      if (requestId !== projectTaskRequestId.current) return; // Ignores stale responses from another refresh.
      setProjectTaskCache({ projectId, tasks: records }); // Updates the task source used by Files.
      setProjectTasksError(''); // Clears an earlier refresh error.
    } catch (loadError) {
      if (requestId === projectTaskRequestId.current) { // Reports only the latest request failure.
        setProjectTasksError(loadError.message || 'Project tasks could not be refreshed.'); // Keeps task refresh errors visible.
      }
    }
  }, [projectId]); // Reloads project tasks when the selected project changes.

  const loadActivities = useCallback(async (showActivityTab = false) => { // Loads the complete activity history for this project.
    if (showActivityTab) setActiveView('activity');
    setActivityError('');
    if (projectId == null) {
      setProjectActivities([]);
      setActivityError('Project ID is unavailable, so activity could not be loaded.');
      return;
    }

    const requestId = ++activityRequestId.current;
    setActivityLoading(true);
    try {
      const records = await getProjectActivities(projectId);
      console.log('Project activities API response:', records);
      if (requestId !== activityRequestId.current) return;
      setProjectActivities(records
        .filter((activity) => activity && typeof activity === 'object')
        .filter((activity) => {
          if (isTeamLeadUser(currentUser)) return true;
          const taskId = activity.task_id ?? activity.taskId ?? activity.task?.id;
          const task = activity.task ?? activityTasksRef.current.find((candidate) => (
            taskId != null && String(candidate.id) === String(taskId)
          ));
          return task ? isTaskOwner(task, currentUser) : false;
        })
        .map((activity, index) => normalizeActivity(activity, index, activityTasksRef.current))); // Uses all team tasks without filtering by current user.
    } catch (loadError) {
      if (requestId !== activityRequestId.current) return;
      setProjectActivities([]);
      setActivityError(loadError.message || 'Project activity could not be loaded.');
    } finally {
      if (requestId === activityRequestId.current) setActivityLoading(false);
    }
  }, [projectId, currentUser]); // Keeps activity requests scoped to project and active user.

  useEffect(() => { // Loads activity history whenever the project page receives its project.
    if (projectId != null) { // Waits until the active project is known.
      loadProjectTasks(); // Loads every task for the Files tab.
      loadActivities(false); // Fetches all project activity without filtering by user.
    }
  }, [loadActivities, loadProjectTasks, projectId]); // Loads both tabs' data for each active project.

  function openActivity() {
    return loadActivities(true);
  }
  function handleTaskDragStart(event, task, index) {
    const canDragTask = isTeamLead || isTaskOwner(task, currentUser); // Allows leads and owners matched by id or name to start dragging.
    if (!canDragTask) { // Rejects a drag event for someone else's task.
      event.preventDefault(); // Stops the browser from starting the unauthorized drag.
      return; // Skips writing the task id to the data transfer.
    }
    event.dataTransfer.setData('text/plain', String(getTaskId(task, index)));
    event.dataTransfer.effectAllowed = 'move';
  }

  function handleColumnDragOver(event) {
    const draggedTaskId = event.dataTransfer.getData('text/plain'); // Reads the dragged card id before permitting a drop.
    const draggedTask = tasks.find((task, index) => String(getTaskId(task, index)) === draggedTaskId); // Resolves the card's owner.
    if (draggedTask && !(isTeamLead || isTaskOwner(draggedTask, currentUser))) { // Rejects hovering a teammate's task over a column.
      event.dataTransfer.dropEffect = 'none'; // Shows that the drop is unavailable.
      return; // Prevents the column from accepting this drag.
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }

  async function handleColumnDrop(event, newStatus) {
    event.preventDefault();
    const draggedTaskId = event.dataTransfer.getData('text/plain');
    const task = tasks.find(
      (candidate, index) => String(getTaskId(candidate, index)) === draggedTaskId
    );

    if (!task) return; // Ignores drops without a matching task.
    const canDragTask = isTeamLead || isTaskOwner(task, currentUser); // Rechecks ownership by id or name before changing status.
    if (!canDragTask) return; // Blocks forged or stale drops for another user's task.
    if (getTaskStatus(task) !== newStatus) {
      const updateSucceeded = await onUpdateTaskStatus?.(getTaskId(task, tasks.indexOf(task)), newStatus, projectId, task); // Sends the task row for reliable resolution before the status PUT.
      if (updateSucceeded) await Promise.all([loadProjectTasks(), loadActivities()]); // Refreshes task files and activity after a status PUT.
    }
  }

  function getColumnTasks(status) {
    return boardTaskSource.filter((task) => getTaskStatus(task) === status); // Shows every task that matches the current Board search.
  }

  function getColumnTaskCount(status) {
    return boardTaskSource.filter((task) => getTaskStatus(task) === status).length;
  }

  const openEditModal = useCallback((task) => {
    attachmentReadId.current += 1; // Starts a fresh attachment selection session.
    pendingAttachmentReadCount.current = 0; // Resets pending reads for the new modal session.
    setEditingTask(task);
    const index = tasks.indexOf(task);
    const details = getTaskDisplayDetails(task, index);
    setEditForm({
      title: task.title || '',
      people: details.person,
      priority: getTaskPriority(task),
      deadline: getDateInputValue(details.date),
      time: getTimeInputValue(details.time),
      status: getTaskStatus(task),
      notes: [...getTaskNotes(task.notes), ...getTaskNotes(task.note)], // Preserves both backend note fields when a task is reopened.
    });
    setPendingAttachments([]); // Starts the new task session without selected images.
    setNoteInput(''); // Starts the new task session without unsaved note text.
    setIsReadingAttachments(false); // Starts the new task session with no pending conversions.
    setEditError('');
  }, [tasks]);

  useEffect(() => {
    if (!taskToOpen) return;

    const taskId = taskToOpen.id ?? taskToOpen._rowKey;
    const task = tasks.find((candidate, index) => (
      candidate === taskToOpen
      || (taskId != null && getTaskId(candidate, index) === taskId)
    ));
    if (!task) return;

    openEditModal(task);
    onTaskOpenHandled?.();
  }, [onTaskOpenHandled, openEditModal, taskToOpen, tasks]);

  function closeEditModal() {
    attachmentReadId.current += 1; // Prevents pending reads from repopulating a closed modal.
    pendingAttachmentReadCount.current = 0; // Drops any unfinished reads from the closed modal.
    setEditingTask(null);
    setPendingAttachments([]); // Clears unsaved images when the modal closes.
    setNoteInput(''); // Clears unsaved note text when the modal closes.
    setIsReadingAttachments(false); // Removes the pending conversion state on close.
    setEditError('');
  }

  function handleAttachmentChange(event) {
    const files = Array.from(event.target.files || []);
    if (files.length === 0) return;

    if (files.some((file) => !file.type.startsWith('image/'))) {
      setEditError('Select an image file.');
      event.target.value = '';
      return;
    }

    if (files.some((file) => file.size > 1024 * 1024)) {
      setEditError('The image must be 1 MB or smaller.');
      event.target.value = '';
      return;
    }

    const readSessionId = attachmentReadId.current; // Ties image reads to the active modal session.
    pendingAttachmentReadCount.current += 1; // Tracks this file-selection conversion batch.
    setIsReadingAttachments(true); // Prevents saving before Base64 conversion completes.
    event.target.value = '';
    Promise.all(files.map((file) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read the selected image.'));
      reader.onload = () => {
        if (typeof reader.result !== 'string') {
          reject(new Error('Could not read the selected image.'));
          return;
        }

        resolve({ // Stores the image data with uploader attribution.
          name: file.name, // Preserves the original image name.
          dataUrl: reader.result, // Persists image content for other users and page reloads.
          created_at: new Date().toISOString(), // Records the upload time for the Files card.
          uploaded_by: currentUser?.name || currentUser?.full_name || 'Unknown user', // Stores the uploader name in the requested field.
          uploaded_by_id: currentUser?.id ?? null, // Persists the image uploader's user id.
          uploaded_by_name: currentUser?.name || currentUser?.full_name || 'Unknown user', // Persists the image uploader's name.
        });
      };

      try {
        reader.readAsDataURL(file);
      } catch (readError) {
        reject(readError);
      }
    })))
      .then((attachments) => {
        if (readSessionId !== attachmentReadId.current) return; // Ignores images selected in a previous modal session.
        setPendingAttachments((current) => [...current, ...attachments]); // Appends new uploads without copying old task attachments.
        setEditError('');
      })
      .catch((readError) => {
        if (readSessionId !== attachmentReadId.current) return; // Ignores read errors from a closed modal session.
        setEditError(readError.message || 'Could not read the selected image.');
      })
      .finally(() => {
        if (readSessionId !== attachmentReadId.current) return; // Ignores stale completion after closing the modal.
        pendingAttachmentReadCount.current = Math.max(0, pendingAttachmentReadCount.current - 1); // Completes this conversion batch.
        setIsReadingAttachments(pendingAttachmentReadCount.current > 0); // Re-enables saving after all conversions finish.
      });
  }

  function handleEditSubmit(event) {
    event.preventDefault();
    if (isSaving || isReadingAttachments) return; // Blocks submission until prior saves and image reads finish.
    const isTeamLead = currentUser?.position?.toLowerCase().trim() === 'team lead'; // Allows full edits only for Team Leads.
    const isMyTask = isTaskOwner(editingTask, currentUser); // Checks ownership by either assigned id or assignee name.
    const title = editForm.title.trim();
    if (!title) {
      setEditError('Task title is required.');
      return;
    }
    if (isEditDateInvalid) return;

    const selectedPerson = availablePeople.find(
      (person) => person.name.toLowerCase() === editForm.people.trim().toLowerCase()
    );
    if (editForm.people.trim() && !selectedPerson) {
      setEditError('Select a person from the existing people list.');
      return;
    }

    const notes = [...editForm.notes]; // Preserves existing structured task shares.
    const newNote = noteInput.trim(); // Reads the separate unsaved note input.
    if (newNote || pendingAttachments.length > 0) { // Creates an image-only share when no note text was entered.
      notes.push({
        id: `note-${Date.now()}-${notes.length}`,
        text: newNote,
        created_at: new Date().toISOString(), // Provides the timestamp required for the Files note card.
        ...(pendingAttachments.length > 0 ? { attachments: [...pendingAttachments] } : {}), // Pairs only newly selected images with the note share.
        author: currentUser?.name || currentUser?.full_name || 'Unknown user', // Stores the note author in the requested field.
        author_id: currentUser?.id ?? null, // Persists the note author's user id.
        author_name: currentUser?.name || currentUser?.full_name || 'Unknown user', // Persists the note author's display name.
      });
    }

    const updates = {
      title,
      priority: editForm.priority,
      due_date: editForm.deadline,
      status: editForm.status,
      author: currentUser?.name || currentUser?.full_name || 'İstifadəçi', // Adds the active user's name to the modal update.
      user_id: selectedPerson?.value?.id ?? editingTask.user_id ?? editingTask.user?.id ?? null,
      project_id: editingTask.project_id ?? editingTask.project?.id ?? projectId ?? null,
      notes,
      note: newNote, // Sends exactly the note entered in this modal session.
      attachments: [...pendingAttachments], // Sends only this session's newly selected images, or an empty array.
    };
    if (!isTeamLead) { // Keeps ordinary users' locked task fields unchanged in the request.
      updates.title = editingTask.title; // Preserves the existing task name.
      updates.priority = editingTask.priority; // Preserves the existing priority.
      updates.due_date = editingTask.due_date ?? null; // Preserves the existing date and time.
      updates.user_id = editingTask.user_id ?? editingTask.user?.id ?? null; // Preserves the assigned user.
      updates.project_id = editingTask.project_id ?? editingTask.project?.id ?? projectId ?? null; // Preserves the project assignment.
    }
    if (!isTeamLead && !isMyTask) { // Prevents a non-owner from changing task status.
      updates.status = editingTask.status ?? getTaskStatus(editingTask); // Preserves the existing status.
    }
    const updateResult = onEditTask?.(
      getTaskId(editingTask, tasks.indexOf(editingTask)),
      updates,
      editingTask // Provides the task row if the page-level task list is filtered or stale.
    );
    if (updateResult && typeof updateResult.then === 'function') { // Waits for async PUT completion before clearing pending form state.
      setIsSaving(true); // Locks Save changes until the request resolves.
      Promise.resolve(updateResult) // Normalizes promise-like update results.
        .then(async (updateSucceeded) => { // Handles the server's update result.
          if (updateSucceeded === false) { // Retains unsaved state when the PUT failed.
            setEditError('Tapşırığı saxlamaq mümkün olmadı.'); // Shows a modal-level save error.
            return undefined; // Skips state clearing and refresh after failure.
          }
          setPendingAttachments([]); // Clears selected images immediately after a successful PUT.
          setNoteInput(''); // Clears note text immediately after a successful PUT.
          closeEditModal(); // Closes the saved task modal.
          await Promise.all([loadProjectTasks(), loadActivities()]); // Reloads project tasks and activity after the successful PUT.
          return undefined; // Completes the successful save after both refresh attempts.
        })
        .catch((saveError) => setEditError(saveError.message || 'Tapşırığı saxlamaq mümkün olmadı.')) // Keeps form data available if the request rejects.
        .finally(() => setIsSaving(false)); // Re-enables the save control after the request finishes.
      return; // Prevents closing before the PUT result is known.
    }
    if (updateResult === false) { // Keeps local form data when a synchronous save reports failure.
      setEditError('Tapşırığı saxlamaq mümkün olmadı.'); // Shows the save failure in the modal.
      return; // Skips clearing pending state after failure.
    }
    setPendingAttachments([]); // Clears newly selected images after a successful synchronous save.
    setNoteInput(''); // Clears the note after a successful synchronous save.
    closeEditModal();
  }

  const originalEditDate = editingTask
    ? getDateInputValue(getTaskDisplayDetails(editingTask).date)
    : '';
  const isEditDateInvalid = Boolean(
    editingTask
    && isDateBeforeToday(editForm.deadline)
    && editForm.deadline !== originalEditDate
  );

  return (
    <ProjectDesign
      tasks={tasks}
      projects={projects}
      projectId={projectId}
      projectTasksForFiles={projectTaskCache.projectId === projectId ? projectTaskCache.tasks : null} // Uses backend tasks for this project's Files tab.
      projectTasksError={projectTasksError} // Reports failures loading project-scoped tasks.
      currentUserId={currentUserId}
      currentUser={currentUser /* Passes delete authorization data to the board. */}
      onMarkNotificationsRead={onMarkNotificationsRead}
      error={error}
      columns={columns}
      activeView={activeView}
      setActiveView={setActiveView}
      activities={projectActivities}
      activityLoading={activityLoading}
      activityError={activityError}
      onOpenActivity={openActivity}
      onOpenProfile={onOpenProfile}
      profileImage={profileImage}
      profileName={profileName}
      searchTerm={searchTerm}
      setSearchTerm={handleSearchTermChange} // Clears stale results whenever a new term is entered.
      boardSearchLoading={boardSearchLoading} // Shows when backend search is in progress.
      boardSearchError={boardSearchError} // Shows backend search failures on the Board.
      editingTask={editingTask}
      editForm={editForm}
      minimumDate={getTodayDateInputValue()}
      isEditDateInvalid={isEditDateInvalid}
      setEditForm={setEditForm}
      pendingAttachments={pendingAttachments} // Passes only newly selected images to the modal preview.
      setPendingAttachments={setPendingAttachments} // Lets the modal remove a selected image.
      noteInput={noteInput} // Passes the unsaved note independently of task data.
      setNoteInput={setNoteInput} // Updates the unsaved note independently of task data.
      isReadingAttachments={isReadingAttachments} // Prevents submitting while selected images are still converting.
      isSaving={isSaving} // Disables repeated submissions while a PUT is pending.
      editError={editError}
      setEditError={setEditError}
      peoplePicker={(
        <PeoplePicker
          id="project-edit-people"
          value={editForm.people}
          people={availablePeople.map((person) => person.name)}
          disabled={!isTeamLead} // Prevents non-leads from reassigning tasks.
          onChange={(people) => {
            setEditForm((current) => ({ ...current, people }));
            setEditError('');
          }}
        />
      )}
      getTaskId={getTaskId}
      getTaskPriority={getTaskPriority}
      getPriorityClass={getPriorityClass}
      formatDeadline={formatDeadline}
      getColumnTasks={getColumnTasks}
      getColumnTaskCount={getColumnTaskCount}
      handleTaskDragStart={handleTaskDragStart}
      handleColumnDragOver={handleColumnDragOver}
      handleColumnDrop={handleColumnDrop}
      onNewTask={onNewTask}
      onDeleteTask={onDeleteTask}
      openEditModal={openEditModal}
      closeEditModal={closeEditModal}
      handleEditSubmit={handleEditSubmit}
      handleAttachmentChange={handleAttachmentChange}
    />
  );
}

export default Projects;
