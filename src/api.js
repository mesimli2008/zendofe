import { API_BASE_URL } from './apiConfig';

function getStoredAuthToken() {
  const directToken = sessionStorage.getItem('token') || sessionStorage.getItem('access_token');
  if (directToken) return directToken;

  for (const storageKey of ['zendoUser', 'user']) {
    try {
      const storedUser = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
      const token = storedUser?.token || storedUser?.access_token;
      if (token) return token;
    } catch {
      // Ignore malformed cached user data and try the next supported session key.
    }
  }

  return '';
}
export function getAuthHeaders(token) {
  const authToken = token || getStoredAuthToken();
  return authToken ? { Authorization: `Bearer ${authToken}` } : {};
}

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...getAuthHeaders(),
      ...options.headers,
    },
  });

  if (!response.ok) {
    let payload = {};
    try {
      payload = await response.json();
    } catch {
      // Some failed responses do not include a JSON body.
    }
    const data = payload?.data || payload;
    const emailError = data?.errors?.email?.[0] || payload?.errors?.email?.[0];
    const backendMessage = data?.message || payload?.message || payload?.error;
    const message = emailError || (response.status === 422
      ? backendMessage || 'This email is already registered.'
      : backendMessage || `Request failed (${response.status}).`);
    const requestError = new Error(message);
    requestError.status = response.status;
    throw requestError;
  }

  if (response.status === 204) return null;
  return response.json();
}

function getResourceList(payload, resource) {
  const records = Array.isArray(payload) ? payload : payload?.data;
  if (!Array.isArray(records)) {
    throw new Error(`Serverdən gözlənilməyən ${resource} məlumat formatı gəldi.`);
  }
  return records;
}

function getResource(payload, resource) {
  const record = payload?.data ?? payload;
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw new Error(`Serverdən gözlənilməyən ${resource} məlumat formatı gəldi.`);
  }
  return record;
}

export async function getTasks({ signal, user_id, project_id, search, status = [], priority = [], sort_deadline } = {}) { // Accepts optional server-side task filters.
  const query = new URLSearchParams(); // Builds an encoded query string for the Laravel endpoint.
  if (user_id != null) query.set('user_id', user_id); // Restricts the request to one team member.
  if (project_id != null) query.set('project_id', project_id); // Restricts the request to every task in one project.
  if (search?.trim()) query.set('search', search.trim()); // Sends a non-empty task-name search to the backend.
  if (status.length > 0) query.set('status', status.join(',')); // Sends the selected statuses as one comma-separated value.
  if (priority.length > 0) query.set('priority', priority.join(',')); // Sends the selected priorities as one comma-separated value.
  if (sort_deadline && sort_deadline !== 'none') query.set('sort_deadline', sort_deadline); // Requests deadline ordering only when selected.
  const queryString = query.toString(); // Serializes the active filters for the request URL.
  const path = queryString ? `/tasks?${queryString}` : '/tasks'; // Keeps the reset request free of empty query parameters.
  return getResourceList(await request(path, { signal }), 'tasks'); // Returns the filtered rows from the backend.
}

export async function createTask(task) {
  return getResource(await request('/tasks', {
    method: 'POST',
    body: JSON.stringify(task),
  }), 'task');
}

export async function updateTask(id, task, userId) { // Accepts the active user's id for update authorization.
  const response = await request(`/tasks/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'X-User-Id': String(userId) }, // Identifies the user performing the update.
    body: JSON.stringify(task),
  });
  return response == null ? {} : getResource(response, 'task');
}

export async function deleteTask(id, userId) { // Sends the active user's identity for backend authorization.
  await request(`/tasks/${encodeURIComponent(id)}`, { // Deletes the requested task resource.
    method: 'DELETE', // Uses the task deletion endpoint.
    headers: { 'X-User-Id': String(userId) }, // Lets middleware verify the active user.
  });
}

export async function getProjects({ signal } = {}) {
  return getResourceList(await request('/projects', { signal }), 'projects');
}

export async function getProjectActivities(projectId, { signal } = {}) {
  const payload = await request(`/projects/${encodeURIComponent(projectId)}/activities`, { signal });
  const records = payload?.activities ?? payload?.data?.activities ?? payload;
  return getResourceList(records, 'project activities');
}

export async function markNotificationsRead(userId) {
  return request('/notifications/mark-read', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId }),
  });
}

export async function createProject(project) {
  return getResource(await request('/projects', {
    method: 'POST',
    body: JSON.stringify(project),
  }), 'project');
}

export async function getUsers({ signal, search, position } = {}) { // Accepts optional server-side member search filters.
  const query = new URLSearchParams(); // Builds the member endpoint query string.
  if (search?.trim()) query.set('search', search.trim()); // Sends the typed member search to the backend.
  if (position?.trim()) query.set('position', position.trim()); // Sends the selected team position to the backend.
  const queryString = query.toString(); // Serializes the active member filters.
  const path = queryString ? `/users?${queryString}` : '/users'; // Leaves the all-members endpoint unfiltered.
  return getResourceList(await request(path, { signal }), 'users'); // Returns the filtered backend members.
}

export async function createUser(user, token) {
  return getResource(await request('/users', {
    method: 'POST',
    headers: getAuthHeaders(token),
    body: JSON.stringify(user),
  }), 'user');
}

export async function updateUser(id, user) {
  const response = await request(`/users/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(user),
  });
  return response == null ? {} : getResource(response, 'user');
}

export async function deleteUser(id, userId, taskAssignments = []) { // Sends reassignment choices before deleting the user.
  await request(`/users/${encodeURIComponent(id)}`, { // Deletes the requested user resource.
    method: 'DELETE', // Uses the user deletion endpoint.
    headers: { 'X-User-Id': String(userId) }, // Lets middleware verify the active user.
    body: JSON.stringify({ task_assignments: taskAssignments }), // Reassigns the member's tasks as part of the delete request.
  });
}
