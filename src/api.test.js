import {
  createProject,
  createTask,
  createUser,
  deleteTask,
  deleteUser,
  getProjects,
  getProjectActivities,
  getTasks,
  getUsers,
  updateTask,
} from './api';

const originalFetch = global.fetch;
const API_BASE_URL = 'http://127.0.0.1:8000/api';

beforeEach(() => {
  ['token', 'access_token', 'zendoUser', 'user'].forEach((key) => localStorage.removeItem(key));
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ id: 1 }),
  });
});

afterEach(() => {
  global.fetch = originalFetch;
});

test('loads task, project, and user lists from the Laravel API', async () => {
  global.fetch.mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ data: [] }),
  });

  await getTasks();
  await getProjects();
  await getUsers();

  expect(global.fetch.mock.calls.map(([url]) => url)).toEqual([
    `${API_BASE_URL}/tasks`,
    `${API_BASE_URL}/projects`,
    `${API_BASE_URL}/users`,
  ]);
});

test('encodes task filters and deadline directions as Laravel API query parameters', async () => { // Verifies selected filters are sent to the server.
  global.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: [] }) }); // Returns a valid empty task list.
  await getTasks({ status: ['todo', 'in-progress'], priority: ['high', 'medium'], sort_deadline: 'asc' }); // Requests the selected status, priority, and nearest-deadline filters.
  await getTasks({ sort_deadline: 'desc' }); // Requests the farthest-deadline ordering.
  await getTasks({ user_id: 17, search: 'Launch plan', status: ['todo'], priority: ['high'], sort_deadline: 'desc' }); // Requests member-specific tasks by search and filters.
  expect(global.fetch.mock.calls.map(([url]) => url)).toEqual([`${API_BASE_URL}/tasks?status=todo%2Cin-progress&priority=high%2Cmedium&sort_deadline=asc`, `${API_BASE_URL}/tasks?sort_deadline=desc`, `${API_BASE_URL}/tasks?user_id=17&search=Launch+plan&status=todo&priority=high&sort_deadline=desc`]); // Confirms both deadline directions and member task query parameters.
});

test('encodes team member search and position filters for Laravel', async () => { // Verifies Team queries use the users API.
  global.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: [] }) }); // Returns a valid empty member list.
  await getUsers({ search: 'Brennan Durgan', position: 'Designer' }); // Requests matching team members.
  expect(global.fetch).toHaveBeenCalledWith(`${API_BASE_URL}/users?search=Brennan+Durgan&position=Designer`, expect.any(Object)); // Confirms the server receives both filters.
});

test('requests every task for one project without filtering by task owner', async () => { // Verifies Files can load team-wide project tasks.
  global.fetch.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: [] }) }); // Returns the project's task rows.
  await getTasks({ project_id: 7 }); // Requests project tasks without sending a user id.
  expect(global.fetch).toHaveBeenCalledWith(`${API_BASE_URL}/tasks?project_id=7`, expect.any(Object)); // Confirms the project-only filter.
});

test('sends Board search terms with their project id to the tasks endpoint', async () => { // Verifies Board queries are scoped on the backend.
  global.fetch.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: [] }) }); // Returns a valid empty result list.
  await getTasks({ project_id: 7, search: 'launch' }); // Requests matching tasks in the selected project.
  expect(global.fetch).toHaveBeenCalledWith(`${API_BASE_URL}/tasks?project_id=7&search=launch`, expect.any(Object)); // Confirms both server-side query parameters.
});

test('loads project activity history from the project activities endpoint', async () => {
  const activity = { id: 9, description: 'Status changed', created_at: '2026-06-02T10:30:00Z' };
  global.fetch.mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ data: [activity] }),
  });

  await expect(getProjectActivities(7)).resolves.toEqual([activity]);

  expect(global.fetch).toHaveBeenCalledWith(
    `${API_BASE_URL}/projects/7/activities`,
    expect.objectContaining({ headers: expect.objectContaining({ Accept: 'application/json' }) })
  );
});

test('accepts a direct array from the project activity endpoint', async () => { // Supports Laravel responses that return activities without a data wrapper.
  const activity = { id: 10, description: 'Status changed', created_at: '2026-06-02T10:30:00Z' }; // Represents one activity row.
  global.fetch.mockResolvedValueOnce({ ok: true, status: 200, json: async () => [activity] }); // Returns the direct-array response shape.
  await expect(getProjectActivities(7)).resolves.toEqual([activity]); // Preserves the activity list.
});

test('sends supported create payloads to their resource endpoints', async () => {
  await createTask({
    title: 'Review design',
    priority: 'High',
    status: 'todo',
    due_date: '2026-12-01',
    user_id: 7,
    project_id: 4,
  });
  await createProject({ name: 'Website' });
  await createUser({ name: 'Ada Lovelace', position: 'Developer' });

  expect(global.fetch.mock.calls.map(([url, options]) => [
    url,
    options.method,
    JSON.parse(options.body),
  ])).toEqual([
    [`${API_BASE_URL}/tasks`, 'POST', {
      title: 'Review design',
      priority: 'High',
      status: 'todo',
      due_date: '2026-12-01',
      user_id: 7,
      project_id: 4,
    }],
    [`${API_BASE_URL}/projects`, 'POST', { name: 'Website' }],
    [`${API_BASE_URL}/users`, 'POST', { name: 'Ada Lovelace', position: 'Developer' }],
  ]);
});

test('sends the active session token when creating an invited user', async () => {
  await createUser({
    first_name: 'Ada',
    last_name: 'Lovelace',
    email: 'ada@example.com',
    position: 'Developer',
    role: 'employee',
  }, 'lead-token');

  expect(global.fetch).toHaveBeenCalledWith(
    `${API_BASE_URL}/users`,
    expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ Authorization: 'Bearer lead-token' }),
    })
  );
});

test('updates and deletes a task using its resource id', async () => {
  await updateTask(12, {
    title: 'Review design',
    priority: 'High',
    status: 'done',
    due_date: '2026-12-01',
    user_id: 7,
    project_id: 4,
    notes: [{ id: 'note-1', text: 'Check the mobile layout.' }],
    attachments: [{ name: 'review.png', dataUrl: 'data:image/png;base64,dGVzdA==' }],
  }, 7); // Supplies the current user's id for the update request.
  global.fetch.mockResolvedValueOnce({ ok: true, status: 204 });
  await deleteTask(12, 7); // Sends the current user's id with the delete request.

  expect(global.fetch.mock.calls[0][0]).toBe(`${API_BASE_URL}/tasks/12`);
  expect(global.fetch.mock.calls[0][1].method).toBe('PUT');
  expect(global.fetch.mock.calls[0][1].headers).toEqual(expect.objectContaining({ 'X-User-Id': '7' })); // Verifies the update authorization header.
  expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual(expect.objectContaining({
    notes: [{ id: 'note-1', text: 'Check the mobile layout.' }],
    attachments: [{ name: 'review.png', dataUrl: 'data:image/png;base64,dGVzdA==' }],
  }));
  expect(global.fetch.mock.calls[1]).toEqual([
    `${API_BASE_URL}/tasks/12`,
    expect.objectContaining({ method: 'DELETE', headers: expect.objectContaining({ 'X-User-Id': '7' }) }), // Verifies the middleware identity header.
  ]);
});

test('preserves a 403 status so delete callers can show an authorization error', async () => { // Verifies forbidden responses remain distinguishable.
  global.fetch.mockResolvedValueOnce({ ok: false, status: 403 }); // Simulates backend denial.
  await expect(deleteTask(12, 7)).rejects.toMatchObject({ status: 403 }); // Exposes forbidden status to the page handler.
});

test('sends the active user id and task assignments with user delete requests', async () => { // Verifies task reassignment data and middleware identity are sent together.
  global.fetch.mockResolvedValueOnce({ ok: true, status: 204 }); // Returns successful deletion.
  const taskAssignments = [{ task_id: 12, new_user_id: 9 }];
  await deleteUser(23, 7, taskAssignments); // Deletes a user and assigns their task as the current Team Lead.
  expect(global.fetch).toHaveBeenCalledWith(
    `${API_BASE_URL}/users/23`,
    expect.objectContaining({
      method: 'DELETE',
      headers: expect.objectContaining({ 'X-User-Id': '7' }),
      body: JSON.stringify({ task_assignments: taskAssignments }),
    })
  ); // Confirms the identity header and reassignment payload.
});

test('adds the stored token to task delete requests', async () => {
  localStorage.setItem('zendoUser', JSON.stringify({ token: 'session-token' }));

  await deleteTask(12, 7);

  expect(global.fetch).toHaveBeenCalledWith(
    `${API_BASE_URL}/tasks/12`,
    expect.objectContaining({
      method: 'DELETE',
      headers: expect.objectContaining({
        'X-User-Id': '7',
        Authorization: 'Bearer session-token',
      }),
    })
  );
});

test('uses access_token storage when no top-level token exists', async () => {
  localStorage.setItem('access_token', 'access-token-value');

  await getTasks();

  expect(global.fetch).toHaveBeenCalledWith(
    `${API_BASE_URL}/tasks`,
    expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer access-token-value' }),
    })
  );
});

test('adds the stored token to other resource requests', async () => {
  localStorage.setItem('token', 'top-level-token');

  await getProjects();

  expect(global.fetch).toHaveBeenCalledWith(
    `${API_BASE_URL}/projects`,
    expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer top-level-token' }),
    })
  );
});
