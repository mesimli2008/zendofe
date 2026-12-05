import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
  const projectInput = screen.getByLabelText('Project'); // Finds the optional project selector.
  expect(await within(projectInput).findByRole('option', { name: 'Website' })).toBeInTheDocument(); // Uses projects loaded from the API.
  expect(projectInput).toHaveAttribute('required');
  expect(projectInput).toHaveValue('');
  expect(screen.getByRole('button', { name: 'Open task deadline calendar' })).toBeInTheDocument();
  const taskDeadlineInput = screen.getByLabelText('Deadline');
  expect(taskDeadlineInput).toHaveAttribute('placeholder', 'dd/mm/yyyy');
  const taskDatePickerField = taskDeadlineInput.closest('.date-picker-field');
  fireEvent.click(taskDeadlineInput);
  expect(taskDatePickerField.querySelector('.date-picker-calendar')).toBeInTheDocument();
  expect(taskDeadlineInput).toHaveAttribute('aria-expanded', 'true');
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(taskDatePickerField.querySelector('.date-picker-calendar')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Open task deadline calendar' }));
  expect(taskDatePickerField.querySelector('.date-picker-calendar')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Create task' })); // Attempts to submit all required fields empty.
  expect(taskTitle).toHaveStyle({ border: '1.5px solid #ef4444' }); // Highlights the missing task title.
  expect(assigneeInput).toHaveStyle({ border: '1.5px solid #ef4444' }); // Highlights the missing assignee.
  expect(screen.getByText('Zəhmət olmasa layihə seçin')).toBeInTheDocument();
  expect(screen.getAllByText('Bu xana mütləq doldurulmalıdır')).toHaveLength(4); // Shows separate warnings for each required task field.
  expect(global.fetch.mock.calls.some(([url, options]) => url.endsWith('/tasks') && options.method === 'POST')).toBe(false); // Confirms invalid task values do not reach the API.
  fireEvent.change(taskTitle, { target: { value: 'Review launch' } }); // Fills the task title.
  fireEvent.change(assigneeInput, { target: { value: 'Test User' } }); // Searches for the valid assignee.
  fireEvent.click(await screen.findByRole('button', { name: 'Test User' })); // Selects the matching assignee option.
  fireEvent.change(projectInput, { target: { value: '5' } }); // Associates this task with the API-provided project.
  expect(screen.queryByText('Zəhmət olmasa layihə seçin')).not.toBeInTheDocument();
  expect(taskTitle).not.toHaveStyle({ border: '1.5px solid #ef4444' }); // Clears the title error as soon as it is corrected.
  expect(assigneeInput).not.toHaveStyle({ border: '1.5px solid #ef4444' }); // Clears the assignee error after selection.
  const dueDate = new Date(); // Starts from the current local date for a stable future due date.
  dueDate.setDate(dueDate.getDate() + 1); // Uses tomorrow to avoid a date that may already be past.
  const dateIso = `${dueDate.getFullYear()}-${String(dueDate.getMonth() + 1).padStart(2, '0')}-${String(dueDate.getDate()).padStart(2, '0')}`; // Formats the expected backend date.
  const dateDayFirst = `${String(dueDate.getDate()).padStart(2, '0')}/${String(dueDate.getMonth() + 1).padStart(2, '0')}/${dueDate.getFullYear()}`; // Formats the task date input.
  fireEvent.change(screen.getByLabelText('Deadline'), {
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
    expect(JSON.parse(taskRequest[1].body).project_id).toBe(5); // Sends the selected project id with the task.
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
  const dateInput = screen.getByLabelText('Deadline');
  expect(dateInput).toHaveAttribute('placeholder', 'dd/mm/yyyy');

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

test('Create a new project saves its deadline without adding tasks', async () => {
  localStorage.setItem('zendoUser', JSON.stringify({ name: 'Test User', position: 'Team Lead' })); // Gives the test permission to create a project.
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /New project/ }));
  const projectName = screen.getByLabelText('Project name'); // Finds the required project-name input.
  const dialog = screen.getByRole('dialog', { name: 'Create a new project' });
  expect(within(dialog).queryByLabelText('Description')).not.toBeInTheDocument();
  expect(within(dialog).queryByRole('textbox', { name: 'Description' })).not.toBeInTheDocument();
  const projectDeadlineInput = within(dialog).getByLabelText('Deadline');
  expect(projectDeadlineInput).toHaveAttribute('placeholder', 'dd/mm/yyyy');
  const projectDatePickerField = projectDeadlineInput.closest('.date-picker-field');
  fireEvent.click(projectDeadlineInput);
  expect(projectDatePickerField.querySelector('.date-picker-calendar')).toBeInTheDocument();
  fireEvent.keyDown(document, { key: 'Escape' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Open project deadline calendar' }));
  expect(projectDatePickerField.querySelector('.date-picker-calendar')).toBeInTheDocument();
  expect(within(dialog).queryByLabelText('Task name')).not.toBeInTheDocument();
  expect(within(dialog).queryByRole('button', { name: /Add another task/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Create project' })); // Attempts project creation without its required name.
  expect(projectName).toHaveStyle({ border: '1.5px solid #ef4444' }); // Highlights the missing project name.
  expect(screen.getByText('Bu xana mütləq doldurulmalıdır')).toBeInTheDocument(); // Shows the required-name warning.
  expect(global.fetch.mock.calls.some(([url, options]) => url.endsWith('/projects') && options.method === 'POST')).toBe(false); // Confirms invalid project values do not reach the API.
  fireEvent.change(projectName, {
    target: { value: 'Website' }, // Fills the required project name.
  });
  expect(projectName).not.toHaveStyle({ border: '1.5px solid #ef4444' }); // Clears the project-name warning while typing.
  const deadline = new Date();
  deadline.setDate(deadline.getDate() + 1);
  const deadlineIso = `${deadline.getFullYear()}-${String(deadline.getMonth() + 1).padStart(2, '0')}-${String(deadline.getDate()).padStart(2, '0')}`;
  const deadlineDayFirst = `${String(deadline.getDate()).padStart(2, '0')}/${String(deadline.getMonth() + 1).padStart(2, '0')}/${deadline.getFullYear()}`;
  fireEvent.change(within(dialog).getByLabelText('Deadline'), {
    target: { value: deadlineDayFirst },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Create project' }));

  await waitFor(() => {
    const projectRequest = global.fetch.mock.calls.find(([url, options]) => (
      url.endsWith('/projects') && options.method === 'POST'
    ));
    expect(projectRequest).toBeDefined();
    expect(JSON.parse(projectRequest[1].body)).toEqual({
      name: 'Website',
      due_date: deadlineIso,
    });
    expect(global.fetch.mock.calls.some(([url, options]) => url.endsWith('/tasks') && options.method === 'POST')).toBe(false);
  });
});
