import { useEffect, useRef, useState } from 'react'; // Adds a request token to prevent stale filter responses.
import { getTasks } from '../api'; // Loads task rows using the selected backend filters.
import MyTasksDesign from './myTaskdesign';
import { isTaskOwner, isTeamLeadUser } from './taskPermissions';
import './myTask.css';

function isTaskCompleted(task) {
  const status = String(task.status || '').toLowerCase().replace(/[\s_-]/g, '');
  return Boolean(task.completed) || status === 'done' || status === 'completed';
}

export default function MyTasks({
  tasks = [],
  currentUserId,
  currentUser, // Supplies task ownership and role information to the table.
  onMarkNotificationsRead,
  error,
  onNewTask,
  onDeleteTask,
  onUpdateTaskStatus,
  onOpenTask,
  onOpenProfile,
  profileImage,
  profileName = 'Esther Howard',
  profilePosition = 'Team Member',
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [selectedStatuses, setSelectedStatuses] = useState([]); // Stores all active task statuses.
  const [selectedPriorities, setSelectedPriorities] = useState([]); // Stores every active task priority.
  const [deadlineSort, setDeadlineSort] = useState('none');
  const [draftSelectedStatuses, setDraftSelectedStatuses] = useState([]); // Stores status choices before applying filters.
  const [draftSelectedPriorities, setDraftSelectedPriorities] = useState([]); // Stores priority choices before applying filters.
  const [draftDeadlineSort, setDraftDeadlineSort] = useState('none');
  const [serverTasks, setServerTasks] = useState(null); // Stores task rows returned for the currently applied filters.
  const [filterError, setFilterError] = useState(''); // Shows errors from filter-specific API requests.
  const filterRequestId = useRef(0); // Identifies the newest filter request so old responses cannot replace it.
  const searchDebounceTimer = useRef(null); // Tracks the 300 ms task-search debounce timer.

  const completedTaskCount = tasks.filter(isTaskCompleted).length;
  const now = new Date();
  const overdueTaskCount = tasks.filter((task) => (
    !isTaskCompleted(task)
    && new Date(task.due_date) < now
  )).length;
  const completionRate = tasks.length === 0
    ? 0
    : Math.round((completedTaskCount / tasks.length) * 100);

  const filteredTasks = serverTasks ?? tasks; // Uses backend task rows without a browser-side search filter.

  const activeFilterCount = [
    selectedStatuses.length > 0,
    selectedPriorities.length > 0,
    deadlineSort !== 'none',
  ].filter(Boolean).length;

  useEffect(() => {
    if (!isFilterModalOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape') setIsFilterModalOpen(false);
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFilterModalOpen]);

  useEffect(() => () => { // Clears any pending search when the page unmounts.
    if (searchDebounceTimer.current) window.clearTimeout(searchDebounceTimer.current); // Prevents a delayed request after leaving the page.
  }, []);

  async function loadFilteredTasks(filters) { // Requests the rows matching the submitted filter values.
    const requestId = filterRequestId.current + 1; // Creates a unique id for this request.
    filterRequestId.current = requestId; // Marks this request as the latest one.
    try { // Handles API failures so the page can show a visible error.
      const isPersonalUser = currentUser && !isTeamLeadUser(currentUser);
      const requestFilters = isPersonalUser && currentUser.id != null
        ? { ...filters, user_id: currentUser.id }
        : filters;
      const results = await getTasks(requestFilters); // Retrieves filtered rows directly from Laravel.
      if (requestId !== filterRequestId.current) return; // Ignores a response superseded by a newer request.
      setServerTasks(isPersonalUser ? results.filter((task) => isTaskOwner(task, currentUser)) : results); // Keeps employee filter results scoped to their own tasks.
      setFilterError(''); // Clears any prior filter request error after success.
    } catch (requestError) { // Preserves the existing list and surfaces the failed request.
      if (requestId === filterRequestId.current) setFilterError(requestError.message || 'Tapşırıqları yükləmək mümkün olmadı.'); // Reports the latest request failure.
    }
  }

  function resetFilters() { // Clears active and draft filters, then reloads the full task list.
    if (searchDebounceTimer.current) window.clearTimeout(searchDebounceTimer.current); // Cancels a pending search using old filters.
    setDraftSelectedStatuses([]); // Clears status choices so all statuses are shown.
    setDraftSelectedPriorities([]); // Clears priority choices so all priorities are shown.
    setDraftDeadlineSort('none'); // Clears the draft deadline order.
    setSelectedStatuses([]); // Removes applied status filters.
    setSelectedPriorities([]); // Removes applied priority filters.
    setDeadlineSort('none'); // Removes the applied deadline order.
    loadFilteredTasks(searchTerm ? { search: searchTerm } : {}); // Requests all tasks while retaining any separate active name search.
  }

  function handleSearchChange(value) { // Sends task-name searches to Laravel after a 300 ms pause.
    setSearchTerm(value); // Keeps the visible search input synchronized.
    if (searchDebounceTimer.current) window.clearTimeout(searchDebounceTimer.current); // Restarts the debounce after each keystroke.
    searchDebounceTimer.current = window.setTimeout(() => { // Waits for typing to pause before querying the database.
      loadFilteredTasks({ // Sends the query together with the currently applied filters.
        search: value, // Passes the typed task-name query.
        status: selectedStatuses, // Preserves active status filters.
        priority: selectedPriorities, // Preserves active priority filters.
        sort_deadline: deadlineSort === 'ascending' ? 'asc' : deadlineSort === 'descending' ? 'desc' : 'none', // Preserves active deadline ordering.
      });
      searchDebounceTimer.current = null; // Marks the debounce as completed.
    }, 300); // Uses the requested 300 ms debounce.
  }

  function openFilterModal() {
    setDraftSelectedStatuses([...selectedStatuses]); // Copies applied statuses into the modal draft.
    setDraftSelectedPriorities([...selectedPriorities]); // Copies applied priorities into the modal draft.
    setDraftDeadlineSort(deadlineSort);
    setIsFilterModalOpen(true);
  }

  function applyFilters() { // Applies modal selections through the Laravel task endpoint.
    if (searchDebounceTimer.current) window.clearTimeout(searchDebounceTimer.current); // Prevents an older search from racing this filter submission.
    setSelectedStatuses([...draftSelectedStatuses]); // Applies every selected status to the task list.
    setSelectedPriorities([...draftSelectedPriorities]); // Applies every selected priority to the task list.
    setDeadlineSort(draftDeadlineSort);
    loadFilteredTasks({ // Sends the modal selections as backend query parameters.
      search: searchTerm, // Includes the current task-name search in the same API request.
      status: draftSelectedStatuses, // Passes the selected task statuses.
      priority: draftSelectedPriorities, // Passes the selected task priorities.
      sort_deadline: draftDeadlineSort === 'ascending' ? 'asc' : draftDeadlineSort === 'descending' ? 'desc' : 'none', // Converts the selected order to the backend asc/desc values.
    });
    setIsFilterModalOpen(false);
  }

  return (
    <MyTasksDesign
      tasks={tasks}
      currentUserId={currentUserId}
      currentUser={currentUser /* Passes the active user to the delete permission check. */}
      onMarkNotificationsRead={onMarkNotificationsRead}
      error={filterError || error /* Prefers filter request errors in the page alert. */}
      onNewTask={onNewTask}
      onDeleteTask={onDeleteTask}
      onUpdateTaskStatus={onUpdateTaskStatus}
      onOpenTask={onOpenTask}
      onOpenProfile={onOpenProfile}
      profileImage={profileImage}
      profileName={profileName}
      profilePosition={profilePosition}
      searchTerm={searchTerm}
      setSearchTerm={handleSearchChange /* Routes text searches through the debounced backend request. */}
      isFilterModalOpen={isFilterModalOpen}
      setIsFilterModalOpen={setIsFilterModalOpen}
      selectedStatuses={selectedStatuses}
      selectedPriorities={selectedPriorities}
      deadlineSort={deadlineSort}
      draftSelectedStatuses={draftSelectedStatuses}
      setDraftSelectedStatuses={setDraftSelectedStatuses}
      draftSelectedPriorities={draftSelectedPriorities}
      setDraftSelectedPriorities={setDraftSelectedPriorities}
      draftDeadlineSort={draftDeadlineSort}
      setDraftDeadlineSort={setDraftDeadlineSort}
      completedTaskCount={completedTaskCount}
      overdueTaskCount={overdueTaskCount}
      completionRate={completionRate}
      filteredTasks={filteredTasks}
      activeFilterCount={activeFilterCount}
      resetFilters={resetFilters}
      openFilterModal={openFilterModal}
      applyFilters={applyFilters}
    />
  );
}
