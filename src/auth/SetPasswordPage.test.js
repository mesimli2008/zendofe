import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import SetPasswordPage from './SetPasswordPage';

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
  window.history.replaceState({}, '', '/');
});

test('sets the password from the invitation link and authenticates the invited user', async () => {
  window.history.replaceState({}, '', '/set-password?token=invite-token&email=ada%40example.com');
  global.fetch = jest.fn().mockResolvedValueOnce({
    ok: true,
    json: async () => ({
      token: 'session-token',
      user: { id: 8, name: 'Ada Lovelace', email: 'ada@example.com', role: 'employee' },
    }),
  });
  const onAuthenticated = jest.fn();

  render(<SetPasswordPage onAuthenticated={onAuthenticated} />);
  fireEvent.change(screen.getByLabelText('Yeni Parol'), { target: { value: 'strong-password' } });
  fireEvent.change(screen.getByLabelText('Parolu Təkrarla'), { target: { value: 'strong-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Set password' }));

  await waitFor(() => expect(onAuthenticated).toHaveBeenCalledWith(expect.objectContaining({
    id: 8,
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    role: 'employee',
    token: 'session-token',
  })));
  expect(global.fetch).toHaveBeenCalledWith(
    expect.stringMatching(/\/api\/set-password$/),
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        token: 'invite-token',
        email: 'ada@example.com',
        password: 'strong-password',
        password_confirmation: 'strong-password',
      }),
    })
  );
  expect(window.location.pathname).toBe('/');
});

test('shows a validation error instead of sending mismatched passwords', async () => {
  window.history.replaceState({}, '', '/set-password?token=invite-token&email=ada%40example.com');
  global.fetch = jest.fn();

  render(<SetPasswordPage onAuthenticated={jest.fn()} />);
  fireEvent.change(screen.getByLabelText('Yeni Parol'), { target: { value: 'strong-password' } });
  fireEvent.change(screen.getByLabelText('Parolu Təkrarla'), { target: { value: 'different-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Set password' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Parollar uyğun gəlmir.');
  expect(global.fetch).not.toHaveBeenCalled();
});
