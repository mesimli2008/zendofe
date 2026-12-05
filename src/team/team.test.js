import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'; // Waits for backend results and controls debounce timing.
import { getTasks } from '../api'; // Lets the tests verify member-scoped API requests.
import Team from './team';
import ProfileAvatar from '../dahsboard/ProfileAvatar';
import { getTodayDateInputValue } from '../dateUtils';

jest.mock('../api', () => ({ getTasks: jest.fn() })); // Replaces member task requests with controlled responses.

beforeEach(() => { // Resets shared backend and profile-counter fixtures before each test.
  getTasks.mockReset().mockResolvedValue([]); // Provides an empty default response for unrelated page tests.
  localStorage.removeItem('memberAllTimeTasks_v2_41'); // Prevents one test's lifetime count from affecting another.
  localStorage.removeItem('memberAllTimeTasks_41'); // Clears the legacy counter fixture after each test.
});

test('uses the same generated avatar in the team overview and member profile', () => {
  const memberName = 'Taylor Reed';
  const { container } = render(
    <>
      <ProfileAvatar className="team-overview-avatar" name={memberName} imageSrc="" />
      <Team person={memberName} members={[{
        firstName: 'Taylor',
        lastName: 'Reed',
        profileImage: '',
      }]} />
    </>
  );
  const avatarDrawings = container.querySelectorAll('svg[viewBox="0 0 64 64"]');

  expect(avatarDrawings).toHaveLength(2);
  expect(avatarDrawings[0].innerHTML).toBe(avatarDrawings[1].innerHTML);
});

test('shows assigned task count instead of a stale backend lifetime count', () => { // Verifies the member total starts from current assigned records.
  render(
    <Team
      person="Taylor Reed"
      members={[{ firstName: 'Taylor', lastName: 'Reed', position: 'Designer', all_time_tasks: 17 }]} // Supplies a stale backend total that the corrected counter ignores.
      tasks={[{
        id: 1,
        title: 'Prepare design review',
        people: 'Taylor Reed',
        status: 'In progress',
        priority: 'High',
      }]}
    />
  );

  expect(screen.getByRole('heading', { name: 'Taylor Reed' })).toBeInTheDocument();
  expect(screen.getByText('Designer')).toBeInTheDocument();
  expect(screen.queryByRole('button', {
    name: 'Upload profile photo for Taylor Reed',
  })).not.toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Taylor Reed profile image' })).toBeInTheDocument();
  expect(screen.queryByLabelText('Choose profile photo for Taylor Reed')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Filter' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Prepare design review' })).toBeInTheDocument();
  expect(screen.getByText('In progress')).toHaveClass('team-task-status-in-progress');
  expect(screen.getByText('High')).toHaveClass('team-task-priority-high');
  expect(screen.getByText('All-time tasks').nextElementSibling).toHaveTextContent('1'); // Starts the member counter from the current assigned task count.
  expect(screen.getByText('To Do').nextElementSibling).toHaveTextContent('0');
  expect(screen.getByText('In Progress').nextElementSibling).toHaveTextContent('1');
  expect(screen.getByText('Completed').nextElementSibling).toHaveTextContent('0');
});

test('initializes and preserves each member all-time task maximum', () => { // Verifies per-member initialization, increase, and deletion behavior.
  const member = { id: 41, firstName: 'Taylor', lastName: 'Reed', all_time_tasks: 24 }; // Provides the member ID and an obsolete backend count.
  const firstTask = { id: 1, title: 'First task', people: 'Taylor Reed', status: 'todo' }; // Supplies the initial assigned task.
  const secondTask = { id: 2, title: 'Second task', people: 'Taylor Reed', status: 'todo' }; // Supplies the later task-count increase.
  localStorage.removeItem('memberAllTimeTasks_v2_41'); // Ensures this member starts without the corrected key.
  localStorage.setItem('memberAllTimeTasks_41', '99'); // Simulates a stale value under the old key.
  const { rerender } = render(<Team person="Taylor Reed" members={[member]} tasks={[firstTask]} />); // Initializes from one current task.
  expect(screen.getByText('All-time tasks').nextElementSibling).toHaveTextContent('1'); // Uses the current task count instead of the old key or backend field.
  expect(localStorage.getItem('memberAllTimeTasks_v2_41')).toBe('1'); // Saves the initial count under the new versioned key.
  rerender(<Team person="Taylor Reed" members={[member]} tasks={[firstTask, secondTask]} />); // Simulates adding another task for this member.
  expect(screen.getByText('All-time tasks').nextElementSibling).toHaveTextContent('2'); // Displays the new maximum.
  expect(localStorage.getItem('memberAllTimeTasks_v2_41')).toBe('2'); // Persists the increased per-member maximum.
  rerender(<Team person="Taylor Reed" members={[member]} tasks={[]} />); // Simulates deleting all currently assigned tasks.
  expect(screen.getByText('All-time tasks').nextElementSibling).toHaveTextContent('2'); // Keeps the saved maximum after deletion.
  expect(localStorage.getItem('memberAllTimeTasks_v2_41')).toBe('2'); // Leaves the stored maximum unchanged.
}); // Completes the member lifetime counter regression test.

test('ordinary workers keep the new-task action but do not see New Project', () => { // Verifies the worker-facing member profile actions.
  const onNewTask = jest.fn();
  const onNewProject = jest.fn();
  render(
    <Team
      person="Taylor Reed"
      currentUser={{ id: 8, position: 'Employee' }} // Simulates an ordinary worker viewing a member profile.
      onNewTask={onNewTask}
      onNewProject={onNewProject}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'New task for Taylor Reed' }));

  expect(onNewTask).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button', { name: 'New Project' })).not.toBeInTheDocument(); // Hides project creation from ordinary workers.
  expect(onNewProject).not.toHaveBeenCalled(); // Keeps the project action unavailable.
});

test('Team Leads can open New Project from the member profile', () => { // Verifies the permitted member-profile project action.
  const onNewProject = jest.fn(); // Captures the existing project dialog callback.
  render(<Team person="Taylor Reed" currentUser={{ id: 9, position: 'Team Lead' }} onNewProject={onNewProject} />); // Renders the member detail as a Team Lead.
  fireEvent.click(screen.getByRole('button', { name: 'New Project' })); // Activates the allowed project action.
  expect(onNewProject).toHaveBeenCalledTimes(1); // Opens the existing project dialog callback once.
});

test('requires confirmation before deleting the team member', async () => {
  const onDeleteMember = jest.fn();
  render(<Team person="Taylor Reed" currentUser={{ position: 'Team Lead' }} canManageMember onDeleteMember={onDeleteMember} />); // Allows the lead-only member management menu.

  fireEvent.click(screen.getByRole('button', { name: 'More options for Taylor Reed' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
  const confirmationDialog = screen.getByRole('dialog', {
    name: 'Bu işçini silmək istədiyinizə əminsiniz?',
  });
  expect(confirmationDialog).toBeInTheDocument();
  expect(within(confirmationDialog).queryByRole('combobox')).not.toBeInTheDocument();
  expect(within(confirmationDialog).queryByRole('group')).not.toBeInTheDocument();
  expect(onDeleteMember).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(onDeleteMember).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'More options for Taylor Reed' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
  fireEvent.click(screen.getByRole('button', { name: 'Sil' }));
  await waitFor(() => {
    expect(onDeleteMember).toHaveBeenCalledTimes(1);
    expect(onDeleteMember).toHaveBeenCalledWith('Taylor Reed', []);
  });
  await waitFor(() => expect(screen.queryByRole('dialog', {
    name: 'Bu işçini silmək istədiyinizə əminsiniz?',
  })).not.toBeInTheDocument());
});

test('selects and assigns member tasks individually or all at once before deletion', async () => {
  const tasks = Array.from({ length: 5 }, (_, index) => ({
    id: index + 1,
    title: `Task ${index + 1}`,
    user_id: 7,
    user: { id: 7, name: 'Taylor Reed' },
    status: 'todo',
  }));
  const members = [
    { id: 7, firstName: 'Taylor', lastName: 'Reed', position: 'Designer' },
    { id: 8, firstName: 'Kazim', lastName: 'Aliyev', position: 'Developer' },
    { id: 9, firstName: 'Murad', lastName: 'Huseynov', position: 'QA' },
    { id: 10, firstName: 'Inactive', lastName: 'Member', active: false },
  ];
  const onDeleteMember = jest.fn(() => true);
  render(
    <Team
      person="Taylor Reed"
      currentUser={{ id: 1, name: 'Team Lead', role: 'team_lead' }}
      members={members}
      tasks={tasks}
      canManageMember
      onDeleteMember={onDeleteMember}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'More options for Taylor Reed' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
  const dialog = screen.getByRole('dialog', { name: 'Bu işçini silmək istədiyinizə əminsiniz?' });
  const selectAll = within(dialog).getByRole('checkbox', { name: 'Hamısını seç' });
  expect(within(dialog).queryByRole('option', { name: /Taylor Reed/ })).not.toBeInTheDocument();
  expect(within(dialog).queryByRole('option', { name: /Inactive Member/ })).not.toBeInTheDocument();
  expect(within(dialog).queryByText('0 seçilib')).not.toBeInTheDocument();
  expect(within(dialog).queryByRole('combobox', { name: 'İşçi seçin' })).not.toBeInTheDocument();
  expect(within(dialog).queryByRole('button', { name: 'Təyin et' })).not.toBeInTheDocument();
  const taskAssigneeSelect = (taskId) => within(dialog).getByRole('combobox', {
    name: `Tapşırığı kimə təyin et: Task ${taskId}`,
  });
  expect(taskAssigneeSelect(1)).toHaveValue('1');
  expect(within(taskAssigneeSelect(1)).queryByRole('option', { name: /Taylor Reed|Inactive Member/ })).not.toBeInTheDocument();

  fireEvent.click(selectAll);
  expect(within(dialog).getByText('5 seçilib')).toBeInTheDocument();
  expect(within(dialog).getByRole('combobox', { name: 'İşçi seçin' })).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: 'Təyin et' })).toBeInTheDocument();
  fireEvent.click(selectAll);
  expect(within(dialog).queryByText('0 seçilib')).not.toBeInTheDocument();
  expect(within(dialog).queryByRole('combobox', { name: 'İşçi seçin' })).not.toBeInTheDocument();
  expect(within(dialog).queryByRole('button', { name: 'Təyin et' })).not.toBeInTheDocument();
  fireEvent.click(selectAll);
  fireEvent.change(within(dialog).getByRole('combobox', { name: 'İşçi seçin' }), {
    target: { value: '8' },
  });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Təyin et' }));
  expect([1, 2, 3, 4, 5].map((taskId) => taskAssigneeSelect(taskId).value))
    .toEqual(['8', '8', '8', '8', '8']);

  fireEvent.change(taskAssigneeSelect(1), { target: { value: '9' } });
  fireEvent.change(taskAssigneeSelect(2), { target: { value: '1' } });
  expect(within(dialog).queryByRole('combobox', { name: 'İşçi seçin' })).not.toBeInTheDocument();
  expect(within(dialog).queryByRole('button', { name: 'Təyin et' })).not.toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Tapşırığı seç: Task 3' }));
  fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Tapşırığı seç: Task 4' }));
  expect(within(dialog).getByText('2 seçilib')).toBeInTheDocument();
  expect(within(dialog).queryByRole('combobox', { name: 'İşçi seçin' })).not.toBeInTheDocument();
  expect(within(dialog).queryByRole('button', { name: 'Təyin et' })).not.toBeInTheDocument();
  fireEvent.click(selectAll);
  expect(within(dialog).getByText('5 seçilib')).toBeInTheDocument();
  fireEvent.change(within(dialog).getByRole('combobox', { name: 'İşçi seçin' }), {
    target: { value: '9' },
  });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Təyin et' }));

  expect([1, 2, 3, 4, 5].map((taskId) => taskAssigneeSelect(taskId).value))
    .toEqual(['9', '9', '9', '9', '9']);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Sil' }));

  await waitFor(() => expect(onDeleteMember).toHaveBeenCalledWith('Taylor Reed', [
    { task_id: 1, new_user_id: 9 },
    { task_id: 2, new_user_id: 9 },
    { task_id: 3, new_user_id: 9 },
    { task_id: 4, new_user_id: 9 },
    { task_id: 5, new_user_id: 9 },
  ]));
  await waitFor(() => expect(screen.queryByRole('dialog', {
    name: 'Bu işçini silmək istədiyinizə əminsiniz?',
  })).not.toBeInTheDocument());
});

test('hides the member delete menu when the active user is not a Team Lead', () => { // Verifies the member deletion option is role-only.
  render(<Team person="Taylor Reed" currentUser={{ id: 8, position: 'Employee' }} canManageMember onDeleteMember={jest.fn()} />); // Simulates a misconfigured page-level permission prop.
  expect(screen.queryByRole('button', { name: 'More options for Taylor Reed' })).not.toBeInTheDocument(); // Hides every member management/delete menu from non-leads.
});

test('edits the team member profile from the options menu', () => {
  const member = {
    firstName: 'Taylor',
    lastName: 'Reed',
    position: 'Frontend Developer',
    profileImage: 'data:image/png;base64,abc',
  };
  const onUpdateMember = jest.fn(() => true);
  render(
    <Team
      person="Taylor Reed"
      members={[member]}
      onUpdateMember={onUpdateMember}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'More options for Taylor Reed' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Edit member' }));

  const dialog = screen.getByRole('dialog', { name: 'Edit member' });
  expect(within(dialog).getByLabelText('Choose profile photo for Taylor Reed')).toHaveAttribute(
    'accept',
    'image/*'
  );
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'First name' }), {
    target: { value: 'Taylor-Jane' },
  });
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'Last name' }), {
    target: { value: 'Reed' },
  });
  fireEvent.change(within(dialog).getByRole('combobox', { name: 'Position' }), {
    target: { value: 'UI/UX Designer' },
  });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

  expect(onUpdateMember).toHaveBeenCalledWith('Taylor Reed', {
    ...member,
    firstName: 'Taylor-Jane',
    lastName: 'Reed',
    position: 'UI/UX Designer',
  });
  expect(screen.queryByRole('dialog', { name: 'Edit member' })).not.toBeInTheDocument();
});

test('edits or deletes the selected member task from its card actions', () => {
  const task = {
    id: 1,
    title: 'Prepare design review',
    people: 'Taylor Reed',
    status: 'In progress',
  };
  const onEditTask = jest.fn();
  const onDeleteTask = jest.fn();
  render(
    <Team
      person="Taylor Reed"
      currentUser={{ position: 'Team Lead' } /* Authorizes the test user to see task delete controls. */}
      tasks={[task]}
      onEditTask={onEditTask}
      onDeleteTask={onDeleteTask}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'Delete Prepare design review' }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit Prepare design review' }));
  expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeTruthy();
  ['Task name', 'Project', 'Priority', 'Date', 'Time', 'Status'].forEach((label) => { // Checks Team Leads can edit every task field.
    expect(screen.getByLabelText(label)).toBeEnabled(); // Confirms the field remains editable.
  });
  expect(screen.getByLabelText('Priority')).not.toHaveStyle({ appearance: 'none', backgroundImage: 'none' }); // Keeps the Team Lead priority arrow visible.
  expect(screen.getByLabelText('Status')).not.toHaveStyle({ appearance: 'none', backgroundImage: 'none' }); // Keeps the Team Lead status arrow visible.
  fireEvent.change(screen.getByRole('textbox', { name: 'Task name' }), {
    target: { value: 'Updated design review' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

  expect(onDeleteTask).toHaveBeenCalledWith(task);
  expect(onEditTask).toHaveBeenCalledWith(1, expect.objectContaining({
    title: 'Updated design review',
  }));
});

test('hides Member Detail task deletion from an ordinary owner', () => { // Verifies owner status no longer grants a delete control.
  render(<Team person="Taylor Reed" members={[{ id: 1, firstName: 'Taylor', lastName: 'Reed' }]} currentUser={{ id: 1, position: 'Employee' }} tasks={[{ id: 1, title: 'Owned task', people: 'Taylor Reed', status: 'todo', user_id: 1 }]} />); // Renders an ordinary user viewing their own task.
  expect(screen.queryByRole('button', { name: 'Delete Owned task' })).not.toBeInTheDocument(); // Hides the delete action from non-leads.
});

test('ordinary owners can edit only task status on their own Member Detail page', () => { // Verifies owner-only field permissions.
  const task = { id: 3, title: 'Owned task', people: 'Taylor Reed', user_id: 7, project: { name: 'Website' }, priority: 'High', due_date: '2026-12-10', status: 'todo' }; // Supplies fields that must remain unchanged.
  const onEditTask = jest.fn(); // Captures the owner task update.
  render(<Team person="Taylor Reed" members={[{ id: 7, firstName: 'Taylor', lastName: 'Reed' }]} currentUser={{ id: 7, position: 'Employee' }} tasks={[task]} onEditTask={onEditTask} />); // Opens the owner's profile.
  fireEvent.click(screen.getByRole('button', { name: 'Edit Owned task' })); // Opens the permitted task editor.
  const dialog = within(screen.getByRole('dialog', { name: 'Edit task' })); // Scopes permission checks to the modal.
  ['Task name', 'Project', 'Priority', 'Date', 'Time'].forEach((label) => { // Checks owner-locked fields.
    expect(dialog.getByLabelText(label)).toBeDisabled(); // Confirms the field cannot be edited.
  });
  expect(dialog.getByLabelText('Priority')).toHaveStyle({ appearance: 'none', backgroundImage: 'none' }); // Hides the locked priority arrow for an ordinary owner.
  expect(dialog.getByLabelText('Status')).toBeEnabled(); // Allows the task owner to change status.
  expect(dialog.getByLabelText('Status')).not.toHaveStyle({ appearance: 'none', backgroundImage: 'none' }); // Keeps the owner's status arrow visible.
  expect(dialog.getByRole('button', { name: 'Save changes' })).toBeEnabled(); // Allows the task owner to save status.
  fireEvent.change(dialog.getByLabelText('Status'), { target: { value: 'done' } }); // Changes the one editable task field.
  fireEvent.click(dialog.getByRole('button', { name: 'Save changes' })); // Saves the owner's status update.
  expect(onEditTask).toHaveBeenCalledWith(3, expect.objectContaining({ title: 'Owned task', projectName: 'Website', priority: 'High', due_date: '2026-12-10', status: 'done' })); // Preserves locked values and saves status.
});

test('ordinary profile owners can edit tasks assigned to their name when ids differ', () => { // Covers name-based ownership in Member Detail.
  const task = { id: 8, title: 'Name-owned task', people: 'Taylor Reed', assignee: 'Taylor Reed', user_id: 99, status: 'todo' }; // Uses a matching assignee name and a different id.
  render(<Team person="Taylor Reed" members={[{ id: '7', firstName: 'Taylor', lastName: 'Reed' }]} currentUser={{ id: 7, name: 'Taylor Reed', position: 'Employee' }} tasks={[task]} onEditTask={jest.fn()} />); // Opens the numeric-id-matched profile.
  fireEvent.click(screen.getByRole('button', { name: 'Edit Name-owned task' })); // Opens the task matched by assignee name.
  expect(within(screen.getByRole('dialog', { name: 'Edit task' })).getByLabelText('Status')).toBeEnabled(); // Allows the owner to change its status.
});

test('hides task edit actions when an ordinary user views someone elses Member Detail page', () => { // Verifies non-owners cannot open task editors.
  const task = { id: 4, title: 'Teammate task', people: 'Taylor Reed', user_id: 7, status: 'todo' }; // Represents a task assigned to the viewed member.
  const onEditTask = jest.fn(); // Detects any unauthorized edit attempt.
  render(<Team person="Taylor Reed" members={[{ id: 7, firstName: 'Taylor', lastName: 'Reed' }]} currentUser={{ id: 8, position: 'Employee' }} tasks={[task]} onEditTask={onEditTask} />); // Opens another employee's profile as an ordinary user.
  expect(screen.queryByRole('button', { name: 'Edit Teammate task' })).not.toBeInTheDocument(); // Hides the task edit icon.
  expect(onEditTask).not.toHaveBeenCalled(); // Confirms no unauthorized task update was started.
});

test('rejects changing an existing task deadline to a date before today', () => {
  const today = getTodayDateInputValue();
  const yesterdayDate = new Date(`${today}T12:00:00`);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = [
    yesterdayDate.getFullYear(),
    String(yesterdayDate.getMonth() + 1).padStart(2, '0'),
    String(yesterdayDate.getDate()).padStart(2, '0'),
  ].join('-');
  const onEditTask = jest.fn();
  render(
    <Team
      person="Taylor Reed"
      currentUser={{ position: 'Team Lead' }} // Lets the date validation test edit the task.
      tasks={[{
        id: 1,
        title: 'Prepare design review',
        people: 'Taylor Reed',
        status: 'In progress',
        deadline: today,
      }]}
      onEditTask={onEditTask}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'Edit Prepare design review' }));
  const dialog = screen.getByRole('dialog', { name: 'Edit task' });
  const dateInput = within(dialog).getByLabelText('Date');
  expect(dateInput).toHaveAttribute('min', today);
  fireEvent.change(dateInput, { target: { value: yesterday } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

  expect(onEditTask).not.toHaveBeenCalled();
  expect(within(dialog).getByRole('alert')).toHaveTextContent(
    'Please select today or a future date'
  );
});

test('matches task assignees when their names contain a single-letter typo', () => {
  const members = [
    { firstName: 'Leyla', lastName: 'Karimova' },
    { firstName: 'Sophie', lastName: 'Chen' },
  ];
  const tasks = [
    { id: 1, title: 'Leyla task', people: 'Leyla Kerimova', status: 'todo' },
    { id: 2, title: 'Sophie task', people: 'Sophia Chen', status: 'todo' },
  ];
  const { rerender } = render(<Team person="Leyla Karimova" members={members} tasks={tasks} />);

  expect(screen.getByRole('heading', { name: 'Leyla task' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Sophie task' })).toBeNull();

  rerender(<Team person="Sophie Chen" members={members} tasks={tasks} />);
  expect(screen.getByRole('heading', { name: 'Sophie task' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Leyla task' })).toBeNull();
});

test('searches member tasks through the API and keeps summary statistics unchanged', async () => { // Verifies search uses the member endpoint and leaves summary counts stable.
  getTasks.mockResolvedValueOnce([{ id: 2, title: 'Write documentation', people: 'Taylor Reed', status: 'done' }]); // Provides one backend search result.
  render(
    <Team
      person="Taylor Reed"
      members={[{ id: 41, firstName: 'Taylor', lastName: 'Reed' }] /* Provides the member id required by the scoped API. */}
      tasks={[
        { id: 1, title: 'Design review', people: 'Taylor Reed', status: 'todo' },
        { id: 2, title: 'Write documentation', people: 'Taylor Reed', status: 'done' },
      ]}
    />
  );

  fireEvent.change(screen.getByRole('searchbox', { name: 'Search tasks by name' }), {
    target: { value: 'documentation' },
  });

  expect(await screen.findByRole('heading', { name: 'Write documentation' })).toBeInTheDocument(); // Displays the backend search response.
  expect(screen.queryByRole('heading', { name: 'Design review' })).not.toBeInTheDocument(); // Removes rows omitted by the backend.
  expect(screen.getByText('2', { selector: '.team-task-stat strong' })).toBeInTheDocument(); // Keeps the original summary count unchanged.
  expect(getTasks).toHaveBeenLastCalledWith({ user_id: 41, search: 'documentation', status: [], priority: [], sort_deadline: 'none' }); // Confirms member id and search were sent.
});

test('debounces Member Detail task searches for exactly 300 ms', async () => { // Verifies member profile searches wait for the requested interval.
  jest.useFakeTimers(); // Makes the member search delay measurable.
  render(<Team person="Taylor Reed" members={[{ id: 41, firstName: 'Taylor', lastName: 'Reed' }]} />); // Renders a member with a database id.
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search tasks by name' }), { target: { value: 'design' } }); // Types a member task query.
  expect(getTasks).not.toHaveBeenCalled(); // Avoids requesting before the debounce expires.
  act(() => jest.advanceTimersByTime(299)); // Advances to just before the required delay.
  expect(getTasks).not.toHaveBeenCalled(); // Confirms there is no request at 299 ms.
  act(() => jest.advanceTimersByTime(1)); // Completes the 300 ms search delay.
  await act(async () => { await Promise.resolve(); }); // Flushes the asynchronous API response.
  expect(getTasks).toHaveBeenLastCalledWith({ user_id: 41, search: 'design', status: [], priority: [], sort_deadline: 'none' }); // Confirms the query is member-scoped.
  jest.useRealTimers(); // Restores real timers for the remaining tests.
});

test('sends selected member status filters to the API and reset requests the unfiltered member list', async () => { // Confirms modal filters and reset load server results.
  const memberTasks = [
    { id: 1, title: 'Design review', people: 'Taylor Reed', status: 'In progress', priority: 'High' },
    { id: 2, title: 'Write documentation', people: 'Taylor Reed', status: 'todo', priority: 'Low' },
    { id: 3, title: 'Ship release', people: 'Taylor Reed', status: 'done', priority: 'Medium' },
  ]; // Keeps the complete task set for the stable member statistics.
  getTasks.mockResolvedValueOnce([memberTasks[1], memberTasks[0]]); // Returns the filtered backend rows in backend order.
  getTasks.mockResolvedValueOnce(memberTasks); // Returns all member tasks after reset.
  render(
    <Team
      person="Taylor Reed"
      members={[{ id: 41, firstName: 'Taylor', lastName: 'Reed' }] /* Provides the backend member id. */}
      tasks={memberTasks /* Supplies the unchanged all-task summary source. */}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'Filter' }));

  const dialog = screen.getByRole('dialog');
  const statusHeader = within(dialog).getByRole('button', { name: 'Statusa görə filter' });
  expect(statusHeader).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(statusHeader);
  const statusGroup = within(dialog).getByRole('group', { name: 'Status seçimləri' });
  expect(within(statusGroup).getByRole('checkbox', { name: 'To Do' })).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: 'Prioritetə görə filter' })).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: 'Deadline-a görə sıralama' })).toBeInTheDocument();
  fireEvent.click(within(statusGroup).getByRole('checkbox', { name: 'To Do' }));
  fireEvent.click(within(statusGroup).getByRole('checkbox', { name: 'In progress' }));
  expect(statusHeader).toHaveTextContent('2');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Deadline-a görə sıralama' }));
  expect(statusHeader).toHaveAttribute('aria-expanded', 'false');
  expect(within(dialog).getByRole('button', { name: 'Deadline-a görə sıralama' })).toHaveAttribute(
    'aria-expanded',
    'true'
  );
  fireEvent.click(within(dialog).getByRole('button', { name: 'Statusa görə filter 2' }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tətbiq et' }));

  expect(await screen.findByRole('heading', { name: 'Write documentation' })).toBeInTheDocument(); // Shows matching rows from the backend response.
  expect(screen.getByRole('heading', { name: 'Design review' })).toBeInTheDocument(); // Preserves every row returned by the backend.
  expect(screen.getByRole('button', { name: 'Filter (1)' })).toBeInTheDocument();
  expect(getTasks).toHaveBeenLastCalledWith({ user_id: 41, search: '', status: ['todo', 'in-progress'], priority: [], sort_deadline: 'none' }); // Confirms selected statuses are sent to Laravel.

  fireEvent.click(screen.getByRole('button', { name: 'Filter (1)' }));
  const resetDialog = screen.getByRole('dialog');
  fireEvent.click(within(resetDialog).getByRole('button', { name: 'Sıfırla' }));
  expect(within(resetDialog).getByRole('checkbox', { name: 'To Do' })).not.toBeChecked();
  fireEvent.click(within(resetDialog).getByRole('button', { name: 'Tətbiq et' }));

  expect(await screen.findByRole('heading', { name: 'Ship release' })).toBeInTheDocument(); // Shows all tasks returned after reset.
  expect(screen.getByRole('button', { name: 'Filter' })).toBeInTheDocument();
  expect(getTasks).toHaveBeenLastCalledWith({ user_id: 41, search: '', status: [], priority: [], sort_deadline: 'none' }); // Confirms reset removes all query filters.
});

test('sends multiple member priorities to the backend and reset clears them', async () => { // Verifies priorities are not filtered locally.
  const memberTasks = [
    { id: 1, title: 'High task', people: 'Taylor Reed', status: 'todo', priority: 'High' },
    { id: 2, title: 'Medium task', people: 'Taylor Reed', status: 'todo', priority: 'Medium' },
    { id: 3, title: 'Low task', people: 'Taylor Reed', status: 'todo', priority: 'Low' },
  ]; // Supplies complete summary data and reset rows.
  getTasks.mockResolvedValueOnce([memberTasks[0], memberTasks[1]]); // Returns the selected backend rows.
  getTasks.mockResolvedValueOnce(memberTasks); // Returns every task after reset.
  render(
    <Team
      person="Taylor Reed"
      members={[{ id: 41, firstName: 'Taylor', lastName: 'Reed' }] /* Provides the member id for scoped queries. */}
      tasks={memberTasks /* Keeps aggregate task statistics based on the original rows. */}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
  const dialog = screen.getByRole('dialog');
  const priorityHeader = within(dialog).getByRole('button', { name: 'Prioritetə görə filter' });
  expect(priorityHeader).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(priorityHeader);
  const priorityGroup = within(dialog).getByRole('group', { name: 'Prioritet seçimləri' });
  fireEvent.click(within(priorityGroup).getByRole('checkbox', { name: 'High' }));
  fireEvent.click(within(priorityGroup).getByRole('checkbox', { name: 'Medium' }));
  expect(priorityHeader).toHaveTextContent('2');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Deadline-a görə sıralama' }));
  expect(priorityHeader).toHaveAttribute('aria-expanded', 'false');
  expect(within(dialog).getByRole('button', { name: 'Deadline-a görə sıralama' })).toHaveAttribute(
    'aria-expanded',
    'true'
  );
  fireEvent.click(within(dialog).getByRole('button', { name: 'Prioritetə görə filter 2' }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tətbiq et' }));

  expect(await screen.findByRole('heading', { name: 'High task' })).toBeInTheDocument(); // Displays backend rows that matched the priority filters.
  expect(screen.getByRole('heading', { name: 'Medium task' })).toBeInTheDocument(); // Displays all rows returned by the backend.
  expect(screen.queryByRole('heading', { name: 'Low task' })).not.toBeInTheDocument(); // Does not restore rows omitted by the backend.
  expect(getTasks).toHaveBeenLastCalledWith({ user_id: 41, search: '', status: [], priority: ['high', 'medium'], sort_deadline: 'none' }); // Confirms multiple selected priorities reach Laravel.
  expect(screen.getByRole('button', { name: 'Filter (1)' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Filter (1)' }));
  const resetDialog = screen.getByRole('dialog');
  expect(within(resetDialog).getByRole('group', { name: 'Prioritet seçimləri' })).toBeInTheDocument();
  fireEvent.click(within(resetDialog).getByRole('button', { name: 'Sıfırla' }));
  expect(within(resetDialog).getByRole('checkbox', { name: 'High' })).not.toBeChecked();
  fireEvent.click(within(resetDialog).getByRole('button', { name: 'Tətbiq et' }));

  expect(await screen.findByRole('heading', { name: 'Low task' })).toBeInTheDocument(); // Displays the full backend response after reset.
  expect(screen.getByRole('button', { name: 'Filter' })).toBeInTheDocument();
  expect(getTasks).toHaveBeenLastCalledWith({ user_id: 41, search: '', status: [], priority: [], sort_deadline: 'none' }); // Confirms reset sends empty filters.
});

test('sends deadline order to the backend and keeps its returned order unchanged', async () => { // Confirms the browser does not re-sort deadline results.
  const laterTask = { id: 1, title: 'Later task', people: 'Taylor Reed', status: 'todo', due_date: '2026-12-10' }; // First backend result has a later date.
  const soonerTask = { id: 2, title: 'Sooner task', people: 'Taylor Reed', status: 'todo', due_date: '2026-12-01' }; // Second backend result has an earlier date.
  getTasks.mockResolvedValueOnce([laterTask, soonerTask]); // Deliberately returns rows in an order different from ascending date.
  getTasks.mockResolvedValueOnce([soonerTask, laterTask]); // Provides the backend's unfiltered order after the sort is toggled off.
  const { container } = render(
    <Team
      person="Taylor Reed"
      members={[{ id: 41, firstName: 'Taylor', lastName: 'Reed' }] /* Provides the member id for scoped queries. */}
      tasks={[laterTask, soonerTask] /* Supplies stable aggregate statistics. */}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
  const dialog = screen.getByRole('dialog');
  const deadlineHeader = within(dialog).getByRole('button', { name: 'Deadline-a görə sıralama' });
  fireEvent.click(deadlineHeader);
  const deadlineGroup = within(dialog).getByRole('group', { name: 'Deadline-a görə sıralama' });
  const nearestOption = within(deadlineGroup).getByRole('button', { name: 'Ən yaxın tarixdən' });
  fireEvent.click(nearestOption);
  expect(nearestOption).toHaveAttribute('aria-pressed', 'true');
  expect(deadlineHeader).toHaveTextContent('1');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tətbiq et' }));

  await waitFor(() => expect(container.querySelector('.team-task-list li')).toHaveTextContent('Later task')); // Leaves the backend result order untouched.
  expect(getTasks).toHaveBeenLastCalledWith({ user_id: 41, search: '', status: [], priority: [], sort_deadline: 'asc' }); // Confirms nearest-date selection maps to asc.
  expect(screen.getByRole('button', { name: 'Filter (1)' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Filter (1)' }));
  const reopenedGroup = within(screen.getByRole('dialog')).getByRole('group', {
    name: 'Deadline-a görə sıralama',
  });
  const selectedNearestOption = within(reopenedGroup).getByRole('button', {
    name: 'Ən yaxın tarixdən',
  });
  fireEvent.click(selectedNearestOption);
  expect(selectedNearestOption).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(screen.getByRole('button', { name: 'Tətbiq et' }));

  await waitFor(() => expect(container.querySelector('.team-task-list li')).toHaveTextContent('Sooner task')); // Uses the order supplied by the backend after the filter is cleared.
  expect(getTasks).toHaveBeenLastCalledWith({ user_id: 41, search: '', status: [], priority: [], sort_deadline: 'none' }); // Confirms clearing date order removes the backend direction.
  expect(screen.getByRole('button', { name: 'Filter' })).toBeInTheDocument();
});

test('new members have an empty photo slot', () => {
  const { container } = render(
    <Team
      person="Jamie Stone"
      members={[{
        firstName: 'Jamie',
        lastName: 'Stone',
        position: '',
        profileImage: '',
      }]}
    />
  );

  expect(screen.getByRole('button', {
    name: 'Upload profile photo for Jamie Stone',
  })).toBeInTheDocument();
  expect(container.querySelector('.team-profile-photo > img')).toBeNull();
  expect(screen.queryByRole('img', { name: 'Jamie Stone profile image' })).toBeNull();
  expect(screen.getByText('General tasks').nextElementSibling).toHaveTextContent('0');
  expect(screen.getByText('To Do').nextElementSibling).toHaveTextContent('0');
  expect(screen.getByText('In Progress').nextElementSibling).toHaveTextContent('0');
  expect(screen.getByText('Completed').nextElementSibling).toHaveTextContent('0');
});

test('counts completed and not-started tasks separately', () => {
  render(
    <Team
      person="Taylor Reed"
      tasks={[
        { id: 1, people: 'Taylor Reed', status: 'done' },
        { id: 2, people: 'Taylor Reed', status: 'todo' },
      ]}
    />
  );

  expect(screen.getByText('General tasks').nextElementSibling).toHaveTextContent('2');
  expect(screen.getByText('To Do').nextElementSibling).toHaveTextContent('1');
  expect(screen.getByText('In Progress').nextElementSibling).toHaveTextContent('0');
  expect(screen.getByText('Completed').nextElementSibling).toHaveTextContent('1');
});
