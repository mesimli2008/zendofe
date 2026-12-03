import { act, fireEvent, render, waitFor } from '@testing-library/react'; // Provides DOM interactions, timer control, and async assertions.
import { getTasks } from '../api'; // Lets the test inspect backend filter requests.
import MyTasks from './myTask'; // Renders the real task filter modal and table.

jest.mock('../api', () => ({ getTasks: jest.fn() })); // Replaces network calls with controlled backend responses.

test('applies selected filters through the API and reset reloads every task', async () => { // Covers the complete server-side filter flow.
  getTasks.mockResolvedValue([{ id: 2, title: 'Filtered backend task', status: 'todo', priority: 'High' }]); // Provides the filtered API response.
  const { getByRole, getByLabelText, queryByRole } = render(<MyTasks tasks={[{ id: 1, title: 'Original task' }]} />); // Starts with the unfiltered page data.
  fireEvent.click(getByRole('button', { name: /^Filter/ })); // Opens the filter modal.
  fireEvent.click(getByRole('button', { name: 'Statusa görə filter' })); // Expands status choices.
  fireEvent.click(getByLabelText('To Do')); // Selects the todo status.
  fireEvent.click(getByRole('button', { name: 'Prioritetə görə filter' })); // Expands priority choices.
  fireEvent.click(getByLabelText('High')); // Selects the high priority.
  fireEvent.click(getByRole('button', { name: 'Deadline-a görə sıralama' })); // Expands deadline ordering choices.
  fireEvent.click(getByRole('button', { name: 'Ən yaxın tarixdən' })); // Selects ascending deadline order.
  fireEvent.click(getByRole('button', { name: 'Tətbiq et' })); // Submits all modal selections.
  await waitFor(() => expect(getTasks).toHaveBeenLastCalledWith({ search: '', status: ['todo'], priority: ['high'], sort_deadline: 'asc' })); // Verifies the API receives search and selected filters with asc direction.
  expect(getByRole('button', { name: 'View details for Filtered backend task' })).toBeInTheDocument(); // Displays rows returned by the backend.
  expect(queryByRole('button', { name: 'View details for Original task' })).not.toBeInTheDocument(); // Replaces the old unfiltered table rows.
  getTasks.mockResolvedValue([{ id: 1, title: 'Reloaded all task' }]); // Provides the reset endpoint response.
  fireEvent.click(getByRole('button', { name: /^Filter/ })); // Reopens the filter modal for reset.
  fireEvent.click(getByRole('button', { name: 'Sıfırla' })); // Clears filters and requests the full list.
  await waitFor(() => expect(getTasks).toHaveBeenLastCalledWith({})); // Confirms reset sends an unfiltered API request.
  expect(getByRole('button', { name: 'View details for Reloaded all task' })).toBeInTheDocument(); // Displays the fresh unfiltered backend response.
});

test('waits 300 ms after task-name input before querying the backend', async () => { // Verifies the exact task search debounce duration.
  jest.useFakeTimers(); // Makes the debounce interval measurable.
  getTasks.mockResolvedValue([{ id: 8, title: 'Roadmap task' }]); // Provides the matching database result.
  const { getByRole } = render(<MyTasks tasks={[]} />); // Starts with an empty task list.
  fireEvent.change(getByRole('searchbox', { name: 'Search task names' }), { target: { value: 'roadmap' } }); // Types a task-name query.
  expect(getTasks).not.toHaveBeenCalled(); // Avoids requesting before the debounce expires.
  act(() => jest.advanceTimersByTime(299)); // Advances to just before the required delay.
  expect(getTasks).not.toHaveBeenCalled(); // Confirms no request was sent at 299 ms.
  await act(async () => { jest.advanceTimersByTime(1); await Promise.resolve(); }); // Completes the 300 ms delay and the API promise.
  expect(getTasks).toHaveBeenLastCalledWith({ search: 'roadmap', status: [], priority: [], sort_deadline: 'none' }); // Confirms the query includes active filters.
  expect(getByRole('button', { name: 'View details for Roadmap task' })).toBeInTheDocument(); // Renders the backend search result.
  jest.useRealTimers(); // Restores real timers for the remaining tests.
});
