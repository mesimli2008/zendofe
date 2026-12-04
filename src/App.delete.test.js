import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';
import { getTodayDateInputValue } from './dateUtils';

const originalFetch = global.fetch;
let createdTaskCount = 0;

function getYesterdayDateInputValue() {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return [
    yesterday.getFullYear(),
    String(yesterday.getMonth() + 1).padStart(2, '0'),
    String(yesterday.getDate()).padStart(2, '0'),
  ].join('-');
}

beforeEach(() => {
  localStorage.clear();
  createdTaskCount = 0;
  global.fetch = jest.fn((url, options = {}) => {
    if (options.method === 'POST') {
      return Promise.resolve({
        ok: true,
        json: async () => ({
          ...JSON.parse(options.body),
          id: `created-task-${++createdTaskCount}`,
        }),
      });
    }

    return Promise.resolve({
      ok: true,
      json: async () => [],
    });
  });
});

afterEach(() => {
  global.fetch = originalFetch;
});

test('an empty server response displays an empty task list', async () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'My Tasks' }));

  const taskTable = screen.getByRole('table');
  expect(await within(taskTable).findByText('No tasks to display.')).toBeInTheDocument();
});

test('Team opens an overview with position filters and member cards', async () => {
  localStorage.setItem('tasklessMembersCleanupDone', 'true');
  localStorage.setItem('people', JSON.stringify([
    { firstName: 'Ada', lastName: 'Lovelace', position: 'Frontend Developer' },
    { firstName: 'Grace', lastName: 'Hopper', position: 'Backend Developer' },
    { firstName: 'Linus', lastName: 'Torvalds', position: 'UI/UX Designer' },
    { firstName: 'Jamie', lastName: 'Stone', position: 'Product Manager' },
  ]));

  render(<App />);
  await waitFor(() => expect(localStorage.getItem('tasks')).toBe('[]'));

  expect(screen.queryByRole('button', { name: /Frontend Developer/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Team' }));
  expect(screen.getByRole('heading', { name: 'Team' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Add Member' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Grid view' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: /Ada Lovelace/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Grace Hopper/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Linus Torvalds/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Jamie Stone/ })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
  const positionSearch = screen.getByRole('searchbox', { name: 'Type position name' });
  expect(positionSearch).toHaveFocus();
  fireEvent.change(positionSearch, { target: { value: 'frontend' } });
  expect(screen.getByRole('button', { name: /Ada Lovelace/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Grace Hopper/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Frontend Developer, 1 member' }));
  expect(screen.queryByRole('dialog', { name: 'Filter by position' })).not.toBeInTheDocument();

  const memberSearch = screen.getByRole('searchbox', { name: 'Search members' });
  expect(memberSearch).toHaveAttribute('placeholder', 'Search member...');
  fireEvent.change(memberSearch, { target: { value: 'hopper' } });
  expect(screen.queryByRole('button', { name: /Ada Lovelace/ })).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('No members match "hopper".');
  fireEvent.change(memberSearch, { target: { value: 'ADA' } });
  expect(screen.getByRole('button', { name: /Ada Lovelace/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Grace Hopper/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Jamie Stone/ })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
  fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
  expect(screen.getByRole('button', { name: /Grace Hopper/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Jamie Stone/ })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'List view' }));
  expect(screen.getByRole('button', { name: 'List view' })).toHaveAttribute('aria-pressed', 'true');
  expect(document.querySelectorAll('.team-overview-row')).toHaveLength(4);
  fireEvent.click(screen.getByRole('button', { name: 'Grid view' }));

  fireEvent.click(screen.getByRole('button', { name: /Ada Lovelace/ }));
  expect(screen.getByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
});

test('Team is a single sidebar item and returns to the overview from a member profile', async () => {
  localStorage.setItem('tasklessMembersCleanupDone', 'true');
  localStorage.setItem('people', JSON.stringify([{
    firstName: 'Ada',
    lastName: 'Lovelace',
    position: 'Frontend Developer',
  }]));
  render(<App />);

  expect(screen.getAllByRole('button', { name: 'Team' })).toHaveLength(1);
  expect(screen.queryByRole('button', { name: /Frontend Developer/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Team' }));
  fireEvent.click(await screen.findByRole('button', { name: /Ada Lovelace/ }));
  expect(screen.getByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Back to Team' }));
  expect(screen.getByRole('heading', { name: 'Team' })).toBeInTheDocument();
});

test('team overview includes people loaded from the people endpoint', async () => {
  localStorage.setItem('tasklessMembersCleanupDone', 'true');
  const people = [
    { firstName: 'Ada', lastName: 'Lovelace', position: 'Frontend Developer' },
    { firstName: 'Grace', lastName: 'Hopper', position: 'Backend Developer' },
    { firstName: 'Linus', lastName: 'Torvalds', position: 'UI/UX Designer' },
    { firstName: 'Jamie', lastName: 'Stone', position: 'Product Manager' },
  ];
  global.fetch = jest.fn((url) => Promise.resolve({
    ok: true,
    json: async () => (url.endsWith('/people') ? people : []),
  }));

  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: 'Team' }));
  expect(await screen.findByRole('button', { name: /Ada Lovelace/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Grace Hopper/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Linus Torvalds/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Jamie Stone/ })).toBeInTheDocument();
});

test('Add Member on the team overview opens the add-person form', () => {
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: 'Team' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add Member' }));

  expect(screen.getByRole('dialog', { name: 'Add a new person' })).toBeTruthy();
});

test('removes existing taskless members once and keeps newly added taskless members', async () => {
  localStorage.setItem('tasks', JSON.stringify([{
    id: 1,
    title: 'Grace task',
    people: 'Grace Hopper',
    status: 'todo',
  }]));
  localStorage.setItem('tasksInitialized', 'true');
  localStorage.setItem('people', JSON.stringify([
    { firstName: 'Ada', lastName: 'Lovelace', position: 'Frontend Developer' },
    { firstName: 'Grace', lastName: 'Hopper', position: 'Backend Developer' },
  ]));
  render(<App />);

  await waitFor(() => {
    expect(JSON.parse(localStorage.getItem('people'))).toEqual([
      { firstName: 'Grace', lastName: 'Hopper', position: 'Backend Developer' },
    ]);
  });
  expect(JSON.parse(localStorage.getItem('deletedPeople'))).toContain('ada lovelace');

  fireEvent.click(screen.getByRole('button', { name: 'Team' }));
  expect(screen.getByRole('button', { name: /Grace Hopper.*1 task/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Ada Lovelace/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Add Member' }));

  const addMemberDialog = screen.getByRole('dialog', { name: 'Add a new person' });
  fireEvent.change(within(addMemberDialog).getByLabelText('First name'), {
    target: { value: 'New' },
  });
  fireEvent.change(within(addMemberDialog).getByLabelText('Last name'), {
    target: { value: 'Member' },
  });
  fireEvent.change(within(addMemberDialog).getByLabelText('Email'), {
    target: { value: 'member@example.com' },
  });
  fireEvent.change(within(addMemberDialog).getByLabelText('Position'), {
    target: { value: 'Frontend Developer' },
  });
  fireEvent.click(within(addMemberDialog).getByRole('button', { name: 'Add person' }));

  expect(await screen.findByRole('button', { name: /New Member.*0 tasks/ })).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('people'))).toEqual(expect.arrayContaining([
    expect.objectContaining({
      firstName: 'New',
      lastName: 'Member',
      createdAt: expect.any(String),
    }),
  ]));
});

test('editing a team member updates the profile and persisted team sidebar entry', async () => {
  localStorage.setItem('tasklessMembersCleanupDone', 'true');
  localStorage.setItem('people', JSON.stringify([{
    firstName: 'Ada',
    lastName: 'Lovelace',
    position: 'Frontend Developer',
    profileImage: '',
  }]));

  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Team' }));
  fireEvent.click(screen.getByRole('button', { name: /Ada Lovelace/ }));
  fireEvent.click(screen.getByRole('button', { name: 'More options for Ada Lovelace' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Edit member' }));

  const dialog = screen.getByRole('dialog', { name: 'Edit member' });
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'First name' }), {
    target: { value: 'Augusta' },
  });
  fireEvent.change(within(dialog).getByRole('combobox', { name: 'Position' }), {
    target: { value: 'Backend Developer' },
  });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

  expect(await screen.findByRole('heading', { name: 'Augusta Lovelace' })).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('people'))).toEqual([{
    firstName: 'Augusta',
    lastName: 'Lovelace',
    position: 'Backend Developer',
    profileImage: '',
  }]);

  fireEvent.click(screen.getByRole('button', { name: 'Team' }));
  expect(screen.getByRole('button', { name: 'Augusta Lovelace' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
  expect(screen.getByRole('button', { name: 'Backend Developer, 1 member' })).toBeInTheDocument();
});

test('new person position selector contains only the three team roles', () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Team' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add Member' }));

  const positionSelect = screen.getByRole('combobox', { name: 'Position' });
  expect(Array.from(positionSelect.options).map((option) => option.value)).toEqual([
    '',
    'Frontend Developer',
    'Backend Developer',
    'UI/UX Designer',
    'Team Lead',
  ]);
});

test('clicking a task title in My Tasks opens its Projects details', async () => {
  localStorage.setItem('tasks', JSON.stringify([{
    id: 'task-1',
    title: 'Review launch plan',
    people: 'Taylor Reed',
    projectName: 'Website Redesign',
    status: 'todo',
  }]));
  localStorage.setItem('tasksInitialized', 'true');
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: 'My Tasks' }));
  fireEvent.click(screen.getByRole('button', {
    name: 'View details for Review launch plan',
  }));

  const dialog = await screen.findByRole('dialog', { name: 'Review launch plan' });
  expect(dialog.querySelector('.project-edit-project-name').textContent).toContain(
    'Website Redesign'
  );
});

test('profile avatar opens an in-page side panel with display-only logout', () => {
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: 'Open profile' }));

  const profilePanel = screen.getByRole('dialog', { name: 'Esther Howard' });
  expect(within(profilePanel).getByText('Team Lead')).toBeInTheDocument();
  expect(within(profilePanel).queryByText('All-time tasks')).not.toBeInTheDocument(); // Keeps the profile drawer free of task counters.
  const profileActions = Array.from(profilePanel.querySelectorAll('button'))
    .map((button) => button.textContent.trim())
    .filter(Boolean);
  expect(profileActions.slice(-2)).toEqual(['Edit profile', 'Log out']);
  fireEvent.click(within(profilePanel).getByRole('button', { name: 'Log out' }));
  expect(profilePanel).toBeInTheDocument();
  fireEvent.click(within(profilePanel).getByRole('button', { name: 'Close profile' }));
  expect(screen.queryByRole('dialog', { name: 'Esther Howard' })).not.toBeInTheDocument();
});

test('keeps the dashboard profile editor focused on editable fields', () => { // Verifies the profile editor remains focused on editable fields.
  render(<App />); // Renders the dashboard profile controls.
  fireEvent.click(screen.getByRole('button', { name: 'Open profile' })); // Opens the read-only profile panel.
  fireEvent.click(screen.getByRole('button', { name: 'Edit profile' })); // Switches to the Name and Position editor.
  const profileEditor = screen.getByRole('dialog', { name: 'Edit profile' }); // Scopes checks to the edit panel.
  expect(within(profileEditor).getByLabelText('Name')).toBeInTheDocument(); // Confirms editable profile fields remain visible.
  expect(within(profileEditor).getByLabelText('Position')).toBeInTheDocument(); // Confirms the role selector remains visible.
  expect(within(profileEditor).queryByText('All-time tasks')).not.toBeInTheDocument(); // Confirms no task count appears in profile editing.
}); // Completes the profile editor visibility test.

test('Edit profile saves the selected photo and updated name', async () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Open profile' }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }));
  const profilePanel = screen.getByRole('dialog', { name: 'Edit profile' });
  fireEvent.change(within(profilePanel).getByLabelText('Name'), {
    target: { value: 'Taylor Howard' },
  });
  fireEvent.change(screen.getByLabelText('Choose profile image'), {
    target: {
      files: [new File(['profile image'], 'avatar.png', { type: 'image/png' })],
    },
  });

  await waitFor(() => {
    expect(profilePanel.querySelector('.profile-avatar-image')).toHaveAttribute(
      'src',
      expect.stringMatching(/^data:image\/png;base64,/)
    );
  });
  const uploadedPhoto = profilePanel.querySelector('.profile-avatar-image');
  expect(uploadedPhoto.parentElement).toHaveClass('profile-panel-avatar');
  expect(localStorage.getItem('profileImage')).toBeNull();
  fireEvent.click(within(profilePanel).getByRole('button', { name: 'Save changes' }));
  expect(localStorage.getItem('profileImage')).toBe(uploadedPhoto.getAttribute('src'));
  expect(localStorage.getItem('profileName')).toBe('Taylor Howard');
  expect(within(profilePanel).getByRole('heading', { name: 'Taylor Howard' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Close profile' }));
  fireEvent.click(screen.getByRole('button', { name: 'My Tasks' }));
  expect(screen.getByText('Taylor Howard')).toBeInTheDocument();
  const savedPhoto = localStorage.getItem('profileImage');
  expect(screen.getByRole('button', { name: 'Open profile' }).querySelector('img'))
    .toHaveAttribute('src', savedPhoto);

  fireEvent.click(screen.getByRole('button', { name: 'Projects' }));
  expect(screen.getByRole('button', { name: 'Open profile' }).querySelector('img'))
    .toHaveAttribute('src', savedPhoto);

  fireEvent.click(screen.getByRole('button', { name: 'Dashboard' }));
  expect(screen.getByRole('button', { name: 'Open profile' }).querySelector('img'))
    .toHaveAttribute('src', savedPhoto);
});

test('Cancel profile editing discards the edited name', () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Open profile' }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }));

  const profilePanel = screen.getByRole('dialog', { name: 'Edit profile' });
  fireEvent.change(within(profilePanel).getByLabelText('Name'), {
    target: { value: 'Unsaved Name' },
  });
  fireEvent.click(within(profilePanel).getByRole('button', { name: 'Cancel' }));

  expect(screen.getByRole('dialog', { name: 'Esther Howard' })).toBeInTheDocument();
  expect(localStorage.getItem('profileName')).toBeNull();
  expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
});

test('My Tasks and Projects profile avatars open the same side panel', () => {
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: 'My Tasks' }));
  fireEvent.click(screen.getByRole('button', { name: 'Open profile' }));
  expect(screen.getByRole('dialog', { name: 'Esther Howard' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Close profile' }));

  fireEvent.click(screen.getByRole('button', { name: 'Projects' }));
  fireEvent.click(screen.getByRole('button', { name: 'Open profile' }));
  expect(screen.getByRole('dialog', { name: 'Esther Howard' })).toBeInTheDocument();
});

test('profile task count remains after deleting tasks and increases when adding one', async () => {
  localStorage.setItem('tasks', JSON.stringify([
    { id: 1, title: 'First task', status: 'todo' },
    { id: 2, title: 'Second task', status: 'in-progress' },
  ]));
  localStorage.setItem('tasksInitialized', 'true');
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: 'Open profile' }));
  const profilePanel = screen.getByRole('dialog', { name: 'Esther Howard' });
  expect(within(profilePanel).getByText('2')).toBeInTheDocument();
  fireEvent.click(within(profilePanel).getByRole('button', { name: 'Close profile' }));

  fireEvent.click(screen.getByRole('button', { name: 'My Tasks' }));
  fireEvent.click(screen.getByRole('button', { name: 'Delete First task' }));
  await waitFor(() => {
    expect(screen.queryByText('First task')).not.toBeInTheDocument();
  });
  fireEvent.click(screen.getByRole('button', { name: 'Open profile' }));
  expect(within(screen.getByRole('dialog', { name: 'Esther Howard' })).getByText('2')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Close profile' }));

  fireEvent.click(screen.getByRole('button', { name: /New Task/ }));
  fireEvent.change(screen.getByLabelText('Task title'), {
    target: { value: 'Third task' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Create task' }));
  await waitFor(() => {
    expect(JSON.parse(localStorage.getItem('tasks'))).toHaveLength(2);
  });
  fireEvent.click(screen.getByRole('button', { name: 'Open profile' }));
  expect(within(screen.getByRole('dialog', { name: 'Esther Howard' })).getByText('3')).toBeInTheDocument();
});

test('server data is limited to 15 tasks', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => Array.from({ length: 20 }, (_, index) => ({
      id: index + 1,
      title: `Server task ${index + 1}`,
      completed: false,
    })),
  });

  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'My Tasks' }));

  const taskTable = screen.getByRole('table');
  await within(taskTable).findByText('Server task 15');
  expect(taskTable.querySelectorAll('tbody tr')).toHaveLength(15);
  expect(within(taskTable).queryByText('Server task 16')).not.toBeInTheDocument();
});

test('new tasks display their assigned person and details', async () => {
  localStorage.setItem('tasks', JSON.stringify([{
    id: 1,
    title: 'Existing task',
    people: 'Alex Morgan',
    status: 'in-progress',
  }]));
  localStorage.setItem('tasksInitialized', 'true');
  const firstRender = render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'My Tasks' }));

  const taskTable = screen.getByRole('table');
  await within(taskTable).findByText('Existing task');
  fireEvent.click(screen.getByRole('button', { name: /New Task/ }));
  expect(screen.getByLabelText('Date')).toHaveAttribute('min', getTodayDateInputValue());
  const prioritySelect = screen.getByLabelText('Priority');
  expect(within(prioritySelect).getByRole('option', { name: 'High' })).toBeInTheDocument();
  expect(within(prioritySelect).queryByRole('option', { name: 'Urgent' })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Task title'), {
    target: { value: 'New task' },
  });
  fireEvent.focus(screen.getByLabelText('People'));
  expect(screen.getByRole('listbox')).toHaveTextContent('Alex Morgan');
  fireEvent.change(screen.getByLabelText('People'), {
    target: { value: 'Alex' },
  });
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('button', {
    name: 'Alex Morgan',
  }));
  fireEvent.change(screen.getByLabelText('Priority'), {
    target: { value: 'High' },
  });
  fireEvent.change(screen.getByLabelText('Date'), {
    target: { value: '2026-11-20' },
  });
  fireEvent.change(screen.getByLabelText('Time'), {
    target: { value: '14a30' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Create task' }));

  const [postUrl, postOptions] = global.fetch.mock.calls.find(([, options]) => (
    options && options.method === 'POST'
  ));
  expect(postUrl).toBe('http://127.0.0.1:8000/api/tasks');
  expect(postOptions.headers).toEqual({ 'Content-Type': 'application/json' });
  expect(JSON.parse(postOptions.body)).toEqual({
    title: 'New task',
    people: 'Alex Morgan',
    completed: false,
    status: 'in-progress',
    priority: 'High',
    deadline: '2026-11-20',
    time: '14:30',
  });

  await within(taskTable).findByText('New task');
  const newTaskRow = within(taskTable).getByText('New task').closest('tr');
  expect(within(newTaskRow).getByText('Alex Morgan')).toBeInTheDocument();
  expect(within(newTaskRow).getByText('High')).toBeInTheDocument();
  expect(within(newTaskRow).getByText('2026-11-20')).toBeInTheDocument();
  expect(within(newTaskRow).getByText('14:30')).toBeInTheDocument();
  expect(taskTable.querySelectorAll('tbody tr')).toHaveLength(2);

  expect(JSON.parse(localStorage.getItem('tasks'))).toHaveLength(2);
  firstRender.unmount();
  global.fetch.mockClear();
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'My Tasks' }));
  const reloadedTaskTable = screen.getByRole('table');
  expect(await within(reloadedTaskTable).findByText('New task')).toBeInTheDocument();
  const reloadedTaskRow = within(reloadedTaskTable).getByText('New task').closest('tr');
  expect(within(reloadedTaskRow).getByText('Alex Morgan')).toBeInTheDocument();
  expect(reloadedTaskTable.querySelectorAll('tbody tr')).toHaveLength(2);
  expect(global.fetch).not.toHaveBeenCalled();
});

test('project board columns do not show Add Task actions to Team Leads', async () => { // Verifies project columns stay free of task-add buttons.
  localStorage.setItem('zendoUser', JSON.stringify({ id: 9, name: 'Ada Lovelace', position: 'Team Lead' })); // Signs in as a Team Lead.
  localStorage.setItem('tasks', '[]'); // Starts the board without task rows.
  localStorage.setItem('tasksInitialized', 'true'); // Keeps legacy local task initialization out of this check.
  render(<App />); // Renders the dashboard for the Team Lead.
  fireEvent.click(screen.getByRole('button', { name: 'Projects' })); // Opens the Projects page.
  await screen.findByRole('button', { name: 'Files' }); // Waits for the project board to render.
  expect(screen.queryByRole('button', { name: /Add Task/ })).not.toBeInTheDocument(); // Hides all column task-add actions.
});

test('new people are available in task creation and project task editors', async () => {
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: /New People/ }));
  fireEvent.change(screen.getByLabelText('First name'), {
    target: { value: 'Taylor' },
  });
  fireEvent.change(screen.getByLabelText('Last name'), {
    target: { value: 'Reed' },
  });
  fireEvent.change(screen.getByLabelText('Email'), {
    target: { value: 'taylor@example.com' },
  });
  const positionSelect = screen.getByRole('combobox', { name: 'Position' });
  expect(Array.from(positionSelect.options).map((option) => option.value)).toEqual([
    '',
    'Frontend Developer',
    'Backend Developer',
    'UI/UX Designer',
    'Team Lead',
  ]);
  fireEvent.change(positionSelect, {
    target: { value: 'UI/UX Designer' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Add person' }));
  const peoplePost = global.fetch.mock.calls.find(([, options]) => (
    options && options.method === 'POST'
    && options.headers && options.headers['Content-Type'] === 'application/json'
    && JSON.parse(options.body).first_name === 'Taylor'
  ));
  expect(peoplePost[0]).toBe('http://127.0.0.1:8000/api/users');
  expect(JSON.parse(peoplePost[1].body)).toEqual({
    first_name: 'Taylor',
    last_name: 'Reed',
    email: 'taylor@example.com',
    position: 'UI/UX Designer',
    role: 'employee',
  });

  fireEvent.click(screen.getByRole('button', { name: /New Task/ }));
  fireEvent.change(screen.getByLabelText('Task title'), {
    target: { value: 'Prepare design review' },
  });
  fireEvent.focus(screen.getByLabelText('People'));
  expect(screen.getByRole('listbox')).toHaveTextContent('Taylor Reed');
  fireEvent.change(screen.getByLabelText('People'), {
    target: { value: 'Taylor' },
  });
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('button', {
    name: 'Taylor Reed',
  }));
  fireEvent.click(screen.getByRole('button', { name: 'Create task' }));
  await screen.findByText('Prepare design review');

  fireEvent.click(screen.getByRole('button', { name: 'Projects' }));
  fireEvent.click(screen.getByRole('button', {
    name: 'View details for Prepare design review',
  }));
  fireEvent.focus(screen.getByLabelText('People'));
  expect(screen.getByRole('listbox')).toHaveTextContent('Taylor Reed');
  expect(localStorage.getItem('people')).toBe(JSON.stringify([{
    firstName: 'Taylor',
    lastName: 'Reed',
    position: 'Designer',
    profileImage: '',
  }]));
});

test('new person stays available locally when the people endpoint is unavailable', async () => {
  localStorage.setItem('tasks', JSON.stringify([]));
  localStorage.setItem('tasksInitialized', 'true');
  global.fetch = jest.fn().mockResolvedValue({
    ok: false,
    status: 404,
  });
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: /New People/ }));
  fireEvent.change(screen.getByLabelText('First name'), {
    target: { value: 'Jamie' },
  });
  fireEvent.change(screen.getByLabelText('Last name'), {
    target: { value: 'Stone' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Add person' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Şəxs bu cihazda saxlanıldı, amma serverə göndərilmədi'
  );
  expect(JSON.parse(localStorage.getItem('people'))).toEqual([
    { firstName: 'Jamie', lastName: 'Stone', position: '', profileImage: '' },
  ]);
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  fireEvent.click(screen.getByRole('button', { name: 'Jamie Stone' }));
  expect(screen.getByText('Ümumi tapşırıqlar').nextElementSibling).toHaveTextContent('0');
  expect(screen.getByText('Davam edənlər').nextElementSibling).toHaveTextContent('0');
  expect(screen.getByText('Tamamlananlar').nextElementSibling).toHaveTextContent('0');
  fireEvent.click(screen.getByRole('button', { name: /New Task/ }));
  fireEvent.focus(screen.getByLabelText('People'));
  expect(screen.getByRole('listbox')).toHaveTextContent('Jamie Stone');
});

test('project activity shows task status changes with date and time', () => {
  localStorage.setItem('tasks', JSON.stringify([{
    id: 1,
    title: 'Review release',
    people: 'Alex Morgan',
    status: 'todo',
  }]));
  localStorage.setItem('tasksInitialized', 'true');
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: 'Projects' }));
  fireEvent.click(screen.getByRole('button', { name: 'View details for Review release' }));
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'done' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  fireEvent.click(screen.getByRole('button', { name: 'Activity' }));

  const activity = screen.getByRole('region', { name: 'Task status activity' });
  expect(activity).toHaveTextContent('Review release');
  expect(activity).toHaveTextContent('To Do');
  expect(activity).toHaveTextContent('Done');
  const changedAt = within(activity).getByRole('time');
  expect(changedAt).toHaveAttribute('datetime');
  expect(changedAt).toHaveTextContent(/\d{2}:\d{2}/);

  fireEvent.click(screen.getByRole('button', { name: 'Board' }));
  expect(screen.getByText('Done (1)')).toBeInTheDocument();
});

test('invalid 24-hour time is rejected when creating a task', async () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'My Tasks' }));
  const taskTable = screen.getByRole('table');
  await within(taskTable).findByText('No tasks to display.');

  fireEvent.click(screen.getByRole('button', { name: /New Task/ }));
  fireEvent.change(screen.getByLabelText('Task title'), {
    target: { value: 'Task with invalid time' },
  });
  fireEvent.change(screen.getByLabelText('Time'), {
    target: { value: '25:90' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Create task' }));

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Enter a valid time in 24-hour format (HH:MM).'
  );
  expect(taskTable.querySelectorAll('tbody tr')).toHaveLength(1);
});

test('tasks can be deleted from the table, including tasks added afterward', async () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'My Tasks' }));

  const taskTable = screen.getByRole('table');
  await within(taskTable).findByText('No tasks to display.');
  fireEvent.click(screen.getByRole('button', { name: /New Task/ }));
  fireEvent.change(screen.getByLabelText('Task title'), {
    target: { value: 'New task' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Create task' }));
  await within(taskTable).findByText('New task');
  expect(JSON.parse(localStorage.getItem('tasks'))[0].status).toBe('todo');
  expect(taskTable.querySelectorAll('tbody tr')).toHaveLength(1);

  fireEvent.click(within(taskTable).getByRole('button', { name: 'Delete New task' }));
  await waitFor(() => {
    expect(within(taskTable).queryByText('New task')).not.toBeInTheDocument();
  });
  expect(within(taskTable).getByText('No tasks to display.')).toBeInTheDocument();
});

test('a failed task POST shows an error without adding the task', async () => {
  localStorage.setItem('tasks', JSON.stringify([]));
  localStorage.setItem('tasksInitialized', 'true');
  global.fetch = jest.fn().mockResolvedValue({
    ok: false,
    status: 500,
    json: async () => ({}),
  });
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: /New Task/ }));
  fireEvent.change(screen.getByLabelText('Task title'), {
    target: { value: 'Task that should fail' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Create task' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Tapşırığı yaratmaq mümkün olmadı (500).'
  );
  expect(JSON.parse(localStorage.getItem('tasks'))).toEqual([]);
  expect(screen.getByRole('dialog', { name: 'Create a new task' })).toBeInTheDocument();
});

test('rejects a new task deadline before today', () => {
  localStorage.setItem('tasks', '[]');
  localStorage.setItem('tasksInitialized', 'true');
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: /^New Task$/ }));
  const dialog = screen.getByRole('dialog', { name: 'Create a new task' });
  fireEvent.change(within(dialog).getByLabelText('Task title'), {
    target: { value: 'Past deadline task' },
  });
  fireEvent.change(within(dialog).getByLabelText('Date'), {
    target: { value: getYesterdayDateInputValue() },
  });
  expect(within(dialog).getByLabelText('Date')).toHaveAttribute('min', getTodayDateInputValue());
  fireEvent.submit(dialog.querySelector('form'));

  expect(within(dialog).getByRole('alert')).toHaveTextContent(
    'Please select today or a future date'
  );
  expect(global.fetch.mock.calls.some(([, options]) => options && options.method === 'POST'))
    .toBe(false);
});

test('creating a project posts tasks and adds the project to the dashboard Active Projects panel', async () => {
  localStorage.setItem('tasks', JSON.stringify([{
    id: 1,
    title: 'Existing task',
    status: 'todo',
  }]));
  localStorage.setItem('tasksInitialized', 'true');
  localStorage.setItem('people', JSON.stringify(['Alex Morgan']));
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: /New project/ }));
  expect(screen.getByLabelText('Date')).toHaveAttribute('min', getTodayDateInputValue());
  fireEvent.change(screen.getByLabelText('Project name'), {
    target: { value: 'Website launch' },
  });
  fireEvent.change(screen.getByLabelText('Task name'), {
    target: { value: 'Prepare launch plan' },
  });
  fireEvent.click(screen.getByRole('button', { name: /Add another task/ }));
  expect(screen.queryByRole('button', { name: 'Remove task 1' })).not.toBeInTheDocument();
  const removeSecondTask = screen.getByRole('button', { name: 'Remove task 2' });
  expect(removeSecondTask.querySelector('svg')).toBeInTheDocument();
  expect(removeSecondTask).not.toHaveTextContent('Remove');
  fireEvent.change(screen.getByLabelText('Task name 2'), {
    target: { value: 'Review final design' },
  });

  const peopleFields = screen.getAllByLabelText('People');
  fireEvent.focus(peopleFields[0]);
  fireEvent.change(peopleFields[0], { target: { value: 'Alex' } });
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('button', {
    name: 'Alex Morgan',
  }));
  fireEvent.change(screen.getByLabelText('Priority'), { target: { value: 'High' } });
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-01' } });
  fireEvent.change(screen.getByLabelText('Time'), { target: { value: '14:30' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create project' }));

  await screen.findByText('Total tasks: 2');
  const projectPosts = global.fetch.mock.calls.filter(([, options]) => (
    options && options.method === 'POST'
  ));
  expect(projectPosts).toHaveLength(2);
  expect(projectPosts.map(([, options]) => JSON.parse(options.body))).toEqual([
    expect.objectContaining({
      title: 'Prepare launch plan',
      projectName: 'Website launch',
      status: 'todo',
    }),
    expect.objectContaining({
      title: 'Review final design',
      projectName: 'Website launch',
      status: 'todo',
    }),
  ]);

  const recentTasksSection = screen.getByRole('heading', { name: 'Recent Tasks' }).closest('section');
  expect(within(recentTasksSection).getByText("Update Fred's landing page")).toBeInTheDocument();
  expect(within(recentTasksSection).queryByText('Prepare launch plan')).not.toBeInTheDocument();
  const projectsSection = document.querySelector('.activeProjects');
  expect(within(projectsSection).getByText('Website launch')).toBeInTheDocument();
  expect(within(projectsSection).getByText('Total tasks: 2')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'My Tasks' }));
  const taskTable = screen.getByRole('table');
  const firstCreatedRow = within(taskTable).getByText('Prepare launch plan').closest('tr');
  const secondCreatedRow = within(taskTable).getByText('Review final design').closest('tr');
  expect(within(firstCreatedRow).getByText('Website launch')).toBeInTheDocument();
  expect(within(firstCreatedRow).getByText('Alex Morgan')).toBeInTheDocument();
  expect(within(firstCreatedRow).getByText('High')).toBeInTheDocument();
  expect(within(firstCreatedRow).getByText('2026-12-01')).toBeInTheDocument();
  expect(within(firstCreatedRow).getByText('14:30')).toBeInTheDocument();
  expect(within(secondCreatedRow).getByText('Website launch')).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('tasks'))).toEqual(expect.arrayContaining([
    expect.objectContaining({
      title: 'Prepare launch plan',
      projectName: 'Website launch',
      status: 'todo',
    }),
    expect.objectContaining({
      title: 'Review final design',
      projectName: 'Website launch',
      status: 'todo',
    }),
  ]));
});

test('a project created from a team member assigns every project task to that member', async () => {
  localStorage.setItem('tasks', JSON.stringify([{
    id: 1,
    title: 'Existing task',
    people: 'Taylor Reed',
    status: 'todo',
  }]));
  localStorage.setItem('tasksInitialized', 'true');
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: 'Taylor Reed' }));
  fireEvent.click(screen.getByRole('button', { name: 'New Project' }));

  const projectDialog = screen.getByRole('dialog', { name: 'Create a new project' });
  const firstPeopleInput = projectDialog.querySelector('#new-project-task-people-project-task-0');
  expect(firstPeopleInput).toHaveValue('Taylor Reed');
  expect(firstPeopleInput).toHaveAttribute('readonly');
  fireEvent.change(within(projectDialog).getByLabelText('Project name'), {
    target: { value: 'Taylor project' },
  });
  fireEvent.change(within(projectDialog).getByLabelText('Task name'), {
    target: { value: 'First task' },
  });

  fireEvent.click(within(projectDialog).getByRole('button', { name: /Add another task/ }));
  const secondPeopleInput = projectDialog.querySelector('#new-project-task-people-project-task-1');
  expect(secondPeopleInput).toHaveValue('Taylor Reed');
  expect(secondPeopleInput).toHaveAttribute('readonly');
  fireEvent.change(within(projectDialog).getByLabelText('Task name 2'), {
    target: { value: 'Second task' },
  });
  fireEvent.click(within(projectDialog).getByRole('button', { name: 'Create project' }));

  await waitFor(() => {
    expect(screen.queryByRole('dialog', { name: 'Create a new project' })).not.toBeInTheDocument();
  });
  const createdTasks = global.fetch.mock.calls
    .filter(([, options]) => options?.method === 'POST')
    .map(([, options]) => JSON.parse(options.body));
  expect(createdTasks).toHaveLength(2);
  expect(createdTasks.map((task) => task.people)).toEqual(['Taylor Reed', 'Taylor Reed']);
});

test('ordinary workers keep New Task but cannot create projects on Dashboard or Projects', async () => { // Verifies project creation visibility across both pages.
  localStorage.setItem('zendoUser', JSON.stringify({ id: 12, name: 'Tunar Məsimli', position: 'Employee' })); // Signs in as an ordinary employee.
  localStorage.setItem('tasks', '[]'); // Starts the dashboard with no saved tasks.
  localStorage.setItem('tasksInitialized', 'true'); // Prevents unrelated task initialization from obscuring the UI test.
  render(<App />); // Renders the dashboard for the employee.
  expect(await screen.findByRole('button', { name: /New Task/ })).toBeInTheDocument(); // Keeps the employee's task creation button visible.
  expect(screen.queryByRole('button', { name: /New project/i })).not.toBeInTheDocument(); // Hides project creation on the dashboard.
  fireEvent.click(screen.getByRole('button', { name: 'Projects' })); // Opens the Projects page.
  expect(await screen.findByRole('button', { name: 'Files' })).toBeInTheDocument(); // Waits for the Projects page to render.
  expect(screen.queryByRole('button', { name: /New project/i })).not.toBeInTheDocument(); // Hides project creation on the Projects page.
  expect(screen.queryByRole('button', { name: /Add Task/ })).not.toBeInTheDocument(); // Hides board task creation from ordinary workers.
});

test('Team Leads can create projects from Dashboard without an extra Projects tab button', async () => { // Keeps project creation on the dashboard only.
  localStorage.setItem('zendoUser', JSON.stringify({ id: 13, name: 'Tunar Məsimli', position: ' Team Lead ' })); // Signs in as a normalized Team Lead.
  localStorage.setItem('tasks', '[]'); // Starts the dashboard with no saved tasks.
  localStorage.setItem('tasksInitialized', 'true'); // Prevents unrelated task initialization from obscuring the UI test.
  render(<App />); // Renders the dashboard for the Team Lead.
  expect(await screen.findByRole('button', { name: /New project/i })).toBeInTheDocument(); // Shows project creation on the dashboard.
  fireEvent.click(screen.getByRole('button', { name: 'Projects' })); // Opens the Projects page.
  expect(await screen.findByRole('button', { name: 'Files' })).toBeInTheDocument(); // Waits for the Projects tabs to render.
  expect(screen.queryByRole('button', { name: /New project/i })).not.toBeInTheDocument(); // Removes the extra button next to the tabs.
  expect(screen.queryByRole('button', { name: /Add Task/ })).not.toBeInTheDocument(); // Keeps project columns free of task-add actions for leads.
});

test('rejects a new project deadline before today', () => {
  localStorage.setItem('tasks', '[]');
  localStorage.setItem('tasksInitialized', 'true');
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: /New project/ }));
  const dialog = screen.getByRole('dialog', { name: 'Create a new project' });
  fireEvent.change(within(dialog).getByLabelText('Project name'), {
    target: { value: 'Past deadline project' },
  });
  fireEvent.change(within(dialog).getByLabelText('Task name'), {
    target: { value: 'Past deadline task' },
  });
  fireEvent.change(within(dialog).getByLabelText('Date'), {
    target: { value: getYesterdayDateInputValue() },
  });
  fireEvent.submit(dialog.querySelector('form'));

  expect(within(dialog).getByRole('alert')).toHaveTextContent(
    'Please select today or a future date'
  );
  expect(global.fetch.mock.calls.some(([, options]) => options && options.method === 'POST'))
    .toBe(false);
});

test('team overview shows task counts for assigned members and members with no tasks', async () => {
  localStorage.setItem('tasklessMembersCleanupDone', 'true');
  localStorage.setItem('tasks', JSON.stringify([{
    id: 1,
    title: 'Taylor task',
    people: 'Taylor Reed',
    status: 'todo',
  }]));
  localStorage.setItem('tasksInitialized', 'true');
  localStorage.setItem('people', JSON.stringify([{
    firstName: 'Taylor',
    lastName: 'Reed',
    position: 'Frontend Developer',
  }, {
    firstName: 'Jamie',
    lastName: 'Stone',
    position: 'Backend Developer',
  }]));
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: 'Team' }));
  expect(await screen.findByRole('button', { name: /Taylor Reed.*1 task/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Jamie Stone.*0 tasks/ })).toBeInTheDocument();
});
