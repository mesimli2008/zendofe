import { useEffect, useRef, useState } from 'react';
import DashboardDesign from './dashboarddesign';
import { getTaskDisplayDetails } from '../myTasks/taskDisplayDetails';
import { formatDueDate, isDateBeforeToday, parseDayFirstDate } from '../dateUtils';
import {
  createProject,
  createTask,
  createUser,
  deleteUser,
  deleteTask,
  getProjectActivities,
  getProjects,
  getTasks,
  getUsers,
  markNotificationsRead,
  updateTask,
  updateUser,
} from '../api';
import { isTaskOwner, isTeamLeadUser } from '../myTasks/taskPermissions'; // Enforces task ownership and Team Lead permissions.

let nextTaskRowKey = 0;

function getPersonName(person) {
  if (typeof person === 'string') return person;
  if (typeof person?.name === 'string') return person.name.trim();
  return [person.firstName, person.lastName].filter(Boolean).join(' ');
}

function normalizeUser(user) {
  const [firstName = '', ...lastNameParts] = String(user.name || '').trim().split(/\s+/);
  return {
    ...user,
    firstName: user.first_name || user.firstName || firstName,
    lastName: user.last_name || user.lastName || lastNameParts.join(' '),
    position: user.position || '',
    profileImage: user.profileImage || user.profile_image || '',
  };
}

function findProjectIdForTask(task, projects) { // Resolves the project id for task updates from all pages.
  const projectId = task?.project_id ?? task?.project?.id; // Prefers the task's saved project id.
  if (projectId != null) return projectId; // Returns the explicit relationship when present.
  const projectName = task?.project?.name ?? task?.projectName; // Uses the project name when the id is missing.
  if (typeof projectName !== 'string' || !projectName.trim()) return null; // Avoids guessing a project from incomplete data.
  return projects.find((project) => project.name?.trim().toLowerCase() === projectName.trim().toLowerCase())?.id ?? null; // Resolves the matching project record.
}

function getTaskStatus(task) {
  const status = String(task.status || '').toLowerCase().replace(/[\s_-]+/g, '-');
  if (status === 'todo' || status === 'to-do') return 'todo';
  if (status === 'inprogress' || status === 'in-progress') return 'in-progress';
  if (status === 'done' || status === 'complete' || status === 'completed') return 'done';
  return task.completed ? 'done' : 'in-progress';
}

const DASHBOARD_PAGES = new Set(['dashboard', 'tasks', 'projects', 'team', 'team-member']);

function getInitialPage() {
  const page = window.location.hash.replace(/^#/, '');
  return DASHBOARD_PAGES.has(page) ? page : 'dashboard';
}

function Dashboard({ user, onLogout, onUserUpdate }) {
  const [currentPage, setCurrentPageState] = useState(getInitialPage);

  function setCurrentPage(page) {
    const nextPage = DASHBOARD_PAGES.has(page) ? page : 'dashboard';
    setCurrentPageState(nextPage);
    if (window.location.hash !== `#${nextPage}`) {
      window.location.hash = nextPage;
    }
  }

  useEffect(() => {
    function restorePageFromHash() {
      const page = window.location.hash.replace(/^#/, '');
      setCurrentPageState(DASHBOARD_PAGES.has(page) ? page : 'dashboard');
    }

    window.addEventListener('hashchange', restorePageFromHash);
    return () => window.removeEventListener('hashchange', restorePageFromHash);
  }, []);
  const [localToday, setLocalToday] = useState(() => new Date());
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const tasksRef = useRef(tasks);
  const taskMutationVersion = useRef(0);
  const projectMutationVersion = useRef(0);
  const userMutationVersion = useRef(0);
  const [tasksError, setTasksError] = useState(null);
  const [projectsError, setProjectsError] = useState('');
  const [isNewTaskModalOpen, setIsNewTaskModalOpen] = useState(false);
  const [isCreatingTask, setIsCreatingTask] = useState(false);
  const isCreatingTaskRef = useRef(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskProjectId, setNewTaskProjectId] = useState(''); // Preserves the project-board context when a task is created there.
  const [newTaskPeople, setNewTaskPeople] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState('Medium');
  const [newTaskStatus, setNewTaskStatus] = useState('todo');
  const [newTaskDate, setNewTaskDate] = useState('');
  const [newTaskTime, setNewTaskTime] = useState('');
  const [newTaskError, setNewTaskError] = useState('');
  const [isNewProjectModalOpen, setIsNewProjectModalOpen] = useState(false);
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const isCreatingProjectRef = useRef(false);
  const createdProjectRef = useRef(null);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectTasks, setNewProjectTasks] = useState([{
    key: 'project-task-0',
    title: '',
    people: '',
  }]);
  const nextProjectTaskKey = useRef(1);
  const [newProjectPriority, setNewProjectPriority] = useState('Medium');
  const [newProjectDate, setNewProjectDate] = useState('');
  const [newProjectTime, setNewProjectTime] = useState('');
  const [newProjectError, setNewProjectError] = useState('');
  const [customPeople, setCustomPeople] = useState([]);
  const [isNewPersonModalOpen, setIsNewPersonModalOpen] = useState(false);
  const [isCreatingPerson, setIsCreatingPerson] = useState(false);
  const isCreatingPersonRef = useRef(false);
  const [newPersonFirstName, setNewPersonFirstName] = useState('');
  const [newPersonLastName, setNewPersonLastName] = useState('');
  const [newPersonEmail, setNewPersonEmail] = useState('');
  const [newPersonPosition, setNewPersonPosition] = useState('');
  const [newPersonError, setNewPersonError] = useState('');
  const [newPersonNotice, setNewPersonNotice] = useState('');
  const [teamProfileError, setTeamProfileError] = useState('');
  useEffect(() => {
    const now = new Date();
    const nextLocalMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1
    );
    const midnightTimer = window.setTimeout(
      () => setLocalToday(new Date()),
      Math.max(0, nextLocalMidnight.getTime() - now.getTime())
    );
    return () => window.clearTimeout(midnightTimer);
  }, [localToday]);
  const availablePeople = tasks
    .map((task, index) => getTaskDisplayDetails(task, index).person)
    .concat(customPeople.map(getPersonName))
    .reduce((people, person) => {
      if (person && !people.some((existing) => existing.toLowerCase() === person.toLowerCase())) {
        people.push(person);
      }
      return people;
    }, []);
  const completedTaskCount = tasks.filter((task) => (
    task.completed || ['done', 'complete', 'completed'].includes(
      String(task.status || '').toLowerCase()
    )
  )).length;
  
  const completionRate = tasks.length === 0
    ? 0
    : Math.round((completedTaskCount / tasks.length) * 100);
  const todayYear = localToday.getFullYear();
  const todayMonth = localToday.getMonth() + 1;
  const todayDay = localToday.getDate();
  const dueTodayCount = tasks.filter((task) => {
    const createdAt = task.created_at || task.createdAt || task._localCreatedAt;
    if (!createdAt) return false;
    const createdDate = new Date(createdAt);
    const status = String(task.status || '').trim().toLowerCase();
    return !Number.isNaN(createdDate.getTime())
      && createdDate.getFullYear() === todayYear
      && createdDate.getMonth() + 1 === todayMonth
      && createdDate.getDate() === todayDay
      && status !== 'done'
      && status !== 'completed';
  }).length;


  function updateTasks(update) {
    const updatedTasks = typeof update === 'function' ? update(tasksRef.current) : update;
    tasksRef.current = updatedTasks;
    setTasks(updatedTasks);
  }

  async function refreshTaskList() { // Reloads every project task after a task mutation.
    const refreshVersion = taskMutationVersion.current; // Captures the latest task mutation before fetching.
    const refreshedTasks = await getTasks(); // Requests all tasks without filtering by user.
    if (refreshVersion !== taskMutationVersion.current) return; // Ignores stale results after another mutation.
    const existingRowKeys = new Map(tasksRef.current.map((candidate) => [String(candidate.id), candidate._rowKey])); // Preserves stable keys for existing task rows.
    updateTasks(refreshedTasks.map((candidate) => ({ // Replaces local task rows with persisted backend data.
      ...candidate, // Retains every task field returned by the server.
      _rowKey: existingRowKeys.get(String(candidate.id)) || `task-${nextTaskRowKey++}`, // Keeps or creates a stable row key.
    })));
  }

  async function handleMarkNotificationsRead(taskIds) {
    if (user?.id == null) return false;
    try {
      await markNotificationsRead(user.id);
      const readTaskIds = new Set(taskIds.map((id) => String(id)));
      updateTasks((currentTasks) => currentTasks.map((task) => (
        String(task.user_id) === String(user.id) && readTaskIds.has(String(task.id))
          ? { ...task, is_notification_read: true }
          : task
      )));
      return true;
    } catch (notificationError) {
      setTasksError(notificationError.message || 'Bildirişləri oxunmuş kimi işarələmək mümkün olmadı.');
      return false;
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    const requestVersion = taskMutationVersion.current;
    getTasks({ signal: controller.signal })
      .then((data) => {
        if (requestVersion !== taskMutationVersion.current) return;
        const loadedTasks = data.map((task) => ({
          ...task,
          _rowKey: `task-${nextTaskRowKey++}`,
        }));
        tasksRef.current = loadedTasks;
        setTasks(loadedTasks);
      })
      .catch((fetchError) => {
        if (fetchError.name !== 'AbortError') {
          setTasksError(fetchError.message || 'Tapşırıqları yükləmək mümkün olmadı.');
        }
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const requestVersion = userMutationVersion.current;
    getUsers({ signal: controller.signal })
      .then((data) => {
        if (requestVersion !== userMutationVersion.current) return;
        setCustomPeople(data.map(normalizeUser));
      })
      .catch((peopleError) => {
        if (peopleError.name !== 'AbortError') {
          setTeamProfileError(peopleError.message || 'Üzvləri yükləmək mümkün olmadı.');
        }
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const requestVersion = projectMutationVersion.current;
    getProjects({ signal: controller.signal })
      .then((data) => {
        if (requestVersion !== projectMutationVersion.current) return;
        setProjects(data);
      })
      .catch((projectError) => {
        if (projectError.name !== 'AbortError') {
          setProjectsError(projectError.message || 'Layihələri yükləmək mümkün olmadı.');
        }
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!isNewTaskModalOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setIsNewTaskModalOpen(false);
        setNewTaskError('');
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isNewTaskModalOpen]);

  useEffect(() => {
    if (!isNewPersonModalOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        closeNewPersonModal();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isNewPersonModalOpen]);

  async function handleCreateTask(event) {
    event.preventDefault();
    const title = newTaskTitle.trim();
    const parsedTaskDate = parseDayFirstDate(newTaskDate);
    const selectedProject = projects.find((project) => String(project.id) === String(newTaskProjectId)); // Uses a project only when creation started from its board.
    const selectedPerson = availablePeople.find((person) => person.toLowerCase() === newTaskPeople.trim().toLowerCase()); // Resolves the selected assignee name.

    if (!title) {
      setNewTaskError('Task title is required.');
      return;
    }
    if (!selectedPerson) { // Prevents creating a task without a valid assignee.
      setNewTaskError('Select an assignee before creating the task.'); // Explains the missing assignee selection.
      return;
    }
    if (!newTaskPriority.trim()) { // Prevents creating a task without its required priority.
      setNewTaskError('Select a priority before creating the task.'); // Explains the missing priority.
      return;
    }
    if (!parsedTaskDate) { // Requires a valid due date before creating the task.
      setNewTaskError('Enter a valid due date in DD/MM/YYYY format.'); // Explains the missing or invalid due date.
      return;
    }
    if (isDateBeforeToday(parsedTaskDate)) {
      return;
    }
    if (!newTaskTime) { // Requires a time alongside the due date.
      setNewTaskError('Select both a date and a time for the due date.');
      return;
    }

    if (newTaskTime && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(newTaskTime)) {
      setNewTaskError('Enter a valid time in 24-hour format (HH:MM).');
      return;
    }
    if (newTaskTime === '00:00') {
      setNewTaskError('Select a time other than 00:00.');
      return;
    }

    setNewTaskError('');
    if (isCreatingTaskRef.current) return;
    isCreatingTaskRef.current = true;
    setIsCreatingTask(true);

    try {
      const selectedUser = customPeople.find(
        (person) => getPersonName(person).toLowerCase() === selectedPerson?.toLowerCase()
      );
      const taskPayload = {
        title,
        status: newTaskStatus,
        priority: newTaskPriority,
        due_date: formatDueDate(parsedTaskDate, newTaskTime),
        user_id: selectedUser?.id ?? null,
        project_id: selectedProject?.id ?? null, // Keeps board-created tasks linked and other tasks unassigned.
      };
      const localCreatedAt = new Date();
      const savedTask = await createTask(taskPayload);
      const taskWithServerData = {
        ...taskPayload,
        ...savedTask,
        user: savedTask.user || selectedUser || null,
        project: savedTask.project || selectedProject || null, // Keeps project details when the task was created from a project board.
        time: newTaskTime,
        _localCreatedAt: localCreatedAt,
        _rowKey: `task-${nextTaskRowKey++}`,
      };
      taskMutationVersion.current += 1;
      updateTasks((currentTasks) => [taskWithServerData, ...currentTasks]);
      setNewTaskTitle('');
      setNewTaskProjectId(''); // Clears the selected project after successful creation.
      setNewTaskPeople('');
      setNewTaskPriority('Medium');
      setNewTaskStatus('todo');
      setNewTaskDate('');
      setNewTaskTime('');
      setNewTaskError('');
      setIsNewTaskModalOpen(false);
    } catch (taskError) {
      setNewTaskError(taskError.message || 'Tapşırıq əlavə etmək mümkün olmadı.');
    } finally {
      isCreatingTaskRef.current = false;
      setIsCreatingTask(false);
    }
  }

  function closeNewTaskModal() {
    setIsNewTaskModalOpen(false);
    setNewTaskError('');
  }

  function openNewProjectModal(defaultPerson = '') {
    createdProjectRef.current = null;
    setNewProjectName('');
    nextProjectTaskKey.current = 1;
    setNewProjectTasks([{
      key: 'project-task-0',
      title: '',
      people: defaultPerson,
    }]);
    setNewProjectPriority('Medium');
    setNewProjectDate('');
    setNewProjectTime('');
    setNewProjectError('');
    setIsNewProjectModalOpen(true);
  }

  function closeNewProjectModal() {
    setIsNewProjectModalOpen(false);
    setNewProjectError('');
  }

  function addNewProjectTask(defaultPerson = '') {
    setNewProjectTasks((currentTasks) => [
      ...currentTasks,
      {
        key: `project-task-${nextProjectTaskKey.current++}`,
        title: '',
        people: defaultPerson,
      },
    ]);
  }

  async function handleCreateProject(event) {
    event.preventDefault();
    const projectName = newProjectName.trim();
    const projectTasks = newProjectTasks.map((task) => ({
      key: task.key,
      title: task.title.trim(),
      people: task.people.trim(),
    })).filter((task) => task.title);

    if (!projectName) {
      setNewProjectError('Project name is required.');
      return;
    }
    if (isDateBeforeToday(newProjectDate)) {
      return;
    }
    if (Boolean(newProjectDate) !== Boolean(newProjectTime)) {
      setNewProjectError('Select both a date and a time for the due date.');
      return;
    }

    const invalidPerson = projectTasks.some((task) => (
      task.people
      && !availablePeople.some((person) => person.toLowerCase() === task.people.toLowerCase())
    ));
    if (invalidPerson) {
      setNewProjectError('Select a person from the existing people list.');
      return;
    }
    if (newProjectTime && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(newProjectTime)) {
      setNewProjectError('Enter a valid time in 24-hour format (HH:MM).');
      return;
    }
    if (newProjectTime === '00:00') {
      setNewProjectError('Select a time other than 00:00.');
      return;
    }

    setNewProjectError('');
    if (isCreatingProjectRef.current) return;
    isCreatingProjectRef.current = true;
    setIsCreatingProject(true);

    try {
      const savedProject = createdProjectRef.current?.name === projectName
        ? createdProjectRef.current.project
        : await createProject({ name: projectName });
      if (createdProjectRef.current?.project !== savedProject) {
        projectMutationVersion.current += 1;
        createdProjectRef.current = { name: projectName, project: savedProject };
        setProjects((currentProjects) => [
          ...currentProjects.filter((project) => String(project.id) !== String(savedProject.id)),
          savedProject,
        ]);
      }
      if (projectTasks.length > 0 && savedProject.id == null) {
        throw new Error('Layihə yaradıldı, amma server ID-si olmadığı üçün tapşırıqları qoşmaq mümkün olmadı.');
      }
      const results = await Promise.all(projectTasks.map(async (task) => {
        try {
          const selectedUser = customPeople.find(
            (person) => getPersonName(person).toLowerCase() === task.people.toLowerCase()
          );
          const taskPayload = {
            title: task.title,
            status: 'todo',
            priority: newProjectPriority,
            due_date: formatDueDate(newProjectDate, newProjectTime),
            user_id: selectedUser?.id ?? null,
            project_id: savedProject.id,
          };
          const localCreatedAt = new Date();
          const savedTask = await createTask(taskPayload);
          taskMutationVersion.current += 1;
          return {
            key: task.key,
            task: {
              ...taskPayload,
              ...savedTask,
              user: savedTask.user || selectedUser || null,
              project: savedTask.project || savedProject,
              time: newProjectTime,
              _localCreatedAt: localCreatedAt,
              _rowKey: `task-${nextTaskRowKey++}`,
            },
          };
        } catch (taskError) {
          return { key: task.key, error: taskError };
        }
      }));

      const createdTasks = results
        .filter((result) => result.task)
        .map((result) => result.task);
      const failedTasks = results.filter((result) => result.error);

      if (createdTasks.length > 0) {
        updateTasks((currentTasks) => [...createdTasks, ...currentTasks]);
      }

      if (failedTasks.length > 0) {
        if (createdTasks.length > 0) {
          const failedKeys = new Set(failedTasks.map((result) => result.key));
          setNewProjectTasks((currentTasks) => (
            currentTasks.filter((task) => failedKeys.has(task.key))
          ));
          setNewProjectError(
            `${createdTasks.length} task(s) were saved; ${failedTasks.length} could not be saved. Retry the remaining tasks.`
          );
        } else {
          setNewProjectError(
            failedTasks[0].error.message || 'Project tasks could not be saved.'
          );
        }
        return;
      }

      createdProjectRef.current = null;
      closeNewProjectModal();
    } catch (projectError) {
      setNewProjectError(projectError.message || 'Layihəni yaratmaq mümkün olmadı.');
    } finally {
      isCreatingProjectRef.current = false;
      setIsCreatingProject(false);
    }
  }

  function openNewPersonModal() {
    if (!isTeamLeadUser(user)) return;
    setNewPersonFirstName('');
    setNewPersonLastName('');
    setNewPersonEmail('');
    setNewPersonPosition('');
    setNewPersonError('');
    setNewPersonNotice('');
    setIsNewPersonModalOpen(true);
  }

  function closeNewPersonModal() {
    setIsNewPersonModalOpen(false);
    setNewPersonError('');
  }

  async function handleCreatePerson(event) {
    event.preventDefault();
    if (!isTeamLeadUser(user)) return;
    const firstName = newPersonFirstName.trim();
    const lastName = newPersonLastName.trim();
    const email = newPersonEmail.trim();
    const position = newPersonPosition.trim(); // Trims the selected role before validation and submission.
    if (!firstName || !lastName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !position) {
      setNewPersonError('Zəhmət olmasa ad, soyad, düzgün email və vəzifə daxil edin.');
      return;
    }
    if (position.toLowerCase() === 'team lead' && !isTeamLeadUser(user)) {
      setNewPersonError('Yalnız Team Lead yeni Team Lead əlavə edə bilər.');
      return;
    }

    const person = {
      first_name: firstName,
      last_name: lastName,
      email,
      position, // Submits the validated non-empty position.
      role: position.toLowerCase() === 'team lead' ? 'team_lead' : 'employee',
    };
    const name = `${firstName} ${lastName}`;
    if (availablePeople.some((person) => person.toLowerCase() === name.toLowerCase())) {
      setNewPersonError('This person is already in the list.');
      return;
    }

    setNewPersonError('');
    if (isCreatingPersonRef.current) return;
    isCreatingPersonRef.current = true;
    setIsCreatingPerson(true);

    try {
      const savedPerson = normalizeUser(await createUser(person, user.token));
      userMutationVersion.current += 1;
      setCustomPeople((currentPeople) => [...currentPeople, savedPerson]);
      closeNewPersonModal();
      setNewPersonNotice('İşçiyə parol təyin etmə linki Gmail-ə göndərildi');
    } catch (personError) {
      setNewPersonError(personError.message || 'Üzvü əlavə etmək mümkün olmadı.');
    } finally {
      isCreatingPersonRef.current = false;
      setIsCreatingPerson(false);
    }
  }

  function handleTeamProfileImageChange(personName, file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setTeamProfileError('Choose an image file for the profile photo.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setTeamProfileError('The selected profile photo could not be read.');
        return;
      }

      setCustomPeople((people) => people.map((person) => (
        getPersonName(person).trim().toLowerCase() === personName.trim().toLowerCase()
          ? { ...person, profileImage: reader.result }
          : person
      )));
      setTeamProfileError('');
    };
    reader.onerror = () => {
      console.error('Profil şəklini oxumaq mümkün olmadı.', reader.error);
      setTeamProfileError('The selected profile photo could not be read.');
    };
    reader.readAsDataURL(file);
  }

  async function handleDeleteTask(taskToDelete) {
    if (!isTeamLeadUser(user)) { // Refuses task deletion for every non-Team Lead account.
      setTasksError('Tapşırıqları yalnız Team Lead silə bilər.'); // Explains the role restriction.
      return; // Prevents a delete API call from any other role.
    }
    const task = typeof taskToDelete === 'object'
      ? taskToDelete
      : tasksRef.current.find((candidate) => String(candidate.id) === String(taskToDelete));
    if (task?.id == null) { // Requires a real backend task id before sending DELETE.
      setTasksError('Tapşırığın server ID-si tapılmadı; silmək mümkün olmadı.');
      return;
    }
    if (user?.id == null) { // Requires an authenticated user id for the delete authorization header.
      setTasksError('Aktiv istifadəçinin ID-si tapılmadı; silmək mümkün olmadı.'); // Explains why the request cannot be authorized.
      return; // Prevents a delete request with a missing identity.
    }

    try {
      await deleteTask(task.id, user.id); // Sends the authenticated user's id in the X-User-Id header.
      taskMutationVersion.current += 1;
      updateTasks((currentTasks) => currentTasks.filter(
        (candidate) => String(candidate.id) !== String(task.id)
      ));
      try { // Reloads the authoritative task list only after DELETE succeeds.
        await refreshTaskList(); // Reconciles the visible list with the backend response.
      } catch (refreshError) { // Reports a list refresh failure without misreporting DELETE.
        setTasksError(`Tapşırıq silindi, amma siyahını yeniləmək mümkün olmadı: ${refreshError.message || 'Naməlum xəta.'}`); // Distinguishes refresh errors from deletion errors.
      }
    } catch (deleteError) {
      setTasksError(deleteError.status === 403 ? 'Bu tapşırığı silmək icazəniz yoxdur.' : deleteError.message || 'Tapşırığı silmək mümkün olmadı.'); // Shows forbidden responses as an explicit authorization error.
    }
  }

  async function handleDeleteTeamMember(personName) {
    if (!isTeamLeadUser(user)) { // Refuses user deletion for every non-Team Lead account.
      setTeamProfileError('Üzvləri yalnız Team Lead silə bilər.'); // Explains the role restriction.
      return false; // Prevents a user delete API call from any other role.
    }
    const member = customPeople.find((candidate) => (
      getPersonName(candidate).trim().toLowerCase() === String(personName).trim().toLowerCase()
    ));
    if (!member?.id) {
      setTeamProfileError('Üzvün server ID-si tapılmadı; silmək mümkün olmadı.');
      return false;
    }

    try {
      if (user?.id == null) throw new Error('Aktiv istifadəçinin ID-si tapılmadı; silmək mümkün olmadı.'); // Requires an identity for the middleware header.
      await deleteUser(member.id, user.id); // Sends the authenticated user's id in the X-User-Id header.
      userMutationVersion.current += 1;
      setCustomPeople((people) => people.filter(
        (candidate) => String(candidate.id) !== String(member.id)
      ));
      setTeamProfileError('');
      return true;
    } catch (deleteError) {
      setTeamProfileError(deleteError.status === 403 ? 'Bu üzvü silmək icazəniz yoxdur.' : deleteError.message || 'Üzvü silmək mümkün olmadı.'); // Shows forbidden responses as an explicit authorization error.
      return false;
    }
  }

  async function handleUpdateTeamMember(personName, updatedMember) {
    const member = customPeople.find((candidate) => (
      getPersonName(candidate).trim().toLowerCase() === String(personName).trim().toLowerCase()
    ));
    if (!member?.id) {
      setTeamProfileError('Üzvün server ID-si tapılmadı; yeniləmək mümkün olmadı.');
      throw new Error('Üzvün server ID-si tapılmadı; yeniləmək mümkün olmadı.');
    }

    try {
      const savedMember = await updateUser(member.id, {
        first_name: updatedMember.firstName,
        last_name: updatedMember.lastName,
        position: updatedMember.position,
      });
      userMutationVersion.current += 1;
      setCustomPeople((people) => people.map((candidate) => (
        String(candidate.id) === String(member.id)
          ? normalizeUser({
            ...candidate,
            ...savedMember,
            name: `${updatedMember.firstName} ${updatedMember.lastName}`,
            first_name: savedMember.first_name ?? updatedMember.firstName,
            last_name: savedMember.last_name ?? updatedMember.lastName,
            position: savedMember.position ?? updatedMember.position,
          })
          : candidate
      )));
      setTeamProfileError('');
      return true;
    } catch (updateError) {
      setTeamProfileError(updateError.message || 'Üzv məlumatlarını yeniləmək mümkün olmadı.');
      throw updateError;
    }
  }

  async function handleUpdateCurrentUser(profile) {
    if (!user?.id) throw new Error('Your account ID is missing, so the profile could not be saved.');
    const [firstName = '', ...lastNameParts] = profile.name.trim().split(/\s+/);
    const savedUser = await updateUser(user.id, {
      name: profile.name.trim(),
      first_name: firstName,
      last_name: lastNameParts.join(' '),
      position: profile.position,
      profile_image: profile.profileImage || null,
    });
    onUserUpdate({
      ...savedUser,
      ...profile,
      id: user.id,
      name: savedUser.name || savedUser.full_name || profile.name.trim(),
      position: savedUser.position || profile.position,
      profileImage: savedUser.profileImage || savedUser.profile_image || profile.profileImage,
    });
  }

  async function handleUpdateTaskStatus(taskToUpdate, status, projectIdOverride, taskFallback, requestAlreadySaved = false) { // Supports table PUTs sent directly by My Tasks.
    const providedTask = taskToUpdate && typeof taskToUpdate === 'object' ? taskToUpdate : taskFallback; // Retains visible rows missing from the shared task cache.
    const taskId = providedTask?.id ?? taskToUpdate; // Resolves the canonical id from the row or direct id argument.
    const task = tasksRef.current.find((candidate) => String(candidate.id) === String(taskId)) // Matches numeric and string ids in the shared cache.
      || (providedTask?.id != null ? providedTask : null); // Falls back to the visible row if filtered results are absent from the cache.
    if (task?.id == null) {
      setTasksError('Tapşırığın server ID-si tapılmadı; yeniləmək mümkün olmadı.');
      return;
    }
    if (user?.id == null) { // Prevents an update request without its required identity header.
      setTasksError('Aktiv istifadəçinin ID-si tapılmadı; yeniləmək mümkün olmadı.'); // Explains why the update cannot be authorized.
      return false; // Stops the request before it reaches the API.
    }
    if (!isTeamLeadUser(user) && !isTaskOwner(task, user)) { // Prevents ordinary users changing another user's status.
      setTasksError('Yalnız öz tapşırıqlarınızın statusunu dəyişə bilərsiniz.'); // Explains the ownership restriction.
      return false; // Stops the unauthorized status request.
    }

    const projectId = projectIdOverride ?? findProjectIdForTask(task, projects); // Uses the active project or resolves it from the task.
    try {
      const savedTask = requestAlreadySaved ? {} : await updateTask(task.id, { status }, user.id); // Avoids duplicating a PUT already sent by the My Tasks table.
      taskMutationVersion.current += 1;
      updateTasks((currentTasks) => currentTasks.map((currentTask) => (
        String(currentTask.id) === String(task.id)
          ? {
            ...currentTask,
            ...savedTask,
            status,
            user: savedTask.user || currentTask.user,
            project: savedTask.project || currentTask.project,
            _rowKey: currentTask._rowKey,
          }
          : currentTask
      )));
      setTasksError(null);
      if (projectId != null) { // Refreshes project history immediately after a successful status PUT.
        getProjectActivities(projectId).catch((activityError) => { // Loads activity updates for all status-changing pages.
          setTasksError(`Status saxlanıldı, amma layihə fəaliyyəti yenilənmədi: ${activityError.message || 'Naməlum xəta.'}`); // Reports activity refresh failures.
        });
      }
      refreshTaskList().catch((refreshError) => setTasksError(`Status saxlanıldı, amma tapşırıqlar siyahısını yeniləmək mümkün olmadı: ${refreshError.message || 'Naməlum xəta.'}`)); // Refreshes tasks immediately and reports failures.
      return true;
    } catch (updateError) {
      setTasksError(updateError.message || 'Tapşırığın statusunu yeniləmək mümkün olmadı.');
      return false;
    }
  }

  async function handleEditTask(taskId, updates, taskFallback) {
    const task = tasksRef.current.find(
      (candidate) => String(candidate.id) === String(taskId)
    ) || (taskFallback?.id != null && String(taskFallback.id) === String(taskId) ? taskFallback : null); // Falls back to the modal row when the shared cache is stale.
    if (task?.id == null) {
      setTasksError('Tapşırığın server ID-si tapılmadı; yeniləmək mümkün olmadı.');
      return false; // Keeps the modal open when no server task can receive the upload.
    }
    if (user?.id == null) { // Requires an identity for the task update header.
      setTasksError('Aktiv istifadəçinin ID-si tapılmadı; yeniləmək mümkün olmadı.'); // Reports the missing authorization identity.
      return false; // Prevents clearing pending uploads when the PUT cannot be authorized.
    }

    const updatesWithProject = { ...updates };
    if (Object.prototype.hasOwnProperty.call(updates, 'projectName')) {
      const project = projects.find((candidate) => (
        candidate.name?.toLowerCase() === updates.projectName.trim().toLowerCase()
      ));
      if (!project && updates.projectName.trim()) {
        setTasksError('Layihəni serverdə tapmaq mümkün olmadı.');
        return;
      }
      updatesWithProject.project_id = project?.id ?? null;
      delete updatesWithProject.projectName;
    }
    const statusChanged = Object.prototype.hasOwnProperty.call(updatesWithProject, 'status') && getTaskStatus({ ...task, status: updatesWithProject.status }) !== getTaskStatus(task); // Detects an actual status change from the task modal.
    const payload = {
      title: updatesWithProject.title ?? task.title,
      priority: updatesWithProject.priority ?? task.priority,
      status: updatesWithProject.status ?? task.status,
      due_date: Object.prototype.hasOwnProperty.call(updatesWithProject, 'due_date')
        ? updatesWithProject.due_date
        : task.due_date ?? null,
      user_id: Object.prototype.hasOwnProperty.call(updatesWithProject, 'user_id')
        ? updatesWithProject.user_id
        : task.user_id ?? task.user?.id ?? null, // Preserves the task assignee in non-status modal updates.
      project_id: Object.prototype.hasOwnProperty.call(updatesWithProject, 'project_id')
        ? updatesWithProject.project_id
        : findProjectIdForTask(task, projects), // Resolves the project for modal edits from other pages.
      note: updatesWithProject.note ?? '', // Sends the newly written note text to the backend.
      notes: Object.prototype.hasOwnProperty.call(updatesWithProject, 'notes')
        ? updatesWithProject.notes
        : task.notes ?? [],
      attachments: Object.prototype.hasOwnProperty.call(updatesWithProject, 'attachments')
        ? updatesWithProject.attachments
        : task.attachments ?? (task.attachment ? [task.attachment] : []),
      ...(Object.prototype.hasOwnProperty.call(updatesWithProject, 'author') ? { author: updatesWithProject.author } : {}), // Includes modal author metadata in the task PUT body.
    };
    const taskDetailsChanged = ( // Checks for modal changes that must be saved separately from status.
      payload.title !== task.title // Detects task title edits.
      || payload.priority !== task.priority // Detects priority edits.
      || String(payload.due_date || '') !== String(task.due_date || '') // Detects due-date edits without treating empty and null as different.
      || String(payload.user_id ?? '') !== String(task.user_id ?? task.user?.id ?? '') // Detects assignee edits.
      || String(payload.project_id ?? '') !== String(findProjectIdForTask(task, projects) ?? '') // Detects project changes.
      || Boolean(payload.note) // Detects newly entered note text.
      || JSON.stringify(payload.notes) !== JSON.stringify(task.notes ?? []) // Detects note additions or edits.
      || payload.attachments.length > 0 // Detects newly selected attachments.
    );

    try {
      let savedTask = {}; // Collects the latest saved fields from one or both modal PUT requests.
      if (statusChanged) { // Sends a dedicated status-only PUT when the modal changes status.
        if (taskDetailsChanged) { // Saves other modal edits without including status in their request body.
          const detailsPayload = { ...payload }; // Copies task fields for the separate details update.
          delete detailsPayload.status; // Keeps status out of the non-status task update.
          savedTask = await updateTask(task.id, detailsPayload, user.id); // Saves non-status modal edits with the active user header.
        }
        const savedStatus = await updateTask(task.id, { status: payload.status }, user.id); // Sends only status and identifies the active user in the header.
        savedTask = { ...savedTask, ...savedStatus }; // Combines returned details with the saved status.
      } else {
        savedTask = await updateTask(task.id, payload, user.id); // Sends ordinary modal edits with the active user header.
      }
      taskMutationVersion.current += 1;
      updateTasks((currentTasks) => currentTasks.map((currentTask) => (
        String(currentTask.id) === String(task.id)
          ? {
            ...currentTask,
            ...updatesWithProject,
            ...savedTask,
            project_id: savedTask.project_id ?? savedTask.project?.id ?? payload.project_id,
            notes: savedTask.notes ?? updatesWithProject.notes ?? task.notes ?? [],
            attachments: savedTask.attachments
              ?? updatesWithProject.attachments
              ?? task.attachments
              ?? (task.attachment ? [task.attachment] : []),
            user: savedTask.user || customPeople.find(
              (user) => String(user.id) === String(payload.user_id)
            ) || task.user,
            project: savedTask.project || projects.find(
              (project) => String(project.id) === String(payload.project_id)
            ) || (payload.project_id == null ? null : task.project),
            _rowKey: currentTask._rowKey,
          }
          : currentTask
      )));
      setTasksError(null);
      if (Object.prototype.hasOwnProperty.call(updatesWithProject, 'status') && payload.project_id != null) { // Refreshes history after status edits from every page.
        getProjectActivities(payload.project_id).catch((activityError) => { // Fetches the updated project activity list after a successful PUT.
          setTasksError(`Tapşırıq saxlanıldı, amma layihə fəaliyyəti yenilənmədi: ${activityError.message || 'Naməlum xəta.'}`); // Reports activity refresh failures.
        });
      }
      refreshTaskList().catch((refreshError) => setTasksError(`Tapşırıq saxlanıldı, amma siyahını yeniləmək mümkün olmadı: ${refreshError.message || 'Naməlum xəta.'}`)); // Refreshes tasks immediately and reports failures.
      return true;
    } catch (updateError) {
      setTasksError(updateError.message || 'Tapşırığı yeniləmək mümkün olmadı.');
      return false;
    }
  }

  return (
    <DashboardDesign
      user={user}
      onLogout={onLogout}
      onUpdateCurrentUser={handleUpdateCurrentUser}
      currentPage={currentPage}
      setCurrentPage={setCurrentPage}
      tasks={tasks}
      projects={projects}
      projectsError={projectsError}
      tasksError={tasksError}
      handleDeleteTask={handleDeleteTask}
      handleUpdateTaskStatus={handleUpdateTaskStatus}
      handleEditTask={handleEditTask}
      handleMarkNotificationsRead={handleMarkNotificationsRead}
      isNewTaskModalOpen={isNewTaskModalOpen}
      setIsNewTaskModalOpen={setIsNewTaskModalOpen}
      newTaskTitle={newTaskTitle}
      setNewTaskTitle={setNewTaskTitle}
      setNewTaskProjectId={setNewTaskProjectId} // Passes the optional project-board context to the task form.
      newTaskPeople={newTaskPeople}
      setNewTaskPeople={setNewTaskPeople}
      availablePeople={availablePeople}
      teamMembers={customPeople}
      teamProfileError={teamProfileError}
      onTeamProfileImageChange={handleTeamProfileImageChange}
      onDeleteTeamMember={handleDeleteTeamMember}
      onUpdateTeamMember={handleUpdateTeamMember}
      isNewPersonModalOpen={isNewPersonModalOpen}
      openNewPersonModal={openNewPersonModal}
      closeNewPersonModal={closeNewPersonModal}
      newPersonFirstName={newPersonFirstName}
      setNewPersonFirstName={setNewPersonFirstName}
      newPersonLastName={newPersonLastName}
      setNewPersonLastName={setNewPersonLastName}
      newPersonEmail={newPersonEmail}
      setNewPersonEmail={setNewPersonEmail}
      newPersonPosition={newPersonPosition}
      setNewPersonPosition={setNewPersonPosition}
      newPersonError={newPersonError}
      setNewPersonError={setNewPersonError}
      newPersonNotice={newPersonNotice}
      isCreatingPerson={isCreatingPerson}
      handleCreatePerson={handleCreatePerson}
      newTaskPriority={newTaskPriority}
      setNewTaskPriority={setNewTaskPriority}
      newTaskStatus={newTaskStatus}
      setNewTaskStatus={setNewTaskStatus}
      newTaskDate={newTaskDate}
      setNewTaskDate={setNewTaskDate}
      newTaskTime={newTaskTime}
      setNewTaskTime={setNewTaskTime}
      newTaskError={newTaskError}
      setNewTaskError={setNewTaskError}
      isCreatingTask={isCreatingTask}
      handleCreateTask={handleCreateTask}
      closeNewTaskModal={closeNewTaskModal}
      completedTaskCount={completedTaskCount}
      completionRate={completionRate}
      dueTodayCount={dueTodayCount}
      isNewProjectModalOpen={isNewProjectModalOpen}
      openNewProjectModal={openNewProjectModal}
      closeNewProjectModal={closeNewProjectModal}
      newProjectName={newProjectName}
      setNewProjectName={setNewProjectName}
      newProjectTasks={newProjectTasks}
      setNewProjectTasks={setNewProjectTasks}
      addNewProjectTask={addNewProjectTask}
      newProjectPriority={newProjectPriority}
      setNewProjectPriority={setNewProjectPriority}
      newProjectDate={newProjectDate}
      setNewProjectDate={setNewProjectDate}
      newProjectTime={newProjectTime}
      setNewProjectTime={setNewProjectTime}
      newProjectError={newProjectError}
      setNewProjectError={setNewProjectError}
      isCreatingProject={isCreatingProject}
      handleCreateProject={handleCreateProject}
    />
  );
}

export default Dashboard;
