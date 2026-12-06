import { useState } from 'react';
import Dashboard from './dahsboard/dashboard';
import AuthPage from './auth/AuthPage';
import SetPasswordPage from './auth/SetPasswordPage';

const SESSION_KEY = 'zendoUser';
const AUTH_KEYS = ['token', 'access_token', 'zendoUser', 'user'];
const USER_DATA_KEYS = ['profileName', 'profileImage'];

function clearLegacyAuthStorage() {
  AUTH_KEYS.forEach((key) => localStorage.removeItem(key));
}

function clearAuthStorage() {
  [...AUTH_KEYS, ...USER_DATA_KEYS].forEach((key) => {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  });
}

function readSession() {
  clearLegacyAuthStorage();
  try {
    const user = JSON.parse(sessionStorage.getItem(SESSION_KEY) || sessionStorage.getItem('user') || 'null');
    const token = sessionStorage.getItem('token')
      || sessionStorage.getItem('access_token')
      || user?.token
      || user?.access_token;
    return user && typeof user.name === 'string' && token ? { ...user, token } : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [user, setUser] = useState(readSession);

  function handleAuthenticated(authenticatedUser) {
    const normalizedUser = {
      ...authenticatedUser,
      name: authenticatedUser.name
        || authenticatedUser.full_name
        || authenticatedUser.fullName
        || [authenticatedUser.first_name, authenticatedUser.last_name].filter(Boolean).join(' ')
        || authenticatedUser.email,
    };
    const authToken = normalizedUser.token || normalizedUser.access_token;
    if (!authToken) {
      setUser(null);
      return;
    }
    normalizedUser.token = authToken;
    clearLegacyAuthStorage();
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(normalizedUser));
    sessionStorage.setItem('token', authToken);
    setUser(normalizedUser);
  }

  function handleCurrentUserUpdate(updatedUser) {
    setUser((currentUser) => {
      const nextUser = { ...currentUser, ...updatedUser };
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(nextUser));
      return nextUser;
    });
  }

  function handleLogout() {
    clearAuthStorage();
    setUser(null);
  }

  if (window.location.pathname.replace(/\/+$/, '') === '/set-password') {
    return <SetPasswordPage onAuthenticated={handleAuthenticated} />;
  }

  return user
    ? <Dashboard user={user} onLogout={handleLogout} onUserUpdate={handleCurrentUserUpdate} />
    : <AuthPage onAuthenticated={handleAuthenticated} />;
}
