import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell
} from 'recharts';
import { createApi } from '../api.js';

export default function AnalyticsDashboard({ token }) {
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const fetchAnalytics = async () => {
    try {
      const api = createApi(token);
      const response = await api.get('/analytics');
      if (!response.ok) {
        throw new Error(t('analytics.loading'));
      }
      const jsonData = await response.json();
      setData(jsonData);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div style={styles.center}>{t('analytics.loading')}</div>;
  if (error)   return <div style={styles.center}>{t('analytics.error', { message: error })}</div>;
  if (!data)   return null;

  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];
  const totalTickets = data.status_distribution.reduce((acc, curr) => acc + curr.count, 0);

  return (
    <div style={styles.container}>
      <h2 style={styles.title}>{t('analytics.title')}</h2>

      <div style={styles.summaryContainer}>
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>{t('analytics.totalTickets')}</h3>
          <p style={styles.cardValue}>{totalTickets}</p>
        </div>
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>{t('analytics.aiEscalationRate')}</h3>
          <p style={styles.cardValue}>{data.ai_escalation_rate}%</p>
          <p style={styles.cardSubtitle}>{t('analytics.flaggedUrgent')}</p>
        </div>
      </div>

      <div style={styles.chartsGrid}>
        <div style={styles.chartBox}>
          <h3 style={styles.chartTitle}>{t('analytics.statusDistribution')}</h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={data.status_distribution}
                cx="50%"
                cy="50%"
                labelLine={true}
                outerRadius={100}
                fill="#8884d8"
                dataKey="count"
                nameKey="status"
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
              >
                {data.status_distribution.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div style={styles.chartBox}>
          <h3 style={styles.chartTitle}>{t('analytics.byPriority')}</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={data.priority_distribution}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="priority" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Bar dataKey="count" fill="#82ca9d" name={t('analytics.ticketCount')} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {data.category_distribution && (
          <div style={styles.chartBox}>
            <h3 style={styles.chartTitle}>{t('analytics.byCategory')}</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={data.category_distribution}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="category" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="count" fill="#8884d8" name={t('analytics.ticketCount')} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}

const styles = {
  container: {
    padding: '24px',
    backgroundColor: '#F8FAFC',
    minHeight: '100%',
  },
  center: {
    padding: '40px',
    textAlign: 'center',
    fontSize: '1.2rem',
    color: '#64748B',
  },
  title: {
    marginBottom: '24px',
    color: '#1E293B',
    fontSize: '1.8rem',
  },
  summaryContainer: {
    display: 'flex',
    gap: '20px',
    marginBottom: '32px',
    flexWrap: 'wrap',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: '8px',
    padding: '24px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
    flex: 1,
    minWidth: '250px',
    borderLeft: '4px solid #18933C',
  },
  cardTitle: {
    margin: 0,
    fontSize: '1rem',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  cardValue: {
    margin: '10px 0 0 0',
    fontSize: '2.5rem',
    fontWeight: 'bold',
    color: '#0F172A',
  },
  cardSubtitle: {
    margin: '5px 0 0 0',
    fontSize: '0.85rem',
    color: '#94A3B8',
  },
  chartsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))',
    gap: '24px',
  },
  chartBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: '8px',
    padding: '20px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
  },
  chartTitle: {
    margin: '0 0 20px 0',
    color: '#334155',
    fontSize: '1.1rem',
    textAlign: 'center',
  },
};
