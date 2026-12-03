import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';

const originalFetch = global.fetch;

beforeEach(() => {
  localStorage.clear();
  global.fetch = jest.fn((url, options = {}) => Promise.resolve({
    ok: true,
    json: async () => (options.method === 'POST'
      ? { ...JSON.parse(options.body), id: 'created-record' }
      : []),
  }));
});

afterEach(() => {
  global.fetch = originalFetch;
});

test.each([
  ['New People', 'Add a new person', 'Close'],
  ['New Task', 'Create a new task', 'Cancel'],
  ['New project', 'Create a new project', 'Close'],
])('%s dialog stays open on backdrop click and closes from its button', (
  openButton,
  dialogName,
  closeButton
) => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: new RegExp(openButton, 'i') }));

  const dialog = screen.getByRole('dialog', { name: dialogName });
  fireEvent.mouseDown(dialog.parentElement);
  expect(dialog).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: closeButton }));
  expect(screen.queryByRole('dialog', { name: dialogName })).not.toBeInTheDocument();
});

test('My Tasks filter stays open on backdrop click and closes from X', () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'My Tasks' }));
  fireEvent.click(screen.getByRole('button', { name: /^Filter/ }));

  const dialog = screen.getByRole('dialog', { name: 'Filter tasks' });
  const deadlineSort = screen.getByLabelText('Deadline-a görə sıralama');
  expect(deadlineSort).toHaveDisplayValue('Sıralama yoxdur');
  expect(screen.getByRole('option', { name: 'Ən yaxın tarixdən' })).toHaveValue('ascending');
  expect(screen.getByRole('option', { name: 'Ən uzaq tarixdən' })).toHaveValue('descending');
  fireEvent.mouseDown(dialog.parentElement);
  expect(dialog).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Close filters' }));
  expect(screen.queryByRole('dialog', { name: 'Filter tasks' })).not.toBeInTheDocument();
});

test('New Task opened from My Tasks stays open on backdrop click and closes from X', () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'My Tasks' }));
  fireEvent.click(screen.getByRole('button', { name: 'New Task' }));

  const dialog = screen.getByRole('dialog', { name: 'Create a new task' });
  fireEvent.mouseDown(dialog.parentElement);
  expect(dialog).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('dialog', { name: 'Create a new task' })).not.toBeInTheDocument();
});

test('profile stays open on backdrop click and closes from X', () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Open profile' }));

  const dialog = screen.getByRole('dialog', { name: 'Esther Howard' });
  fireEvent.mouseDown(dialog.parentElement);
  expect(dialog).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Close profile' }));
  expect(screen.queryByRole('dialog', { name: 'Esther Howard' })).not.toBeInTheDocument();
});

test('Team opens the overview and navigates to a member profile', async () => {
  localStorage.setItem('people', JSON.stringify([
    { firstName: 'Alex', lastName: 'Rivera', position: 'Designer' },
  ]));
  localStorage.setItem('tasks', JSON.stringify([
    {
      id: 1,
      title: 'Review landing page',
      people: 'Alex Rivera',
      projectName: 'Website',
      status: 'in-progress',
      priority: 'High',
      deadline: '2026-11-20',
      notes: ['Check mobile layout'],
    },
    { id: 2, title: 'Update schedule', people: 'Sam Lee', status: 'todo' },
  ]));
  localStorage.setItem('tasksInitialized', 'true');
  render(<App />);

  const projectsButton = screen.getByRole('button', { name: 'Projects' });
  const teamButton = screen.getByRole('button', { name: 'Team' });
  expect(projectsButton.compareDocumentPosition(teamButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(teamButton);
  expect(screen.getByRole('heading', { name: 'Team' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Alex Rivera.*1 task/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Sam Lee/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Alex Rivera.*1 task/ }));
  expect(screen.getByRole('heading', { name: 'Alex Rivera' })).toBeInTheDocument();
  const personTasks = screen.getByRole('list', { name: 'Alex Rivera tasks' });
  expect(within(personTasks).getByText('Review landing page')).toBeInTheDocument();
  expect(within(personTasks).getByText('Website')).toBeInTheDocument();
  expect(within(personTasks).queryByText('Notes')).not.toBeInTheDocument();
  expect(within(personTasks).queryByText('Check mobile layout')).not.toBeInTheDocument();
  expect(within(personTasks).queryByText('Update schedule')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Dashboard' }));
  fireEvent.click(screen.getByRole('button', { name: /New People/i }));
  fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Jamie' } });
  fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Lee' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add person' }));
  await waitFor(() => {
    expect(screen.queryByText('Jamie Lee')).not.toBeInTheDocument();
  });
  fireEvent.click(screen.getByRole('button', { name: /New Task/ }));
  fireEvent.change(screen.getByLabelText('Task title'), {
    target: { value: 'Prepare Jamie task' },
  });
  fireEvent.change(screen.getByLabelText('People'), {
    target: { value: 'Jamie' },
  });
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('button', {
    name: 'Jamie Lee',
  }));
  fireEvent.click(screen.getByRole('button', { name: 'Create task' }));
  await waitFor(() => {
    expect(screen.getByText('Jamie Lee')).toBeInTheDocument();
  });
  expect(screen.getByText('Jamie Lee')).toBeInTheDocument();
});
