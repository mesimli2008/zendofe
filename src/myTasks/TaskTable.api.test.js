import { fireEvent, render, screen } from '@testing-library/react';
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
    }]} />
  );

  expect(container.textContent).toContain('Ada Lovelace');
  expect(container.textContent).toContain('Website');
  expect(container.textContent).toContain('2026-12-01');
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

test('shows task delete controls only to Team Leads, even for an ordinary users own task', () => { // Verifies ownership does not grant delete visibility.
  const task = { id: 9, title: 'Private task', status: 'todo', priority: 'High', user_id: 7 }; // Represents a task owned by the active ordinary user.
  const { rerender, queryByRole, getByRole, container } = render(<TaskTable tasks={[task]} currentUser={{ id: 7, position: 'Employee' }} />); // Renders as the owner without Team Lead role.
  expect(queryByRole('button', { name: 'Delete Private task' })).not.toBeInTheDocument(); // Hides delete even for the task owner.
  expect(container.querySelector('thead').querySelectorAll('th')).toHaveLength(5); // Removes the Actions header for ordinary users.
  expect(container.querySelector('tbody tr').querySelectorAll('td')).toHaveLength(5); // Removes the empty Actions cell for ordinary users.
  rerender(<TaskTable tasks={[task]} currentUser={{ id: 8, position: 'Team Lead' }} />); // Switches to a Team Lead user.
  expect(getByRole('button', { name: 'Delete Private task' })).toBeInTheDocument(); // Shows delete to Team Leads.
  expect(container.querySelector('thead').querySelectorAll('th')).toHaveLength(6); // Restores the Actions header for Team Leads.
  expect(container.querySelector('tbody tr').querySelectorAll('td')).toHaveLength(6); // Restores the matching actions cell for Team Leads.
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
