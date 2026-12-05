import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Projects from './projects';
import ProjectFilesDesign from './project.filesdesign'; // Tests the visible share list's filtering and ordering.
import { getTodayDateInputValue } from '../dateUtils';
import { getProjectActivities } from '../api';

jest.mock('../api', () => ({
  getProjectActivities: jest.fn(),
  getTasks: jest.fn(() => Promise.reject(new Error('Project task requests must be mocked.'))), // Keeps project tests independent of network availability.
}));

beforeEach(() => getProjectActivities.mockReset());
afterEach(() => jest.restoreAllMocks()); // Restores request spies after each test.

test('debounces Board searches through the project tasks API', async () => { // Verifies Board search is server-side and debounced.
  getProjectActivities.mockResolvedValue([]); // Avoids unrelated activity requests during the Board search test.
  const searchResults = [{ id: 8, project_id: 5, title: 'Backend launch result', status: 'todo' }]; // Supplies the backend's matching task.
  const getTasksSpy = jest.spyOn(jest.requireMock('../api'), 'getTasks').mockImplementation(({ search }) => Promise.resolve(search ? searchResults : [])); // Returns backend results only for an active query.
  const tasks = [{ id: 1, title: 'Local launch result', status: 'todo' }]; // Provides a different local task to prove client filtering is not used.
  const { container } = render(<Projects projects={[{ id: 5, name: 'Launch' }]} tasks={tasks} />); // Renders a project with an available API scope.
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search task names' }), { target: { value: 'launch' } }); // Enters a task-name query.
  expect(getTasksSpy).not.toHaveBeenCalledWith(expect.objectContaining({ search: 'launch' })); // Confirms typing is debounced.
  await waitFor(() => expect(getTasksSpy).toHaveBeenCalledWith(expect.objectContaining({ project_id: 5, search: 'launch' }))); // Confirms the project and query reach the backend.
  await waitFor(() => expect(container).toHaveTextContent('Backend launch result')); // Waits for the backend result to render.
  expect(container).not.toHaveTextContent('Local launch result'); // Excludes matching tasks not returned by the backend.
}); // Completes the server-backed search test.

test('board column counts render as separate badges beside their headings', () => {
  const { container } = render(
    <Projects
      tasks={[
        { id: 1, title: 'Plan homepage', status: 'todo' },
        { id: 2, title: 'Build homepage', status: 'in-progress' },
        { id: 3, title: 'Review homepage', status: 'done' },
      ]}
    />
  );

  const headings = container.querySelectorAll('.project-column-heading');
  expect(headings).toHaveLength(3);
  expect(headings[0]).toHaveTextContent(/^To Do1$/);
  expect(headings[1]).toHaveTextContent(/^In Progress1$/);
  expect(headings[2]).toHaveTextContent(/^Done1$/);
  headings.forEach((heading) => {
    expect(heading.querySelector('.project-column-count')).toBeInTheDocument();
    expect(heading.textContent).not.toMatch(/[()]/);
  });
});

test('shows project creator and date without the project description', () => {
  getProjectActivities.mockResolvedValue([]);
  jest.spyOn(jest.requireMock('../api'), 'getTasks').mockResolvedValue([]);
  render(
    <Projects
      projects={[{
        id: 5,
        name: 'Website Redesign',
        description: 'Totam molestiae molestiae.',
        creator_name: 'Ada Lovelace',
        created_at: '2026-12-05 16:25:00',
      }]}
    />
  );

  expect(screen.getByRole('heading', { name: 'Website Redesign' })).toBeInTheDocument();
  expect(screen.getByText('Created by: Ada Lovelace')).toBeInTheDocument();
  expect(screen.getByText('Created at: 05/12/2026 16:25')).toBeInTheDocument();
  expect(screen.queryByText('Totam molestiae molestiae.')).not.toBeInTheDocument();
});

test('shows every project board task without pagination', () => {
  getProjectActivities.mockResolvedValue([]);
  const tasks = Array.from({ length: 11 }, (_, index) => ({
    id: index + 1,
    title: `Board task ${index + 1}`,
    status: 'todo',
    priority: 'Medium',
  }));
  render(<Projects tasks={tasks} />);

  expect(screen.getByRole('button', { name: 'View details for Board task 10' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'View details for Board task 11' })).toBeInTheDocument();
  expect(screen.queryByText('Showing 1-10 of 11 tasks')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Next page' })).not.toBeInTheDocument();
});

test('shows only tasks belonging to the displayed project', () => {
  getProjectActivities.mockResolvedValue([]);
  render(
    <Projects
      projects={[{ id: 5, name: 'Launch' }]}
      tasks={[
        { id: 1, project_id: 5, title: 'Launch task', status: 'todo' },
        { id: 2, project_id: 8, title: 'Other project task', status: 'todo' },
      ]}
    />
  );

  expect(screen.getByRole('button', { name: 'View details for Launch task' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'View details for Other project task' })).not.toBeInTheDocument();
});

test('project task details show project and creator metadata and a day-first deadline', () => {
  render(
    <Projects
      tasks={[{
        id: 1,
        title: 'Review landing page',
        projectName: 'Brand Refresh',
        status: 'todo',
        due_date: '2026-12-10 14:30:00',
        creator_name: 'Former Teammate',
        created_at: '2026-12-05 16:10:00',
      }]}
      currentUser={{ id: 9, position: 'Team Lead' }}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'View details for Review landing page' }));

  const dialog = screen.getByRole('dialog');
  expect(dialog.querySelector('.project-edit-form .project-edit-project-name')).toBeInTheDocument();
  expect(dialog.querySelector('.project-edit-project-name').nextElementSibling).toHaveTextContent(
    'CREATED BY'
  );
  expect(within(dialog).getByText('Brand Refresh')).toBeInTheDocument();
  expect(within(dialog).getByText('Former Teammate')).toBeInTheDocument();
  expect(within(dialog).getByText('05/12/2026 16:10')).toBeInTheDocument();
  expect(within(dialog).getByLabelText('Date')).toHaveValue('10/12/2026');
});

test('hides Board task creation from all users and keeps delete Team Lead-only', () => { // Verifies board actions follow their role visibility rules.
  const task = { id: 8, title: 'Owned board task', status: 'todo', user_id: 7 }; // Represents a task owned by the ordinary user.
  const { rerender, queryByRole, getByRole } = render(<Projects tasks={[task]} currentUser={{ id: 7, position: 'Employee' }} />); // Renders the project board as the owner.
  expect(queryByRole('button', { name: 'Delete Owned board task' })).not.toBeInTheDocument(); // Hides delete from ordinary users.
  expect(queryByRole('button', { name: '+ Add Task' })).not.toBeInTheDocument(); // Keeps board task creation absent for ordinary users.
  rerender(<Projects tasks={[task]} currentUser={{ id: 8, position: 'Team Lead' }} />); // Renders the same task as a Team Lead.
  expect(getByRole('button', { name: 'Delete Owned board task' })).toBeInTheDocument(); // Shows the delete control only to leads.
  expect(queryByRole('button', { name: '+ Add Task' })).not.toBeInTheDocument(); // Keeps board task creation absent for Team Leads too.
  fireEvent.click(getByRole('button', { name: 'View details for Owned board task' })); // Opens task details as a Team Lead.
  const leadDetails = within(screen.getByRole('dialog')); // Scopes arrow and field checks to the Team Lead modal.
  expect(leadDetails.getByLabelText('Priority')).toBeEnabled(); // Keeps priority editable for Team Leads.
  expect(leadDetails.getByLabelText('Priority')).not.toHaveStyle({ appearance: 'none', backgroundImage: 'none' }); // Keeps the Team Lead priority arrow visible.
  expect(leadDetails.getByLabelText('Status')).toBeEnabled(); // Keeps status editable for Team Leads.
  expect(leadDetails.getByLabelText('Status')).not.toHaveStyle({ appearance: 'none', backgroundImage: 'none' }); // Keeps the Team Lead status arrow visible.
});

test('ordinary users can edit their task status and add notes or images to another task', async () => { // Verifies owner and non-owner task permissions.
  const task = { id: 12, title: 'My task', user_id: 7, due_date: '2026-12-10 14:30:00', priority: 'High', status: 'todo' }; // Provides task fields that must remain locked for its owner.
  const onEditTask = jest.fn(); // Captures submitted changes for the owner permission check.
  const { rerender } = render(<Projects tasks={[task]} currentUser={{ id: 7, position: 'Employee' }} onEditTask={onEditTask} />); // Opens the board as the task owner.
  fireEvent.click(screen.getByRole('button', { name: 'View details for My task' })); // Opens the task details modal.
  const ownerDetails = within(screen.getByRole('dialog')); // Scopes assertions to the modal.
  expect(ownerDetails.getByLabelText('Task Name')).toBeDisabled(); // Locks the task name for ordinary users.
  expect(ownerDetails.getByLabelText('People')).toBeDisabled(); // Locks task reassignment for ordinary users.
  expect(ownerDetails.getByLabelText('Date')).toBeDisabled(); // Locks the date for ordinary users.
  expect(ownerDetails.getByLabelText('Time')).toBeDisabled(); // Locks the time for ordinary users.
  expect(ownerDetails.getByLabelText('Priority')).toBeDisabled(); // Locks priority for ordinary users.
  expect(ownerDetails.getByLabelText('Priority')).toHaveStyle({ appearance: 'none', backgroundImage: 'none' }); // Hides the disabled priority arrow.
  expect(ownerDetails.getByLabelText('Status')).toBeEnabled(); // Allows the owner to change status.
  expect(ownerDetails.getByLabelText('Status')).not.toHaveStyle({ appearance: 'none', backgroundImage: 'none' }); // Keeps the owner's status arrow visible.
  expect(ownerDetails.getByLabelText('Note about this task')).toBeEnabled(); // Allows the owner to add notes.
  expect(ownerDetails.getByRole('button', { name: 'Upload an image' })).toBeEnabled(); // Allows the owner to upload images.
  expect(ownerDetails.getByRole('button', { name: 'Save changes' })).toBeInTheDocument(); // Keeps save available for the owner.
  fireEvent.change(ownerDetails.getByLabelText('Status'), { target: { value: 'in-progress' } }); // Changes the allowed status field.
  fireEvent.change(ownerDetails.getByLabelText('Note about this task'), { target: { value: 'Owner note' } }); // Changes the allowed note field.
  fireEvent.click(ownerDetails.getByRole('button', { name: 'Save changes' })); // Submits the owner's permitted changes.
  expect(onEditTask.mock.calls[0][1]).toEqual(expect.objectContaining({ title: 'My task', priority: 'High', due_date: '2026-12-10 14:30:00', user_id: 7, status: 'in-progress' })); // Confirms locked values remain unchanged.

  rerender(<Projects tasks={[task]} currentUser={{ id: 8, position: 'Employee' }} onEditTask={onEditTask} />); // Reopens the same task as another ordinary user.
  fireEvent.click(screen.getByRole('button', { name: 'View details for My task' })); // Opens the task details modal for the non-owner.
  const otherDetails = within(screen.getByRole('dialog')); // Scopes checks to the non-owner modal.
  expect(otherDetails.getByText('Başqasının tapşırığına yalnız qeyd və şəkil əlavə edə bilərsiniz')).toBeInTheDocument(); // Explains the non-owner's permitted updates.
  ['Task Name', 'People', 'Date', 'Time', 'Priority', 'Status'].forEach((label) => { // Checks task details are locked for a non-owner.
    expect(otherDetails.getByLabelText(label)).toBeDisabled(); // Verifies that field cannot be edited.
  });
  expect(otherDetails.getByLabelText('Priority')).toHaveStyle({ appearance: 'none', backgroundImage: 'none' }); // Hides the non-owner's disabled priority arrow.
  expect(otherDetails.getByLabelText('Status')).toHaveStyle({ appearance: 'none', backgroundImage: 'none' }); // Hides the non-owner's disabled status arrow.
  expect(otherDetails.getByLabelText('Note about this task')).toBeEnabled(); // Allows the non-owner to add a note.
  expect(otherDetails.getByRole('button', { name: 'Upload an image' })).toBeEnabled(); // Allows the non-owner to upload an image.
  expect(otherDetails.getByRole('button', { name: 'Save changes' })).toBeEnabled(); // Allows the non-owner to save notes and images.
  fireEvent.change(otherDetails.getByLabelText('Note about this task'), { target: { value: 'Teammate note' } }); // Adds an allowed note.
  fireEvent.change(document.getElementById('project-edit-attachment'), { target: { files: [new File(['image'], 'teammate.png', { type: 'image/png' })] } }); // Adds an allowed image.
  await waitFor(() => expect(otherDetails.getByAltText('teammate.png')).toBeInTheDocument()); // Waits for the image preview.
  fireEvent.click(otherDetails.getByRole('button', { name: 'Save changes' })); // Saves the permitted note and image.
  expect(onEditTask.mock.calls[1][1]).toEqual(expect.objectContaining({ title: 'My task', priority: 'High', due_date: '2026-12-10 14:30:00', user_id: 7, status: 'todo' })); // Confirms non-owners cannot alter locked task details.
  expect(onEditTask.mock.calls[1][1].notes).toEqual([expect.objectContaining({ text: 'Teammate note' })]); // Confirms the note is included.
  expect(onEditTask.mock.calls[1][1].attachments).toEqual([expect.objectContaining({ name: 'teammate.png' })]); // Confirms the image is included.
});

test('project task details remain open on Escape and close from the X button', () => {
  render(
    <Projects
      tasks={[{
        id: 1,
        title: 'Prepare launch plan',
        status: 'todo',
      }]}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'View details for Prepare launch plan' }));
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('project task details stay open after clicking the backdrop and close from Cancel', () => {
  render(
    <Projects
      tasks={[{
        id: 1,
        title: 'Review requirements',
        status: 'todo',
      }]}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'View details for Review requirements' }));
  const dialog = screen.getByRole('dialog');
  fireEvent.mouseDown(dialog.parentElement);
  expect(dialog).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('task details without saved values do not show mock assignee or date values', () => {
  render(
    <Projects
      tasks={[{
        id: 2,
        _rowKey: 'task-1',
        title: 'Review requirements',
        status: 'in-progress',
      }]}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'View details for Review requirements' }));

  const details = within(screen.getByRole('dialog'));
  expect(details.getByLabelText('People')).toHaveValue('');
  expect(details.getByLabelText('Time')).toHaveValue('');
  expect(details.getByLabelText('Date')).toHaveValue('');
});

test('saving task details selects an existing person and updates all editable fields', () => {
  const onEditTask = jest.fn();
  render(
    <Projects
      tasks={[
        { id: 1, title: 'Prepare launch plan', people: 'Alex Morgan', status: 'todo' },
        { id: 2, title: 'Review design', people: 'Jamie Lee', status: 'done' },
      ]}
      people={['Alex Morgan', 'Jamie Lee']}
      currentUser={{ id: 9, name: 'Ada Lovelace', position: 'Team Lead' /* Provides the author sent in the update body. */ }}
      onEditTask={onEditTask}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'View details for Prepare launch plan' }));
  const details = within(screen.getByRole('dialog'));
  fireEvent.change(details.getByLabelText('Task Name'), { target: { value: 'Plan launch' } });
  fireEvent.change(details.getByLabelText('People'), { target: { value: 'Jamie L' } });
  fireEvent.click(details.getByRole('button', { name: 'Save changes' }));
  expect(onEditTask).not.toHaveBeenCalled();
  expect(details.getByRole('alert')).toHaveTextContent('Select a person from the existing people list.');

  fireEvent.change(details.getByLabelText('People'), { target: { value: 'Jamie Lee' } });
  fireEvent.change(details.getByLabelText('Priority'), { target: { value: 'High' } });
  fireEvent.change(details.getByLabelText('Date'), { target: { value: '01/12/2026' } });
  fireEvent.change(details.getByLabelText('Time'), { target: { value: '14:45' } });
  fireEvent.change(details.getByLabelText('Status'), { target: { value: 'in-progress' } });
  fireEvent.click(details.getByRole('button', { name: 'Save changes' }));

  expect(onEditTask).toHaveBeenCalledWith(1, {
    title: 'Plan launch',
    priority: 'High',
    due_date: '2026-12-01',
    status: 'in-progress',
    author: 'Ada Lovelace', // Includes the active user's name in the update body.
    user_id: null,
    project_id: null,
    note: '',
    notes: [],
    attachments: [], // Sends an explicit empty array when no new image was selected.
  });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('rejects changing a task deadline to a date before today', () => {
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
    <Projects
      tasks={[{
        id: 1,
        title: 'Prepare launch plan',
        people: 'Alex Morgan',
        status: 'todo',
        deadline: today,
      }]}
      currentUser={{ id: 9, position: 'Team Lead' }}
      onEditTask={onEditTask}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'View details for Prepare launch plan' }));
  const details = within(screen.getByRole('dialog'));
  const dateInput = details.getByLabelText('Date');
  expect(dateInput).toHaveAttribute('placeholder', 'dd/mm/yyyy');
  const yesterdayDayFirst = `${String(yesterdayDate.getDate()).padStart(2, '0')}/${String(yesterdayDate.getMonth() + 1).padStart(2, '0')}/${yesterdayDate.getFullYear()}`;
  fireEvent.change(dateInput, { target: { value: yesterdayDayFirst } });
  fireEvent.click(details.getByRole('button', { name: 'Save changes' }));

  expect(onEditTask).not.toHaveBeenCalled();
  expect(details.getByRole('alert')).toHaveTextContent(
    'Please select today or a future date'
  );
});

test('task details save a note and an uploaded image', async () => {
  const onEditTask = jest.fn();
  const task = {
    id: 1,
    title: 'Add project notes',
    people: 'Alex Morgan',
    status: 'todo',
  };
  const { rerender } = render(
    <Projects
      tasks={[task]}
      people={['Alex Morgan']}
      currentUser={{ id: 9, position: 'Team Lead' }}
      onEditTask={onEditTask}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'View details for Add project notes' }));
  const details = within(screen.getByRole('dialog'));
  fireEvent.change(details.getByLabelText('Note about this task'), {
    target: { value: 'Include the latest design feedback.' },
  });
  fireEvent.click(details.getByRole('button', { name: 'Upload an image' }));
  fireEvent.change(document.getElementById('project-edit-attachment'), {
    target: {
      files: [
        new File(['test image'], 'reference.png', { type: 'image/png' }),
        new File(['second image'], 'second-reference.png', { type: 'image/png' }),
      ],
    },
  });

  await waitFor(() => {
    expect(details.getByAltText('reference.png')).toBeInTheDocument();
    expect(details.getByAltText('second-reference.png')).toBeInTheDocument();
  });
  fireEvent.click(details.getByRole('button', { name: 'Save changes' }));

  const updates = onEditTask.mock.calls[0][1];
  expect(updates.notes).toHaveLength(1);
  expect(updates.notes[0].text).toBe('Include the latest design feedback.');
  expect(updates.notes[0].attachments).toHaveLength(2); // Pairs newly selected images with the note share.
  expect(updates.attachments).toHaveLength(2);
  expect(updates.attachments[0].name).toBe('reference.png');
  expect(updates.attachments[0].dataUrl).toMatch(/^data:image\/png;base64,/);

  rerender(<Projects tasks={[{ ...task, ...updates }]} currentUser={{ id: 9, position: 'Team Lead' }} onEditTask={onEditTask} />);
  fireEvent.click(screen.getByRole('button', { name: 'View details for Add project notes' }));
  const reopenedDetails = within(screen.getByRole('dialog'));
  expect(reopenedDetails.queryByAltText('reference.png')).not.toBeInTheDocument();
  expect(reopenedDetails.queryByAltText('second-reference.png')).not.toBeInTheDocument();

  fireEvent.click(reopenedDetails.getByRole('button', { name: 'Close dialog' }));
  fireEvent.click(screen.getByRole('button', { name: 'Board' }));
  fireEvent.click(screen.getByRole('button', { name: 'View details for Add project notes' }));
  const nextUploadDetails = within(screen.getByRole('dialog'));
  fireEvent.change(document.getElementById('project-edit-attachment'), {
    target: {
      files: [new File(['third image'], 'third-reference.png', { type: 'image/png' })],
    },
  });
  await waitFor(() => {
    expect(nextUploadDetails.getByAltText('third-reference.png')).toBeInTheDocument();
  });
  fireEvent.click(nextUploadDetails.getByRole('button', { name: 'Save changes' }));

  const secondUpdates = onEditTask.mock.calls[1][1];
  expect(secondUpdates.attachments).toHaveLength(1); // Sends only the image selected during this modal session.
  expect(secondUpdates.attachments[0].name).toBe('third-reference.png'); // Confirms previous images were not resent.
  expect(secondUpdates.notes[0].attachments).toHaveLength(2); // Keeps older images paired with their original share.
  rerender(<Projects tasks={[{ ...task, ...secondUpdates }]} currentUser={{ id: 9, position: 'Team Lead' }} onEditTask={onEditTask} />);
  fireEvent.click(screen.getByRole('button', { name: 'Files' }));
  expect(screen.getByRole('img', { name: 'Add project notes attachment 1' })).toHaveAttribute(
    'src',
    'data:image/png;base64,dGVzdCBpbWFnZQ=='
  );
  expect(screen.getByRole('img', { name: 'Add project notes attachment 2' })).toHaveAttribute(
    'src',
    'data:image/png;base64,c2Vjb25kIGltYWdl'
  );
  expect(screen.getByRole('img', { name: 'Add project notes attachment' })).toHaveAttribute(
    'src',
    secondUpdates.attachments[0].dataUrl
  );
});

test('saving an image without note text creates a Files share', async () => { // Verifies image-only uploads remain visible through task.notes.
  const onEditTask = jest.fn().mockResolvedValue(true); // Simulates a successful backend task PUT.
  const task = { id: 17, title: 'Image review', status: 'todo' }; // Opens a task with no existing share data.
  const { rerender } = render(<Projects tasks={[task]} currentUser={{ id: 9, name: 'Ada Lovelace', position: 'Team Lead' }} onEditTask={onEditTask} />); // Renders the project board.
  fireEvent.click(screen.getByRole('button', { name: 'View details for Image review' })); // Opens its edit modal.
  fireEvent.change(document.getElementById('project-edit-attachment'), { target: { files: [new File(['image'], 'review.png', { type: 'image/png' })] } }); // Starts Base64 conversion for the selected image.
  expect(screen.getByRole('button', { name: 'Preparing images...' })).toBeDisabled(); // Blocks saving until FileReader finishes.
  await waitFor(() => expect(within(screen.getByRole('dialog')).getByAltText('review.png')).toBeInTheDocument()); // Waits for the Base64 preview.
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save changes' })); // Saves the pending image without note text.
  const updates = onEditTask.mock.calls[0][1]; // Reads the data passed to the PUT callback.
  expect(updates.note).toBe(''); // Sends exactly the empty note input.
  expect(updates.attachments).toHaveLength(1); // Sends the newly selected Base64 image.
  expect(updates.notes).toEqual([expect.objectContaining({ text: '', attachments: updates.attachments })]); // Persists an image-only share for Files.
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument()); // Waits for successful save cleanup.
  rerender(<Projects tasks={[{ ...task, ...updates }]} currentUser={{ id: 9, name: 'Ada Lovelace', position: 'Team Lead' }} onEditTask={onEditTask} />); // Simulates the refreshed backend task list.
  fireEvent.click(screen.getByRole('button', { name: 'Files' })); // Opens Files after the refreshed upload.
  expect(screen.getByRole('img', { name: 'Image review attachment' })).toHaveAttribute('src', updates.attachments[0].dataUrl); // Confirms the saved image appears in the share feed.
});

test('adding a task note preserves previous notes and clears the note field after saving', () => {
  const onEditTask = jest.fn();
  const task = {
    id: 1,
    title: 'Review homepage',
    people: 'Alex Morgan',
    notes: [{ id: 'existing-note', text: 'Keep the current header.' }],
    status: 'todo',
  };
  const { rerender } = render(
    <Projects
      tasks={[task]}
      people={['Alex Morgan']}
      currentUser={{ id: 9, position: 'Team Lead' }}
      onEditTask={onEditTask}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'View details for Review homepage' }));
  const details = within(screen.getByRole('dialog'));
  expect(details.queryByText('Keep the current header.')).not.toBeInTheDocument();
  expect(details.getByLabelText('Note about this task')).toHaveValue('');
  fireEvent.change(details.getByLabelText('Note about this task'), {
    target: { value: 'Adjust the footer spacing.' },
  });
  fireEvent.click(details.getByRole('button', { name: 'Save changes' }));

  const savedNotes = onEditTask.mock.calls[0][1].notes;
  expect(onEditTask.mock.calls[0][1].attachments).toEqual([]); // Sends no legacy images when this modal session selected none.
  expect(savedNotes.map((note) => note.text)).toEqual([
    'Keep the current header.',
    'Adjust the footer spacing.',
  ]);

  rerender(<Projects tasks={[{ ...task, notes: savedNotes }]} onEditTask={onEditTask} />);
  fireEvent.click(screen.getByRole('button', { name: 'View details for Review homepage' }));
  expect(within(screen.getByRole('dialog')).getByLabelText('Note about this task')).toHaveValue('');
});

test('Files view shows every note and image from project tasks', () => {
  render(
    <Projects
      projects={[{ id: 10, name: 'Website' }]}
      tasks={[
        {
          id: 1,
          project_id: 10,
          title: 'Review homepage',
          notes: [
            'Array string note.',
            { id: 'note-2', note: 'Object note field.', author: 'Mina', created_at: '2026-11-13 09:00:00' }, // Provides raw timestamp and note author data.
            { id: 'note-3', text: 'Dated text note.', created_at: '2026-11-13T09:15:00.000Z' },
            { id: 'note-4', content: 'Object content field.' },
          ],
          note: 'Singular task note.', // Covers the task's separate note field.
          updated_at: '2026-11-13T09:30:00.000Z',
          attachments: [
            {
              name: 'homepage.png',
              dataUrl: 'data:image/png;base64,aW1hZ2U=',
              uploaded_by: 'Nina', // Provides uploader metadata for the image card.
              created_at: '2026-11-13 09:30:00', // Provides a timestamp that must remain unchanged.
            },
            { name: 'legacy.png', dataUrl: 'data:image/png;base64,dGVzdA==', created_at: '2026-12-01' }, // Covers legacy dates and the task-owner fallback.
          ],
          status: 'todo',
        },
        {
          id: 4,
          project_id: 10,
          title: 'Teammate project task',
          user_id: 8,
          user: { id: 8, name: 'Sam Teammate' },
          notes: JSON.stringify(['JSON string note.', { note: 'JSON object note.', author: 'Sam Teammate', created_at: '2026-11-13T10:00:00.000Z' }, { note: 'Owner fallback note.', author: '', created_at: '2026-11-13T10:15:00.000Z' }, { content: 'JSON content note.' }]), // Exercises JSON-string notes and missing legacy author metadata.
          attachments: JSON.stringify([{ name: 'team.png', dataUrl: 'data:image/png;base64,dGVzdA==', uploaded_by: 'Sam Teammate' }, { name: 'owner.png', dataUrl: 'data:image/png;base64,b3duZXI=', uploaded_by: '' }]), // Exercises JSON-string attachments and missing legacy uploader metadata.
          status: 'todo',
        },
        { id: 2, project_id: 10, title: 'Plain note task', notes: 'Legacy plain note.', attachments: [] },
        { id: 3, project_id: 11, title: 'Other project task', notes: ['Do not show'] },
      ]}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'Files' }));
  const files = screen.getByRole('region', { name: 'Project files' });
  expect(files.querySelector('.project-activity-indicator')).not.toBeInTheDocument();
  expect(files).toHaveTextContent('Review homepage');
  expect(files).toHaveTextContent('Object note field.');
  expect(files).toHaveTextContent('Dated text note.');
  expect(files).not.toHaveTextContent('Array string note.'); // Hides legacy string entries without created_at.
  expect(files).not.toHaveTextContent('Object content field.'); // Hides timestamp-free object entries.
  expect(files).not.toHaveTextContent('Singular task note.'); // Hides the legacy task.note string field.
  expect(files).toHaveTextContent('2026'); // Shows each note's stored or task-fallback date.
  expect(files).toHaveTextContent('Teammate project task'); // Includes a task owned by another project member.
  expect(files).toHaveTextContent('JSON object note.');
  expect(files).not.toHaveTextContent('JSON string note.'); // Hides string entries without creation dates.
  expect(files).not.toHaveTextContent('JSON content note.'); // Hides objects without creation dates.
  expect(files).not.toHaveTextContent('Legacy plain note.'); // Hides plain-text legacy notes.
  expect(files).toHaveTextContent('Added by: Mina'); // Displays the note author in English.
  expect(files).toHaveTextContent('Added by: Nina'); // Displays the image uploader in English.
  expect(files).toHaveTextContent('Added by: Team Lead'); // Uses the default task-owner fallback when no author is saved.
  expect(within(files).getByRole('button', { name: 'Preview legacy.png' }).closest('li')).toHaveTextContent('Added by: Team Lead'); // Uses the default task-owner fallback when no uploader is saved.
  expect(within(files).getAllByRole('time').some((time) => time.textContent === '13.11.2026 09:00')).toBe(true); // Formats the legacy note timestamp.
  expect(within(files).getAllByRole('time').some((time) => time.textContent === '13.11.2026 09:30')).toBe(true); // Formats the image timestamp.
  expect(within(files).getAllByRole('time').some((time) => time.textContent === '01.12.2026 00:00')).toBe(true); // Converts date-only values to the requested format.
  expect(files).toHaveTextContent('Added by: Sam Teammate'); // Uses author metadata from JSON-string note data.
  expect(within(files).getByText('Owner fallback note.').closest('.project-file-share-card')).toHaveTextContent('Added by: Sam Teammate'); // Uses the task user's name when a note author is blank.
  expect(within(files).getByRole('button', { name: 'Preview owner.png' }).closest('li')).not.toHaveTextContent('Tarix məlum deyil'); // Omits unknown image dates.
  expect(files.querySelectorAll('li')).toHaveLength(8); // Gives each dated note and uploaded image a compact card.
  expect(within(files).queryByRole('heading', { name: /^Paylaşımlar/ })).not.toBeInTheDocument(); // Removes the heading and count from the Files view.
  expect(within(files).queryByRole('button', { name: /^(Hamısı|Qeydlər|Şəkillər)/ })).not.toBeInTheDocument(); // Removes the three share filters from Files.
  expect(files).not.toHaveTextContent('Plain note task');
  expect(files).not.toHaveTextContent('Other project task');
  expect(within(files).getByRole('img', { name: 'Review homepage attachment 1' })).toHaveAttribute(
    'src',
    'data:image/png;base64,aW1hZ2U='
  );
  fireEvent.click(within(files).getByRole('button', { name: 'Preview homepage.png' })); // Opens the enlarged image instead of downloading directly.
  const lightbox = screen.getByRole('dialog', { name: 'Şəkil önizləməsi' }); // Finds the centered image dialog.
  expect(within(lightbox).getByRole('link', { name: 'Yüklə' })).toHaveAttribute('download', 'homepage.png'); // Keeps download available inside the lightbox.
  fireEvent.click(lightbox.parentElement); // Closes the image when the dark backdrop is clicked.
  expect(screen.queryByRole('dialog', { name: 'Şəkil önizləməsi' })).not.toBeInTheDocument(); // Confirms backdrop dismissal.
  fireEvent.click(within(files).getByRole('button', { name: 'Preview homepage.png' })); // Reopens the preview to verify its close control.
  fireEvent.click(screen.getByRole('button', { name: 'Bağla' })); // Closes the image with the X button.
  expect(screen.queryByRole('dialog', { name: 'Şəkil önizləməsi' })).not.toBeInTheDocument(); // Confirms explicit close behavior.
  expect(within(files).getByRole('img', { name: 'Teammate project task attachment 1' })).toHaveAttribute('src', 'data:image/png;base64,dGVzdA=='); // Displays images parsed from a JSON string.
});

test('Files shares deduplicate images repeated in notes and legacy attachments', () => { // Verifies URL-based deduplication across both storage fields.
  getProjectActivities.mockResolvedValue([]); // Avoids unrelated activity requests during the Files test.
  render(<Projects projects={[{ id: 33, name: 'Website' }]} tasks={[{ // Renders two share references and one old task attachment.
    id: 33, // Identifies the task holding duplicate image sources.
    project_id: 33, // Scopes the task to the displayed project.
    title: 'Review homepage', // Supplies the share card task label.
    user: { name: 'Ada Lovelace' }, // Provides the task-owner fallback.
    notes: [ // Stores the same image in two note shares.
      { id: 'note-one', text: 'First share', created_at: '2026-12-01T10:00:00Z', attachments: [{ id: 'image-one', dataUrl: 'data:image/png;base64,REPEAT' }] }, // Keeps the first image occurrence.
      { id: 'note-two', text: 'Second share', created_at: '2026-12-01T10:01:00Z', attachments: [{ id: 'image-two', dataUrl: 'data:image/png;base64,REPEAT' }] }, // Repeats the image with a different id.
    ], // Ends the share fixtures.
    attachments: [{ id: 'legacy-image', dataUrl: 'data:image/png;base64,REPEAT' }, { id: 'unique-image', dataUrl: 'data:image/png;base64,UNIQUE' }], // Includes a duplicate and one distinct legacy image.
  }]} />); // Completes the project Files fixture.
  fireEvent.click(screen.getByRole('button', { name: 'Files' })); // Opens the unified share list.
  const files = screen.getByRole('region', { name: 'Project files' }); // Scopes image and card assertions.
  expect(files.querySelectorAll('img')).toHaveLength(2); // Shows the repeated image once plus the distinct legacy image.
  expect(files.querySelectorAll('.project-file-share-card')).toHaveLength(3); // Retains both notes and the unpaired legacy image.
  expect(within(files).getByText('Second share').closest('.project-file-share-card').querySelectorAll('img')).toHaveLength(0); // Omits the repeated image from its later share.
});

test('Files hides empty shares and sorts the newest share first', () => { // Verifies clean cards and newest-first feed ordering.
  render(<ProjectFilesDesign files={[ // Supplies cards directly to exercise the presentation-level guards.
    { id: 'old', text: 'Older share', taskTitle: 'Older task', authorName: 'Ada', dateValue: 'not a parsed date', dateLabel: '30.11.2026 10:00', attachments: [] }, // Represents an older share whose order comes from the formatted date.
    { id: 'empty', text: '  ', taskTitle: 'Empty task', authorName: 'Ada', dateValue: '2026-12-01T12:00:00Z', dateLabel: '01.12.2026 12:00', attachments: [] }, // Represents a blank card that must be hidden.
    { id: 'latest', text: 'Latest share', taskTitle: 'Latest task', authorName: 'Ada', dateValue: 'not a parsed date', dateLabel: '01.12.2026 11:00', attachments: [] }, // Represents the newest non-empty text share.
    { id: 'tie-old', text: 'Older same-minute share', taskTitle: 'Tie older task', authorName: 'Ada', dateValue: '2026-12-01T10:00:10Z', dateLabel: '01.12.2026 10:00', attachments: [] }, // Represents the older item within one displayed minute.
    { id: 'tie-new', text: 'Newer same-minute share', taskTitle: 'Tie newer task', authorName: 'Ada', dateValue: '2026-12-01T10:00:50Z', dateLabel: '01.12.2026 10:00', attachments: [] }, // Represents the latest exact creation time within that minute.
    { id: 'seconds-old', text: 'Older second share', taskTitle: 'Seconds older task', authorName: 'Ada', dateValue: 'unparsed', dateLabel: '01.12.2026 10:30:10', attachments: [] }, // Exercises second-level formatted date parsing.
    { id: 'seconds-new', text: 'Newer second share', taskTitle: 'Seconds newer task', authorName: 'Ada', dateValue: 'unparsed', dateLabel: '01.12.2026 10:30:45', attachments: [] }, // Places the newer second before the older second.
    { id: 'image', text: '', taskTitle: 'Image task', authorName: 'Ada', dateValue: 'not a parsed date', dateLabel: '01.12.2026 10:00', attachments: [{ id: 'image-one', dataUrl: 'data:image/png;base64,IMAGE', name: 'image.png' }] }, // Represents an image-only share that remains visible.
    { id: 'legacy-old', text: 'Older unparsed date', taskTitle: 'Legacy older task', authorName: 'Ada', dateValue: 'legacy date one', dateLabel: 'legacy date one', attachments: [] }, // Represents an unparseable older entry in source order.
    { id: 'legacy-new', text: 'Newer unparsed date', taskTitle: 'Legacy newer task', authorName: 'Ada', dateValue: 'legacy date two', dateLabel: 'legacy date two', attachments: [] }, // Represents the latest-created unparseable entry.
  ]} />); // Completes the share list fixture.
  const files = screen.getByRole('region', { name: 'Project files' }); // Scopes assertions to the rendered Files tab.
  const cards = [...files.querySelectorAll('.project-file-share-card')]; // Reads the visible cards in their rendered order.
  expect(cards).toHaveLength(9); // Omits the share with neither text nor images.
  expect(cards.map((card) => card.querySelector('.project-file-share-note p')?.textContent || card.querySelector('img')?.alt)).toEqual(['Latest share', 'Newer second share', 'Older second share', 'Newer same-minute share', 'Older same-minute share', 'Image task attachment', 'Older share', 'Newer unparsed date', 'Older unparsed date']); // Sorts seconds, precise minute ties, and unparsed entries newest first.
});

test('Files parses JSON notes and renders string and aliased attachment sources', () => { // Verifies every requested task.notes attachment shape renders.
  const sources = ['data:image/png;base64,STRING', 'data:image/png;base64,URL', 'data:image/png;base64,DATA', 'data:image/png;base64,SRC', 'data:image/png;base64,BASE64']; // Provides distinct image sources for each supported shape.
  const note = { id: 'image-only', text: '', created_at: '2026-12-01T10:00:00Z', attachments: [sources[0], { url: sources[1] }, { data: sources[2] }, { src: sources[3] }, { base64: sources[4] }] }; // Covers string and object attachment entries.
  render(<Projects tasks={[{ id: 18, title: 'Image sources', notes: JSON.stringify([note]) }]} />); // Supplies task.notes as a JSON string.
  fireEvent.click(screen.getByRole('button', { name: 'Files' })); // Opens the unified Files feed.
  const files = screen.getByRole('region', { name: 'Project files' }); // Scopes rendered image assertions.
  const images = within(files).getAllByRole('img'); // Reads the images extracted from task.notes.
  expect(images).toHaveLength(sources.length); // Keeps image-only shares visible without note text.
  sources.forEach((source, index) => expect(images[index]).toHaveAttribute('src', source)); // Uses each requested source property as the image URL.
});

test('Activity view shows status changes in a timeline with badges', async () => {
  getProjectActivities.mockResolvedValue([{
    id: 'activity-1',
    task_title: 'Review homepage',
    old_status: 'todo',
    new_status: 'in-progress',
    user: { name: 'Mina' }, // Provides the employee name to the timeline heading.
    created_at: '2026-11-13T09:00:00.000Z',
  }]);
  render(
    <Projects
      projects={[{ id: 4, name: 'Website' }]}
    />
  );

  await waitFor(() => expect(getProjectActivities).toHaveBeenCalledWith(4)); // Confirms project activity loads on page entry.
  fireEvent.click(screen.getByRole('button', { name: 'Activity' }));
  const activity = await screen.findByRole('region', { name: 'Task status activity' });
  await waitFor(() => {
    expect(activity).toHaveTextContent(/Review homepage\s+Status changed from\s+To Do\s+to\s+In Progress/); // Verifies the task and transition display together.
  });
  expect(activity.querySelector('.project-activity-indicator')).toBeInTheDocument(); // Shows the colored timeline marker.
  expect(within(activity).getByText('Mina', { selector: 'strong' })).toBeInTheDocument(); // Emphasizes the employee name in the activity heading.
  expect(activity.querySelector('.project-activity-badge-from')).toHaveTextContent('To Do'); // Styles the previous status as a badge.
  expect(activity.querySelector('.project-activity-badge-to')).toHaveTextContent('In Progress'); // Styles the resulting status as a badge.
  expect(activity).toHaveTextContent('Review homepage');
});

test('Activity displays backend message and creation timestamp fields', async () => { // Verifies alternate backend activity fields render.
  getProjectActivities.mockResolvedValue([{ id: 21, message: 'A teammate completed the task.', created_at: '2026-06-02T10:30:00Z' }]); // Uses message and created_at response fields.
  render(<Projects projects={[{ id: 7, name: 'Website' }]} />); // Loads activities for the active project.
  fireEvent.click(screen.getByRole('button', { name: 'Activity' })); // Opens the Activity tab.
  expect(await screen.findByText('A teammate completed the task.')).toBeInTheDocument(); // Displays backend message text.
  expect(screen.getByRole('time')).toHaveAttribute('dateTime', '2026-06-02T10:30:00Z'); // Displays the backend creation timestamp.
  expect(screen.getByRole('time')).toHaveTextContent('02.06.2026 14:30'); // Formats Activity time in Bakı time.
});

test('a successful Board status update reloads project activity and displays its description and date', async () => {
  const onUpdateTaskStatus = jest.fn().mockResolvedValue(true);
  const activities = [{
    id: 12,
    description: 'Review homepage changed from To Do to In Progress',
    task_title: 'Review homepage',
    old_status: 'todo',
    new_status: 'in-progress',
    created_at: '2026-06-02T10:30:00.000Z',
  }];
  getProjectActivities.mockResolvedValue(activities);
  const consoleLog = jest.spyOn(console, 'log').mockImplementation(() => {});
  const { container } = render(
    <Projects
      projects={[{ id: 7, name: 'Website' }]}
      tasks={[{ id: 3, title: 'Review homepage', project_id: 7, user_id: 3, status: 'todo' }]}
      currentUser={{ id: 3, name: 'Ada Lovelace', position: 'Employee' }}
      onUpdateTaskStatus={onUpdateTaskStatus}
    />
  );

  const inProgressColumn = container.querySelectorAll('.project-column')[1];
  fireEvent.drop(inProgressColumn, {
    dataTransfer: { getData: () => '3' },
  });

  await waitFor(() => {
    expect(onUpdateTaskStatus).toHaveBeenCalledWith(3, 'in-progress', 7, expect.objectContaining({ id: 3 })); // Confirms Board sends its task row to the shared handler.
    expect(getProjectActivities).toHaveBeenCalledWith(7);
  });
  expect(consoleLog).toHaveBeenCalledWith('Project activities API response:', activities);

  fireEvent.click(screen.getByRole('button', { name: 'Activity' }));
  await waitFor(() => expect(getProjectActivities).toHaveBeenCalledTimes(3)); // Counts page-load, status-update, and Activity-tab refreshes.
  await waitFor(() => {
    expect(screen.getByText('Review homepage changed from To Do to In Progress')).toBeTruthy();
  });
  expect(screen.getByRole('time').getAttribute('datetime')).toBe('2026-06-02T10:30:00.000Z');
  consoleLog.mockRestore();
});

test('ordinary users cannot drag or drop another users task', async () => { // Verifies drag permissions are enforced on cards and columns.
  const task = { id: 44, title: 'Teammate task', user_id: 7, status: 'todo' }; // Represents a task assigned to another user.
  const onUpdateTaskStatus = jest.fn().mockResolvedValue(true); // Captures any attempted status update.
  const { container } = render(<Projects tasks={[task]} currentUser={{ id: 8, position: 'Employee' }} onUpdateTaskStatus={onUpdateTaskStatus} />); // Renders the board as a non-owner.
  const card = container.querySelector('.project-task'); // Finds the non-owner task card.
  expect(card).toHaveAttribute('draggable', 'false'); // Disables native dragging for the card.
  expect(card).toHaveClass('project-task-static'); // Uses the normal cursor for the locked card.
  const setData = jest.fn(); // Tracks whether the card id is written to drag data.
  fireEvent.dragStart(card, { dataTransfer: { setData, effectAllowed: '' } }); // Attempts to start an unauthorized drag.
  expect(setData).not.toHaveBeenCalled(); // Confirms the task cannot be dragged.
  fireEvent.drop(container.querySelectorAll('.project-column')[1], { dataTransfer: { getData: () => '44' } }); // Attempts a direct drop into another status.
  expect(onUpdateTaskStatus).not.toHaveBeenCalled(); // Confirms the unauthorized drop cannot change status.
});

test('ordinary users can drag their task when ownership is identified by assignee name', async () => { // Covers tasks missing a matching user id.
  const onUpdateTaskStatus = jest.fn().mockResolvedValue(true); // Captures a valid owner status change.
  const { container } = render(
    <Projects
      projects={[{ id: 7, name: 'Website' }]}
      tasks={[{ id: 31, title: 'Named task', assignee: ' Ada Lovelace ', status: 'todo' }]}
      currentUser={{ id: 8, name: 'ada lovelace', position: 'Employee' }}
      onUpdateTaskStatus={onUpdateTaskStatus}
    />
  );
  const card = container.querySelector('.project-task'); // Finds the task assigned by name.
  expect(card).toHaveAttribute('draggable', 'true'); // Enables drag for a matching assignee name.
  fireEvent.drop(container.querySelectorAll('.project-column')[1], { dataTransfer: { getData: () => '31' } }); // Drops the task into In Progress.
  await waitFor(() => expect(onUpdateTaskStatus).toHaveBeenCalledWith(31, 'in-progress', 7, expect.objectContaining({ id: 31 }))); // Sends the changed status, project id, and task row.
});

test('Project search filters Activity but Files shows every project task note', async () => {
  getProjectActivities.mockResolvedValue([
    {
      id: 'activity-1',
      task_title: 'Prepare launch plan',
      old_status: 'todo',
      new_status: 'in-progress',
      created_at: '2026-11-13T09:00:00.000Z',
    },
    {
      id: 'activity-2',
      task_title: 'Review design',
      old_status: 'todo',
      new_status: 'done',
      created_at: '2026-11-13T09:30:00.000Z',
    },
  ]);
  render(
    <Projects
      projects={[{ id: 5, name: 'Launch' }]}
      tasks={[
        {
          id: 1,
          title: 'Prepare launch plan',
          project_id: 5,
          notes: [{ text: 'Launch checklist', created_at: '2026-11-13T09:00:00.000Z' }],
          status: 'todo',
        },
        {
          id: 2,
          title: 'Review design',
          project_id: 5,
          notes: [{ text: 'This note mentions launch.', created_at: '2026-11-13T09:30:00.000Z' }],
          status: 'todo',
        },
      ]}
    />
  );

  const search = screen.getByRole('searchbox', { name: 'Search task names' });
  fireEvent.change(search, { target: { value: 'launch' } });

  fireEvent.click(screen.getByRole('button', { name: 'Activity' }));
  const activity = screen.getByRole('region', { name: 'Task status activity' });
  await waitFor(() => expect(activity).toHaveTextContent('Prepare launch plan'));
  expect(activity).toHaveTextContent('Prepare launch plan');
  expect(activity).not.toHaveTextContent('Review design');

  fireEvent.click(screen.getByRole('button', { name: 'Files' }));
  const files = screen.getByRole('region', { name: 'Project files' });
  expect(files).toHaveTextContent('Prepare launch plan');
  expect(files).toHaveTextContent('Review design'); // Keeps other project tasks visible despite the search term.
  expect(files).toHaveTextContent('This note mentions launch.'); // Shows every note without search filtering.
});
