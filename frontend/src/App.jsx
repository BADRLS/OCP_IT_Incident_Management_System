import React, { useState, useEffect } from 'react';
import Login from './components/Login.jsx';
import Register from './components/Register.jsx';
import Navbar from './components/Navbar.jsx';
import RequesterDashboard from './components/RequesterDashboard.jsx';
import TechnicianDashboard from './components/TechnicianDashboard.jsx';

function App() {
  const [token, setToken] = useState(localStorage.getItem('ocp_helpdesk_token') || '');
  const [user, setUser] = useState(null);
  const [view, setView] = useState('login'); // 'login', 'register'
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [activeRoleView, setActiveRoleView] = useState(''); // 'technician', 'employee'

  // Fetch current user details when token changes
  const fetchUserProfile = async (authToken) => {
    setLoading(true);
    setAuthError('');
    try {
      const response = await fetch('http://127.0.0.1:8000/users/me', {
        headers: {
          'Authorization': `Bearer ${authToken}`
        }
      });
      if (!response.ok) {
        throw new Error('Keycard expired or invalid. Please sign in again.');
      }
      const userData = await response.json();
      setUser(userData);
      
      // Default workspace mode depending on user role_id (1 or 2 are technicians)
      if (userData.role_id === 1 || userData.role_id === 2) {
        setActiveRoleView('technician');
      } else {
        setActiveRoleView('employee');
      }
      
      localStorage.setItem('ocp_helpdesk_token', authToken);
    } catch (err) {
      console.error('Profile fetch failed:', err);
      setAuthError(err.message);
      handleLogout();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchUserProfile(token);
    } else {
      setUser(null);
      setActiveRoleView('');
    }
  }, [token]);

  const handleLoginSuccess = (newToken) => {
    setToken(newToken);
  };

  const handleLogout = () => {
    setToken('');
    setUser(null);
    setActiveRoleView('');
    localStorage.removeItem('ocp_helpdesk_token');
    setView('login');
  };

  const handleRegisterSuccess = () => {
    setView('login');
  };

  if (loading && !user) {
    return (
      <div style={styles.loadingScreen}>
        <div style={styles.spinner}></div>
        <p style={styles.loadingText}>Verifying OCP Credentials...</p>
      </div>
    );
  }

  return (
    <div className="dashboard-layout">
      {user && (
        <Navbar 
          user={user} 
          onLogout={handleLogout} 
          activeRoleView={activeRoleView}
          onToggleRoleView={setActiveRoleView}
        />
      )}

      <div style={styles.contentContainer}>
        {user ? (
          /* Render layout based on toggled activeRoleView state */
          activeRoleView === 'technician' ? (
            <TechnicianDashboard user={user} token={token} />
          ) : (
            <RequesterDashboard user={user} token={token} />
          )
        ) : (
          /* Auth flow */
          view === 'login' ? (
            <Login 
              onLoginSuccess={handleLoginSuccess} 
              onSwitchToRegister={() => setView('register')} 
            />
          ) : (
            <Register 
              onRegisterSuccess={handleRegisterSuccess} 
              onSwitchToLogin={() => setView('login')} 
            />
          )
        )}
      </div>
      
      <footer style={styles.appFooter}>
        <p>© {new Date().getFullYear()} OCP Group - Office Chérifien des Phosphates. IT Infrastructure Services.</p>
      </footer>
    </div>
  );
}

const styles = {
  loadingScreen: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '100vh',
    backgroundColor: '#F7F7F7',
    fontFamily: "'Montserrat', sans-serif",
  },
  spinner: {
    width: '40px',
    height: '40px',
    border: '4px solid rgba(24, 147, 60, 0.1)',
    borderTopColor: '#18933C',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite',
  },
  loadingText: {
    marginTop: '16px',
    color: '#2A2A2A',
    fontWeight: 600,
    fontSize: '0.95rem',
  },
  contentContainer: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    width: '100%',
  },
  appFooter: {
    backgroundColor: '#2A2A2A',
    color: '#A0AEC0',
    padding: '24px',
    textAlign: 'center',
    fontSize: '0.75rem',
    fontWeight: 500,
    borderTop: '1px solid #E2E8F0',
    marginTop: 'auto',
  }
};

export default App;