import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createApi } from '../api.js';

export default function Login({ onLoginSuccess, onSwitchToRegister }) {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) {
      setError(t('login.fillFields'));
      return;
    }

    setLoading(true);
    setError('');

    try {
      // OAuth2 password flow — URL-encoded body, no auth token yet
      const api = createApi(null);
      const response = await api.postUrlEncoded('/login', { username: email, password });

      const data = await response.json();

      if (!response.ok) {
        const detail = data.detail;
        const msg = typeof detail === 'object' && detail !== null ? detail.msg : detail;
        throw new Error(msg || t('login.fillFields'));
      }

      onLoginSuccess(data.access_token);
    } catch (err) {
      setError(err.message || t('login.serverError'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.container} className="animate-fade-in">
      <div style={styles.card} className="card">
        <div style={styles.header}>
          <img src="/ocp_logo.png" alt="OCP Logo" style={styles.logoImg} />
          <h2 style={styles.title}>{t('login.title')}</h2>
          <p style={styles.subtitle}>{t('login.subtitle')}</p>
        </div>

        {error && (
          <div style={styles.errorContainer}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={styles.errorIcon}>
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="email">{t('login.email')}</label>
            <input
              id="email"
              type="email"
              className="form-control"
              placeholder={t('login.emailPlaceholder')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: '24px' }}>
            <label className="form-label" htmlFor="password">{t('login.password')}</label>
            <input
              id="password"
              type="password"
              className="form-control"
              placeholder={t('login.passwordPlaceholder')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" style={styles.submitBtn} disabled={loading}>
            {loading ? (
              <span style={styles.spinnerContainer}>
                <span style={styles.spinner}></span>
                {t('login.signingIn')}
              </span>
            ) : (
              t('login.signIn')
            )}
          </button>
        </form>

        <div style={styles.footer}>
          <span>{t('login.noAccount')} </span>
          <button onClick={onSwitchToRegister} style={styles.switchLink}>
            {t('login.createAccount')}
          </button>
        </div>
      </div>
    </div>
  );
}

const styles = {
  container: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 'calc(100vh - 120px)',
    padding: '20px',
  },
  card: {
    width: '100%',
    maxWidth: '450px',
    padding: '40px 32px',
    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.05), 0 10px 10px -5px rgba(0, 0, 0, 0.02)',
  },
  header: {
    textAlign: 'center',
    marginBottom: '32px',
  },
  logoImg: {
    height: '64px',
    width: 'auto',
    objectFit: 'contain',
    marginBottom: '16px',
  },
  title: {
    fontSize: '1.6rem',
    fontWeight: 800,
    color: '#2A2A2A',
    marginBottom: '8px',
  },
  subtitle: {
    fontSize: '0.85rem',
    color: '#666',
    fontWeight: 500,
  },
  errorContainer: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    backgroundColor: '#FCE8E6',
    borderLeft: '4px solid #C5221F',
    color: '#C5221F',
    padding: '12px 16px',
    borderRadius: '4px',
    marginBottom: '24px',
    fontSize: '0.85rem',
    fontWeight: 500,
    textAlign: 'left',
  },
  errorIcon: { flexShrink: 0 },
  submitBtn: {
    width: '100%',
    padding: '14px',
    fontSize: '0.95rem',
  },
  spinnerContainer: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  spinner: {
    width: '18px',
    height: '18px',
    border: '2px solid rgba(255, 255, 255, 0.3)',
    borderTopColor: '#FFF',
    borderRadius: '50%',
    animation: 'spin 0.8s linear infinite',
  },
  footer: {
    textAlign: 'center',
    marginTop: '24px',
    fontSize: '0.85rem',
    color: '#666',
    fontWeight: 500,
  },
  switchLink: {
    background: 'none',
    border: 'none',
    color: '#18933C',
    fontWeight: 700,
    cursor: 'pointer',
    padding: 0,
    fontFamily: 'inherit',
    marginLeft: '4px',
    textDecoration: 'underline',
  },
};
