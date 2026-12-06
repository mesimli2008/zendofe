import { useEffect, useState } from 'react';
import { API_BASE_URL } from '../apiConfig';
import { getAuthHeaders } from '../api';
import './auth.css';

async function submitAuth(path, values) {
  const response = await fetch(`${API_BASE_URL}/${path}`, {
    method: 'POST', // Sends both login and signup submissions as POST requests.
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...getAuthHeaders() }, // Adds the active session token when available.
    body: JSON.stringify(values), // Encodes the form values for the API.
  });
  let payload = {};
  try {
    payload = await response.json();
  } catch {
    // An empty response is valid for APIs that return the submitted profile separately.
  }
  if (!response.ok) {
    const message = payload.message || payload.error || 'Could not complete your request. Please check your details and try again.';
    throw new Error(message);
  }
  const data = payload.data || payload;
  const user = data.user || data;
  return { ...user, token: data.token || payload.token };
}

export default function AuthPage({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [position, setPosition] = useState(''); // Starts unset so the first API role can become the default.
  const [positions, setPositions] = useState([]); // Stores the roles returned by the positions endpoint.
  const [positionsLoading, setPositionsLoading] = useState(false); // Tracks the roles request while Sign Up is open.
  const [positionsError, setPositionsError] = useState(''); // Shows role-loading failures in the form.
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [signupStep, setSignupStep] = useState('credentials');
  const [signupResult, setSignupResult] = useState({});
  const [otp, setOtp] = useState('');
  const [forgotStep, setForgotStep] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [notice, setNotice] = useState('');
  const isSignup = mode === 'signup';
  const passwordRequirements = [
    { label: 'At least 8 characters', met: password.length >= 8 },
    { label: 'At least 1 uppercase letter (A-Z)', met: /[A-Z]/.test(password) },
    { label: 'At least 1 lowercase letter (a-z)', met: /[a-z]/.test(password) },
    { label: 'At least 1 number (0-9)', met: /[0-9]/.test(password) },
  ];
  const newPasswordRequirements = [
    { label: 'At least 8 characters', met: newPassword.length >= 8 },
    { label: 'At least 1 uppercase letter (A-Z)', met: /[A-Z]/.test(newPassword) },
    { label: 'At least 1 lowercase letter (a-z)', met: /[a-z]/.test(newPassword) },
    { label: 'At least 1 number (0-9)', met: /[0-9]/.test(newPassword) },
  ];
  const renderPasswordRequirements = (requirements) => (
    <div className="flex flex-col gap-1.5 mt-2.5" style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
      {requirements.map((requirement) => (
        <div key={requirement.label} className="flex items-center gap-2 text-[13px] font-medium" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap' }}>
          <span aria-hidden="true" className={requirement.met ? 'w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-bold' : 'w-4 h-4 rounded-full bg-red-600 text-white flex items-center justify-center text-[10px] font-bold'} style={{ width: 16, height: 16, flex: '0 0 16px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: requirement.met ? '#059669' : '#dc2626', color: '#fff', fontSize: 10, fontWeight: 700 }}>
            {requirement.met ? String.fromCharCode(10003) : String.fromCharCode(10005)}
          </span>
          <span className={requirement.met ? 'text-emerald-700 font-semibold' : 'text-red-700 font-medium'} style={{ color: requirement.met ? '#047857' : '#b91c1c', fontWeight: requirement.met ? 600 : 500 }}>{requirement.label}</span>
        </div>
      ))}
    </div>
  );

  useEffect(() => { // Loads the available roles whenever the Sign Up page opens.
    if (!isSignup) return undefined; // Avoids requesting signup data from the login page.

    const controller = new AbortController(); // Cancels the request when the user leaves Sign Up.
    setPositionsLoading(true); // Keeps submission disabled until roles are available.
    setPositionsError(''); // Clears an earlier request error before retrying.
    fetch(`${API_BASE_URL}/positions`, { signal: controller.signal, headers: { Accept: 'application/json', ...getAuthHeaders() } }) // Requests roles with the active session token.
      .then((response) => { // Checks the HTTP response before reading its body.
        if (!response.ok) throw new Error('Could not load positions.');
        return response.json(); // Parses the role list returned by the server.
      })
      .then((payload) => { // Normalizes supported API response shapes into role names.
        const rows = payload.data || payload.positions || payload;
        if (!Array.isArray(rows)) throw new Error('The positions response is invalid.');
        const availablePositions = [...new Set(rows
          .map((item) => (typeof item === 'string' ? item : item.name || item.position))
          .filter((name) => typeof name === 'string' && name.trim())
          .map((name) => name.trim()))];
        setPositions(availablePositions); // Updates the options shown in the select.
        setPosition((currentPosition) => ( // Preserves an existing choice or defaults to the first role.
          availablePositions.includes(currentPosition) ? currentPosition : availablePositions[0] || ''
        ));
        setPositionsLoading(false); // Enables submission after the role list has loaded.
      })
      .catch((positionsFetchError) => { // Reports request or response errors to the user.
        if (positionsFetchError.name !== 'AbortError') {
          setPositionsError(positionsFetchError.message || 'Could not load positions.');
          setPositionsLoading(false);
        }
      });

    return () => controller.abort(); // Prevents stale updates after leaving the signup page.
  }, [isSignup]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const values = isSignup
        ? { name: fullName.trim(), full_name: fullName.trim(), email: email.trim(), position, password }
        : { email: email.trim(), password };
      const authPath = isSignup ? 'register' : 'login'; // Sends signup data to /register and login data to /login.
      const result = await submitAuth(authPath, values); // Submits the form to the selected API endpoint.
      if (isSignup) {
        setSignupResult(result);
        setPassword('');
        setSignupStep('otp');
        return;
      }
      const name = result.name || result.full_name || result.fullName || fullName.trim() || email.trim();
      onAuthenticated({ ...result, name, email: result.email || email.trim(), position: result.position || position });
    } catch (authError) {
      setError(authError.message || 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOtpSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const result = await submitAuth('verify-otp', { email: email.trim(), code: otp });
      const user = { ...signupResult, ...result };
      delete user.message;
      const name = user.name || user.full_name || user.fullName || email.trim();
      onAuthenticated({ ...user, name, email: user.email || email.trim() });
    } catch (authError) {
      setError(authError.message || 'Could not verify the code. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotSubmit(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      if (forgotStep === 'email') {
        await submitAuth('forgot-password', { email: forgotEmail.trim() });
        setForgotStep('reset');
      } else {
        await submitAuth('reset-password', {
          email: forgotEmail.trim(),
          code: forgotOtp,
          password: newPassword,
        });
        setForgotStep('');
        setForgotOtp('');
        setNewPassword('');
        setPassword('');
        setNotice('Your password has been updated. You can now log in.');
      }
    } catch (authError) {
      setError(authError.message || 'Could not update your password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  function openForgotPassword() {
    setError('');
    setForgotEmail(email);
    setForgotOtp('');
    setNewPassword('');
    setForgotStep('email');
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
    setNotice('');
    setSignupStep('credentials');
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-brand" aria-label="zendo">
          <span className="auth-brand-mark">Z</span><span>zendo</span>
        </div>
        <h1 id="auth-title">{isSignup ? signupStep === 'otp' ? 'Verify your email' : 'Create your account' : 'Welcome back'}</h1>
        <p className="auth-subtitle">
          {isSignup
            ? signupStep === 'otp'
              ? `Enter the 6-digit code sent to ${email}.`
              : 'Get started with your team workspace.'
            : 'Log in to continue to your workspace.'}
        </p>
        {notice && <p className="auth-notice" role="status">{notice}</p>}
        {isSignup && signupStep === 'otp' ? (
          <form className="auth-form" onSubmit={handleOtpSubmit}>
            <label htmlFor="auth-otp">6-digit verification code</label>
            <input
              id="auth-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={otp}
              onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
              required
            />
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="auth-submit" type="submit" disabled={submitting || otp.length !== 6}>
              {submitting ? 'Please wait…' : 'Verify code'}
            </button>
          </form>
        ) : (
        <form className="auth-form" onSubmit={handleSubmit}>
          {isSignup && <>
            <label htmlFor="auth-name">Full Name</label>
            <input id="auth-name" autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} required />
          </>}
          <label htmlFor="auth-email">Email</label>
          <input id="auth-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          {isSignup && <>
            <label htmlFor="auth-position">Position</label>
            {/* Uses API roles instead of a hard-coded list of options. */}
            <select
              id="auth-position"
              value={position}
              onChange={(event) => setPosition(event.target.value)}
              disabled={positionsLoading || positions.length === 0}
              required
            >
              {/* Shows progress while the role list is being fetched. */}
              {positionsLoading && <option value="">Loading positions...</option>}
              {/* Explains when the API returned an empty role list. */}
              {!positionsLoading && positions.length === 0 && (
                <option value="">No positions available</option>
              )}
              {/* Adds each available API role as a selectable option. */}
              {positions.map((availablePosition) => (
                <option key={availablePosition} value={availablePosition}>{availablePosition}</option>
              ))}
            </select>
            {/* Makes role-loading errors visible instead of silently hiding them. */}
            {positionsError && <p className="auth-error" role="alert">{positionsError}</p>}
          </>}
          <label htmlFor="auth-password">Password</label>
          <div className="auth-password-field relative">
            <input id="auth-password" type={showPassword ? 'text' : 'password'} autoComplete={isSignup ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} required />
            <button type="button" className="auth-password-toggle" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'} title={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" /><circle cx="12" cy="12" r="3" /></svg> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A10.9 10.9 0 0112 5c5 0 8.5 4.5 9.5 7-.4 1-1.2 2.1-2.3 3.1M6.2 6.2C3.9 7.6 2.8 9.7 2.5 12c1 2.5 4.5 7 9.5 7 1 0 2-.2 2.9-.5" /></svg>}
            </button>
            {isSignup && renderPasswordRequirements(passwordRequirements)}
          </div>
          {!isSignup && <button type="button" className="auth-forgot" onClick={openForgotPassword}>Forgot password?</button>}
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button
            className="auth-submit"
            type="submit"
            disabled={submitting || (isSignup && (positionsLoading || positions.length === 0))}
          >
            {submitting ? 'Please wait…' : isSignup ? 'Sign Up' : 'Log In'}
          </button>
        </form>
        )}
        {(!isSignup || signupStep === 'credentials') && <p className="auth-switch">
          {isSignup ? 'Already have an account? ' : "Don't have an account? "}
          <button type="button" onClick={() => switchMode(isSignup ? 'login' : 'signup')}>{isSignup ? 'Log in' : 'Sign up'}</button>
        </p>}
      </section>
      {forgotStep && (
        <div className="auth-modal-backdrop">
          <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="forgot-title">
            <h2 id="forgot-title">{forgotStep === 'email' ? 'Reset your password' : 'Check your email'}</h2>
            <p className="auth-subtitle">
              {forgotStep === 'email'
                ? 'Enter your email and we’ll send you a verification code.'
                : `Enter the 6-digit code sent to ${forgotEmail} and choose a new password.`}
            </p>
            <form className="auth-form" onSubmit={handleForgotSubmit}>
              {forgotStep === 'email' ? (
                <>
                  <label htmlFor="forgot-email">Email</label>
                  <input id="forgot-email" type="email" autoComplete="email" value={forgotEmail} onChange={(event) => setForgotEmail(event.target.value)} required />
                </>
              ) : (
                <>
                  <label htmlFor="forgot-otp">6-digit verification code</label>
                  <input
                    id="forgot-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={forgotOtp}
                    onChange={(event) => setForgotOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    required
                  />
                  <label htmlFor="new-password">New password</label>
                  <div className="auth-password-field relative">
                    <input id="new-password" type={showNewPassword ? 'text' : 'password'} autoComplete="new-password" minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required />
                    <button type="button" className="auth-password-toggle" onClick={() => setShowNewPassword((visible) => !visible)} aria-label={showNewPassword ? 'Hide password' : 'Show password'} title={showNewPassword ? 'Hide password' : 'Show password'}>
                      {showNewPassword ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" /><circle cx="12" cy="12" r="3" /></svg> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A10.9 10.9 0 0112 5c5 0 8.5 4.5 9.5 7-.4 1-1.2 2.1-2.3 3.1M6.2 6.2C3.9 7.6 2.8 9.7 2.5 12c1 2.5 4.5 7 9.5 7 1 0 2-.2 2.9-.5" /></svg>}
                    </button>
                  </div>
                  {renderPasswordRequirements(newPasswordRequirements)}
                </>
              )}
              {error && <p className="auth-error" role="alert">{error}</p>}
              <button className="auth-submit" type="submit" disabled={submitting || (forgotStep === 'reset' && forgotOtp.length !== 6)}>
                {submitting ? 'Please wait…' : forgotStep === 'email' ? 'Send code' : 'Update password'}
              </button>
              <button type="button" className="auth-modal-cancel" onClick={() => { setForgotStep(''); setForgotOtp(''); setNewPassword(''); setError(''); }}>Cancel</button>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
