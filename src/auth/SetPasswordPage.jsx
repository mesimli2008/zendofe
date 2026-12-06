import { useState } from 'react';
import { API_BASE_URL } from '../apiConfig';
import { getAuthHeaders } from '../api';
import './auth.css';

export default function SetPasswordPage({ onAuthenticated }) {
  const inviteParams = new URLSearchParams(window.location.search);
  const inviteToken = inviteParams.get('token') || '';
  const inviteEmail = inviteParams.get('email') || '';
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirmation, setShowPasswordConfirmation] = useState(false);
  const [error, setError] = useState(
    inviteToken && inviteEmail ? '' : 'Dəvət linki yanlışdır və ya tələb olunan məlumatlar yoxdur.'
  );
  const [submitting, setSubmitting] = useState(false);
  const passwordRequirements = [
    { label: 'At least 8 characters', met: password.length >= 8 },
    { label: 'At least 1 uppercase letter (A-Z)', met: /[A-Z]/.test(password) },
    { label: 'At least 1 lowercase letter (a-z)', met: /[a-z]/.test(password) },
    { label: 'At least 1 number (0-9)', met: /[0-9]/.test(password) },
  ];
  const isPasswordValid = passwordRequirements.every((requirement) => requirement.met);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (!isPasswordValid) {
      setError('Please meet all password requirements.');
      return;
    }
    if (password !== passwordConfirmation) {
      setError('Parollar uyğun gəlmir.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/set-password`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          token: inviteToken,
          email: inviteEmail,
          password,
          password_confirmation: passwordConfirmation,
        }),
      });
      let payload = {};
      try {
        payload = await response.json();
      } catch {
        // Successful responses may omit a JSON body.
      }
      if (!response.ok) {
        throw new Error(payload.message || 'Parolu təyin etmək mümkün olmadı.');
      }

      const data = payload.data || payload;
      const user = data.user || data;
      const name = user.name || user.full_name || user.fullName || inviteEmail;
      window.history.replaceState({}, '', '/');
      onAuthenticated({
        ...user,
        name,
        email: user.email || inviteEmail,
        token: data.token || payload.token,
      });
    } catch (requestError) {
      setError(requestError.message || 'Parolu təyin etmək mümkün olmadı.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="set-password-title">
        <div className="auth-brand" aria-label="zendo">
          <span className="auth-brand-mark">Z</span><span>zendo</span>
        </div>
        <h1 id="set-password-title">Set your password</h1>
        <p className="auth-subtitle">Create a password for {inviteEmail || 'your account'}.</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <label htmlFor="invite-password">Password</label>
          <div className="auth-password-field relative">
            <input
              id="invite-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <button type="button" className="auth-password-toggle" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'} title={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" /><circle cx="12" cy="12" r="3" /></svg> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A10.9 10.9 0 0112 5c5 0 8.5 4.5 9.5 7-.4 1-1.2 2.1-2.3 3.1M6.2 6.2C3.9 7.6 2.8 9.7 2.5 12c1 2.5 4.5 7 9.5 7 1 0 2-.2 2.9-.5" /></svg>}
            </button>
          </div>
          <div className="flex flex-col gap-1.5 mt-2.5" style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
            {passwordRequirements.map((requirement) => (
              <div key={requirement.label} className="flex items-center gap-2 text-[13px] font-medium" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap' }}>
                <span aria-hidden="true" className={requirement.met ? 'w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-bold' : 'w-4 h-4 rounded-full bg-red-600 text-white flex items-center justify-center text-[10px] font-bold'} style={{ width: 16, height: 16, flex: '0 0 16px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: requirement.met ? '#059669' : '#dc2626', color: '#fff', fontSize: 10, fontWeight: 700 }}>
                  {requirement.met ? String.fromCharCode(10003) : String.fromCharCode(10005)}
                </span>
                <span className={requirement.met ? 'text-emerald-700 font-semibold' : 'text-red-700 font-medium'} style={{ color: requirement.met ? '#047857' : '#b91c1c', fontWeight: requirement.met ? 600 : 500 }}>{requirement.label}</span>
              </div>
            ))}
          </div>
          <label htmlFor="invite-password-confirmation">Confirm Password</label>
          <div className="auth-password-field">
            <input
              id="invite-password-confirmation"
              type={showPasswordConfirmation ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={8}
              value={passwordConfirmation}
              onChange={(event) => setPasswordConfirmation(event.target.value)}
              required
            />
            <button type="button" className="auth-password-toggle" onClick={() => setShowPasswordConfirmation((visible) => !visible)} aria-label={showPasswordConfirmation ? 'Hide password' : 'Show password'} title={showPasswordConfirmation ? 'Hide password' : 'Show password'}>
              {showPasswordConfirmation ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" /><circle cx="12" cy="12" r="3" /></svg> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A10.9 10.9 0 0112 5c5 0 8.5 4.5 9.5 7-.4 1-1.2 2.1-2.3 3.1M6.2 6.2C3.9 7.6 2.8 9.7 2.5 12c1 2.5 4.5 7 9.5 7 1 0 2-.2 2.9-.5" /></svg>}
            </button>
          </div>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="auth-submit" type="submit" disabled={submitting || !inviteToken || !inviteEmail || !isPasswordValid || password !== passwordConfirmation}>
            {submitting ? 'Please wait…' : 'Set password'}
          </button>
        </form>
      </section>
    </main>
  );
}
