import { fireEvent, render, screen, within } from '@testing-library/react';
import TaskTable from './TaskTable';

test('renders nested user and project names and the backend due_date', () => {
  const { container } = render(
    <TaskTable tasks={[{
      id: 8,
      title: 'Review launch',
      priority: 'High',
      status: 'todo',
      due_date: '2026-12-01',
      user: { name: 'Ada Lovelace' },
      project: { name: 'Website' },
      creator: { name: 'Grace Hopper' },
      created_at: '2026-12-05T16:24:05.556+04:00',
    }]} />
  );

  expect(container.textContent).toContain('Ada Lovelace');
  expect(container.textContent).toContain('Website');
  expect(container.textContent).toContain('2026-12-01');
  expect(container.textContent).toContain('Grace Hopper');
  expect(container.textContent).toContain('05/12/2026');
  const headers = Array.from(container.querySelectorAll('thead th'), (header) => header.textContent);
  expect(headers.indexOf('Created At')).toBeLessThan(headers.indexOf('Deadline'));
  expect(within(container.querySelectorAll('tbody tr')[0].querySelectorAll('td')[5]).getByText('16:24')).toBeInTheDocument();
  expect(screen.getByRole('columnheader', { name: '#' })).toBeInTheDocument();
  expect(screen.getByRole('columnheader', { name: 'Created By' })).toBeInTheDocument();
  expect(screen.getByRole('columnheader', { name: 'Created At' })).toBeInTheDocument();
});

test('formats creator first and last names when a full name is unavailable', () => {
  render(
    <TaskTable tasks={[{
      id: 10,
      title: 'Test creator fallback',
      status: 'todo',
      creator: { first_name: 'Katherine', last_name: 'Johnson' },
    }]} />
  );

  expect(screen.getByText('Katherine Johnson')).toBeInTheDocument();
});

test('renders every task returned by the backend without filtering rows in the table', () => { // Confirms the table does not apply browser-side task filters.
  const tasks = [
    { id: 1, title: 'Draft plan', status: 'todo', priority: 'High' },
    { id: 2, title: 'Review plan', status: 'in-progress', priority: 'Medium' },
    { id: 3, title: 'Polish plan', status: 'in-progress', priority: 'Low' },
    { id: 4, title: 'Publish plan', status: 'done', priority: 'Low' },
  ];
  const { rerender, queryByRole, getByRole } = render(
    <TaskTable tasks={tasks} /> // Displays the backend-provided task rows as-is.
  );

  expect(getByRole('button', { name: 'View details for Draft plan' })).toBeInTheDocument();
  expect(getByRole('button', { name: 'View details for Review plan' })).toBeInTheDocument();
  expect(getByRole('button', { name: 'View details for Polish plan' })).toBeInTheDocument();
  expect(getByRole('button', { name: 'View details for Publish plan' })).toBeInTheDocument();

  rerender(<TaskTable tasks={tasks.slice(0, 2)} />); // Renders the subset returned by a filtered backend request.
  expect(getByRole('button', { name: 'View details for Draft plan' })).toBeInTheDocument(); // Retains returned matching tasks.
  expect(getByRole('button', { name: 'View details for Review plan' })).toBeInTheDocument(); // Retains all returned matching tasks.
  expect(queryByRole('button', { name: 'View details for Polish plan' })).not.toBeInTheDocument(); // Does not invent rows absent from the response.
  expect(queryByRole('button', { name: 'View details for Publish plan' })).not.toBeInTheDocument(); // Does not invent rows absent from the response.
});

test('paginates tasks by ten and resets to page one when the filter changes', () => {
  const tasks = Array.from({ length: 12 }, (_, index) => ({
    id: index + 1,
    title: `Task ${index + 1}`,
    status: 'todo',
    priority: 'Medium',
  }));
  const { rerender } = render(<TaskTable tasks={tasks} paginationResetKey="all" />);

  expect(screen.getByRole('button', { name: 'View details for Task 10' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'View details for Task 11' })).not.toBeInTheDocument();
  expect(screen.getAllByRole('row')[1].querySelector('td')).toHaveTextContent('1');
  expect(screen.getAllByRole('row')[10].querySelector('td')).toHaveTextContent('10');
  expect(screen.getByText('Showing 1-10 of 12 tasks')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  expect(screen.getByRole('button', { name: 'View details for Task 11' })).toBeInTheDocument();
  expect(screen.getAllByRole('row')[1].querySelector('td')).toHaveTextContent('11');
  expect(screen.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');

  rerender(<TaskTable tasks={tasks} paginationResetKey="search" />);
  expect(screen.getByRole('button', { name: 'View details for Task 1' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');
});

test('shows task delete controls only to Team Leads, even for an ordinary users own task', () => { // Verifies ownership does not grant delete visibility.
  const task = { id: 9, title: 'Private task', status: 'todo', priority: 'High', user_id: 7 }; // Represents a task owned by the active ordinary user.
  const { rerender, queryByRole, getByRole, container } = render(<TaskTable tasks={[task]} currentUser={{ id: 7, position: 'Employee' }} />); // Renders as the owner without Team Lead role.
  expect(queryByRole('button', { name: 'Delete Private task' })).not.toBeInTheDocument(); // Hides delete even for the task owner.
  expect(container.querySelector('thead').querySelectorAll('th')).toHaveLength(8); // Removes the Actions header for ordinary users.
  expect(container.querySelector('tbody tr').querySelectorAll('td')).toHaveLength(8); // Removes the empty Actions cell for ordinary users.
  rerender(<TaskTable tasks={[task]} currentUser={{ id: 8, position: 'Team Lead' }} />); // Switches to a Team Lead user.
  expect(getByRole('button', { name: 'Delete Private task' })).toBeInTheDocument(); // Shows delete to Team Leads.
  expect(container.querySelector('thead').querySelectorAll('th')).toHaveLength(9); // Restores the Actions header for Team Leads.
  expect(container.querySelector('tbody tr').querySelectorAll('td')).toHaveLength(9); // Restores the matching actions cell for Team Leads.
});

test('ordinary task owners can change status when ids or assignee names match', () => { // Verifies the status control recognizes both owner identities.
  const task = { id: 12, title: 'Name-owned task', user_id: 99, assignee: 'Ada Lovelace', status: 'todo' }; // Uses a different id but matching assignee name.
  const onUpdateTaskStatus = jest.fn(); // Captures the status update.
  render(<TaskTable tasks={[task]} currentUser={{ id: 7, name: ' ada lovelace ', position: 'Employee' }} onUpdateTaskStatus={onUpdateTaskStatus} />); // Renders as the ordinary task owner.
  const statusButton = screen.getByRole('button', { name: 'Mark Name-owned task as in progress' }); // Finds the task's next status action.
  expect(statusButton).toBeEnabled(); // Allows the name-matched owner to change status.
  fireEvent.click(statusButton); // Changes the task status.
  expect(onUpdateTaskStatus).toHaveBeenCalledWith(task, 'in-progress'); // Sends the task and new status to the shared handler.
});
