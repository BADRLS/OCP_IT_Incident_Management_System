import React from 'react';
import { useTranslation } from 'react-i18next';
import { isStaff, isAdmin, getRoleName } from '../constants/roles.js';

const LANGUAGES = [
  { code: 'en', label: 'EN' },
  { code: 'fr', label: 'FR' },
  { code: 'ar', label: 'ع' },
];

export default function Navbar({ user, onLogout, activeRoleView, onToggleRoleView, onStartTour }) {
  const { t, i18n } = useTranslation();
  if (!user) return null;

  return (
    <header style={styles.header}>
      <div style={styles.container}>
        <div style={styles.logoSection}>
          <img src="/ocp_logo.png" alt="OCP Logo" style={styles.logoImg} />
          <div style={styles.logoTextSection}>
            <span style={styles.logoTitle}>OCP Group</span>
            <span style={styles.logoSubtitle}>IT Incident Helpdesk</span>
          </div>
        </div>

        {/* View Switcher Toggle - only visible to IT staff (Technicians and Admins) */}
        {isStaff(user) && (
          <div style={styles.navCenter}>
            {/* Staff views pill */}
            <div style={styles.viewToggleGroup}>
              <button
                data-tour="navbar-workspace"
                onClick={() => onToggleRoleView('technician')}
                style={{
                  ...styles.toggleBtn,
                  backgroundColor: activeRoleView === 'technician' ? 'var(--primary-green)' : 'transparent',
                  color: activeRoleView === 'technician' ? '#FFFFFF' : 'var(--light-slate)',
                  fontWeight: activeRoleView === 'technician' ? 700 : 500,
                }}
              >
                {t('navbar.itSupportWorkspace')}
              </button>

              {/* Analytics and Predictions are restricted to Admins only */}
              {isAdmin(user) && (
                <>
                  <button
                    data-tour="navbar-analytics"
                    onClick={() => onToggleRoleView('analytics')}
                    style={{
                      ...styles.toggleBtn,
                      backgroundColor: activeRoleView === 'analytics' ? 'var(--primary-green)' : 'transparent',
                      color: activeRoleView === 'analytics' ? '#FFFFFF' : 'var(--light-slate)',
                      fontWeight: activeRoleView === 'analytics' ? 700 : 500,
                    }}
                  >
                    {t('navbar.analytics')}
                  </button>
                  <button
                    data-tour="navbar-predictions"
                    onClick={() => onToggleRoleView('predictions')}
                    style={{
                      ...styles.toggleBtn,
                      backgroundColor: activeRoleView === 'predictions' ? 'var(--primary-green)' : 'transparent',
                      color: activeRoleView === 'predictions' ? '#FFFFFF' : 'var(--light-slate)',
                      fontWeight: activeRoleView === 'predictions' ? 700 : 500,
                    }}
                  >
                    {t('navbar.predictions')}
                  </button>
                </>
              )}
            </div>

            {/* Employee view — separate pill, visually distinct */}
            <button
              onClick={() => onToggleRoleView('employee')}
              style={{
                ...styles.employeeViewBtn,
                backgroundColor: activeRoleView === 'employee' ? '#f0fdf4' : 'transparent',
                color: activeRoleView === 'employee' ? '#15803d' : 'var(--light-slate)',
                borderColor: activeRoleView === 'employee' ? '#16a34a' : '#CBD5E1',
                fontWeight: activeRoleView === 'employee' ? 700 : 500,
              }}
            >
              {t('navbar.myEmployeeView')}
            </button>
          </div>
        )}

        <div style={styles.userSection}>
          {/* Tour help button */}
          {user && (
            <button onClick={onStartTour} style={styles.helpBtn} title="Take a tour of the app">
              ?
            </button>
          )}

          {/* Language switcher */}
          <div style={styles.langGroup}>
            {LANGUAGES.map(lng => (
              <button
                key={lng.code}
                onClick={() => i18n.changeLanguage(lng.code)}
                style={{
                  ...styles.langBtn,
                  backgroundColor: i18n.language === lng.code ? 'var(--primary-green)' : 'transparent',
                  color: i18n.language === lng.code ? '#FFFFFF' : 'var(--light-slate)',
                  fontWeight: i18n.language === lng.code ? 700 : 500,
                }}
              >
                {lng.label}
              </button>
            ))}
          </div>

          <div style={styles.userInfo}>
            <div style={styles.userName}>
              {user.first_name} {user.last_name}
            </div>
            <div style={styles.badges}>
              <span className={`badge ${isStaff(user) ? 'badge-status-inprogress' : 'badge-status-closed'}`} style={styles.badge}>
                {getRoleName(user.role_id)}
              </span>
              <span className="badge badge-status-open" style={styles.badge}>
                {user.department || 'General'}
              </span>
            </div>
          </div>

          <button onClick={onLogout} className="btn btn-outline" style={styles.logoutBtn}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            {t('navbar.logout')}
          </button>
        </div>
      </div>
    </header>
  );
}

const styles = {
  header: {
    backgroundColor: '#FFFFFF',
    borderBottom: '1px solid #E2E8F0',
    position: 'sticky',
    top: 0,
    zIndex: 100,
    boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
  },
  container: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    maxWidth: '1280px',
    margin: '0 auto',
    padding: '12px 24px',
    gap: '16px',
  },
  logoSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    flexShrink: 0,
  },
  logoImg: {
    height: '42px',
    width: 'auto',
    objectFit: 'contain',
  },
  logoTextSection: {
    display: 'flex',
    flexDirection: 'column',
  },
  logoTitle: {
    fontWeight: 800,
    fontSize: '1.2rem',
    color: '#2A2A2A',
    lineHeight: 1.1,
    letterSpacing: '-0.5px',
  },
  logoSubtitle: {
    fontSize: '0.75rem',
    fontWeight: 600,
    color: '#18933C',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  navCenter: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    flex: 1,
    justifyContent: 'center',
  },
  viewToggleGroup: {
    display: 'flex',
    backgroundColor: '#F1F5F9',
    padding: '4px',
    borderRadius: '8px',
    border: '1px solid #E2E8F0',
    gap: '2px',
    flexShrink: 0,
  },
  toggleBtn: {
    border: 'none',
    padding: '7px 13px',
    fontSize: '0.72rem',
    borderRadius: '6px',
    cursor: 'pointer',
    fontFamily: 'inherit',
    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    whiteSpace: 'nowrap',
  },
  employeeViewBtn: {
    border: '1px solid #CBD5E1',
    padding: '7px 13px',
    fontSize: '0.72rem',
    borderRadius: '6px',
    cursor: 'pointer',
    fontFamily: 'inherit',
    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    whiteSpace: 'nowrap',
    flexShrink: 0,
  },
  userSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '16px',
    flexShrink: 0,
  },
  langGroup: {
    display: 'flex',
    backgroundColor: '#F1F5F9',
    padding: '3px',
    borderRadius: '6px',
    border: '1px solid #E2E8F0',
    gap: '2px',
  },
  langBtn: {
    border: 'none',
    padding: '5px 10px',
    fontSize: '0.72rem',
    borderRadius: '4px',
    cursor: 'pointer',
    fontFamily: 'inherit',
    transition: 'all 0.2s ease',
    letterSpacing: '0.3px',
  },
  userInfo: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
  },
  userName: {
    fontWeight: 700,
    fontSize: '0.9rem',
    color: '#2A2A2A',
  },
  badges: {
    display: 'flex',
    gap: '6px',
    marginTop: '2px',
  },
  badge: {
    fontSize: '0.65rem',
    padding: '2px 8px',
  },
  logoutBtn: {
    padding: '8px 14px',
    fontSize: '0.8rem',
  },
  helpBtn: {
    width: '28px',
    height: '28px',
    borderRadius: '50%',
    border: '1.5px solid #CBD5E1',
    background: 'transparent',
    color: '#64748B',
    fontSize: '0.85rem',
    fontWeight: 700,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    transition: 'all 0.2s ease',
  },
};
