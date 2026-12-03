import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AuthPage from './AuthPage';

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

test('loads signup positions and posts the selected position to register', async () => {
  global.fetch = jest.fn(async (url, options = {}) => {
    if (url.endsWith('/positions')) {
      return {
        ok: true,
        json: async () => ({ data: [{ name: 'Engineer' }, { name: 'Designer' }] }),
      };
    }

    return {
      ok: true,
      json: async () => ({ data: { user: { name: 'Test User' }, token: 'test-token' } }),
    };
  });
  const onAuthenticated = jest.fn();

  render(<AuthPage onAuthenticated={onAuthenticated} />);
  fireEvent.click(screen.getByRole('button', { name: 'Sign up' }));

  const positionSelect = await screen.findByLabelText('Position');
  await waitFor(() => expect(positionSelect).toHaveValue('Engineer'));
  expect(positionSelect.options).toHaveLength(2);

  fireEvent.change(positionSelect, { target: { value: 'Designer' } });
  fireEvent.change(screen.getByLabelText('Full Name'), { target: { value: 'Test User' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'test@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }));

  await waitFor(() => {
    const positionsRequest = global.fetch.mock.calls.find(([url]) => url.endsWith('/positions'));
    const registrationRequest = global.fetch.mock.calls.find(([url]) => url.endsWith('/register'));

    expect(positionsRequest[1].method).toBeUndefined();
    expect(registrationRequest[1].method).toBe('POST');
    expect(JSON.parse(registrationRequest[1].body)).toEqual({
      name: 'Test User',
      full_name: 'Test User',
      email: 'test@example.com',
      position: 'Designer',
      password: 'password123',
    });
  });
});
