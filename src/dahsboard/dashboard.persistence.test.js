import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Dashboard from './dashboard';

const API_BASE_URL = 'http://127.0.0.1:8000/api';
const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
  sessionStorage.removeItem('zendoSelectedTeamPerson');
});

test('mobile navigation drawer closes after selecting a page or clicking outside', () => {
  const originalWidth = window.innerWidth;
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  global.fetch = jest.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ data: [] }),
  }));
  window.location.hash = '#dashboard';

  try {
    render(<Dashboard user={{ id: 5, name: 'Ada Lovelace', role: 'team_lead' }} onLogout={() => {}} onUserUpdate={() => {}} />);
    const menuToggle = screen.getByRole('button', { name: 'Open navigation menu' });
    fireEvent.click(menuToggle);

    expect(menuToggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'All Tasks' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'People' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Projects' }));
    expect(menuToggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(menuToggle);
    fireEvent.click(screen.getByRole('button', { name: 'Close navigation drawer' }));
    expect(menuToggle).toHaveAttribute('aria-expanded', 'false');
  } finally {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth });
  }
});

test('deleting a project task sends DELETE with the user id and reloads the task list', async () => { // Verifies project deletion and post-success list refresh.
  window.location.hash = '#dashboard'; // Starts the integration test on the Dashboard page.
  const user = { id: 5, name: 'Ada Lovelace', position: 'Team Lead' }; // Grants permission to delete a task.
  let activeTasks = [ // Holds the task records returned by the mock API.
    { id: 21, title: 'Keep task', status: 'todo', priority: 'Medium', user_id: 5, user }, // Remains active after deletion.
    { id: 22, title: 'Delete task', status: 'todo', priority: 'Medium', user_id: 5, project_id: 7, user }, // Is removed from the active API list.
  ];
  const requests = []; // Tracks API requests and methods for this test.
  const project = { id: 7, name: 'Website' }; // Supplies the project containing the task to delete.
  global.fetch = jest.fn(async (url, options = {}) => { // Mocks the dashboard API responses.
    requests.push({ url, options }); // Records every request for delete assertions.
    let data = []; // Returns empty lists for unrelated resources.
    if (url === `${API_BASE_URL}/tasks` && !options.method) data = activeTasks; // Returns the current active task records.
    if (url === `${API_BASE_URL}/projects` && !options.method) data = [project]; // Returns the project board containing the task.
    if (url === `${API_BASE_URL}/users` && !options.method) data = [user]; // Returns the active Team Lead user.
    if (url === `${API_BASE_URL}/tasks/22` && options.method === 'DELETE') activeTasks = activeTasks.filter((task) => task.id !== 22); // Removes the deleted task from the API fixture.
    return { ok: true, status: 200, json: async () => ({ data }) }; // Mimics the API's JSON response shape.
  });

  render(<Dashboard user={user} onLogout={() => {}} onUserUpdate={() => {}} />); // Renders the dashboard using API-backed tasks.
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Total Tasks' })).toBeInTheDocument()); // Waits for the Dashboard card to render.
  let taskCard = screen.getByRole('heading', { name: 'Total Tasks' }).closest('.content-card'); // Locates the active task-count card.
  await waitFor(() => expect(within(taskCard).getByRole('heading', { level: 1 })).toHaveTextContent('2')); // Shows the number of active API tasks.
  fireEvent.click(screen.getByRole('button', { name: 'Projects' })); // Opens the project board with task deletion controls.
  fireEvent.click(await screen.findByRole('button', { name: 'Delete Delete task' })); // Deletes one project task as a Team Lead.
  await waitFor(() => expect(requests.some(({ url, options }) => url === `${API_BASE_URL}/tasks/22` && options.method === 'DELETE')).toBe(true)); // Confirms the task deletion request succeeded.
  const deleteRequest = requests.find(({ url, options }) => url === `${API_BASE_URL}/tasks/22` && options.method === 'DELETE'); // Reads the project task DELETE request.
  expect(deleteRequest.options.headers['X-User-Id']).toBe('5'); // Identifies the active user on DELETE.
  await waitFor(() => expect(requests.some((request, index) => index > requests.indexOf(deleteRequest) && request.url === `${API_BASE_URL}/tasks` && !request.options.method)).toBe(true)); // Confirms the list reload follows successful deletion.
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Delete Delete task' })).not.toBeInTheDocument()); // Waits for the deleted task to leave the active list.
  fireEvent.click(screen.getByRole('button', { name: 'Dashboard' })); // Returns to the active task-count card.
  taskCard = screen.getByRole('heading', { name: 'Total Tasks' }).closest('.content-card'); // Reads the refreshed Dashboard card.
  expect(within(taskCard).getByRole('heading', { level: 1 })).toHaveTextContent('1'); // Confirms the count decreases with the active task list.
  fireEvent.click(screen.getByRole('button', { name: 'Open profile' })); // Opens the profile drawer after updating the task count.
  const profilePanel = await screen.findByRole('dialog', { name: 'Ada Lovelace' }); // Scopes checks to the current user's profile drawer.
  expect(within(profilePanel).queryByText('All-time tasks')).not.toBeInTheDocument(); // Keeps profile identity controls free of task counters.
});

test('changing a My Tasks table status sends the active user in the PUT body and header', async () => { // Verifies table status changes reach the API with actor identity.
  window.location.hash = '#dashboard'; // Starts from the normal Dashboard route.
  const user = { id: 5, name: 'Ada Lovelace', position: 'Employee' }; // Uses an ordinary owner with a numeric current-user id.
  let persistedTask = { id: 12, title: 'Table status task', status: 'todo', priority: 'Medium', user_id: '5', user: { id: '5', name: 'Ada Lovelace' } }; // Provides a filtered task with string-form owner ids.
  const requests = []; // Tracks the table status PUT and its payload.
  global.fetch = jest.fn(async (url, options = {}) => { // Mocks the dashboard task and user endpoints.
    requests.push({ url, options }); // Records every API request.
    if (url === `${API_BASE_URL}/tasks/12` && options.method === 'PUT') { persistedTask = { ...persistedTask, ...JSON.parse(options.body) }; return { ok: true, status: 200, json: async () => ({ data: persistedTask }) }; } // Persists and returns the status update.
    const data = url.startsWith(`${API_BASE_URL}/tasks?`) && url.includes('status=todo') ? [persistedTask] : url === `${API_BASE_URL}/users` ? [user] : []; // Returns the task only through server-side filtering, not the shared task cache.
    return { ok: true, status: 200, json: async () => ({ data }) }; // Provides a valid backend response.
  });
  render(<Dashboard user={user} onLogout={() => {}} onUserUpdate={() => {}} />); // Renders the dashboard with a filtered-only task.
  fireEvent.click(await screen.findByRole('button', { name: 'My Tasks' })); // Opens the task table.
  fireEvent.click(screen.getByRole('button', { name: /^Filter/ })); // Opens server-side task filters.
  fireEvent.click(screen.getByRole('button', { name: 'Statusa görə filter' })); // Opens status filter choices.
  fireEvent.click(screen.getByLabelText('To Do')); // Loads only To Do rows from the backend.
  fireEvent.click(screen.getByRole('button', { name: 'Tətbiq et' })); // Applies the filter and supplies a row absent from the shared cache.
  await screen.findByRole('button', { name: 'View details for Table status task' }); // Waits for the filtered task to appear in the table.
  fireEvent.click(await screen.findByRole('button', { name: 'Mark Table status task as in progress' })); // Changes the task status from the table.
  await waitFor(() => expect(requests.some(({ url, options }) => url === `${API_BASE_URL}/tasks/12` && options.method === 'PUT')).toBe(true)); // Waits for the status update request.
  expect(requests.filter(({ url, options }) => url === `${API_BASE_URL}/tasks/12` && options.method === 'PUT')).toHaveLength(1); // Confirms the direct PUT is not duplicated by shared state updates.
  const statusRequest = requests.find(({ url, options }) => url === `${API_BASE_URL}/tasks/12` && options.method === 'PUT'); // Reads the task status PUT.
  expect(statusRequest.options.headers).toEqual({ 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-User-Id': '5' }); // Sends the exact required JSON and user headers.
  expect(statusRequest.url).toBe(`${API_BASE_URL}/tasks/12`); // Sends the PUT to the task resource.
  expect(JSON.parse(statusRequest.options.body)).toEqual({ status: 'in-progress' }); // Sends only the new status in the request body.
});

test('saving task notes and an image sends both fields in the task PUT and Files renders them', async () => {
  const task = {
    id: 21,
    title: 'Review homepage',
    status: 'todo',
    priority: 'Medium',
    due_date: null,
    user_id: 9, // Keeps the task owner distinct from the user recording the status change.
    user: { id: 9, name: 'Grace Hopper' }, // Keeps the displayed task owner distinct from the active editor.
    notes: [],
    attachments: [],
  };
  let persistedTask = task; // Mimics backend persistence across the post-save reload.
  const project = { id: 7, name: 'Website' };
  const user = {
    id: 5,
    name: 'Ada Lovelace',
    first_name: 'Ada',
    last_name: 'Lovelace',
    position: 'Team Lead', // Lets the active user edit a task assigned to someone else.
  };
  const requests = [];
  global.fetch = jest.fn(async (url, options = {}) => {
    requests.push({ url, options });
    let data = [];
    if ((url === `${API_BASE_URL}/tasks` || url === `${API_BASE_URL}/tasks?project_id=7`) && !options.method) data = [persistedTask]; // Returns all tasks and the project-scoped task list.
    if (url === `${API_BASE_URL}/projects` && !options.method) data = [project];
    if (url === `${API_BASE_URL}/users` && !options.method) data = [user];
    if (url === `${API_BASE_URL}/tasks/21` && options.method === 'PUT') {
      persistedTask = { ...persistedTask, ...JSON.parse(options.body) }; // Retains prior fields when the separate status PUT is applied.
      data = persistedTask; // Returns the persisted task update.
    }
    return { ok: true, status: 200, json: async () => ({ data }) };
  });

  render(<Dashboard user={user} onLogout={() => {}} onUserUpdate={() => {}} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Projects' }));
  fireEvent.click(await screen.findByRole('button', { name: 'View details for Review homepage' }));
  const modal = within(screen.getByRole('dialog'));
  fireEvent.change(modal.getByLabelText('Status'), { target: { value: 'done' } }); // Changes status from the task edit modal.
  fireEvent.change(modal.getByLabelText('Note about this task'), {
    target: { value: 'Check the mobile layout.' },
  });
  fireEvent.change(document.getElementById('project-edit-attachment'), {
    target: { files: [new File(['image bytes'], 'homepage.png', { type: 'image/png' })] },
  });
  await waitFor(() => expect(modal.getByAltText('homepage.png')).toBeInTheDocument());
  fireEvent.click(modal.getByRole('button', { name: 'Save changes' }));

  await waitFor(() => {
    expect(requests.some(({ url, options }) => (
      url === `${API_BASE_URL}/tasks/21` && options.method === 'PUT'
    ))).toBe(true);
  });
  const taskPutRequests = requests.filter(({ url, options }) => url === `${API_BASE_URL}/tasks/21` && options.method === 'PUT'); // Collects the modal detail and status requests.
  expect(taskPutRequests).toHaveLength(2); // Sends task details and the changed status in separate PUT requests.
  const detailsRequest = taskPutRequests.find(({ options }) => JSON.parse(options.body).note); // Finds the request that saves the note and image.
  const statusRequest = taskPutRequests.find(({ options }) => JSON.parse(options.body).status === 'done'); // Finds the dedicated status-only PUT.
  const body = JSON.parse(detailsRequest.options.body); // Reads the non-status modal payload.
  expect(detailsRequest.options.headers['X-User-Id']).toBe('5'); // Identifies the active user on the details PUT.
  expect(body).not.toHaveProperty('status'); // Keeps status out of the task details request.
  expect(statusRequest.options.headers['X-User-Id']).toBe('5'); // Identifies the active user on the status PUT.
  expect(JSON.parse(statusRequest.options.body)).toEqual({ status: 'done' }); // Sends only the selected status in the status PUT body.
  expect(body.author).toBe('Ada Lovelace'); // Sends the active user's name in the modal task body.
  expect(body.notes).toEqual([
    expect.objectContaining({ text: 'Check the mobile layout.', created_at: expect.any(String) }),
  ]);
  expect(body.note).toBe('Check the mobile layout.'); // Sends the new note text separately for backend activity.
  expect(body.project_id).toBe(7);
  expect(body.attachments).toHaveLength(1);
  expect(body.attachments[0].dataUrl).toMatch(/^data:image\/png;base64,/);
  expect(body.notes[0].attachments).toHaveLength(1); // Pairs the uploaded image with its note share.
  expect(body.notes[0].attachments[0].dataUrl).toBe(body.attachments[0].dataUrl); // Persists the same image in the combined share.
  expect(body.attachments[0].uploaded_by).toBe('Ada Lovelace'); // Persists the requested image uploader field.
  expect(body.attachments[0].created_at).toEqual(expect.any(String)); // Persists the upload timestamp for Files.
  expect(body.notes[0].author).toBe('Ada Lovelace'); // Persists the requested note author field.
  expect(body.notes[0].author_name).toBe('Ada Lovelace'); // Verifies the note writer is persisted.
  expect(body.attachments[0].uploaded_by_name).toBe('Ada Lovelace'); // Verifies the image uploader is persisted.
  await waitFor(() => expect(requests.some(({ url }) => url === `${API_BASE_URL}/tasks?project_id=7`)).toBe(true)); // Confirms project Files data is refreshed after saving.
  await waitFor(() => expect(requests.filter(({ url }) => url === `${API_BASE_URL}/projects/7/activities`).length).toBeGreaterThanOrEqual(2)); // Confirms activities load initially and after saving.

  fireEvent.click(screen.getByRole('button', { name: 'Files' }));
  const files = screen.getByRole('region', { name: 'Project files' });
  expect(files).toHaveTextContent('Review homepage');
  expect(files).toHaveTextContent('Check the mobile layout.');
  expect(files).toHaveTextContent('Added by: Ada Lovelace'); // Shows the combined share attribution in Files.
  expect(files.querySelectorAll('.project-file-share-card')).toHaveLength(1); // Keeps the note and image together in one card.
  expect(within(files).getByRole('img', { name: 'Review homepage attachment' })).toHaveAttribute(
    'src',
    body.attachments[0].dataUrl
  );

  fireEvent.click(screen.getByRole('button', { name: 'Board' })); // Returns to the project board for the drag update.
  fireEvent.drop(document.querySelectorAll('.project-column')[1], { dataTransfer: { getData: () => '21' } }); // Moves the owned task to In Progress.
  await waitFor(() => expect(requests.filter(({ url, options }) => url === `${API_BASE_URL}/tasks/21` && options.method === 'PUT')).toHaveLength(3)); // Waits for the Board status PUT after both modal requests.
  const dragRequest = requests.find(({ url, options }) => url === `${API_BASE_URL}/tasks/21` && options.method === 'PUT' && JSON.parse(options.body).status === 'in-progress'); // Finds the Board status-only request.
  const dragBody = JSON.parse(dragRequest.options.body); // Reads the status update payload.
  const statusPutIndex = requests.findIndex(({ url, options }) => url === `${API_BASE_URL}/tasks/21` && options.method === 'PUT' && JSON.parse(options.body).status === 'in-progress'); // Locates the successful status request.
  const activityRefreshIndex = requests.findIndex((request, index) => index > statusPutIndex && request.url === `${API_BASE_URL}/projects/7/activities`); // Finds the first activity GET after the status PUT.
  expect(dragBody.status).toBe('in-progress'); // Sends the new status under the status key.
  expect(dragBody).toEqual({ status: 'in-progress' }); // Sends only the new status in the Board PUT body.
  expect(dragRequest.options.headers['X-User-Id']).toBe('5'); // Identifies the active user on the Board status PUT.
  expect(body.note).toBe('Check the mobile layout.'); // Preserves note content in the separate details PUT.
  expect(body.notes).toHaveLength(1); // Preserves notes in the separate details PUT.
  expect(body.attachments).toHaveLength(1); // Preserves images in the separate details PUT.
  expect(activityRefreshIndex).toBe(statusPutIndex + 1); // Requests project activity immediately after the PUT succeeds.
  await waitFor(() => expect(requests.filter(({ url }) => url === `${API_BASE_URL}/projects/7/activities`).length).toBeGreaterThanOrEqual(3)); // Refreshes activities after the drag.
});

test('requires every person field and avoids posting until all fields are filled', async () => { // Verifies required fields and the no-POST validation path.
  const requests = []; // Tracks all requests to confirm invalid values never reach the API.
  global.fetch = jest.fn(async (url, options = {}) => { // Mocks the dashboard resource endpoints.
    requests.push({ url, options }); // Records each request and its method.
    let data = []; // Uses an empty list for the dashboard's initial GET requests.
    if (url === `${API_BASE_URL}/users` && options.method === 'POST') { // Handles a valid new-person submission.
      data = { id: 8, ...JSON.parse(options.body) }; // Returns the created person in the API response shape.
    }
    return { ok: true, status: 200, json: async () => ({ data }) }; // Returns a successful Laravel response.
  });

  window.location.hash = '#dashboard'; // Starts this test on the Dashboard page.
  render(<Dashboard user={{ id: 5, name: 'Ada Lovelace', position: 'Team Lead', token: 'lead-token' }} onLogout={() => {}} onUserUpdate={() => {}} />); // Mounts the add-person form as a Team Lead.
  fireEvent.click(await screen.findByRole('button', { name: /New People/ })); // Opens the shared Add a new person modal.
  const dialog = screen.getByRole('dialog', { name: 'Add a new person' }); // Scopes form checks to the modal.
  const firstName = within(dialog).getByLabelText('First name'); // Finds the required first-name input.
  const lastName = within(dialog).getByLabelText('Last name'); // Finds the required last-name input.
  const email = within(dialog).getByLabelText('Email');
  const position = within(dialog).getByLabelText('Position'); // Finds the required position selector.
  expect(within(position).getByRole('option', { name: 'Team Lead' })).toBeEnabled(); // Allows Team Leads to select the Team Lead role.
  const submitButton = within(dialog).getByRole('button', { name: 'Add person' }); // Finds the submit button.
  expect(firstName).toBeRequired(); // Confirms first name is natively required.
  expect(lastName).toBeRequired(); // Confirms last name is natively required.
  expect(email).toBeRequired();
  expect(position).toBeRequired(); // Confirms the placeholder position is not a valid selection.
  expect(submitButton).toBeEnabled(); // Keeps the submit button active for custom validation feedback.
  fireEvent.click(submitButton); // Attempts to submit with all fields empty.
  expect(firstName).toHaveStyle({ border: '1.5px solid #ef4444' }); // Highlights the missing first name in red.
  expect(lastName).toHaveStyle({ border: '1.5px solid #ef4444' }); // Highlights the missing last name in red.
  expect(email).toHaveStyle({ border: '1.5px solid #ef4444' });
  expect(position).toHaveStyle({ border: '1.5px solid #ef4444' }); // Highlights the unselected position in red.
  expect(within(dialog).getAllByText('Bu xana mütləq doldurulmalıdır')).toHaveLength(2); // Shows separate warnings for both missing names.
  expect(within(dialog).getByText('Zəhmət olmasa düzgün email daxil edin')).toBeInTheDocument();
  expect(within(dialog).getByText('Zəhmət olmasa vəzifə seçin')).toBeInTheDocument(); // Shows the position-specific warning.
  expect(requests.filter(({ url, options }) => url === `${API_BASE_URL}/users` && options.method === 'POST')).toHaveLength(0); // Confirms invalid fields cause no POST.

  fireEvent.change(firstName, { target: { value: 'Ada' } }); // Fills the first name.
  expect(firstName).not.toHaveStyle({ border: '1.5px solid #ef4444' }); // Clears the first-name border as soon as the user types.
  expect(within(dialog).getAllByText('Bu xana mütləq doldurulmalıdır')).toHaveLength(1); // Removes only the corrected field warning.
  fireEvent.change(lastName, { target: { value: 'Lovelace' } }); // Fills the last name.
  expect(within(dialog).queryByText('Bu xana mütləq doldurulmalıdır')).not.toBeInTheDocument(); // Clears the last-name warning after typing.
  fireEvent.change(email, { target: { value: 'ada@example.com' } });
  expect(within(dialog).queryByText('Zəhmət olmasa düzgün email daxil edin')).not.toBeInTheDocument();
  fireEvent.change(position, { target: { value: 'UI/UX Designer' } }); // Selects an available non-empty position.
  expect(within(dialog).queryByText('Zəhmət olmasa vəzifə seçin')).not.toBeInTheDocument(); // Clears the position warning after selection.
  expect(submitButton).toBeEnabled(); // Enables submission only after every field is valid.
  fireEvent.click(submitButton); // Submits the complete form.
  await waitFor(() => expect(requests.some(({ url, options }) => url === `${API_BASE_URL}/users` && options.method === 'POST')).toBe(true)); // Confirms valid values are sent to the API.
});

test('ordinary employees can create tasks but cannot open the add-person UI', async () => {
  const requests = [];
  global.fetch = jest.fn(async (url, options = {}) => {
    requests.push({ url, options });
    return { ok: true, status: 200, json: async () => ({ data: [] }) };
  });

  window.location.hash = '#dashboard';
  render(<Dashboard user={{ id: 8, name: 'Regular Employee', role: 'employee', token: 'employee-token' }} onLogout={() => {}} onUserUpdate={() => {}} />);
  expect(screen.getByRole('button', { name: 'My Profile' })).toBeInTheDocument();
  expect(await screen.findByRole('button', { name: /New Task/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'My Tasks' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /New People/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('dialog', { name: 'Add a new person' })).not.toBeInTheDocument();

  window.location.hash = '#team';
  fireEvent(window, new Event('hashchange'));
  expect(await screen.findByRole('heading', { name: 'Regular Employee' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Add Member' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Back to Team' })).not.toBeInTheDocument();
  expect(screen.queryByRole('dialog', { name: 'Add a new person' })).not.toBeInTheDocument();
  expect(requests.filter(({ url, options }) => url === `${API_BASE_URL}/users` && options.method === 'POST')).toHaveLength(0);
});

test('ordinary employees see and create only their own dashboard, People, and My Tasks items', async () => {
  const user = { id: 8, name: 'Ada Worker', position: 'Designer', email: 'ada@example.test', role: 'employee' };
  const otherUser = { id: 9, name: 'Grace Hopper', position: 'Engineer', email: 'grace@example.test' };
  let activeTasks = [
    { id: 20, title: 'Ada personal task', status: 'todo', user_id: 8, user },
    { id: 21, title: 'Grace personal task', status: 'done', user_id: 9, user: otherUser },
  ];
  const requests = [];
  global.fetch = jest.fn(async (url, options = {}) => {
    requests.push({ url, options });
    let data = [];
    if (url === `${API_BASE_URL}/tasks` && options.method === 'POST') {
      const createdTask = { id: 22, ...JSON.parse(options.body), user };
      activeTasks = [createdTask, ...activeTasks];
      data = createdTask;
    } else if (url === `${API_BASE_URL}/tasks` && !options.method) {
      data = activeTasks;
    } else if (url === `${API_BASE_URL}/users` && !options.method) {
      data = [user, otherUser];
    }
    return { ok: true, status: 200, json: async () => ({ data }) };
  });

  window.location.hash = '#dashboard';
  render(<Dashboard user={user} onLogout={() => {}} onUserUpdate={() => {}} />);

  const employeeHeader = document.querySelector('.employee-header-profile');
  expect(within(employeeHeader).getByText('Ada Worker')).toBeInTheDocument();
  expect(within(employeeHeader).getByText('Designer')).toBeInTheDocument();
  const dashboardStats = screen.getByRole('heading', { name: 'Total Tasks' }).closest('.content-card');
  await waitFor(() => expect(within(dashboardStats).getByRole('heading', { level: 1 })).toHaveTextContent('1'));
  expect(within(dashboardStats).getByText('0 completed')).toBeInTheDocument();
  expect(screen.getByText('Ada personal task')).toBeInTheDocument();
  expect(screen.queryByText('Grace personal task')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'My Tasks' }));
  expect(screen.getByRole('heading', { name: 'My Tasks' })).toBeInTheDocument();
  const taskStats = screen.getByRole('heading', { name: 'Total Tasks' }).closest('.card');
  await waitFor(() => expect(within(taskStats).getByText('1')).toBeInTheDocument());
  expect(screen.getByRole('button', { name: 'View details for Ada personal task' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'View details for Grace personal task' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'New Task' }));
  expect(screen.getByLabelText('People')).toHaveValue('Ada Worker');
  expect(screen.getByLabelText('People')).toHaveAttribute('readonly');
  fireEvent.change(document.getElementById('new-task-title'), { target: { value: 'New personal task' } });
  fireEvent.change(document.getElementById('new-task-date'), { target: { value: '31/12/2099' } });
  fireEvent.change(document.getElementById('new-task-time'), { target: { value: '10:30' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create task' }));

  expect(await screen.findByRole('button', { name: 'View details for New personal task' })).toBeInTheDocument();
  await waitFor(() => expect(within(taskStats).getByText('2')).toBeInTheDocument());
  const createRequest = requests.find(({ url, options }) => url === `${API_BASE_URL}/tasks` && options.method === 'POST');
  expect(JSON.parse(createRequest.options.body).user_id).toBe(8);

  fireEvent.click(screen.getByRole('button', { name: 'My Profile' }));
  expect(await screen.findByRole('heading', { name: 'Ada Worker' })).toBeInTheDocument();
  expect(screen.getByText('ada@example.test')).toBeInTheDocument();
  expect(screen.queryByText('Grace Hopper')).not.toBeInTheDocument();
  expect(screen.queryByText('grace@example.test')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Add Member' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /2 tasks/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Back to Team' })).not.toBeInTheDocument();
  expect(screen.getByText('ada@example.test')).toBeInTheDocument();
  expect(screen.getByText('All-time tasks').nextElementSibling).toHaveTextContent('2');
  expect(screen.getByRole('heading', { name: 'Ada personal task' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'New personal task' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Grace personal task' })).not.toBeInTheDocument();
});

test('Team Leads can create a Team Lead from the Team Add Member modal', async () => {
  const requests = [];
  global.fetch = jest.fn(async (url, options = {}) => {
    requests.push({ url, options });
    const data = options.method === 'POST'
      ? { id: 10, ...JSON.parse(options.body) }
      : [];
    return { ok: true, status: 200, json: async () => ({ data }) };
  });

  window.location.hash = '#team';
  render(<Dashboard user={{ id: 5, name: 'Team Lead', role: 'team_lead', token: 'lead-token' }} onLogout={() => {}} onUserUpdate={() => {}} />);
  expect(screen.getByRole('button', { name: 'All Tasks' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'All Tasks' }));
  expect(await screen.findByRole('heading', { name: 'All Tasks' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Team' }));
  expect(screen.getByRole('button', { name: 'Team' })).toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', { name: 'Add Member' }));

  const dialog = screen.getByRole('dialog', { name: 'Add a new person' });
  fireEvent.change(within(dialog).getByLabelText('First name'), { target: { value: 'New' } });
  fireEvent.change(within(dialog).getByLabelText('Last name'), { target: { value: 'Lead' } });
  fireEvent.change(within(dialog).getByLabelText('Email'), { target: { value: 'new.lead@example.com' } });
  const position = within(dialog).getByLabelText('Position');
  fireEvent.change(position, { target: { value: 'Team Lead' } });
  expect(position).toHaveValue('Team Lead');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Add person' }));

  await waitFor(() => expect(requests.some(({ url, options }) => url === `${API_BASE_URL}/users` && options.method === 'POST')).toBe(true));
  const createRequest = requests.find(({ url, options }) => url === `${API_BASE_URL}/users` && options.method === 'POST');
  expect(JSON.parse(createRequest.options.body)).toEqual({
    first_name: 'New',
    last_name: 'Lead',
    email: 'new.lead@example.com',
    position: 'Team Lead',
    role: 'team_lead',
  });
});

test('deleting a member sends task assignments and refreshes users and tasks', async () => {
  const lead = { id: 1, name: 'Team Lead', role: 'team_lead' };
  const removedMember = { id: 7, name: 'Taylor Reed', position: 'Designer' };
  const replacement = { id: 8, name: 'Kazim Aliyev', position: 'Developer' };
  const memberTask = {
    id: 31,
    title: 'Taylor task',
    status: 'todo',
    user_id: removedMember.id,
    user: removedMember,
  };
  let users = [lead, removedMember, replacement];
  let tasks = [memberTask];
  const requests = [];
  global.fetch = jest.fn(async (url, options = {}) => {
    requests.push({ url, options });
    if (url === `${API_BASE_URL}/users/7` && options.method === 'DELETE') {
      users = [lead, replacement];
      tasks = [{ ...memberTask, user_id: lead.id, user: lead }];
      return { ok: true, status: 204, json: async () => null };
    }
    if (url === `${API_BASE_URL}/users` && !options.method) {
      return { ok: true, status: 200, json: async () => ({ data: users }) };
    }
    if (url === `${API_BASE_URL}/tasks` && !options.method) {
      return { ok: true, status: 200, json: async () => ({ data: tasks }) };
    }
    return { ok: true, status: 200, json: async () => ({ data: [] }) };
  });

  sessionStorage.setItem('zendoSelectedTeamPerson', removedMember.name);
  window.location.hash = '#team-member';
  render(<Dashboard user={lead} onLogout={() => {}} onUserUpdate={() => {}} />);

  expect(await screen.findByRole('heading', { name: removedMember.name })).toBeInTheDocument();
  expect(await screen.findByRole('heading', { name: memberTask.title })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: `More options for ${removedMember.name}` }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
  expect(screen.getByRole('checkbox', { name: `Tapşırığı seç: ${memberTask.title}` })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Sil' }));

  await waitFor(() => expect(screen.getByRole('heading', { name: 'Team' })).toBeInTheDocument());
  const deleteRequest = requests.find(({ url, options }) => url === `${API_BASE_URL}/users/7` && options.method === 'DELETE');
  expect(JSON.parse(deleteRequest.options.body)).toEqual({
    task_assignments: [{ task_id: memberTask.id, new_user_id: lead.id }],
  });
  expect(requests.filter(({ url, options }) => url === `${API_BASE_URL}/users` && !options.method)).toHaveLength(2);
  expect(requests.filter(({ url, options }) => url === `${API_BASE_URL}/tasks` && !options.method)).toHaveLength(2);
  expect(screen.queryByRole('button', { name: /Taylor Reed/ })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Kazim Aliyev/ })).toBeInTheDocument();
});
