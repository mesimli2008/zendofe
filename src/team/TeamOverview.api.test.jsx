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
  expect(screen.queryByRole('button', { name: /Taylor Reed/ })).not.toBeInTheDocument(); // Removes members omitted by the response.
  expect(getUsers).toHaveBeenLastCalledWith({ search: 'Brennan', position: '' }); // Confirms the name search reached Laravel.
  fireEvent.click(screen.getByRole('button', { name: 'Filter' })); // Opens position choices.
  fireEvent.click(screen.getByRole('button', { name: 'Designer, 1 member' })); // Selects a position filter.
  await waitFor(() => expect(getUsers).toHaveBeenLastCalledWith({ search: 'Brennan', position: 'Designer' })); // Confirms both active member filters reach Laravel.
});
