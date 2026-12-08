import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import './AuthPage.css';

export function AuthPage({ mode = 'login' }) {
  const isRegister = mode === 'register';
  const navigate = useNavigate();
  const { login, register } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (isRegister && (name.trim().length < 2 || name.trim().length > 60)) {
      setError('Name must be between 2 and 60 characters.');
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Valid email is required.');
      return;
    }
    if (password.length < 6 || password.length > 128) {
      setError('Password must be between 6 and 128 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (isRegister) {
        await register(name.trim(), email.trim(), password);
      } else {
        await login(email.trim(), password);
      }
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-hero" aria-hidden="true">
        <div className="auth-hero__top">
          <span className="auth-hero__tag">
            <img
              src="/logo.jpg"
              alt=""
              style={{ width: 22, height: 22, border: '1.5px solid var(--ink)', objectFit: 'cover' }}
            />
            BRUTALCHAT // LIVE
          </span>
          <span className="auth-hero__sticker">DIRECT + GROUPS</span>
        </div>

        <div className="auth-hero__headline-wrap">
          <h1 className="auth-hero__title">
            TALK FAST.
            <br />
            <span className="auth-hero__title-accent">STAY LIVE.</span>
          </h1>
          <p className="auth-hero__copy">
            Zero clutter, instant rooms, real-time presence, and crisp image sharing built for
            desktop and mobile browsers.
          </p>
        </div>

        <div className="auth-stage">
          <div className="auth-stage__bar">
            <span># DESIGN-SQUAD</span>
            <span className="auth-stage__pill">3 ONLINE</span>
          </div>
          <div className="auth-stage__msg auth-stage__msg--left">
            Shipped the new build — check the preview!
          </div>
          <div className="auth-stage__msg auth-stage__msg--right">
            Looks sharp. Live messages are instant.
          </div>
          <div className="auth-stage__msg auth-stage__msg--lilac">
            Alex is typing...
          </div>
        </div>
      </section>

      <section className="auth-form-pane">
        <div className="auth-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <img
              src="/logo.jpg"
              alt="BRUTALCHAT logo"
              style={{
                width: 44,
                height: 44,
                border: '2px solid var(--ink)',
                boxShadow: 'var(--shadow-small)',
                objectFit: 'cover',
              }}
            />
            <div className="auth-card__brand" style={{ marginBottom: 0 }}>BRUTALCHAT</div>
          </div>
          <h1 className="auth-card__title">{isRegister ? 'Create Account' : 'Sign In'}</h1>
          <p className="auth-card__subtitle">
            {isRegister
              ? 'Join a room and start messaging in real time.'
              : 'Enter your credentials to reconnect to your chats.'}
          </p>

          {error && (
            <div className="nb-error-banner" role="alert" style={{ marginBottom: 14 }}>
              {error}
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {isRegister && (
              <div className="auth-field">
                <label className="auth-label" htmlFor="auth-name">
                  Display Name
                </label>
                <input
                  id="auth-name"
                  className="nb-input"
                  type="text"
                  autoComplete="name"
                  placeholder="Alex Rivera"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={submitting}
                  required
                />
              </div>
            )}

            <div className="auth-field">
              <label className="auth-label" htmlFor="auth-email">
                Email Address
              </label>
              <input
                id="auth-email"
                className="nb-input"
                type="email"
                autoComplete="email"
                placeholder="alex@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
                required
              />
            </div>

            <div className="auth-field">
              <label className="auth-label" htmlFor="auth-password">
                Password
              </label>
              <div className="auth-password-wrap">
                <input
                  id="auth-password"
                  className="nb-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  placeholder="Minimum 6 characters"
                  style={{ paddingRight: 72 }}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  required
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? 'HIDE' : 'SHOW'}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="nb-btn nb-btn--acid"
              disabled={submitting}
              style={{ marginTop: 4 }}
            >
              {submitting
                ? isRegister
                  ? 'CREATING ACCOUNT...'
                  : 'SIGNING IN...'
                : isRegister
                  ? 'CREATE ACCOUNT'
                  : 'SIGN IN'}
            </button>
          </form>

          <div className="auth-switch">
            <span>{isRegister ? 'Already have an account?' : 'New to BrutalChat?'}</span>
            <Link to={isRegister ? '/login' : '/register'}>
              {isRegister ? 'Sign In' : 'Create Account'}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
