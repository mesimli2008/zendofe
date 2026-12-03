import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';

const originalFetch = global.fetch;

beforeEach(() => {
  window.location.hash = '#dashboard'; // Starts each test from the Dashboard unless it selects a page explicitly.
  localStorage.setItem('zendoUser', JSON.stringify({ name: 'Test User' }));
  global.fetch = jest.fn(async (url, options = {}) => {
    if (!options.method) {
      const data = url.endsWith('/projects') // Supplies a project for required task creation.
        ? [{ id: 5, name: 'Website' }] // Makes the project selector usable.
        : url.endsWith('/users') // Supplies a valid assignee for required task creation.
          ? [{ id: 3, name: 'Test User', first_name: 'Test', last_name: 'User' }] // Makes the assignee picker usable.
          : []; // Keeps unrelated dashboard resources empty.
      return { ok: true, status: 200, json: async () => ({ data }) }; // Returns resource-specific GET fixtures.
    }

    const body = JSON.parse(options.body);
    if (url.endsWith('/projects')) {
      return {
        ok: true,
        status: 201,
        json: async () => ({ id: 5, ...body }),
      };
    }
    return {
      ok: true,
      status: 201,
      json: async () => ({ id: 10, ...body }),
    };
  });
});

afterEach(() => {
  global.fetch = originalFetch;
  localStorage.removeItem('zendoUser');
});

test('Create a new task sends date and time together as due_date', async () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /New Task/ }));
  const taskTitle = screen.getByLabelText('Task title'); // Finds the required task title input.
  const assigneeInput = screen.getByRole('combobox', { name: 'People' }); // Finds the required assignee picker.
  expect(screen.queryByLabelText('Project')).not.toBeInTheDocument(); // Confirms the task modal has no project selector.
  expect(screen.queryByRole('option', { name: 'Select project' })).not.toBeInTheDocument(); // Confirms the project placeholder is removed.
  fireEvent.click(screen.getByRole('button', { name: 'Create task' })); // Attempts to submit all required fields empty.
  expect(taskTitle).toHaveStyle({ border: '1.5px solid #ef4444' }); // Highlights the missing task title.
  expect(assigneeInput).toHaveStyle({ border: '1.5px solid #ef4444' }); // Highlights the missing assignee.
  expect(screen.getAllByText('Bu xana mütləq doldurulmalıdır')).toHaveLength(4); // Shows separate warnings for each required task field.
  expect(global.fetch.mock.calls.some(([url, options]) => url.endsWith('/tasks') && options.method === 'POST')).toBe(false); // Confirms invalid task values do not reach the API.
  fireEvent.change(taskTitle, { target: { value: 'Review launch' } }); // Fills the task title.
  fireEvent.change(assigneeInput, { target: { value: 'Test User' } }); // Searches for the valid assignee.
  fireEvent.click(await screen.findByRole('button', { name: 'Test User' })); // Selects the matching assignee option.
  expect(taskTitle).not.toHaveStyle({ border: '1.5px solid #ef4444' }); // Clears the title error as soon as it is corrected.
  expect(assigneeInput).not.toHaveStyle({ border: '1.5px solid #ef4444' }); // Clears the assignee error after selection.
  const dueDate = new Date(); // Starts from the current local date for a stable future due date.
  dueDate.setDate(dueDate.getDate() + 1); // Uses tomorrow to avoid a date that may already be past.
  const dateIso = `${dueDate.getFullYear()}-${String(dueDate.getMonth() + 1).padStart(2, '0')}-${String(dueDate.getDate()).padStart(2, '0')}`; // Formats the expected backend date.
  const dateDayFirst = `${String(dueDate.getDate()).padStart(2, '0')}/${String(dueDate.getMonth() + 1).padStart(2, '0')}/${dueDate.getFullYear()}`; // Formats the task date input.
  fireEvent.change(screen.getByLabelText('Date'), {
    target: { value: dateDayFirst }, // Supplies the required future due date.
  });
  fireEvent.change(screen.getByLabelText('Time'), {
    target: { value: '19:56' }, // Supplies the required due time.
  });
  expect(screen.queryByText('Bu xana mütləq doldurulmalıdır')).not.toBeInTheDocument(); // Confirms date and time warnings clear after entry.
  fireEvent.click(screen.getByRole('button', { name: 'Create task' }));

  await waitFor(() => {
    const taskRequest = global.fetch.mock.calls.find(([url, options]) => (
      url.endsWith('/tasks') && options.method === 'POST'
    ));
    expect(taskRequest).toBeDefined();
    expect(JSON.parse(taskRequest[1].body).due_date).toBe(`${dateIso} 19:56:00`); // Confirms the selected date and time are combined.
    expect(JSON.parse(taskRequest[1].body).project_id).toBeNull(); // Confirms dashboard tasks are unassigned to a project.
  });
});

test('project board columns do not show Add Task buttons to Team Leads', async () => { // Verifies the board has no task-add actions.
  window.location.hash = '#projects'; // Opens the board before the dashboard mounts.
  localStorage.setItem('zendoUser', JSON.stringify({ name: 'Test User', position: 'Team Lead' })); // Allows access to project board actions.
  render(<App />); // Mounts the dashboard with a project-scoped task context.
  await waitFor(() => expect(global.fetch.mock.calls.some(([url]) => url.endsWith('/projects/5/activities'))).toBe(true)); // Waits for the project ID to load into the board.
  expect(screen.queryByRole('button', { name: '+ Add Task' })).not.toBeInTheDocument(); // Hides column task-add actions even for Team Leads.
});

test('limits the month and replaces a past date with today', () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /New Task/ }));
  const dateInput = screen.getByLabelText('Date');

  fireEvent.change(dateInput, { target: { value: '15/15/2028' } });
  expect(dateInput).toHaveValue('15/12/2028');

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayValue = [
    String(yesterday.getDate()).padStart(2, '0'),
    String(yesterday.getMonth() + 1).padStart(2, '0'),
    yesterday.getFullYear(),
  ].join('/');
  fireEvent.change(dateInput, { target: { value: yesterdayValue } });

  const today = new Date();
  const todayValue = [
    String(today.getDate()).padStart(2, '0'),
    String(today.getMonth() + 1).padStart(2, '0'),
    today.getFullYear(),
  ].join('/');
  expect(dateInput).toHaveValue(todayValue);
  expect(screen.getByRole('alert')).toHaveTextContent('Past dates are not allowed');
});

test('Create a new project sends its task date and time together as due_date', async () => {
  localStorage.setItem('zendoUser', JSON.stringify({ name: 'Test User', position: 'Team Lead' })); // Gives the test permission to create a project.
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /New project/ }));
  const projectName = screen.getByLabelText('Project name'); // Finds the required project-name input.
  fireEvent.click(screen.getByRole('button', { name: 'Create project' })); // Attempts project creation without its required name.
  expect(projectName).toHaveStyle({ border: '1.5px solid #ef4444' }); // Highlights the missing project name.
  expect(screen.getByText('Bu xana mütləq doldurulmalıdır')).toBeInTheDocument(); // Shows the required-name warning.
  expect(global.fetch.mock.calls.some(([url, options]) => url.endsWith('/projects') && options.method === 'POST')).toBe(false); // Confirms invalid project values do not reach the API.
  fireEvent.change(screen.getByLabelText('Project name'), {
    target: { value: 'Website' }, // Fills the required project name.
  });
  expect(projectName).not.toHaveStyle({ border: '1.5px solid #ef4444' }); // Clears the project-name warning while typing.
  fireEvent.change(screen.getByLabelText('Task name'), {
    target: { value: 'Review launch' }, // Adds the optional project task.
  });
  const dueDate = new Date(); // Starts from the current local date for a stable future deadline.
  dueDate.setDate(dueDate.getDate() + 1); // Uses tomorrow so the deadline remains valid.
  const dateIso = `${dueDate.getFullYear()}-${String(dueDate.getMonth() + 1).padStart(2, '0')}-${String(dueDate.getDate()).padStart(2, '0')}`; // Formats the date input value.
  fireEvent.change(screen.getByLabelText('Date'), {
    target: { value: dateIso }, // Starts the optional date and time pair.
  });
  fireEvent.click(screen.getByRole('button', { name: 'Create project' })); // Checks that an incomplete date/time pair is rejected.
  expect(screen.getByText('Bu xana mütləq doldurulmalıdır')).toBeInTheDocument(); // Shows the missing-time warning.
  expect(global.fetch.mock.calls.some(([url, options]) => url.endsWith('/projects') && options.method === 'POST')).toBe(false); // Avoids project creation until the date/time pair is complete.
  fireEvent.change(screen.getByLabelText('Time'), {
    target: { value: '19:56' }, // Completes the optional date/time pair.
  });
  expect(screen.queryByText('Bu xana mütləq doldurulmalıdır')).not.toBeInTheDocument(); // Clears the time warning once entered.
  fireEvent.click(screen.getByRole('button', { name: 'Create project' }));

  await waitFor(() => {
    const taskRequest = global.fetch.mock.calls.find(([url, options]) => (
      url.endsWith('/tasks') && options.method === 'POST'
    ));
    expect(taskRequest).toBeDefined();
    expect(JSON.parse(taskRequest[1].body).due_date).toBe(`${dateIso} 19:56:00`); // Confirms the project task deadline combines date and time.
  });
});
