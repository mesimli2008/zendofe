import { useState } from 'react';
import Dashboard from './dahsboard/dashboard';
import AuthPage from './auth/AuthPage';
import SetPasswordPage from './auth/SetPasswordPage';

const SESSION_KEY = 'zendoUser';

function readSession() {
  try {
    const user = JSON.parse(localStorage.getItem(SESSION_KEY));
    return user && typeof user.name === 'string' ? user : null;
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
    localStorage.setItem(SESSION_KEY, JSON.stringify(normalizedUser));
    setUser(normalizedUser);
  }

  function handleCurrentUserUpdate(updatedUser) {
    setUser((currentUser) => {
      const nextUser = { ...currentUser, ...updatedUser };
      localStorage.setItem(SESSION_KEY, JSON.stringify(nextUser));
      return nextUser;
    });
  }

  function handleLogout() {
    localStorage.removeItem(SESSION_KEY);
    setUser(null);
  }

  if (window.location.pathname.replace(/\/+$/, '') === '/set-password') {
    return <SetPasswordPage onAuthenticated={handleAuthenticated} />;
  }

  return user
    ? <Dashboard user={user} onLogout={handleLogout} onUserUpdate={handleCurrentUserUpdate} />
    : <AuthPage onAuthenticated={handleAuthenticated} />;
}
