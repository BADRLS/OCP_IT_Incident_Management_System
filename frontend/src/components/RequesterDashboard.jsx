import React, { useState, useEffect } from 'react';

export default function RequesterDashboard({ user, token }) {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [impact, setImpact] = useState('Just Me');
  const [urgency, setUrgency] = useState('Can Work but Impaired');
  const [formSubmitError, setFormSubmitError] = useState('');
  const [formSubmitSuccess, setFormSubmitSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [expandedTicketId, setExpandedTicketId] = useState(null);
  const [screenshot, setScreenshot] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [fileInputKey, setFileInputKey] = useState(Date.now());

  // Handle object URL cleanup for screenshot preview to avoid memory leaks
  useEffect(() => {
    if (!screenshot) {
      setPreviewUrl('');
      return;
    }
    const objectUrl = URL.createObjectURL(screenshot);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [screenshot]);

  // Fetch tickets
  const fetchTickets = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('http://127.0.0.1:8000/tickets/queue', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (!response.ok) {
        throw new Error('Failed to load tickets.');
      }
      const data = await response.json();
      // Filter for tickets submitted by the current user
      const myTickets = data.filter(t => t.requester_id === user.user_id);
      setTickets(myTickets);
    } catch (err) {
      setError(err.message || 'Error loading tickets.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, [token, user.user_id]);

  // Live Priority Estimator
  const calculateEstimatedPriority = (imp, urg) => {
    if (imp === 'Whole Company' && urg === 'Cannot Work') {
      return { code: 'P1', label: 'P1 - Critical', class: 'badge-p1' };
    } else if (
      (imp === 'My Department' && urg === 'Cannot Work') || 
      (imp === 'Whole Company' && urg === 'Can Work but Impaired')
    ) {
      return { code: 'P2', label: 'P2 - High', class: 'badge-p2' };
    } else if (
      (imp === 'Just Me' && urg === 'Cannot Work') || 
      (imp === 'My Department' && urg === 'Can Work but Impaired')
    ) {
      return { code: 'P3', label: 'P3 - Medium', class: 'badge-p3' };
    } else {
      return { code: 'P4', label: 'P4 - Low', class: 'badge-p4' };
    }
  };

  const estimatedPriority = calculateEstimatedPriority(impact, urgency);

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      setFormSubmitError('Please enter a title and description.');
      return;
    }

    setSubmitting(true);
    setFormSubmitError('');
    setFormSubmitSuccess('');

    try {
      const response = await fetch('http://127.0.0.1:8000/tickets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          impact,
          urgency
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || 'Could not submit your incident.');
      }

      // Upload screenshot if attached
      if (screenshot) {
        const formData = new FormData();
        formData.append('file', screenshot);

        const uploadResponse = await fetch(`http://127.0.0.1:8000/tickets/${data.ticket_id}/screenshot`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`
          },
          body: formData
        });

        if (!uploadResponse.ok) {
          const uploadData = await uploadResponse.json();
          throw new Error(uploadData.detail || 'Incident submitted, but screenshot upload failed.');
        }
      }

      setFormSubmitSuccess('Incident submitted successfully!');
      setTitle('');
      setDescription('');
      setImpact('Just Me');
      setUrgency('Can Work but Impaired');
      setScreenshot(null);
      setFileInputKey(Date.now());
      
      // Reload tickets
      fetchTickets();
    } catch (err) {
      setFormSubmitError(err.message || 'Error submitting ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  // Metrics
  const openCount = tickets.filter(t => t.status === 'Open').length;
  const progressCount = tickets.filter(t => t.status?.toLowerCase() === 'in progress').length;
  const resolvedCount = tickets.filter(t => t.status?.toLowerCase() === 'resolved').length;

  return (
    <main className="container animate-fade-in" style={styles.main}>
      {/* Hero Section */}
      <section className="card-hero" style={styles.hero}>
        <h1>Protecting OCP Productivity</h1>
        <p>Report technical issues, software faults, or equipment failures immediately. Our IT Support staff is dedicated to ensuring smooth operations across mines and labs.</p>
      </section>

      {/* Metrics Row */}
      <section className="grid grid-3" style={{ marginBottom: '32px' }}>
        <div className="card metric-card" style={{ borderLeftColor: '#18933C' }}>
          <div className="metric-label">My Open Tickets</div>
          <div className="metric-value">{openCount}</div>
        </div>
        <div className="card metric-card" style={{ borderLeftColor: '#B8D433' }}>
          <div className="metric-label">In Progress</div>
          <div className="metric-value">{progressCount}</div>
        </div>
        <div className="card metric-card" style={{ borderLeftColor: '#1A73E8' }}>
          <div className="metric-label">Resolved</div>
          <div className="metric-value">{resolvedCount}</div>
        </div>
      </section>

      <div style={styles.dashboardGrid}>
        {/* Submit Form - Left Column */}
        <section className="card" style={styles.formCard}>
          <h2 style={styles.sectionTitle}>Report an IT Incident</h2>
          <p style={styles.sectionSubtitle}>Please detail the technical issue you are experiencing.</p>

          {formSubmitError && (
            <div style={styles.alertError}>
              <span>{formSubmitError}</span>
            </div>
          )}

          {formSubmitSuccess && (
            <div style={styles.alertSuccess}>
              <span>{formSubmitSuccess}</span>
            </div>
          )}

          <form onSubmit={handleCreateTicket} style={styles.form}>
            <div className="form-group">
              <label className="form-label" htmlFor="ticketTitle">Short Summary</label>
              <input
                id="ticketTitle"
                type="text"
                className="form-control"
                placeholder="e.g. Printer offline in Office 3B"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={submitting}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="ticketDesc">Description & Symptoms</label>
              <textarea
                id="ticketDesc"
                rows="4"
                className="form-control"
                placeholder="Provide steps to reproduce, error codes, and what hardware/software is affected."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={submitting}
                required
              />
            </div>

            <div style={styles.formRow}>
              <div className="form-group" style={{ flex: 1 }}>
                <label className="form-label" htmlFor="impact">Business Impact</label>
                <select
                  id="impact"
                  className="form-control"
                  value={impact}
                  onChange={(e) => setImpact(e.target.value)}
                  disabled={submitting}
                >
                  <option value="Just Me">Just Me</option>
                  <option value="My Department">My Department</option>
                  <option value="Whole Company">Whole Company</option>
                </select>
              </div>

              <div className="form-group" style={{ flex: 1 }}>
                <label className="form-label" htmlFor="urgency">Urgency Level</label>
                <select
                  id="urgency"
                  className="form-control"
                  value={urgency}
                  onChange={(e) => setUrgency(e.target.value)}
                  disabled={submitting}
                >
                  <option value="Can Work but Impaired">Can Work but Impaired</option>
                  <option value="Cannot Work">Cannot Work</option>
                </select>
              </div>
            </div>
              <div className="form-group">
                <label className="form-label">Attach screenshot (optional)</label> 
                
                {/* Hidden native input */}
                <input type="file"
                  id="incident-screenshot"
                  name="incident-screenshot"
                  key={fileInputKey}
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => setScreenshot(e.target.files[0])}
                  disabled={submitting}
                />
                
                {/* Custom Styled Trigger Area */}
                <label 
                  htmlFor="incident-screenshot"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    border: '1px dashed var(--border-color)',
                    borderRadius: '8px',
                    backgroundColor: 'var(--bg-white)',
                    cursor: submitting ? 'not-allowed' : 'pointer',
                    transition: 'var(--transition)',
                    fontFamily: 'var(--font-sans)',
                    fontSize: '0.95rem',
                    color: 'var(--light-slate)',
                  }}
                  onMouseOver={(e) => {
                    if (!submitting) {
                      e.currentTarget.style.borderColor = 'var(--primary-green)';
                      e.currentTarget.style.backgroundColor = 'var(--primary-green-light)';
                    }
                  }}
                  onMouseOut={(e) => {
                    if (!submitting) {
                      e.currentTarget.style.borderColor = 'var(--border-color)';
                      e.currentTarget.style.backgroundColor = 'var(--bg-white)';
                    }
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--primary-green)' }}>
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                    <span style={{ fontWeight: 500 }}>
                      {screenshot ? screenshot.name : 'Select screenshot image...'}
                    </span>
                  </div>
                  {screenshot && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setScreenshot(null);
                        setFileInputKey(Date.now());
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#D32F2F',
                        cursor: 'pointer',
                        padding: '4px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                      title="Remove file"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                      </svg>
                    </button>
                  )}
                </label>

                {screenshot && previewUrl && (
                  <div style={{ marginTop: '12px', textAlign: 'left' }}>
                    <img
                      src={previewUrl}
                      alt="Preview"
                      style={{ maxWidth: '100%', maxHeight: '200px', borderRadius: '6px', border: '1px solid var(--border-color)' }}
                    />
                    <p style={{ fontSize: '11px', color: '#777', marginTop: '4px', fontWeight: 500 }}>
                      Selected: {screenshot.name} ({Math.round(screenshot.size / 1024)} KB)
                    </p>
                  </div>
                )}

              </div>
                
            {/* Live Priority Estimator Box */}
            <div style={styles.estimatorBox}>
              <span style={styles.estimatorLabel}>Estimated Severity & Priority:</span>
              <span className={`badge ${estimatedPriority.class}`} style={styles.estimatorBadge}>
                {estimatedPriority.label}
              </span>
            </div>

            <button type="submit" className="btn btn-primary" style={styles.submitBtn} disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Incident'}
            </button>
          </form>
        </section>

        {/* Tickets Queue - Right Column */}
        <section className="card" style={styles.queueCard}>
          <div style={styles.queueHeader}>
            <h2 style={styles.sectionTitle}>My Active Incidents</h2>
            <button onClick={fetchTickets} className="btn btn-ghost" style={styles.refreshBtn} title="Refresh Incident List">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
              </svg>
            </button>
          </div>

          {loading && (
            <div style={styles.center}>
              <span className="spinner"></span>
              <p style={{ marginTop: '10px', color: '#555' }}>Syncing with Helpdesk...</p>
            </div>
          )}

          {!loading && tickets.length === 0 && (
            <div style={styles.emptyState}>
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#A0AEC0" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: '12px' }}>
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
              <h3>All Systems Green</h3>
              <p style={{ fontSize: '0.85rem', color: '#666', marginTop: '4px' }}>You don't have any unresolved incidents.</p>
            </div>
          )}

          {!loading && tickets.map(ticket => {
            const isExpanded = expandedTicketId === ticket.ticket_id;
            const priorityInfo = calculateEstimatedPriority(
              ticket.priority?.includes('Critical') ? 'Whole Company' : ticket.priority?.includes('High') ? 'My Department' : ticket.priority?.includes('Medium') ? 'Just Me' : 'Just Me',
              ticket.priority?.includes('Critical') || ticket.priority?.includes('High') || ticket.priority?.includes('Medium') && !ticket.priority?.includes('Low') ? 'Cannot Work' : 'Can Work but Impaired'
            );

            // Fetch badge classes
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

            return (
              <div key={ticket.ticket_id} style={styles.ticketItem} className={`card ${isExpanded ? 'expanded' : ''}`}>
                <div onClick={() => setExpandedTicketId(isExpanded ? null : ticket.ticket_id)} style={styles.ticketSummary}>
                  <div style={styles.ticketMainInfo}>
                    <h3 style={styles.ticketTitle}>{ticket.title}</h3>
                    <div style={styles.ticketMeta}>
                      <span className={`badge ${getPriorityClass(ticket.priority)}`} style={styles.badgeCompact}>
                        {ticket.priority || 'P4 - Low'}
                      </span>
                      <span className={`badge ${getStatusClass(ticket.status)}`} style={styles.badgeCompact}>
                        {ticket.status}
                      </span>
                      {ticket.ai_escalated && (
                        <span className="badge badge-p1" style={{ ...styles.badgeCompact, backgroundColor: '#D32F2F', color: '#FFF', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          🤖 AI Escalated: High Frustration Detected
                        </span>
                      )}
                    </div>
                  </div>
                  <div style={styles.ticketChevron}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ transform: isExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </div>
                </div>

                {isExpanded && (
                  <div style={styles.ticketDetails} className="animate-fade-in">
                    <p style={styles.ticketDesc}>{ticket.description}</p>
                    {ticket.attachment_url && (
                      <div style={{ marginTop: '12px', marginBottom: '16px' }}>
                        <strong style={{ display: 'block', fontSize: '0.75rem', color: '#666', marginBottom: '6px', textTransform: 'uppercase', fontWeight: 700 }}>Attachment:</strong>
                        <a href={ticket.attachment_url} target="_blank" rel="noopener noreferrer" title="View full screen">
                          <img
                            src={ticket.attachment_url}
                            alt="Incident attachment screenshot"
                            style={{ maxWidth: '100%', maxHeight: '250px', borderRadius: '6px', border: '1px solid #E2E8F0', cursor: 'pointer', transition: 'transform 0.2s' }}
                            onMouseOver={(e) => e.currentTarget.style.transform = 'scale(1.02)'}
                            onMouseOut={(e) => e.currentTarget.style.transform = 'scale(1.0)'}
                          />
                        </a>
                      </div>
                    )}
                    <div style={styles.detailsGrid}>
                      <div>
                        <strong>Ticket ID:</strong> #{ticket.ticket_id}
                      </div>
                      <div>
                        <strong>Reported:</strong> {ticket.created_at ? new Date(ticket.created_at).toLocaleString() : 'Just now'}
                      </div>
                      <div>
                        <strong>Assigned Technician:</strong> {ticket.assigned_technician_id ? `Technician ID #${ticket.assigned_technician_id}` : 'Unassigned (Queue)'}
                      </div>
                      <div>
                        <strong>Last Update:</strong> {ticket.updated_at ? new Date(ticket.updated_at).toLocaleString() : 'N/A'}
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
  main: {
    paddingTop: '20px',
  },
  hero: {
    backgroundImage: 'linear-gradient(rgba(24, 147, 60, 0.85), rgba(42, 42, 42, 0.9)), url("https://images.unsplash.com/photo-1593113598332-cd288d649433?auto=format&fit=crop&w=1200&q=80")',
  },
  dashboardGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
    gap: '24px',
    alignItems: 'start',
  },
  formCard: {
    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.02), 0 2px 4px -1px rgba(0, 0, 0, 0.01)',
  },
  queueCard: {
    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.02), 0 2px 4px -1px rgba(0, 0, 0, 0.01)',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    background: '#FFFFFF',
  },
  queueHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '10px',
  },
  refreshBtn: {
    padding: '8px',
    borderRadius: '50%',
  },
  sectionTitle: {
    fontSize: '1.25rem',
    fontWeight: 800,
    color: '#2A2A2A',
    marginBottom: '4px',
  },
  sectionSubtitle: {
    fontSize: '0.8rem',
    color: '#666',
    fontWeight: 500,
    marginBottom: '20px',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
  },
  formRow: {
    display: 'flex',
    gap: '12px',
  },
  estimatorBox: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F7F7F7',
    border: '1px solid #E2E8F0',
    borderRadius: '8px',
    padding: '12px 16px',
    marginBottom: '20px',
  },
  estimatorLabel: {
    fontSize: '0.8rem',
    fontWeight: 700,
    color: '#555',
    textTransform: 'uppercase',
  },
  estimatorBadge: {
    fontSize: '0.8rem',
    padding: '6px 12px',
  },
  submitBtn: {
    padding: '12px',
    fontSize: '0.9rem',
  },
  alertError: {
    backgroundColor: '#FCE8E6',
    borderLeft: '4px solid #C5221F',
    color: '#C5221F',
    padding: '12px 16px',
    borderRadius: '4px',
    marginBottom: '20px',
    fontSize: '0.85rem',
    fontWeight: 500,
    textAlign: 'left',
  },
  alertSuccess: {
    backgroundColor: '#E6F4EA',
    borderLeft: '4px solid #137333',
    color: '#137333',
    padding: '12px 16px',
    borderRadius: '4px',
    marginBottom: '20px',
    fontSize: '0.85rem',
    fontWeight: 500,
    textAlign: 'left',
  },
  ticketItem: {
    padding: '16px',
    border: '1px solid #E2E8F0',
    borderRadius: '8px',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
    margin: 0,
  },
  ticketSummary: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
  },
  ticketMainInfo: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: '6px',
  },
  ticketTitle: {
    fontSize: '0.95rem',
    fontWeight: 700,
    color: '#2A2A2A',
    textAlign: 'left',
  },
  ticketMeta: {
    display: 'flex',
    gap: '6px',
  },
  badgeCompact: {
    fontSize: '0.65rem',
    padding: '2px 8px',
  },
  ticketChevron: {
    color: '#A0AEC0',
    display: 'flex',
    alignItems: 'center',
  },
  ticketDetails: {
    marginTop: '16px',
    paddingTop: '16px',
    borderTop: '1px solid #E2E8F0',
    textAlign: 'left',
  },
  ticketDesc: {
    fontSize: '0.85rem',
    color: '#444',
    marginBottom: '16px',
    whiteSpace: 'pre-wrap',
  },
  detailsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
    gap: '10px',
    fontSize: '0.75rem',
    color: '#666',
    backgroundColor: '#F8FAFC',
    padding: '12px',
    borderRadius: '6px',
    border: '1px solid #E2E8F0',
  },
  center: {
    textAlign: 'center',
    padding: '40px',
  },
  emptyState: {
    textAlign: 'center',
    padding: '60px 20px',
    color: '#718096',
    border: '2px dashed #E2E8F0',
    borderRadius: '12px',
  },
};
