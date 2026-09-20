import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createApi } from '../api.js';

export default function Register({ onRegisterSuccess, onSwitchToLogin }) {
  const { t } = useTranslation();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [department, setDepartment] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!firstName || !lastName || !email || !password || !department) {
      setError(t('register.fillFields'));
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const api = createApi(null);
      const response = await api.post('/users', {
        first_name: firstName,
        last_name: lastName,
        email,
        password,
        department,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || t('register.fillFields'));
      }

      setSuccess(t('register.success'));
      setTimeout(() => {
        onRegisterSuccess();
      }, 2000);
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
          <h2 style={styles.title}>{t('register.title')}</h2>
          <p style={styles.subtitle}>{t('register.subtitle')}</p>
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

        {success && (
          <div style={styles.successContainer}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={styles.errorIcon}>
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div style={styles.formRow}>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label" htmlFor="firstName">{t('register.firstName')}</label>
              <input
                id="firstName"
                type="text"
                className="form-control"
                placeholder={t('register.firstNamePlaceholder')}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                disabled={loading}
                required
              />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label" htmlFor="lastName">{t('register.lastName')}</label>
              <input
                id="lastName"
                type="text"
                className="form-control"
                placeholder={t('register.lastNamePlaceholder')}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                disabled={loading}
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="regEmail">{t('register.email')}</label>
            <input
              id="regEmail"
              type="email"
              className="form-control"
              placeholder={t('register.emailPlaceholder')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="regPassword">{t('register.password')}</label>
            <input
              id="regPassword"
              type="password"
              className="form-control"
              placeholder={t('register.passwordPlaceholder')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="department">{t('register.department')}</label>
            <select
              id="department"
              className="form-control"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              disabled={loading}
              required
            >
              <option value="">{t('register.selectDept')}</option>
              <option value="Mining">{t('register.deptMining')}</option>
              <option value="Production">{t('register.deptProduction')}</option>
              <option value="Logistics">{t('register.deptLogistics')}</option>
              <option value="IT">{t('register.deptIT')}</option>
              <option value="HR">{t('register.deptHR')}</option>
              <option value="Finance">{t('register.deptFinance')}</option>
              <option value="R&D">{t('register.deptRD')}</option>
            </select>
          </div>

          <button type="submit" className="btn btn-primary" style={styles.submitBtn} disabled={loading}>
            {loading ? t('register.creatingAccount') : t('register.createAccount')}
          </button>
        </form>

        <div style={styles.footer}>
          <span>{t('register.alreadyHaveAccount')} </span>
          <button onClick={onSwitchToLogin} style={styles.switchLink}>
            {t('register.signIn')}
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
    maxWidth: '550px',
    padding: '40px 32px',
    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.05), 0 10px 10px -5px rgba(0, 0, 0, 0.02)',
  },
  header: {
    textAlign: 'center',
    marginBottom: '30px',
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
  formRow: {
    display: 'flex',
    gap: '16px',
    width: '100%',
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
  successContainer: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    backgroundColor: '#E6F4EA',
    borderLeft: '4px solid #137333',
    color: '#137333',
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
    marginTop: '10px',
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
