import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { createApi } from '../api.js';
import { isAdmin, getRoleName } from '../constants/roles.js';

const PAGE_SIZE = 25;

const getStatusClass = (status = '') => {
  const s = status.toLowerCase();
  if (s === 'open')        return 'badge-status-open';
  if (s === 'in progress') return 'badge-status-inprogress';
  if (s === 'resolved')    return 'badge-status-resolved';
  return 'badge-status-closed';
};

const getPriorityClass = (priority = '') => {
  const p = priority.toLowerCase();
  if (p.includes('p1') || p.includes('critical')) return 'badge-p1';
  if (p.includes('p2') || p.includes('high'))     return 'badge-p2';
  if (p.includes('p3') || p.includes('medium'))   return 'badge-p3';
  return 'badge-p4';
};

export default function TechnicianDashboard({ user, token }) {
  const { t } = useTranslation();
  const api = createApi(token);

  const [tickets,       setTickets]       = useState([]);
  const [allUsers,      setAllUsers]      = useState([]);
  const [loading,       setLoading]       = useState(false);
  const [queueError,    setQueueError]    = useState('');
  const [actionError,   setActionError]   = useState('');
  const [activeSubTab,  setActiveSubTab]  = useState('queue');

  const [page,    setPage]    = useState(0);
  const [hasMore, setHasMore] = useState(true);

  const [searchTerm,     setSearchTerm]     = useState('');
  const [statusFilter,   setStatusFilter]   = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  const [userSearchTerm, setUserSearchTerm] = useState('');
  const [updatingUserId, setUpdatingUserId] = useState(null);
  const [adminError,     setAdminError]     = useState('');

  const [expandedId,      setExpandedId]      = useState(null);
  const [updatingId,      setUpdatingId]      = useState(null);
  const [comments,        setComments]        = useState({});
  const [commentText,     setCommentText]     = useState('');
  const [commentInternal, setCommentInternal] = useState(false);
  const [postingComment,  setPostingComment]  = useState(false);

  // ── Data fetching ──────────────────────────────────────────────────────────

  const fetchTickets = async (pageNum = 0) => {
    setLoading(true);
    setQueueError('');
    try {
      const skip = pageNum * PAGE_SIZE;
      const res = await api.get(`/tickets/queue?skip=${skip}&limit=${PAGE_SIZE}`);
      if (!res.ok) throw new Error('Failed to load incident queue.');
      const data = await res.json();
      setTickets(prev => pageNum === 0 ? data : [...prev, ...data]);
      setHasMore(data.length === PAGE_SIZE);
      setPage(pageNum);
    } catch (err) {
      setQueueError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      const res = await api.get('/users');
      if (res.ok) setAllUsers(await res.json());
    } catch { /* non-critical */ }
  };

  useEffect(() => {
    fetchTickets(0);
    fetchUsers();
  }, [token]);

  // ── Ticket actions ─────────────────────────────────────────────────────────

  const handleUpdateTicket = async (ticketId, newStatus, newTechId) => {
    setUpdatingId(ticketId);
    setActionError('');
    try {
      const res = await api.patch(`/tickets/${ticketId}`, {
        status: newStatus,
        assigned_technician_id: newTechId ? parseInt(newTechId, 10) : null,
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.detail || 'Failed to update incident.');
      }
      const updated = await res.json();
      setTickets(prev => prev.map(t => t.ticket_id === ticketId ? updated : t));
    } catch (err) {
      setActionError(err.message);
      setTimeout(() => setActionError(''), 7000);
    } finally {
      setUpdatingId(null);
    }
  };

  // ── User role management ───────────────────────────────────────────────────

  const handleUpdateUserRole = async (targetUserId, newRoleId) => {
    setUpdatingUserId(targetUserId);
    setAdminError('');
    try {
      const res = await api.patch(`/users/${targetUserId}/role?new_role_id=${newRoleId}`, null);
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.detail || 'Failed to modify user role.');
      }
      const updated = await res.json();
      setAllUsers(prev => prev.map(u => u.user_id === targetUserId ? updated : u));
    } catch (err) {
      setAdminError(err.message);
      setTimeout(() => setAdminError(''), 7000);
    } finally {
      setUpdatingUserId(null);
    }
  };

  // ── Comments ───────────────────────────────────────────────────────────────

  const loadComments = async (ticketId) => {
    if (comments[ticketId]) return;
    try {
      const res = await api.get(`/tickets/${ticketId}/comments`);
      if (res.ok) {
        const data = await res.json();
        setComments(prev => ({ ...prev, [ticketId]: data }));
      }
    } catch { /* non-critical */ }
  };

  const handleExpand = (ticketId) => {
    if (expandedId === ticketId) {
      setExpandedId(null);
    } else {
      setExpandedId(ticketId);
      setCommentText('');
      setCommentInternal(false);
      loadComments(ticketId);
    }
  };

  const handlePostComment = async (ticketId) => {
    if (!commentText.trim()) return;
    setPostingComment(true);
    try {
      const res = await api.post(`/tickets/${ticketId}/comments`, {
        comment_text: commentText.trim(),
        is_internal_only: commentInternal,
      });
      if (res.ok) {
        const newComment = await res.json();
        setComments(prev => ({ ...prev, [ticketId]: [...(prev[ticketId] ?? []), newComment] }));
        setCommentText('');
        setCommentInternal(false);
      }
    } catch { /* non-critical */ }
    setPostingComment(false);
  };

  // ── Derived data ───────────────────────────────────────────────────────────

  const techniciansList = allUsers.filter(u => u.role_id === 1 || u.role_id === 2);

  const filteredTickets = tickets.filter(t => {
    const term = searchTerm.toLowerCase();
    const matchSearch = !term ||
      t.title.toLowerCase().includes(term) ||
      t.description.toLowerCase().includes(term) ||
      t.ticket_id.toString() === searchTerm.trim();
    const matchStatus   = !statusFilter   || t.status?.toLowerCase() === statusFilter.toLowerCase();
    const matchPriority = !priorityFilter || t.priority?.toLowerCase().includes(priorityFilter.toLowerCase());
    return matchSearch && matchStatus && matchPriority;
  });

  const filteredUsers = allUsers.filter(u => {
    const term = userSearchTerm.toLowerCase();
    return !term ||
      u.first_name.toLowerCase().includes(term) ||
      u.last_name.toLowerCase().includes(term)  ||
      u.email.toLowerCase().includes(term)      ||
      (u.department || '').toLowerCase().includes(term);
  });

  const totalActive     = tickets.length;
  const criticalCount   = tickets.filter(t => t.priority?.toLowerCase().includes('p1') || t.priority?.toLowerCase().includes('critical')).length;
  const inProgressCount = tickets.filter(t => t.status?.toLowerCase() === 'in progress').length;
  const unassignedCount = tickets.filter(t => !t.assigned_technician_id).length;

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <main className="container animate-fade-in" style={{ paddingTop: '20px' }}>
      <section className="card-hero" style={styles.hero}>
        <h1>{activeSubTab === 'admin' ? t('technician.adminConsole') : t('technician.commandCenter')}</h1>
        <p>
          {activeSubTab === 'admin'
            ? t('technician.adminConsoleSubtitle')
            : t('technician.commandCenterSubtitle')}
        </p>
      </section>

      {isAdmin(user) && (
        <div style={styles.subTabRow}>
          {[['queue', t('technician.incidentQueue')], ['admin', t('technician.userAdministration')]].map(([id, label]) => (
            <button key={id} data-tour={id === 'admin' ? 'subtab-users' : undefined} onClick={() => setActiveSubTab(id)} style={{
              ...styles.subTabBtn,
              borderBottomColor: activeSubTab === id ? 'var(--primary-green)' : 'transparent',
              color:      activeSubTab === id ? 'var(--primary-green)' : 'var(--light-slate)',
              fontWeight: activeSubTab === id ? 700 : 500,
            }}>
              {label}
            </button>
          ))}
        </div>
      )}

      {/* ── USER ADMINISTRATION ── */}
      {activeSubTab === 'admin' && isAdmin(user) ? (
        <section className="card animate-fade-in" style={{ padding: '20px' }}>
          {adminError && <div style={styles.alertError}>{adminError}</div>}

          <div style={styles.toolbar}>
            <div style={styles.searchContainer}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#718096" strokeWidth="2.5" style={styles.searchIcon}>
                <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input type="text" className="form-control" style={{ paddingLeft: '40px' }}
                placeholder={t('technician.searchUsers')}
                value={userSearchTerm} onChange={e => setUserSearchTerm(e.target.value)} />
            </div>
            <button onClick={fetchUsers} className="btn btn-outline" style={styles.refreshBtn}>
              {t('technician.syncUsers')}
            </button>
          </div>

          <div className="table-responsive">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: 80 }}>{t('technician.id')}</th>
                  <th>{t('technician.fullName')}</th>
                  <th>{t('technician.email')}</th>
                  <th>{t('technician.department')}</th>
                  <th>{t('technician.currentRole')}</th>
                  <th style={{ width: 210 }}>{t('technician.changeRole')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map(u => {
                  const isSelf     = u.user_id === user.user_id;
                  const isUpdating = updatingUserId === u.user_id;
                  return (
                    <tr key={u.user_id}>
                      <td style={{ fontWeight: 700, color: 'var(--primary-green)' }}>#{u.user_id}</td>
                      <td style={{ fontWeight: 600 }}>{u.first_name} {u.last_name}</td>
                      <td>{u.email}</td>
                      <td>
                        <span className="badge badge-status-open" style={{ fontSize: '0.7rem', padding: '2px 8px' }}>
                          {u.department || t('technician.general')}
                        </span>
                      </td>
                      <td>
                        <span className={`badge ${u.role_id ? 'badge-status-inprogress' : 'badge-status-closed'}`}>
                          {getRoleName(u.role_id)}
                        </span>
                      </td>
                      <td>
                        <select className="form-control" style={{ fontSize: '0.8rem', padding: '6px 12px' }}
                          value={u.role_id === null || u.role_id === undefined ? '0' : u.role_id.toString()}
                          onChange={e => handleUpdateUserRole(u.user_id, parseInt(e.target.value, 10))}
                          disabled={isSelf || isUpdating}
                          title={isSelf ? t('technician.cannotChangeSelf') : ''}>
                          <option value="0">{t('technician.roleEmployee')}</option>
                          <option value="1">{t('technician.roleTechnician')}</option>
                          <option value="2">{t('technician.roleAdmin')}</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

      ) : (
        /* ── INCIDENT QUEUE ── */
        <>
          <section className="grid grid-4" style={{ marginBottom: '32px' }} data-tour="ticket-metrics">
            {[
              { label: t('technician.totalActive'),  value: totalActive,     color: '#2A2A2A' },
              { label: t('technician.p1Critical'),   value: criticalCount,   color: '#D32F2F' },
              { label: t('technician.inProgress'),   value: inProgressCount, color: '#B8D433' },
              { label: t('technician.unassigned'),   value: unassignedCount, color: '#ED6C02' },
            ].map(m => (
              <div key={m.label} className="card metric-card" style={{ borderLeftColor: m.color }}>
                <div className="metric-label">{m.label}</div>
                <div className="metric-value" style={{ color: m.color === '#2A2A2A' ? undefined : m.color }}>{m.value}</div>
              </div>
            ))}
          </section>

          {(queueError || actionError) && (
            <div style={{ ...styles.alertError, marginBottom: '16px' }}>
              {queueError || actionError}
            </div>
          )}

          <section className="card" style={{ padding: '20px' }} data-tour="ticket-search">
            <div style={styles.toolbar}>
              <div style={styles.searchContainer}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#718096" strokeWidth="2.5" style={styles.searchIcon}>
                  <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input type="text" className="form-control" style={{ paddingLeft: '40px' }}
                  placeholder={t('technician.searchTickets')}
                  value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
              </div>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                <select className="form-control" style={styles.filterSelect}
                  value={priorityFilter} onChange={e => setPriorityFilter(e.target.value)}>
                  <option value="">{t('technician.allPriorities')}</option>
                  <option value="p1">{t('technician.p1Option')}</option>
                  <option value="p2">{t('technician.p2Option')}</option>
                  <option value="p3">{t('technician.p3Option')}</option>
                  <option value="p4">{t('technician.p4Option')}</option>
                </select>
                {/* Status filter values are English — matched against ticket.status from backend */}
                <select className="form-control" style={styles.filterSelect}
                  value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                  <option value="">{t('technician.allStatuses')}</option>
                  <option value="open">{t('technician.statusOpen')}</option>
                  <option value="in progress">{t('technician.statusInProgress')}</option>
                  <option value="resolved">{t('technician.statusResolved')}</option>
                </select>
                <button onClick={() => fetchTickets(0)} className="btn btn-outline" style={styles.refreshBtn}>
                  ↻ &nbsp;{t('technician.syncQueue')}
                </button>
              </div>
            </div>

            {loading && page === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px', color: '#555' }}>{t('technician.syncingQueue')}</div>
            ) : filteredTickets.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', border: '2px dashed #E2E8F0', borderRadius: '8px' }}>
                <h3>{t('technician.noIncidentsMatch')}</h3>
                <p style={{ color: '#666', fontSize: '0.85rem', marginTop: '6px' }}>{t('technician.adjustFilters')}</p>
              </div>
            ) : (
              <>
                <div className="table-responsive" data-tour="ticket-table">
                  <table className="table">
                    <thead>
                      <tr>
                        <th style={{ width: 80 }}>{t('technician.id')}</th>
                        <th>{t('technician.incidentTitle')}</th>
                        <th style={{ width: 130 }}>{t('technician.priority')}</th>
                        <th style={{ width: 150 }}>{t('technician.assignedTo')}</th>
                        <th style={{ width: 160 }}>{t('technician.status')}</th>
                        <th style={{ width: 100 }}>{t('technician.actions')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTickets.map(ticket => {
                        const isExpanded  = expandedId === ticket.ticket_id;
                        const isUpdating  = updatingId === ticket.ticket_id;
                        const assignedTech = techniciansList.find(u => u.user_id === ticket.assigned_technician_id);
                        const ticketComments = comments[ticket.ticket_id] ?? [];

                        return (
                          <React.Fragment key={ticket.ticket_id}>
                            <tr style={{ cursor: 'pointer' }} onClick={() => handleExpand(ticket.ticket_id)}>
                              <td style={{ fontWeight: 700, color: '#18933C' }}>#{ticket.ticket_id}</td>
                              <td>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                  <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>{ticket.title}</span>
                                  {ticket.ai_escalated && (
                                    <span className="badge badge-p1" style={{ fontSize: '0.65rem', padding: '2px 8px', backgroundColor: '#D32F2F', color: '#FFF' }}>
                                      {t('technician.aiEscalated')}
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: '0.75rem', color: '#718096', marginTop: '2px' }}>
                                  {t('technician.reportedByUser', { id: ticket.requester_id || 'System' })}
                                </div>
                              </td>
                              <td>
                                <span className={`badge ${getPriorityClass(ticket.priority)}`}>
                                  {ticket.priority?.split(' ')[0] || 'P4'}
                                </span>
                              </td>
                              <td onClick={e => e.stopPropagation()}>
                                {/* Option values are user IDs — no translation needed */}
                                <select className="form-control" style={styles.tableSelect}
                                  value={ticket.assigned_technician_id || ''}
                                  onChange={e => handleUpdateTicket(ticket.ticket_id, ticket.status, e.target.value)}
                                  disabled={isUpdating}>
                                  <option value="">{t('technician.unassignedOption')}</option>
                                  {techniciansList.map(tech => (
                                    <option key={tech.user_id} value={tech.user_id}>
                                      {tech.first_name} {tech.last_name}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td onClick={e => e.stopPropagation()}>
                                {/* Values sent to backend must remain in English */}
                                <select className="form-control" style={styles.tableSelect}
                                  value={ticket.status || 'Open'}
                                  onChange={e => handleUpdateTicket(ticket.ticket_id, e.target.value, ticket.assigned_technician_id)}
                                  disabled={isUpdating}>
                                  <option value="Open">{t('technician.statusOpen')}</option>
                                  <option value="In Progress">{t('technician.statusInProgress')}</option>
                                  <option value="Resolved">{t('technician.statusResolved')}</option>
                                  <option value="Closed">{t('technician.statusClosed')}</option>
                                </select>
                              </td>
                              <td>
                                <button className="btn btn-outline" style={{ padding: '6px 12px', fontSize: '0.75rem', width: '100%' }}
                                  onClick={e => { e.stopPropagation(); handleUpdateTicket(ticket.ticket_id, ticket.status, user.user_id); }}
                                  disabled={ticket.assigned_technician_id === user.user_id || isUpdating}>
                                  {t('technician.claim')}
                                </button>
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr>
                                <td colSpan="6" style={{ backgroundColor: '#F8FAFC', borderTop: 'none', padding: '0 24px 24px' }}>
                                  <div style={{ paddingTop: '20px', borderTop: '1px solid #E2E8F0' }} className="animate-fade-in">
                                    {ticket.ai_escalated && (
                                      <div style={{ marginBottom: '14px' }}>
                                        <span className="badge badge-p1" style={{ fontSize: '0.8rem', padding: '6px 12px', backgroundColor: '#D32F2F', color: '#FFF' }}>
                                          {t('technician.aiEscalatedFull')}
                                        </span>
                                      </div>
                                    )}

                                    <h4 style={styles.expandedLabel}>{t('technician.description')}</h4>
                                    <p style={{ fontSize: '0.85rem', color: '#2D3748', lineHeight: 1.6, whiteSpace: 'pre-wrap', marginBottom: '16px' }}>
                                      {ticket.description}
                                    </p>

                                    {ticket.attachment_url && (
                                      <div style={{ marginBottom: '20px' }}>
                                        <h4 style={styles.expandedLabel}>{t('technician.attachment')}</h4>
                                        <a href={ticket.attachment_url} target="_blank" rel="noopener noreferrer">
                                          <img src={ticket.attachment_url} alt="Attachment" style={{ maxWidth: '100%', maxHeight: '300px', borderRadius: '8px', border: '1px solid #CBD5E0', cursor: 'pointer' }} />
                                        </a>
                                      </div>
                                    )}

                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', fontSize: '0.75rem', color: '#718096', backgroundColor: '#FFFFFF', padding: '12px', borderRadius: '6px', border: '1px solid #E2E8F0', marginBottom: '20px' }}>
                                      <div><strong>{t('technician.created')}</strong> {ticket.created_at ? new Date(ticket.created_at).toLocaleString() : t('technician.na')}</div>
                                      <div><strong>{t('technician.lastUpdate')}</strong> {ticket.updated_at ? new Date(ticket.updated_at).toLocaleString() : t('technician.na')}</div>
                                      <div><strong>{t('technician.assignedToLabel')}</strong> {assignedTech ? `${assignedTech.first_name} ${assignedTech.last_name}` : t('technician.unassigned')}</div>
                                    </div>

                                    {/* ── Comments panel ── */}
                                    <h4 style={styles.expandedLabel}>
                                      {t('technician.commentsNotes')}
                                      {ticketComments.length > 0 && ` (${ticketComments.length})`}
                                    </h4>

                                    {ticketComments.length === 0 ? (
                                      <p style={{ fontSize: '0.82rem', color: '#94A3B8', fontStyle: 'italic', marginBottom: '12px' }}>{t('technician.noComments')}</p>
                                    ) : (
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
                                        {ticketComments.map(c => (
                                          <div key={c.comment_id} style={{
                                            ...styles.commentBubble,
                                            borderLeft: c.is_internal_only ? '3px solid #B06000' : '3px solid #E2E8F0',
                                            backgroundColor: c.is_internal_only ? '#FFFBEB' : '#F8FAFC',
                                          }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: c.is_internal_only ? '#B06000' : '#64748B', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                                                {c.is_internal_only ? t('technician.internalNote') : t('technician.comment')}
                                              </span>
                                              <span style={{ fontSize: '0.72rem', color: '#94A3B8' }}>
                                                {c.created_at ? new Date(c.created_at).toLocaleString() : ''}
                                              </span>
                                            </div>
                                            <p style={{ fontSize: '0.85rem', color: '#334155', margin: 0, lineHeight: 1.5 }}>{c.comment_text}</p>
                                          </div>
                                        ))}
                                      </div>
                                    )}

                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
                                      <div style={{ flex: 1 }}>
                                        <input type="text" className="form-control"
                                          placeholder={commentInternal ? t('technician.internalPlaceholder') : t('technician.replyPlaceholder')}
                                          value={commentText}
                                          onChange={e => setCommentText(e.target.value)}
                                          onKeyDown={e => e.key === 'Enter' && !postingComment && handlePostComment(ticket.ticket_id)}
                                          style={{ fontSize: '0.85rem', padding: '8px 12px', borderColor: commentInternal ? '#D97706' : undefined }}
                                          disabled={postingComment} />
                                      </div>
                                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: '#64748B', cursor: 'pointer', whiteSpace: 'nowrap', paddingBottom: '2px' }}>
                                        <input type="checkbox" checked={commentInternal} onChange={e => setCommentInternal(e.target.checked)} />
                                        {t('technician.internalOnly')}
                                      </label>
                                      <button className="btn btn-primary" style={{ padding: '8px 16px', fontSize: '0.8rem', flexShrink: 0 }}
                                        onClick={() => handlePostComment(ticket.ticket_id)}
                                        disabled={postingComment || !commentText.trim()}>
                                        {t('technician.post')}
                                      </button>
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

                {hasMore && (
                  <div style={{ textAlign: 'center', paddingTop: '16px' }}>
                    <button className="btn btn-outline" onClick={() => fetchTickets(page + 1)} disabled={loading}>
                      {loading ? t('technician.loading') : t('technician.loadMore', { count: tickets.length })}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </>
      )}
    </main>
  );
}

const styles = {
  hero: {
    backgroundImage: 'linear-gradient(rgba(42,42,42,0.85), rgba(24,147,60,0.9)), url("https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80")',
  },
  subTabRow: {
    display: 'flex', borderBottom: '2px solid #E2E8F0',
    gap: '24px', marginBottom: '24px',
  },
  subTabBtn: {
    background: 'none', border: 'none', borderBottom: '3px solid transparent',
    padding: '12px 6px', fontSize: '0.9rem', cursor: 'pointer',
    fontFamily: 'inherit', transition: 'all 0.25s ease',
    textTransform: 'uppercase', letterSpacing: '0.5px',
  },
  toolbar: {
    display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between',
    alignItems: 'center', gap: '16px', marginBottom: '20px',
  },
  searchContainer: { position: 'relative', flex: '1 1 300px' },
  searchIcon: { position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' },
  filterSelect: { width: '160px', padding: '10px 14px', fontSize: '0.85rem' },
  refreshBtn: { padding: '10px 16px', fontSize: '0.85rem', textTransform: 'none' },
  tableSelect: { padding: '6px 12px', fontSize: '0.85rem', borderRadius: '4px' },
  expandedLabel: {
    fontSize: '0.78rem', fontWeight: 700, color: '#4A5568',
    textTransform: 'uppercase', marginBottom: '8px', letterSpacing: '0.4px',
  },
  commentBubble: {
    borderRadius: '8px', padding: '10px 14px',
    border: '1px solid #E2E8F0',
  },
  alertError: {
    backgroundColor: '#FCE8E6', borderLeft: '4px solid #C5221F', color: '#C5221F',
    padding: '12px 16px', borderRadius: '4px', marginBottom: '16px',
    fontSize: '0.85rem', fontWeight: 500,
  },
};
