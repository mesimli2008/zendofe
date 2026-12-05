import { fireEvent, render, screen, waitFor } from '@testing-library/react'; // Supports filter interactions and async API assertions.
import { getUsers } from '../api'; // Lets the test inspect member list requests.
import TeamOverview from './TeamOverview'; // Renders the real Team overview controls.

jest.mock('../api', () => ({ getUsers: jest.fn() })); // Replaces member endpoint requests with controlled responses.

test('searches and filters team members through the backend API', async () => { // Verifies Team search and position selection are server-side.
  getUsers.mockResolvedValueOnce([{ id: 2, name: 'Brennan Durgan', position: 'Designer' }]); // Provides the member search result.
  getUsers.mockResolvedValueOnce([{ id: 2, name: 'Brennan Durgan', position: 'Designer' }]); // Provides the selected-position result.
  render(<TeamOverview members={[{ id: 1, firstName: 'Taylor', lastName: 'Reed', position: 'Engineer' }, { id: 2, firstName: 'Brennan', lastName: 'Durgan', position: 'Designer' }]} tasks={[]} />); // Supplies source options and initial members.
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search members' }), { target: { value: 'Brennan' } }); // Searches members by name.
  expect(await screen.findByRole('button', { name: /Brennan Durgan, Designer/ })).toBeInTheDocument(); // Shows the backend member response.
  await waitFor(() => expect(screen.queryByRole('button', { name: /Taylor Reed/ })).not.toBeInTheDocument()); // Waits for the backend response to replace initial members.
  expect(getUsers).toHaveBeenLastCalledWith({ search: 'Brennan', position: '' }); // Confirms the name search reached Laravel.
  fireEvent.click(screen.getByRole('button', { name: 'Filter' })); // Opens position choices.
  fireEvent.click(screen.getByRole('button', { name: 'Designer, 1 member' })); // Selects a position filter.
  await waitFor(() => expect(getUsers).toHaveBeenLastCalledWith({ search: 'Brennan', position: 'Designer' })); // Confirms both active member filters reach Laravel.
});

test('paginates people by ten and resets to page one after a search', async () => {
  const members = Array.from({ length: 12 }, (_, index) => ({
    id: index + 1,
    firstName: `Member${index + 1}`,
    lastName: 'Example',
    position: 'Engineer',
  }));
  getUsers.mockResolvedValue([{ id: 20, name: 'Search Result', position: 'Engineer' }]);
  render(<TeamOverview members={members} tasks={[]} />);

  expect(screen.getByRole('button', { name: /Member10 Example/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Member11 Example/ })).not.toBeInTheDocument();
  expect(screen.getByText('Showing 1-10 of 12 members')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  expect(screen.getByRole('button', { name: /Member11 Example/ })).toBeInTheDocument();

  fireEvent.change(screen.getByRole('searchbox', { name: 'Search members' }), { target: { value: 'Search Result' } });
  expect(await screen.findByRole('button', { name: /Search Result/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByText('Showing 1-1 of 1 members')).toBeInTheDocument();
});
