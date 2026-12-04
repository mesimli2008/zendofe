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
    if (url.endsWith('/register')) {
      return {
        ok: true,
        json: async () => ({ message: 'Verification code sent', user: { name: 'Test User', email: 'test@example.com', position: 'Designer' } }),
      };
    }

    return {
      ok: true,
      json: async () => ({ user: { name: 'Test User', email: 'test@example.com', position: 'Designer' }, token: 'verified-token' }),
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

  const otpInput = await screen.findByLabelText('6-digit verification code');
  expect(onAuthenticated).not.toHaveBeenCalled();
  fireEvent.change(otpInput, { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Verify code' }));

  await waitFor(() => expect(onAuthenticated).toHaveBeenCalledWith(expect.objectContaining({
    name: 'Test User',
    email: 'test@example.com',
    token: 'verified-token',
  })));
  expect(global.fetch.mock.calls.map(([url, options]) => [
    url.split('/').pop(),
    options.body ? JSON.parse(options.body) : undefined,
  ])).toContainEqual(['verify-otp', { email: 'test@example.com', code: '123456' }]);
});

test('logs in directly when the API accepts the credentials', async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ user: { name: 'Test User', email: 'test@example.com' }, token: 'login-token' }) });
    const onAuthenticated = jest.fn();

    render(<AuthPage onAuthenticated={onAuthenticated} />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'test@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log In' }));

    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Test User',
      token: 'login-token',
      email: 'test@example.com',
    })));
    expect(screen.queryByLabelText('6-digit verification code')).not.toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][0]).toMatch(/\/login$/);
    expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({ email: 'test@example.com', password: 'password123' });
});

test('shows login errors without opening an OTP step', async () => {
  global.fetch = jest.fn().mockResolvedValueOnce({
    ok: false,
    json: async () => ({ message: 'E-poçt və ya şifrə yanlışdır' }),
  });
  const onAuthenticated = jest.fn();

  render(<AuthPage onAuthenticated={onAuthenticated} />);
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'test@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Log In' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('E-poçt və ya şifrə yanlışdır');
  expect(screen.queryByLabelText('6-digit verification code')).not.toBeInTheDocument();
  expect(onAuthenticated).not.toHaveBeenCalled();
});

test('sends a reset code and updates the password with the submitted code', async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ message: 'Code sent' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ message: 'Password updated' }) });

    render(<AuthPage onAuthenticated={jest.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));
    fireEvent.change(screen.getByRole('dialog').querySelector('#forgot-email'), { target: { value: 'test@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));

    fireEvent.change(await screen.findByLabelText('6-digit verification code'), { target: { value: '654321' } });
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

    await screen.findByRole('status');
    expect(global.fetch.mock.calls.map(([url, options]) => [
      url.split('/').pop(),
      JSON.parse(options.body),
    ])).toEqual([
      ['forgot-password', { email: 'test@example.com' }],
      ['reset-password', { email: 'test@example.com', code: '654321', password: 'new-password' }],
    ]);
});
