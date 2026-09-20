import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer, Cell,
} from 'recharts';
import { createApi } from '../api.js';

const CAT_COLORS = ['#18933C', '#B8D433', '#0088FE', '#FF8042', '#8884d8'];

// ─── Shared micro-components ──────────────────────────────────────────────────

function ProgressBar({ percent, color = '#18933C' }) {
  return (
    <div style={{ background: '#E2E8F0', borderRadius: 4, height: 8, overflow: 'hidden' }}>
      <div style={{
        width: `${Math.min(Math.max(percent, 0), 100)}%`,
        height: '100%',
        background: color,
        borderRadius: 4,
        transition: 'width 0.6s cubic-bezier(0.4,0,0.2,1)',
      }} />
    </div>
  );
}

function EmptyState({ message, collected, required, t }) {
  const showProgress = required != null && collected != null;
  const pct = showProgress ? Math.min((collected / required) * 100, 100) : 0;
  return (
    <div style={styles.emptyState}>
      <div style={styles.emptyIcon}>📊</div>
      <h4 style={{ color: '#334155', marginBottom: 8, fontSize: '1rem' }}>{t('predictions.collectingData')}</h4>
      <p style={{ color: '#64748B', fontSize: '0.9rem', marginBottom: 20, maxWidth: 380, lineHeight: 1.6 }}>
        {message}
      </p>
      {showProgress && (
        <>
          <div style={{ width: 280, margin: '0 auto 10px' }}>
            <ProgressBar percent={pct} color="#94A3B8" />
          </div>
          <p style={{ fontSize: '0.8rem', color: '#94A3B8' }}>
            {t('predictions.samplesCollected', { collected, required })}
          </p>
        </>
      )}
    </div>
  );
}

function SectionError({ message, t }) {
  return (
    <div style={{ padding: '40px 20px', textAlign: 'center', color: '#C5221F' }}>
      <div style={{ fontSize: '1.5rem', marginBottom: 8 }}>⚠</div>
      {t('predictions.couldNotLoad', { message })}
    </div>
  );
}

// ─── Main dashboard ───────────────────────────────────────────────────────────

export default function PredictionsDashboard({ token }) {
  const { t } = useTranslation();

  const [activeTab,      setActiveTab]      = useState('models');
  const [modelsData,     setModelsData]     = useState(null);
  const [peakData,       setPeakData]       = useState(null);
  const [trendsData,     setTrendsData]     = useState(null);
  const [recurringData,  setRecurringData]  = useState(null);
  const [forecastData,   setForecastData]   = useState(null);
  const [loading,        setLoading]        = useState(true);
  const [errors,         setErrors]         = useState({});

  const TABS = [
    { id: 'models',    label: t('predictions.tabModels')    },
    { id: 'peak',      label: t('predictions.tabPeak')      },
    { id: 'trends',    label: t('predictions.tabTrends')    },
    { id: 'recurring', label: t('predictions.tabRecurring') },
    { id: 'forecast',  label: t('predictions.tabForecast')  },
  ];

  useEffect(() => { fetchAll(); }, []);

  const fetchAll = async () => {
    setLoading(true);
    setErrors({});

    const api = createApi(token);
    const apiFetch = async (path) => {
      const res = await api.get(path);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    };

    const [rModels, rPeak, rTrends, rRecurring, rForecast] = await Promise.allSettled([
      apiFetch('/predictions/models'),
      apiFetch('/predictions/peak-hours'),
      apiFetch('/predictions/trends?days=30'),
      apiFetch('/predictions/recurring'),
      apiFetch('/predictions/volume?days_ahead=7'),
    ]);

    const unpack = (result, setter, key) => {
      if (result.status === 'fulfilled') setter(result.value);
      else setErrors(prev => ({ ...prev, [key]: result.reason.message }));
    };

    unpack(rModels,    setModelsData,    'models');
    unpack(rPeak,      setPeakData,      'peak');
    unpack(rTrends,    setTrendsData,    'trends');
    unpack(rRecurring, setRecurringData, 'recurring');
    unpack(rForecast,  setForecastData,  'forecast');
    setLoading(false);
  };

  if (loading) {
    return (
      <div style={styles.center}>
        <div style={styles.spinner} />
        <p style={{ color: '#64748B', marginTop: 14, fontWeight: 500 }}>{t('predictions.loading')}</p>
      </div>
    );
  }

  // ── Tab: Model Readiness ───────────────────────────────────────────────────

  const renderModels = () => {
    if (errors.models) return <SectionError message={errors.models} t={t} />;
    if (!modelsData)   return null;

    const statusAppearance = (status) => {
      if (status === 'active')           return { bg: '#E6F4EA', text: '#137333', label: t('predictions.statusActive')          };
      if (status === 'ready_to_upgrade') return { bg: '#FEF7E0', text: '#B06000', label: t('predictions.statusReadyToUpgrade')  };
      return                                    { bg: '#F1F3F4', text: '#5F6368', label: t('predictions.statusCollecting')      };
    };

    const barColor = (status) => {
      if (status === 'active')           return '#18933C';
      if (status === 'ready_to_upgrade') return '#B06000';
      return '#CBD5E1';
    };

    return (
      <div>
        <p style={styles.sectionDesc}>{t('predictions.modelsDesc')}</p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {modelsData.models.map((m) => {
            const s = statusAppearance(m.status);
            return (
              <div key={m.model} style={styles.modelCard}>
                <div style={styles.modelCardHeader}>
                  <div style={{ flex: 1 }}>
                    <h3 style={{ fontSize: '1rem', color: '#1E293B', marginBottom: 4 }}>{m.model}</h3>
                    <p style={{ fontSize: '0.85rem', color: '#64748B', lineHeight: 1.5 }}>{m.description}</p>
                  </div>
                  <span style={{
                    background: s.bg, color: s.text,
                    padding: '4px 12px', borderRadius: 50,
                    fontSize: '0.7rem', fontWeight: 700,
                    textTransform: 'uppercase', letterSpacing: '0.5px',
                    whiteSpace: 'nowrap', flexShrink: 0,
                  }}>
                    {s.label}
                  </span>
                </div>

                <div style={{ margin: '14px 0 8px' }}>
                  <ProgressBar percent={m.percent_ready} color={barColor(m.status)} />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <span style={{ fontSize: '0.8rem', color: '#94A3B8' }}>
                    {t('predictions.samplesLabel', {
                      collected: m.samples_collected,
                      required:  m.samples_required,
                      percent:   m.percent_ready,
                    })}
                  </span>
                  {m.status === 'ready_to_upgrade' && (
                    <span style={{ fontSize: '0.75rem', color: '#B06000', fontWeight: 600, fontFamily: 'monospace' }}>
                      {m.install_when_ready}
                    </span>
                  )}
                </div>

                <p style={{
                  marginTop: 12, fontSize: '0.82rem', color: '#475569',
                  borderTop: '1px solid #F1F5F9', paddingTop: 10, lineHeight: 1.5,
                }}>
                  {m.note}
                </p>
              </div>
            );
          })}
        </div>

        <p style={{ marginTop: 16, fontSize: '0.8rem', color: '#94A3B8', fontStyle: 'italic' }}>
          {modelsData.note}
        </p>
      </div>
    );
  };

  // ── Tab: Peak Hours ────────────────────────────────────────────────────────

  const renderPeak = () => {
    if (errors.peak) return <SectionError message={errors.peak} t={t} />;
    if (!peakData)   return null;

    if (peakData.status === 'insufficient_data') {
      return <EmptyState message={peakData.message} t={t} />;
    }

    const hourlyData = Object.entries(peakData.hourly_distribution).map(([hour, count]) => ({ hour, count }));
    const dailyData  = Object.entries(peakData.daily_distribution).map(([day, count]) => ({
      day: day.slice(0, 3), fullDay: day, count,
    }));

    return (
      <div>
        <p style={styles.sectionDesc}>{t('predictions.peakDesc')}</p>

        <div style={styles.highlightRow}>
          <div style={styles.highlightCard}>
            <div style={styles.highlightLabel}>{t('predictions.busiestHour')}</div>
            <div style={styles.highlightValue}>{peakData.peak_hour}</div>
          </div>
          <div style={styles.highlightCard}>
            <div style={styles.highlightLabel}>{t('predictions.busiestDay')}</div>
            <div style={styles.highlightValue}>{peakData.peak_day}</div>
          </div>
          <div style={{ ...styles.highlightCard, flex: 2, borderLeftColor: '#B8D433' }}>
            <div style={styles.highlightLabel}>{t('predictions.recommendation')}</div>
            <div style={{ fontSize: '0.92rem', color: '#334155', marginTop: 6, fontWeight: 500, lineHeight: 1.5 }}>
              {peakData.recommendation}
            </div>
          </div>
        </div>

        <div style={styles.chartsRow}>
          <div style={styles.chartBox}>
            <h3 style={styles.chartTitle}>{t('predictions.ticketsByHour')}</h3>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={hourlyData} margin={{ top: 5, right: 10, left: -24, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                <XAxis dataKey="hour" tick={{ fontSize: 10 }} interval={3} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => [v, 'Tickets']} labelFormatter={(l) => `${l}`} />
                <Bar dataKey="count" name="Tickets" radius={[3, 3, 0, 0]}>
                  {hourlyData.map((entry, i) => (
                    <Cell key={i} fill={entry.hour === peakData.peak_hour ? '#18933C' : '#CBD5E1'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <p style={styles.chartNote}>{t('predictions.peakHourNote')}</p>
          </div>

          <div style={styles.chartBox}>
            <h3 style={styles.chartTitle}>{t('predictions.ticketsByDay')}</h3>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={dailyData} margin={{ top: 5, right: 10, left: -24, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => [v, 'Tickets']} labelFormatter={(l) => l} />
                <Bar dataKey="count" name="Tickets" radius={[3, 3, 0, 0]}>
                  {dailyData.map((entry, i) => (
                    <Cell key={i} fill={entry.fullDay === peakData.peak_day ? '#18933C' : '#CBD5E1'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <p style={styles.chartNote}>{t('predictions.peakDayNote')}</p>
          </div>
        </div>

        <p style={{ marginTop: 8, fontSize: '0.8rem', color: '#94A3B8' }}>
          {t('predictions.ticketsAnalysed', { count: peakData.total_tickets_analysed })}
        </p>
      </div>
    );
  };

  // ── Tab: Category Trends ───────────────────────────────────────────────────

  const renderTrends = () => {
    if (errors.trends) return <SectionError message={errors.trends} t={t} />;
    if (!trendsData)   return null;

    if (trendsData.status === 'insufficient_data') {
      return <EmptyState message={trendsData.message} t={t} />;
    }

    const trendAppearance = (direction, alert) => {
      if (alert)              return { icon: '⚠', color: '#C5221F', bg: '#FCE8E6' };
      if (direction === 'up') return { icon: '↑', color: '#B06000', bg: '#FEF7E0' };
      if (direction === 'down') return { icon: '↓', color: '#137333', bg: '#E6F4EA' };
      return                         { icon: '→', color: '#64748B', bg: '#F1F3F4' };
    };

    const alertCount = trendsData.alert_count;

    return (
      <div>
        <p style={styles.sectionDesc}>
          {t('predictions.trendsDesc', { days: trendsData.period_days })}
        </p>

        {alertCount > 0 && (
          <div style={styles.alertBanner}>
            <strong>
              {alertCount === 1
                ? t('predictions.alertsDetected', { count: alertCount })
                : t('predictions.alertsDetected_plural', { count: alertCount })}
            </strong>
            {trendsData.alerts.map(a => (
              <p key={a.category} style={{ margin: '6px 0 0', fontSize: '0.88rem', opacity: 0.9 }}>
                {a.alert_message}
              </p>
            ))}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
          {trendsData.trends.map((trend) => {
            const { icon, color, bg } = trendAppearance(trend.trend, trend.alert);
            return (
              <div key={trend.category} style={{ ...styles.trendCard, borderLeftColor: color }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                  <h3 style={{ fontSize: '0.95rem', color: '#1E293B' }}>{trend.category}</h3>
                  <span style={{
                    fontSize: '1.1rem', fontWeight: 800, color,
                    background: bg, borderRadius: 6, padding: '2px 8px',
                  }}>
                    {icon}
                  </span>
                </div>

                <div style={{ fontSize: '2.4rem', fontWeight: 800, color: '#0F172A', lineHeight: 1 }}>
                  {trend.current_period_tickets}
                </div>
                <div style={{ fontSize: '0.78rem', color: '#94A3B8', marginTop: 4, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  {t('predictions.ticketsThisPeriod')}
                </div>

                <div style={{
                  marginTop: 14, paddingTop: 12, borderTop: '1px solid #F1F5F9',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}>
                  <span style={{ fontSize: '0.82rem', color: '#94A3B8' }}>
                    {t('predictions.vsPrev', { count: trend.previous_period_tickets })}
                  </span>
                  <span style={{
                    fontSize: '0.8rem', fontWeight: 700, color,
                    background: bg, padding: '2px 10px', borderRadius: 50,
                  }}>
                    {trend.change_percent > 0 ? '+' : ''}{trend.change_percent}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // ── Tab: Recurring Issues ──────────────────────────────────────────────────

  const renderRecurring = () => {
    if (errors.recurring) return <SectionError message={errors.recurring} t={t} />;
    if (!recurringData)   return null;

    const issues = recurringData.recurring_issues || [];
    if (issues.length === 0) {
      return <EmptyState message={t('predictions.noRecurring')} t={t} />;
    }

    const confColor = (pct) => {
      if (pct >= 80) return '#18933C';
      if (pct >= 50) return '#B06000';
      return '#94A3B8';
    };

    return (
      <div>
        <p style={styles.sectionDesc}>{t('predictions.recurringDesc')}</p>

        <div className="table-responsive">
          <table className="table">
            <thead>
              <tr>
                <th>{t('predictions.category')}</th>
                <th>{t('predictions.recurs')}</th>
                <th>{t('predictions.confidence')}</th>
                <th>{t('predictions.lastTicket')}</th>
                <th>{t('predictions.nextPredicted')}</th>
                <th>{t('technician.status')}</th>
              </tr>
            </thead>
            <tbody>
              {issues.map((issue, i) => {
                const cc = confColor(issue.confidence_percent);
                return (
                  <tr key={i}>
                    <td><strong>{issue.category}</strong></td>
                    <td style={{ color: '#475569' }}>{issue.avg_interval}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 130 }}>
                        <div style={{ flex: 1 }}>
                          <ProgressBar percent={issue.confidence_percent} color={cc} />
                        </div>
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, color: cc, minWidth: 36, textAlign: 'right' }}>
                          {issue.confidence_percent}%
                        </span>
                      </div>
                    </td>
                    <td style={{ color: '#64748B', fontSize: '0.85rem' }}>{issue.last_ticket_date}</td>
                    <td style={{ fontSize: '0.85rem', fontWeight: 500 }}>{issue.next_predicted_date}</td>
                    <td>
                      {issue.overdue ? (
                        <span className="badge badge-p1">{t('predictions.overdue')}</span>
                      ) : issue.days_until_next <= 1 ? (
                        <span className="badge badge-p2">{t('predictions.dueSoon')}</span>
                      ) : (
                        <span className="badge badge-status-closed">{t('predictions.onTrack')}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p style={{ marginTop: 12, fontSize: '0.8rem', color: '#94A3B8', fontStyle: 'italic' }}>
          {recurringData.note}
        </p>
      </div>
    );
  };

  // ── Tab: Volume Forecast ───────────────────────────────────────────────────

  const renderForecast = () => {
    if (errors.forecast) return <SectionError message={errors.forecast} t={t} />;
    if (!forecastData)   return null;

    if (forecastData.status === 'insufficient_data') {
      return <EmptyState message={forecastData.message} t={t} />;
    }

    const categories = Array.from(
      new Set(forecastData.forecast.flatMap(d => Object.keys(d.by_category || {})))
    );

    const chartData = forecastData.forecast.map(day => ({
      label: `${day.day_of_week.slice(0, 3)}\n${day.date.slice(5)}`,
      total: day.predicted_tickets,
      ...(day.by_category || {}),
    }));

    const useStacked = categories.length > 0;

    return (
      <div>
        <p style={styles.sectionDesc}>
          {t('predictions.forecastDesc', { days: forecastData.days_ahead })}
          {useStacked ? t('predictions.forecastDescStacked') : ''}
        </p>

        <div style={styles.chartBox}>
          <h3 style={styles.chartTitle}>
            {t('predictions.predictedTickets', { days: forecastData.days_ahead })}
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData} margin={{ top: 10, right: 16, left: -10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              {useStacked ? (
                categories.map((cat, i) => (
                  <Bar
                    key={cat}
                    dataKey={cat}
                    stackId="stack"
                    fill={CAT_COLORS[i % CAT_COLORS.length]}
                    radius={i === categories.length - 1 ? [3, 3, 0, 0] : [0, 0, 0, 0]}
                  />
                ))
              ) : (
                <Bar dataKey="total" name={t('predictions.tabForecast')} fill="#18933C" radius={[3, 3, 0, 0]} />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div style={styles.statRow}>
          <div style={styles.statChip}>
            <span style={styles.statLabel}>{t('predictions.avgDaily')}</span>
            <strong style={styles.statValue}>
              {t('predictions.ticketsUnit', { count: forecastData.average_daily_tickets })}
            </strong>
          </div>
          <div style={styles.statChip}>
            <span style={styles.statLabel}>{t('predictions.historyUsed')}</span>
            <strong style={styles.statValue}>
              {t('predictions.daysUnit', { count: forecastData.based_on_days_of_data })}
            </strong>
          </div>
          <div style={styles.statChip}>
            <span style={styles.statLabel}>{t('predictions.method')}</span>
            <strong style={styles.statValue}>{t('predictions.methodStub')}</strong>
          </div>
        </div>

        <p style={{ marginTop: 12, fontSize: '0.8rem', color: '#94A3B8', fontStyle: 'italic' }}>
          {forecastData.note}
        </p>
      </div>
    );
  };

  const tabRenderers = {
    models:    renderModels,
    peak:      renderPeak,
    trends:    renderTrends,
    recurring: renderRecurring,
    forecast:  renderForecast,
  };

  // ── Root render ────────────────────────────────────────────────────────────

  return (
    <div style={styles.container}>
      <div style={styles.pageHeader}>
        <div>
          <h2 style={styles.title}>{t('predictions.title')}</h2>
          <p style={{ color: '#64748B', fontSize: '0.9rem', marginTop: 4 }}>
            {t('predictions.subtitle')}
          </p>
        </div>
        <button className="btn btn-outline" onClick={fetchAll} style={{ fontSize: '0.8rem' }}>
          {t('predictions.refresh')}
        </button>
      </div>

      <div style={styles.tabBar}>
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              ...styles.tabBtn,
              color:        activeTab === tab.id ? '#18933C'           : '#64748B',
              borderBottom: activeTab === tab.id ? '2px solid #18933C' : '2px solid transparent',
              fontWeight:   activeTab === tab.id ? 700                 : 500,
              background:   'none',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div style={styles.tabContent} key={activeTab} className="animate-fade-in">
        {tabRenderers[activeTab]?.()}
      </div>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = {
  container: {
    padding: '24px',
    backgroundColor: '#F8FAFC',
    minHeight: '100%',
  },
  center: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '80px 20px',
  },
  spinner: {
    width: 36,
    height: 36,
    border: '3px solid rgba(24,147,60,0.1)',
    borderTopColor: '#18933C',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite',
  },
  pageHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 24,
  },
  title: {
    fontSize: '1.8rem',
    color: '#1E293B',
    margin: 0,
  },
  tabBar: {
    display: 'flex',
    borderBottom: '1px solid #E2E8F0',
    marginBottom: 28,
    overflowX: 'auto',
    gap: 0,
  },
  tabBtn: {
    border: 'none',
    borderBottom: '2px solid transparent',
    padding: '10px 18px',
    cursor: 'pointer',
    fontFamily: 'inherit',
    fontSize: '0.8rem',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    transition: 'all 0.2s cubic-bezier(0.4,0,0.2,1)',
    whiteSpace: 'nowrap',
  },
  tabContent: {},
  sectionDesc: {
    color: '#64748B',
    fontSize: '0.9rem',
    marginBottom: 20,
    maxWidth: 700,
    lineHeight: 1.6,
  },
  emptyState: {
    textAlign: 'center',
    padding: '60px 20px',
  },
  emptyIcon: {
    fontSize: '2.8rem',
    marginBottom: 12,
  },
  modelCard: {
    background: '#FFFFFF',
    borderRadius: 10,
    padding: '20px 24px',
    border: '1px solid #E2E8F0',
    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  },
  modelCardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 16,
  },
  highlightRow: {
    display: 'flex',
    gap: 16,
    marginBottom: 24,
    flexWrap: 'wrap',
  },
  highlightCard: {
    flex: 1,
    minWidth: 150,
    background: '#FFFFFF',
    border: '1px solid #E2E8F0',
    borderLeft: '4px solid #18933C',
    borderRadius: 10,
    padding: '16px 20px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  },
  highlightLabel: {
    fontSize: '0.72rem',
    fontWeight: 700,
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  highlightValue: {
    fontSize: '1.9rem',
    fontWeight: 800,
    color: '#0F172A',
    marginTop: 6,
    lineHeight: 1,
  },
  chartsRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
    gap: 20,
  },
  chartBox: {
    background: '#FFFFFF',
    borderRadius: 10,
    padding: '20px 24px',
    border: '1px solid #E2E8F0',
    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  },
  chartTitle: {
    fontSize: '1rem',
    color: '#334155',
    marginBottom: 16,
    textAlign: 'center',
    fontWeight: 600,
  },
  chartNote: {
    textAlign: 'center',
    fontSize: '0.75rem',
    color: '#94A3B8',
    marginTop: 8,
  },
  alertBanner: {
    background: '#FCE8E6',
    border: '1px solid #F28B82',
    borderRadius: 8,
    padding: '14px 18px',
    marginBottom: 20,
    color: '#C5221F',
    lineHeight: 1.5,
  },
  trendCard: {
    background: '#FFFFFF',
    borderRadius: 10,
    padding: '20px',
    border: '1px solid #E2E8F0',
    borderLeft: '4px solid #CBD5E1',
    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  },
  statRow: {
    display: 'flex',
    gap: 12,
    marginTop: 16,
    flexWrap: 'wrap',
  },
  statChip: {
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    background: '#FFFFFF',
    border: '1px solid #E2E8F0',
    borderRadius: 8,
    padding: '10px 16px',
  },
  statLabel: {
    fontSize: '0.72rem',
    color: '#94A3B8',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    fontWeight: 600,
  },
  statValue: {
    fontSize: '0.9rem',
    color: '#1E293B',
  },
};
