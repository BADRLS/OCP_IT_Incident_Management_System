import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { createApi } from '../api.js';

const PRIORITY_MAP = [
  { impact: 'Whole Company',  urgency: 'Cannot Work',           code: 'P1', label: 'P1 - Critical', cls: 'badge-p1' },
  { impact: 'My Department',  urgency: 'Cannot Work',           code: 'P2', label: 'P2 - High',     cls: 'badge-p2' },
  { impact: 'Whole Company',  urgency: 'Can Work but Impaired', code: 'P2', label: 'P2 - High',     cls: 'badge-p2' },
  { impact: 'Just Me',        urgency: 'Cannot Work',           code: 'P3', label: 'P3 - Medium',   cls: 'badge-p3' },
  { impact: 'My Department',  urgency: 'Can Work but Impaired', code: 'P3', label: 'P3 - Medium',   cls: 'badge-p3' },
];
const DEFAULT_PRIORITY = { code: 'P4', label: 'P4 - Low', cls: 'badge-p4' };

const estimatePriority = (impact, urgency) =>
  PRIORITY_MAP.find(r => r.impact === impact && r.urgency === urgency) ?? DEFAULT_PRIORITY;

const getPriorityClass = (priority = '') => {
  const p = priority.toLowerCase();
  if (p.includes('p1') || p.includes('critical')) return 'badge-p1';
  if (p.includes('p2') || p.includes('high'))     return 'badge-p2';
  if (p.includes('p3') || p.includes('medium'))   return 'badge-p3';
  return 'badge-p4';
};

const getStatusClass = (status = '') => {
  const s = status.toLowerCase();
  if (s === 'open')        return 'badge-status-open';
  if (s === 'in progress') return 'badge-status-inprogress';
  if (s === 'resolved')    return 'badge-status-resolved';
  return 'badge-status-closed';
};

export default function RequesterDashboard({ user, token }) {
  const { t } = useTranslation();
  const api = createApi(token);

  const [tickets,      setTickets]      = useState([]);
  const [technicians,  setTechnicians]  = useState([]);
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState('');

  const [title,       setTitle]       = useState('');
  const [description, setDescription] = useState('');
  const [impact,      setImpact]      = useState('Just Me');
  const [urgency,     setUrgency]     = useState('Can Work but Impaired');
  const [screenshot,  setScreenshot]  = useState(null);
  const [previewUrl,  setPreviewUrl]  = useState('');
  const [fileKey,     setFileKey]     = useState(Date.now());
  const [submitError,   setSubmitError]   = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');
  const [submitting,    setSubmitting]    = useState(false);

  const [expandedId,      setExpandedId]      = useState(null);
  const [comments,        setComments]        = useState({});
  const [commentText,     setCommentText]     = useState('');
  const [postingComment,  setPostingComment]  = useState(false);

  useEffect(() => {
    if (!screenshot) { setPreviewUrl(''); return; }
    const url = URL.createObjectURL(screenshot);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [screenshot]);

  const fetchTickets = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/tickets/my');
      if (!res.ok) throw new Error('Failed to load your tickets.');
      setTickets(await res.json());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchTechnicians = async () => {
    try {
      const res = await api.get('/users/technicians');
      if (res.ok) setTechnicians(await res.json());
    } catch { /* non-critical */ }
  };

  useEffect(() => {
    fetchTickets();
    fetchTechnicians();
  }, [token]);

  const getTechName = (techId) => {
    if (!techId) return t('requester.unassigned');
    const tech = technicians.find(t => t.user_id === techId);
    return tech ? `${tech.first_name} ${tech.last_name}` : `Technician #${techId}`;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      setSubmitError(t('requester.fillTitleDesc'));
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    setSubmitSuccess('');
    try {
      // impact and urgency values are sent in English — the backend expects these exact strings
      const res = await api.post('/tickets', { title: title.trim(), description: description.trim(), impact, urgency });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Could not submit your incident.');

      if (screenshot) {
        const form = new FormData();
        form.append('file', screenshot);
        const upRes = await api.postForm(`/tickets/${data.ticket_id}/screenshot`, form);
        if (!upRes.ok) {
          const upData = await upRes.json();
          throw new Error(upData.detail || 'Ticket submitted but screenshot upload failed.');
        }
      }

      setSubmitSuccess(t('requester.submitSuccess'));
      setTitle(''); setDescription('');
      setImpact('Just Me'); setUrgency('Can Work but Impaired');
      setScreenshot(null); setFileKey(Date.now());
      fetchTickets();
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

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
      loadComments(ticketId);
    }
  };

  const handlePostComment = async (ticketId) => {
    if (!commentText.trim()) return;
    setPostingComment(true);
    try {
      const res = await api.post(`/tickets/${ticketId}/comments`, {
        comment_text: commentText.trim(),
        is_internal_only: false,
      });
      if (res.ok) {
        const newComment = await res.json();
        setComments(prev => ({ ...prev, [ticketId]: [...(prev[ticketId] ?? []), newComment] }));
        setCommentText('');
      }
    } catch { /* non-critical */ }
    setPostingComment(false);
  };

  const openCount     = tickets.filter(t => t.status === 'Open').length;
  const progressCount = tickets.filter(t => t.status?.toLowerCase() === 'in progress').length;
  const resolvedCount = tickets.filter(t => t.status?.toLowerCase() === 'resolved').length;
  const estimated     = estimatePriority(impact, urgency);

  return (
    <main className="container animate-fade-in" style={styles.main}>
      <section className="card-hero" style={styles.hero}>
        <h1>{t('requester.heroTitle')}</h1>
        <p>{t('requester.heroSubtitle')}</p>
      </section>

      {/* Metrics */}
      <section className="grid grid-3" style={{ marginBottom: '32px' }}>
        <div className="card metric-card" style={{ borderLeftColor: '#18933C' }}>
          <div className="metric-label">{t('requester.myOpenTickets')}</div>
          <div className="metric-value">{openCount}</div>
        </div>
        <div className="card metric-card" style={{ borderLeftColor: '#B8D433' }}>
          <div className="metric-label">{t('requester.inProgress')}</div>
          <div className="metric-value">{progressCount}</div>
        </div>
        <div className="card metric-card" style={{ borderLeftColor: '#1A73E8' }}>
          <div className="metric-label">{t('requester.resolved')}</div>
          <div className="metric-value">{resolvedCount}</div>
        </div>
      </section>

      <div style={styles.dashboardGrid}>
        {/* ── Submission form ── */}
        <section className="card" style={styles.formCard} data-tour="report-form">
          <h2 style={styles.sectionTitle}>{t('requester.reportIncident')}</h2>
          <p style={styles.sectionSubtitle}>{t('requester.reportSubtitle')}</p>

          {submitError && <div style={styles.alertError}>{submitError}</div>}
          {submitSuccess && <div style={styles.alertSuccess}>{submitSuccess}</div>}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="ticketTitle">{t('requester.shortSummary')}</label>
              <input id="ticketTitle" type="text" className="form-control"
                placeholder={t('requester.shortSummaryPlaceholder')}
                value={title} onChange={e => setTitle(e.target.value)}
                disabled={submitting} required />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="ticketDesc">{t('requester.descriptionSymptoms')}</label>
              <textarea id="ticketDesc" rows="4" className="form-control"
                placeholder={t('requester.descriptionPlaceholder')}
                value={description} onChange={e => setDescription(e.target.value)}
                disabled={submitting} required />
            </div>

            <div style={{ display: 'flex', gap: '12px' }} data-tour="impact-urgency">
              <div className="form-group" style={{ flex: 1 }}>
                <label className="form-label" htmlFor="impact">{t('requester.businessImpact')}</label>
                {/* Values stay in English — sent to backend as-is */}
                <select id="impact" className="form-control" value={impact}
                  onChange={e => setImpact(e.target.value)} disabled={submitting}>
                  <option value="Just Me">{t('impact.justMe')}</option>
                  <option value="My Department">{t('impact.myDepartment')}</option>
                  <option value="Whole Company">{t('impact.wholeCompany')}</option>
                </select>
              </div>
              <div className="form-group" style={{ flex: 1 }}>
                <label className="form-label" htmlFor="urgency">{t('requester.urgencyLevel')}</label>
                {/* Values stay in English — sent to backend as-is */}
                <select id="urgency" className="form-control" value={urgency}
                  onChange={e => setUrgency(e.target.value)} disabled={submitting}>
                  <option value="Can Work but Impaired">{t('urgency.canWorkImpaired')}</option>
                  <option value="Cannot Work">{t('urgency.cannotWork')}</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">{t('requester.attachScreenshot')}</label>
              <input type="file" id="incident-screenshot" key={fileKey}
                accept="image/*" style={{ display: 'none' }}
                onChange={e => setScreenshot(e.target.files[0])} disabled={submitting} />
              <label htmlFor="incident-screenshot" style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '12px 16px', border: '1px dashed var(--border-color)',
                borderRadius: '8px', backgroundColor: 'var(--bg-white)',
                cursor: submitting ? 'not-allowed' : 'pointer', transition: 'var(--transition)',
                fontSize: '0.95rem', color: 'var(--light-slate)',
              }}
                onMouseOver={e => { if (!submitting) { e.currentTarget.style.borderColor = 'var(--primary-green)'; e.currentTarget.style.backgroundColor = 'var(--primary-green-light)'; } }}
                onMouseOut={e => { if (!submitting) { e.currentTarget.style.borderColor = 'var(--border-color)'; e.currentTarget.style.backgroundColor = 'var(--bg-white)'; } }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--primary-green)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />
                  </svg>
                  <span style={{ fontWeight: 500 }}>{screenshot ? screenshot.name : t('requester.selectScreenshot')}</span>
                </div>
                {screenshot && (
                  <button type="button" onClick={e => { e.preventDefault(); e.stopPropagation(); setScreenshot(null); setFileKey(Date.now()); }}
                    style={{ background: 'none', border: 'none', color: '#D32F2F', cursor: 'pointer', padding: '4px', display: 'flex' }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                )}
              </label>
              {screenshot && previewUrl && (
                <div style={{ marginTop: '12px' }}>
                  <img src={previewUrl} alt="Preview" style={{ maxWidth: '100%', maxHeight: '200px', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
                  <p style={{ fontSize: '11px', color: '#777', marginTop: '4px' }}>
                    {screenshot.name} ({Math.round(screenshot.size / 1024)} KB)
                  </p>
                </div>
              )}
            </div>

            <div style={styles.estimatorBox}>
              <span style={styles.estimatorLabel}>{t('requester.estimatedPriority')}</span>
              <span className={`badge ${estimated.cls}`} style={{ fontSize: '0.8rem', padding: '6px 12px' }}>
                {estimated.label}
              </span>
            </div>

            <button type="submit" data-tour="submit-btn" className="btn btn-primary" style={{ padding: '12px', fontSize: '0.9rem' }} disabled={submitting}>
              {submitting ? t('requester.submitting') : t('requester.submitIncident')}
            </button>
          </form>
        </section>

        {/* ── My tickets list ── */}
        <section className="card" style={styles.queueCard} data-tour="my-tickets">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <h2 style={styles.sectionTitle}>{t('requester.myActiveIncidents')}</h2>
            <button onClick={fetchTickets} className="btn btn-ghost" style={{ padding: '8px', borderRadius: '50%' }} title="Refresh">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
              </svg>
            </button>
          </div>

          {error && <div style={styles.alertError}>{error}</div>}

          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#555' }}>{t('requester.syncingHelpdesk')}</div>
          ) : tickets.length === 0 ? (
            <div style={styles.emptyState}>
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#A0AEC0" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: '12px' }}>
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" />
              </svg>
              <h3>{t('requester.allSystemsGreen')}</h3>
              <p style={{ fontSize: '0.85rem', color: '#666', marginTop: '4px' }}>{t('requester.noOpenIncidents')}</p>
            </div>
          ) : tickets.map(ticket => {
            const isExpanded = expandedId === ticket.ticket_id;
            const ticketComments = comments[ticket.ticket_id] ?? [];

            return (
              <div key={ticket.ticket_id} style={styles.ticketItem} className="card">
                <div onClick={() => handleExpand(ticket.ticket_id)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#2A2A2A' }}>{ticket.title}</h3>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <span className={`badge ${getPriorityClass(ticket.priority)}`} style={{ fontSize: '0.65rem', padding: '2px 8px' }}>
                        {ticket.priority || 'P4 - Low'}
                      </span>
                      <span className={`badge ${getStatusClass(ticket.status)}`} style={{ fontSize: '0.65rem', padding: '2px 8px' }}>
                        {ticket.status}
                      </span>
                      {ticket.ai_escalated && (
                        <span className="badge badge-p1" style={{ fontSize: '0.65rem', padding: '2px 8px', backgroundColor: '#D32F2F', color: '#FFF' }}>
                          {t('requester.aiEscalated')}
                        </span>
                      )}
                    </div>
                  </div>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                    style={{ color: '#A0AEC0', flexShrink: 0, transform: isExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </div>

                {isExpanded && (
                  <div style={styles.ticketDetails} className="animate-fade-in">
                    <p style={{ fontSize: '0.85rem', color: '#444', marginBottom: '16px', whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                      {ticket.description}
                    </p>

                    {ticket.attachment_url && (
                      <div style={{ marginBottom: '16px' }}>
                        <strong style={styles.detailLabel}>{t('requester.attachment')}</strong>
                        <a href={ticket.attachment_url} target="_blank" rel="noopener noreferrer">
                          <img src={ticket.attachment_url} alt="Screenshot" style={{ maxWidth: '100%', maxHeight: '250px', borderRadius: '6px', border: '1px solid #E2E8F0', cursor: 'pointer' }} />
                        </a>
                      </div>
                    )}

                    <div style={styles.detailsGrid}>
                      <div><strong>{t('requester.ticketId')}</strong> #{ticket.ticket_id}</div>
                      <div><strong>{t('requester.reported')}</strong> {ticket.created_at ? new Date(ticket.created_at).toLocaleString() : t('requester.justNow')}</div>
                      <div><strong>{t('requester.assignedTo')}</strong> {getTechName(ticket.assigned_technician_id)}</div>
                      <div><strong>{t('requester.lastUpdate')}</strong> {ticket.updated_at ? new Date(ticket.updated_at).toLocaleString() : t('requester.na')}</div>
                    </div>

                    {/* ── Comments ── */}
                    <div style={{ marginTop: '16px' }}>
                      <strong style={styles.detailLabel}>
                        {t('requester.comments')} {ticketComments.length > 0 ? `(${ticketComments.length})` : ''}
                      </strong>
                      {ticketComments.length === 0 ? (
                        <p style={{ fontSize: '0.82rem', color: '#94A3B8', fontStyle: 'italic', marginTop: '6px' }}>{t('requester.noComments')}</p>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                          {ticketComments.map(c => (
                            <div key={c.comment_id} style={styles.commentBubble}>
                              <p style={{ fontSize: '0.85rem', color: '#334155', margin: 0 }}>{c.comment_text}</p>
                              <p style={{ fontSize: '0.72rem', color: '#94A3B8', marginTop: '4px' }}>
                                {c.created_at ? new Date(c.created_at).toLocaleString() : ''}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
                        <input
                          type="text"
                          className="form-control"
                          placeholder={t('requester.addComment')}
                          value={commentText}
                          onChange={e => setCommentText(e.target.value)}
                          onKeyDown={e => e.key === 'Enter' && !postingComment && handlePostComment(ticket.ticket_id)}
                          style={{ fontSize: '0.85rem', padding: '8px 12px' }}
                          disabled={postingComment}
                        />
                        <button
                          className="btn btn-primary"
                          style={{ padding: '8px 16px', fontSize: '0.8rem', flexShrink: 0 }}
                          onClick={() => handlePostComment(ticket.ticket_id)}
                          disabled={postingComment || !commentText.trim()}
                        >
                          {t('requester.send')}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      </div>
    </main>
  );
}

const styles = {
  main: { paddingTop: '20px' },
  hero: {
    backgroundImage: 'linear-gradient(rgba(24,147,60,0.85), rgba(42,42,42,0.9)), url("https://images.unsplash.com/photo-1593113598332-cd288d649433?auto=format&fit=crop&w=1200&q=80")',
  },
  dashboardGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
    gap: '24px',
    alignItems: 'start',
  },
  formCard: { boxShadow: '0 4px 6px -1px rgba(0,0,0,0.02)' },
  queueCard: {
    boxShadow: '0 4px 6px -1px rgba(0,0,0,0.02)',
    display: 'flex', flexDirection: 'column', gap: '12px',
    background: '#FFFFFF',
  },
  sectionTitle: { fontSize: '1.25rem', fontWeight: 800, color: '#2A2A2A', marginBottom: '4px' },
  sectionSubtitle: { fontSize: '0.8rem', color: '#666', fontWeight: 500, marginBottom: '20px' },
  estimatorBox: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: '#F7F7F7', border: '1px solid #E2E8F0',
    borderRadius: '8px', padding: '12px 16px', marginBottom: '20px',
  },
  estimatorLabel: { fontSize: '0.8rem', fontWeight: 700, color: '#555', textTransform: 'uppercase' },
  alertError: {
    backgroundColor: '#FCE8E6', borderLeft: '4px solid #C5221F', color: '#C5221F',
    padding: '12px 16px', borderRadius: '4px', marginBottom: '20px',
    fontSize: '0.85rem', fontWeight: 500,
  },
  alertSuccess: {
    backgroundColor: '#E6F4EA', borderLeft: '4px solid #137333', color: '#137333',
    padding: '12px 16px', borderRadius: '4px', marginBottom: '20px',
    fontSize: '0.85rem', fontWeight: 500,
  },
  ticketItem: { padding: '16px', margin: 0 },
  ticketDetails: { marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #E2E8F0' },
  detailsGrid: {
    display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
    gap: '10px', fontSize: '0.75rem', color: '#666',
    backgroundColor: '#F8FAFC', padding: '12px', borderRadius: '6px', border: '1px solid #E2E8F0',
  },
  detailLabel: {
    display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#4A5568',
    textTransform: 'uppercase', marginBottom: '6px',
  },
  commentBubble: {
    backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0',
    borderRadius: '8px', padding: '10px 14px',
  },
  emptyState: {
    textAlign: 'center', padding: '60px 20px', color: '#718096',
    border: '2px dashed #E2E8F0', borderRadius: '12px',
  },
};
