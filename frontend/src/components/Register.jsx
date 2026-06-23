import React, { useState } from 'react';

export default function Register({ onRegisterSuccess, onSwitchToLogin }) {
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
      setError('Please fill in all fields.');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const response = await fetch('http://127.0.0.1:8000/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          first_name: firstName,
          last_name: lastName,
          email: email,
          password: password,
          department: department,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || 'Failed to create account.');
      }

      setSuccess('Account created successfully! Redirecting to login...');
      setTimeout(() => {
        onRegisterSuccess();
      }, 2000);
    } catch (err) {
      setError(err.message || 'Server error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.container} className="animate-fade-in">
      <div style={styles.card} className="card">
        <div style={styles.header}>
          <img src="/ocp_logo.png" alt="OCP Logo" style={styles.logoImg} />
          <h2 style={styles.title}>Join OCP Helpdesk</h2>
          <p style={styles.subtitle}>Register to report or resolve IT issues</p>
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
              <label className="form-label" htmlFor="firstName">First Name</label>
              <input
                id="firstName"
                type="text"
                className="form-control"
                placeholder="First Name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                disabled={loading}
                required
              />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label" htmlFor="lastName">Last Name</label>
              <input
                id="lastName"
                type="text"
                className="form-control"
                placeholder="Last Name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                disabled={loading}
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="regEmail">Email Address</label>
            <input
              id="regEmail"
              type="email"
              className="form-control"
              placeholder="e.g. name@ocpgroup.ma"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="regPassword">Password</label>
            <input
              id="regPassword"
              type="password"
              className="form-control"
              placeholder="Min 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="department">Department</label>
            <select
              id="department"
              className="form-control"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              disabled={loading}
              required
            >
              <option value="">Select Department</option>
              <option value="Mining">Mining & Extraction</option>
              <option value="Production">Chemical Production</option>
              <option value="Logistics">Logistics & Supply Chain</option>
              <option value="IT">IT & Digitals</option>
              <option value="HR">Human Resources</option>
              <option value="Finance">Finance & Control</option>
              <option value="R&D">Research & Soil Science</option>
            </select>
          </div>

          <button type="submit" className="btn btn-primary" style={styles.submitBtn} disabled={loading}>
            {loading ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <div style={styles.footer}>
          <span>Already have an account? </span>
          <button onClick={onSwitchToLogin} style={styles.switchLink}>
            Sign In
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
  errorIcon: {
    flexShrink: 0,
  },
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
