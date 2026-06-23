import React, { useState, useEffect } from 'react';

export default function TechnicianDashboard({ user, token }) {
  const [tickets, setTickets] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  // Tab switching state within Technician workspace
  const [activeSubTab, setActiveSubTab] = useState('queue'); // 'queue', 'admin'
  
  // Filtering and Searching State for Queue
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  
  // Searching State for Admin Panel
  const [userSearchTerm, setUserSearchTerm] = useState('');
  
  // Row expansion state
  const [expandedTicketId, setExpandedTicketId] = useState(null);
  
  // Action state
  const [updatingTicketId, setUpdatingTicketId] = useState(null);
  const [updatingUserId, setUpdatingUserId] = useState(null);

  // Fetch all tickets and all users
  const fetchData = async () => {
    setLoading(true);
    setError('');
    try {
      // 1. Fetch tickets queue
      const ticketsRes = await fetch('http://127.0.0.1:8000/tickets/queue', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!ticketsRes.ok) throw new Error('Failed to load incident queue.');
      const ticketsData = await ticketsRes.json();
      setTickets(ticketsData);

      // 2. Fetch all users
      const usersRes = await fetch('http://127.0.0.1:8000/users', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (usersRes.ok) {
        const usersData = await usersRes.json();
        setAllUsers(usersData);
      }
    } catch (err) {
      setError(err.message || 'Error syncing dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [token]);

  // Handle status or technician assignment update
  const handleUpdateTicket = async (ticketId, updatedStatus, updatedTechId) => {
    setUpdatingTicketId(ticketId);
    try {
      const response = await fetch(`http://127.0.0.1:8000/tickets/${ticketId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          status: updatedStatus,
          assigned_technician_id: updatedTechId ? parseInt(updatedTechId, 10) : null
        })
      });

      if (!response.ok) {
        throw new Error('Failed to update incident details.');
      }

      // Refresh tickets list locally
      const updatedTicket = await response.json();
      setTickets(prevTickets => 
        prevTickets.map(t => t.ticket_id === ticketId ? updatedTicket : t)
      );
    } catch (err) {
      alert(err.message || 'Error updating ticket.');
    } finally {
      setUpdatingTicketId(null);
    }
  };

  // Handle promoting/demoting users (role elevation)
  const handleUpdateUserRole = async (targetUserId, newRoleId) => {
    setUpdatingUserId(targetUserId);
    try {
      // API call: PATCH /users/{user_id}/role?new_role_id={role_id}
      // If newRoleId is empty/null, we need to pass a representation, but wait, the endpoint takes an int.
      // Let's verify what roles are supported. In our setup: role 1 (technician), role 2 (IT technician).
      // If demoting to standard user (None), let's see how our backend handles it.
      // Wait, in app/main.py, we have:
      // role = db.query(models.Role).filter(models.Role.role_id == new_role_id).first()
      // if role is None -> raise 400 "Invalid role ID".
      // So the role ID must exist in the roles table.
      // If they want to demote them to a standard user, wait! We don't have a "standard user" role in the roles table (only 1 and 2 exist).
      // Wait, can we pass a role_id that does not exist? No, the backend checks if the role exists in the DB.
      // So they can toggle between:
      // - Technician (Role 1)
      // - IT Technician (Role 2)
      // If we want a standard Employee role, let's see. Does role ID 1 represent a technician? Yes.
      // Can they demote them back to standard employee?
      // Wait! If they demote them, we can modify the backend to allow null/None, or we can just allow toggling between Technician (role 1) and IT Technician (role 2).
      // Let's check: if we allow changing target_user.role_id, how does the backend handle it?
      // In main.py:
      // `target_user.role_id = new_role_id`
      // Wait, in our endpoint:
      // `def upgrade_user_role(target_user_id: int, new_role_id: int, ...)`
      // Since `new_role_id` is an `int`, it must be an integer.
      // If they want to demote a user to employee (which has role_id=None), can they pass a value?
      // Wait! If the database only has roles 1 and 2, they cannot pass a value representing null directly as an int query parameter unless we allow a special value (like `0` or negative) to set `role_id = None`.
      // Let's check if we can add a check in `upgrade_user_role` in `app/main.py`:
      // If `new_role_id == 0`, we set `target_user.role_id = None`!
      // This is an extremely elegant solution! It enables demoting users to standard employees cleanly.
      // Let's check if `main.py` has this. No, right now it doesn't.
      // Let's check if we should add it:
      // Yes! In `app/main.py`'s `upgrade_user_role`:
      // ```python
      // if new_role_id == 0:
      //     target_user.role_id = None
      // else:
      //     role = db.query(models.Role).filter(models.Role.role_id == new_role_id).first()
      //     if role is None:
      //         raise HTTPException(status_code=400, detail="Invalid role ID")
      //     target_user.role_id = new_role_id
      // ```
      // This is incredibly clean and powerful! We will edit `app/main.py` to support this `0` role demotion value.
      
      const response = await fetch(`http://127.0.0.1:8000/users/${targetUserId}/role?new_role_id=${newRoleId}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || 'Failed to modify user role.');
      }

      const updatedUser = await response.json();
      
      // Update local allUsers state
      setAllUsers(prevUsers => 
        prevUsers.map(u => u.user_id === targetUserId ? updatedUser : u)
      );
    } catch (err) {
      alert(err.message || 'Error updating user role.');
    } finally {
      setUpdatingUserId(null);
    }
  };

  // Metrics (on unfiltered active tickets)
  const totalIncidents = tickets.length;
  const criticalIncidents = tickets.filter(t => t.priority?.includes('P1') || t.priority?.includes('Critical')).length;
  const inProgressIncidents = tickets.filter(t => t.status?.toLowerCase() === 'in progress').length;
  const unassignedIncidents = tickets.filter(t => !t.assigned_technician_id).length;

  // Filtered tickets list for Queue
  const filteredTickets = tickets.filter(ticket => {
    const matchesSearch = 
      ticket.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ticket.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (ticket.ticket_id.toString() === searchTerm.trim());
      
    const matchesStatus = statusFilter ? ticket.status?.toLowerCase() === statusFilter.toLowerCase() : true;
    const matchesPriority = priorityFilter ? ticket.priority?.toLowerCase().includes(priorityFilter.toLowerCase()) : true;

    return matchesSearch && matchesStatus && matchesPriority;
  });

  // Filtered users list for Admin Panel
  const filteredUsers = allUsers.filter(u => {
    const matchesSearch = 
      u.first_name.toLowerCase().includes(userSearchTerm.toLowerCase()) ||
      u.last_name.toLowerCase().includes(userSearchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(userSearchTerm.toLowerCase()) ||
      (u.department && u.department.toLowerCase().includes(userSearchTerm.toLowerCase()));
    return matchesSearch;
  });

  // Helpers for badge styles
  const getStatusClass = (status) => {
    const s = status?.toLowerCase();
    if (s === 'open') return 'badge-status-open';
    if (s === 'in progress') return 'badge-status-inprogress';
    if (s === 'resolved') return 'badge-status-resolved';
    return 'badge-status-closed';
  };

  const getPriorityClass = (priority) => {
    const p = priority?.toLowerCase();
    if (p?.includes('critical') || p?.includes('p1')) return 'badge-p1';
    if (p?.includes('high') || p?.includes('p2')) return 'badge-p2';
    if (p?.includes('medium') || p?.includes('p3')) return 'badge-p3';
    return 'badge-p4';
  };

  const getRoleName = (roleId) => {
    if (roleId === 1) return 'Technician';
    if (roleId === 2) return 'Admin';
    return 'Employee';
  };

  // Only technicians list for assignment dropdown
  const techniciansList = allUsers.filter(u => u.role_id === 1 || u.role_id === 2);

  return (
    <main className="container animate-fade-in" style={styles.main}>
      {/* Hero Header */}
      <section className="card-hero" style={styles.hero}>
        <h1>{activeSubTab === 'admin' ? 'OCP Administration Console' : 'OCP IT Command Center'}</h1>
        <p>
          {activeSubTab === 'admin' 
            ? 'Manage user privileges, assign IT support roles, and audit access security logs.' 
            : 'Monitor critical production environments, respond immediately to plant hardware issues, and dispatch resources across mining hubs.'}
        </p>
      </section>

      {/* Sub-tab selection (Visible only to IT Technicians/Managers) */}
      {user.role_id === 2 && (
        <div style={styles.subTabRow}>
          <button 
            onClick={() => setActiveSubTab('queue')}
            style={{
              ...styles.subTabBtn,
              borderBottomColor: activeSubTab === 'queue' ? 'var(--primary-green)' : 'transparent',
              color: activeSubTab === 'queue' ? 'var(--primary-green)' : 'var(--light-slate)',
              fontWeight: activeSubTab === 'queue' ? 700 : 500
            }}
          >
            Incident Queue
          </button>
          <button 
            onClick={() => setActiveSubTab('admin')}
            style={{
              ...styles.subTabBtn,
              borderBottomColor: activeSubTab === 'admin' ? 'var(--primary-green)' : 'transparent',
              color: activeSubTab === 'admin' ? 'var(--primary-green)' : 'var(--light-slate)',
              fontWeight: activeSubTab === 'admin' ? 700 : 500
            }}
          >
            User Administration
          </button>
        </div>
      )}

      {/* Render sub-view based on tab */}
      {activeSubTab === 'admin' && user.role_id === 2 ? (
        /* USER ADMINISTRATION SUB-VIEW */
        <section className="card animate-fade-in" style={styles.tableCard}>
          <div style={styles.toolbar}>
            <div style={styles.searchContainer}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#718096" strokeWidth="2.5" style={styles.searchIcon}>
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                className="form-control"
                placeholder="Search users by name, email or department..."
                style={styles.searchInput}
                value={userSearchTerm}
                onChange={(e) => setUserSearchTerm(e.target.value)}
              />
            </div>
            <button onClick={fetchData} className="btn btn-outline" style={styles.refreshBtn}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
              </svg>
              Sync Users
            </button>
          </div>

          {loading ? (
            <div style={styles.center}>
              <span className="spinner"></span>
              <p style={{ marginTop: '12px' }}>Loading users database...</p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: '80px' }}>ID</th>
                    <th>Full Name</th>
                    <th>Email Address</th>
                    <th>Department</th>
                    <th>Current Privilege Role</th>
                    <th style={{ width: '200px' }}>Modify Authorization</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map(u => {
                    const isSelf = u.user_id === user.user_id;
                    const isUpdating = updatingUserId === u.user_id;

                    return (
                      <tr key={u.user_id}>
                        <td style={{ fontWeight: 700, color: 'var(--primary-green)' }}>#{u.user_id}</td>
                        <td style={{ fontWeight: 600 }}>{u.first_name} {u.last_name}</td>
                        <td>{u.email}</td>
                        <td>
                          <span className="badge badge-status-open" style={{ fontSize: '0.7rem', padding: '2px 8px' }}>
                            {u.department || 'General'}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${u.role_id === 1 || u.role_id === 2 ? 'badge-status-inprogress' : 'badge-status-closed'}`}>
                            {getRoleName(u.role_id)}
                          </span>
                        </td>
                        <td>
                          <select
                            className="form-control"
                            style={{ ...styles.tableSelect, fontSize: '0.8rem' }}
                            value={u.role_id === null || u.role_id === undefined ? '0' : u.role_id.toString()}
                            onChange={(e) => handleUpdateUserRole(u.user_id, parseInt(e.target.value, 10))}
                            disabled={isSelf || isUpdating}
                            title={isSelf ? "You cannot modify your own privilege role" : ""}
                          >
                            <option value="0">Employee (No Privileges)</option>
                            <option value="1">Technician (Support Workspace)</option>
                            <option value="2">Admin (Support & Admin Panel)</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        /* INCIDENT QUEUE SUB-VIEW */
        <>
          {/* Metrics Section */}
          <section className="grid grid-4" style={{ marginBottom: '32px' }}>
            <div className="card metric-card" style={{ borderLeftColor: '#2A2A2A' }}>
              <div className="metric-label">Total Active</div>
              <div className="metric-value">{totalIncidents}</div>
            </div>
            <div className="card metric-card" style={{ borderLeftColor: '#D32F2F' }}>
              <div className="metric-label">P1 - Critical</div>
              <div className="metric-value" style={{ color: '#D32F2F' }}>{criticalIncidents}</div>
            </div>
            <div className="card metric-card" style={{ borderLeftColor: '#B8D433' }}>
              <div className="metric-label">In Progress</div>
              <div className="metric-value">{inProgressIncidents}</div>
            </div>
            <div className="card metric-card" style={{ borderLeftColor: '#ED6C02' }}>
              <div className="metric-label">Unassigned</div>
              <div className="metric-value">{unassignedIncidents}</div>
            </div>
          </section>

          {/* Main Table Card */}
          <section className="card" style={styles.tableCard}>
            <div style={styles.toolbar}>
              <div style={styles.searchContainer}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#718096" strokeWidth="2.5" style={styles.searchIcon}>
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Search by title, description or ticket ID..."
                  style={styles.searchInput}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>

              <div style={styles.filters}>
                <select
                  className="form-control"
                  style={styles.filterSelect}
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value)}
                >
                  <option value="">All Priorities</option>
                  <option value="p1">P1 - Critical</option>
                  <option value="p2">P2 - High</option>
                  <option value="p3">P3 - Medium</option>
                  <option value="p4">P4 - Low</option>
                </select>

                <select
                  className="form-control"
                  style={styles.filterSelect}
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="">All Statuses</option>
                  <option value="open">Open</option>
                  <option value="in progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                </select>

                <button onClick={fetchData} className="btn btn-outline" style={styles.refreshBtn}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
                  </svg>
                  Sync Queue
                </button>
              </div>
            </div>

            {loading ? (
              <div style={styles.center}>
                <span className="spinner"></span>
                <p style={{ marginTop: '12px' }}>Syncing ticket queue...</p>
              </div>
            ) : filteredTickets.length === 0 ? (
              <div style={styles.emptyState}>
                <h3>No incidents match search filters.</h3>
                <p style={{ color: '#666', fontSize: '0.85rem', marginTop: '6px' }}>Try adjusting your search criteria or resetting filters.</p>
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table">
                  <thead>
                    <tr>
                      <th style={{ width: '80px' }}>ID</th>
                      <th>Incident Title</th>
                      <th style={{ width: '130px' }}>Priority</th>
                      <th style={{ width: '150px' }}>Assigned To</th>
                      <th style={{ width: '160px' }}>Status</th>
                      <th style={{ width: '100px' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTickets.map(ticket => {
                      const isExpanded = expandedTicketId === ticket.ticket_id;
                      const isUpdating = updatingTicketId === ticket.ticket_id;
                      const assignedTech = techniciansList.find(u => u.user_id === ticket.assigned_technician_id);

                      return (
                        <React.Fragment key={ticket.ticket_id}>
                          <tr style={{ cursor: 'pointer' }} onClick={() => setExpandedTicketId(isExpanded ? null : ticket.ticket_id)}>
                            <td style={{ fontWeight: 700, color: '#18933C' }}>#{ticket.ticket_id}</td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <div style={styles.tableTitleText}>{ticket.title}</div>
                                {ticket.ai_escalated && (
                                  <span className="badge badge-p1" style={{ fontSize: '0.65rem', padding: '2px 8px', backgroundColor: '#D32F2F', color: '#FFF', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    🤖 AI Escalated
                                  </span>
                                )}
                              </div>
                              <div style={styles.tableSubtitleText}>
                                Reported by user #{ticket.requester_id || 'System'}
                              </div>
                            </td>
                            <td>
                              <span className={`badge ${getPriorityClass(ticket.priority)}`}>
                                {ticket.priority?.split(' ')[0] || ticket.priority || 'P4'}
                              </span>
                            </td>
                            <td onClick={(e) => e.stopPropagation()}>
                              <select
                                className="form-control"
                                style={styles.tableSelect}
                                value={ticket.assigned_technician_id || ''}
                                onChange={(e) => handleUpdateTicket(ticket.ticket_id, ticket.status, e.target.value)}
                                disabled={isUpdating}
                              >
                                <option value="">Unassigned</option>
                                {techniciansList.map(tech => (
                                  <option key={tech.user_id} value={tech.user_id}>
                                    {tech.first_name} {tech.last_name} ({tech.department || 'IT'})
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td onClick={(e) => e.stopPropagation()}>
                              <select
                                className="form-control"
                                style={{ 
                                  ...styles.tableSelect, 
                                  fontWeight: 700, 
                                  color: ticket.status?.toLowerCase() === 'open' ? 'var(--status-open-text)' :
                                         ticket.status?.toLowerCase() === 'in progress' ? 'var(--status-progress-text)' : 'var(--status-resolved-text)'
                                }}
                                value={ticket.status || 'Open'}
                                onChange={(e) => handleUpdateTicket(ticket.ticket_id, e.target.value, ticket.assigned_technician_id)}
                                disabled={isUpdating}
                              >
                                <option value="Open">Open</option>
                                <option value="in progress">In Progress</option>
                                <option value="Resolved">Resolved</option>
                                <option value="Closed">Closed</option>
                              </select>
                            </td>
                            <td>
                              <button 
                                className="btn btn-outline" 
                                style={styles.tableActionBtn}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleUpdateTicket(ticket.ticket_id, ticket.status, user.user_id);
                                }}
                                disabled={ticket.assigned_technician_id === user.user_id || isUpdating}
                              >
                                Claim
                              </button>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr>
                              <td colSpan="6" style={styles.expandedCell}>
                                <div style={styles.expandedContainer} className="animate-fade-in">
                                   {ticket.ai_escalated && (
                                     <div style={{ marginBottom: '16px' }}>
                                       <span className="badge badge-p1" style={{ fontSize: '0.8rem', padding: '6px 12px', backgroundColor: '#D32F2F', color: '#FFF', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                         🤖 AI Escalated: High Frustration Detected
                                       </span>
                                     </div>
                                   )}
                                   <h4 style={styles.expandedLabel}>Description:</h4>
                                   <p style={styles.expandedText}>{ticket.description}</p>
                                   
                                   {ticket.attachment_url && (
                                     <div style={{ marginBottom: '20px' }}>
                                       <h4 style={styles.expandedLabel}>Attachment:</h4>
                                       <a href={ticket.attachment_url} target="_blank" rel="noopener noreferrer" title="View full screen">
                                         <img
                                           src={ticket.attachment_url}
                                           alt="Incident attachment screenshot"
                                           style={{ maxWidth: '100%', maxHeight: '300px', borderRadius: '8px', border: '1px solid #CBD5E0', cursor: 'pointer', transition: 'transform 0.2s' }}
                                           onMouseOver={(e) => e.currentTarget.style.transform = 'scale(1.02)'}
                                           onMouseOut={(e) => e.currentTarget.style.transform = 'scale(1.0)'}
                                         />
                                       </a>
                                     </div>
                                   )}
                                   
                                   <div style={styles.detailsMetaGrid}>
                                    <div>
                                      <strong>Created At:</strong> {ticket.created_at ? new Date(ticket.created_at).toLocaleString() : 'N/A'}
                                    </div>
                                    <div>
                                      <strong>Last Update:</strong> {ticket.updated_at ? new Date(ticket.updated_at).toLocaleString() : 'N/A'}
                                    </div>
                                    <div>
                                      <strong>Assigned Tech:</strong> {assignedTech ? `${assignedTech.first_name} ${assignedTech.last_name} (${assignedTech.email})` : 'None'}
                                    </div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}

const styles = {
  main: {
    paddingTop: '20px',
  },
  hero: {
    backgroundImage: 'linear-gradient(rgba(42, 42, 42, 0.85), rgba(24, 147, 60, 0.9)), url("https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80")',
  },
  subTabRow: {
    display: 'flex',
    borderBottom: '2px solid #E2E8F0',
    gap: '24px',
    marginBottom: '24px',
  },
  subTabBtn: {
    background: 'none',
    border: 'none',
    borderBottom: '3px solid transparent',
    padding: '12px 6px',
    fontSize: '0.9rem',
    cursor: 'pointer',
    fontFamily: 'inherit',
    transition: 'all 0.25s ease',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  tableCard: {
    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.02), 0 2px 4px -1px rgba(0, 0, 0, 0.01)',
    padding: '20px',
  },
  toolbar: {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '16px',
    marginBottom: '20px',
  },
  searchContainer: {
    position: 'relative',
    flex: '1 1 300px',
  },
  searchIcon: {
    position: 'absolute',
    left: '12px',
    top: '50%',
    transform: 'translateY(-50%)',
  },
  searchInput: {
    paddingLeft: '40px',
  },
  filters: {
    display: 'flex',
    gap: '12px',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  filterSelect: {
    width: '160px',
    padding: '10px 14px',
    fontSize: '0.85rem',
  },
  refreshBtn: {
    padding: '10px 16px',
    fontSize: '0.85rem',
    textTransform: 'none',
  },
  center: {
    textAlign: 'center',
    padding: '60px',
  },
  emptyState: {
    textAlign: 'center',
    padding: '60px 20px',
    border: '2px dashed #E2E8F0',
    borderRadius: '8px',
  },
  tableTitleText: {
    fontWeight: 700,
    color: '#2A2A2A',
    fontSize: '0.9rem',
  },
  tableSubtitleText: {
    fontSize: '0.75rem',
    color: '#718096',
    marginTop: '2px',
  },
  tableSelect: {
    padding: '6px 12px',
    fontSize: '0.85rem',
    borderRadius: '4px',
  },
  tableActionBtn: {
    padding: '6px 12px',
    fontSize: '0.75rem',
    width: '100%',
  },
  expandedCell: {
    backgroundColor: '#F8FAFC',
    borderTop: 'none',
    padding: '0 24px 24px 24px',
  },
  expandedContainer: {
    paddingTop: '20px',
    borderTop: '1px solid #E2E8F0',
    textAlign: 'left',
  },
  expandedLabel: {
    fontSize: '0.8rem',
    fontWeight: 700,
    color: '#4A5568',
    textTransform: 'uppercase',
    marginBottom: '8px',
  },
  expandedText: {
    fontSize: '0.85rem',
    color: '#2D3748',
    lineHeight: 1.5,
    whiteSpace: 'pre-wrap',
    marginBottom: '16px',
  },
  detailsMetaGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
    gap: '12px',
    fontSize: '0.75rem',
    color: '#718096',
    backgroundColor: '#FFFFFF',
    padding: '12px',
    borderRadius: '6px',
    border: '1px solid #E2E8F0',
  },
};
