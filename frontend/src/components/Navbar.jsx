import React from 'react';

export default function Navbar({ user, onLogout, activeRoleView, onToggleRoleView }) {
  if (!user) return null;

  const getRoleName = (roleId) => {
    if (roleId === 1) return 'Technician';
    if (roleId === 2) return 'Admin';
    return 'Employee';
  };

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

        {/* View Switcher Toggle - only visible to Technicians/IT Technicians */}
        {(user.role_id === 1 || user.role_id === 2) && (
          <div style={styles.viewToggleGroup}>
            <button 
              onClick={() => onToggleRoleView('technician')}
              style={{
                ...styles.toggleBtn,
                backgroundColor: activeRoleView === 'technician' ? 'var(--primary-green)' : 'transparent',
                color: activeRoleView === 'technician' ? '#FFFFFF' : 'var(--light-slate)',
                fontWeight: activeRoleView === 'technician' ? 700 : 500,
              }}
            >
              IT Support Workspace
            </button>
            <button 
              onClick={() => onToggleRoleView('employee')}
              style={{
                ...styles.toggleBtn,
                backgroundColor: activeRoleView === 'employee' ? 'var(--primary-green)' : 'transparent',
                color: activeRoleView === 'employee' ? '#FFFFFF' : 'var(--light-slate)',
                fontWeight: activeRoleView === 'employee' ? 700 : 500,
              }}
            >
              My Employee View
            </button>
          </div>
        )}

        <div style={styles.userSection}>
          <div style={styles.userInfo}>
            <div style={styles.userName}>
              {user.first_name} {user.last_name}
            </div>
            <div style={styles.badges}>
              <span className={`badge ${user.role_id === 1 || user.role_id === 2 ? 'badge-status-inprogress' : 'badge-status-closed'}`} style={styles.badge}>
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
            Logout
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
  },
  logoSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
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
  viewToggleGroup: {
    display: 'flex',
    backgroundColor: '#F1F5F9',
    padding: '4px',
    borderRadius: '8px',
    border: '1px solid #E2E8F0',
    gap: '4px',
  },
  toggleBtn: {
    border: 'none',
    padding: '8px 16px',
    fontSize: '0.75rem',
    borderRadius: '6px',
    cursor: 'pointer',
    fontFamily: 'inherit',
    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  userSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '20px',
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
};
