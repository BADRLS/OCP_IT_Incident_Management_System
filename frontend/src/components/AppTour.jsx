import React, { useEffect } from 'react';
import { Joyride, STATUS } from 'react-joyride';
import { isAdmin, isStaff } from '../constants/roles.js';

const tourKey = (userId) => `ocp_tour_v1_${userId}`;

const EMPLOYEE_STEPS = [
  {
    target: 'body',
    placement: 'center',
    disableBeacon: true,
    title: 'Welcome to OCP IT Helpdesk',
    content: "This quick tour will show you how to report incidents and track your requests. It only takes a minute!",
  },
  {
    target: '[data-tour="report-form"]',
    disableBeacon: true,
    title: 'Report an IT Incident',
    content: 'Describe any technical issue you\'re experiencing here. The more detail you provide, the faster IT can diagnose and fix it.',
  },
  {
    target: '[data-tour="impact-urgency"]',
    disableBeacon: true,
    title: 'Set Impact & Urgency',
    content: 'Tell us how many people are affected and how badly work is blocked. These two fields automatically determine your ticket\'s priority.',
  },
  {
    target: '[data-tour="submit-btn"]',
    disableBeacon: true,
    title: 'Submit Your Ticket',
    content: "Once submitted you'll receive a confirmation email with your ticket number and AI-generated self-help tips to try while IT responds.",
  },
  {
    target: '[data-tour="my-tickets"]',
    disableBeacon: true,
    title: 'Track Your Incidents',
    content: 'All your open and in-progress tickets appear here. Click any ticket to see status updates and send messages to the IT team.',
  },
];

const TECHNICIAN_STEPS = [
  {
    target: 'body',
    placement: 'center',
    disableBeacon: true,
    title: 'Welcome to the IT Command Center',
    content: 'This tour walks you through the tools available to manage and resolve employee incidents.',
  },
  {
    target: '[data-tour="navbar-workspace"]',
    disableBeacon: true,
    title: 'IT Support Workspace',
    content: 'This is your main workspace — the incident queue. Use the navigation buttons at the top to switch between views.',
  },
  {
    target: '[data-tour="ticket-metrics"]',
    disableBeacon: true,
    title: 'Queue Overview',
    content: 'At a glance, see how many tickets are active, critical, in progress, and waiting for assignment.',
  },
  {
    target: '[data-tour="ticket-search"]',
    disableBeacon: true,
    title: 'Search & Filter',
    content: 'Filter the queue by priority, status, or keyword. Use this to focus on critical tickets or find a specific incident fast.',
  },
  {
    target: '[data-tour="ticket-table"]',
    disableBeacon: true,
    title: 'Incident Queue',
    content: 'Each row is an open ticket. Click a row to expand it — you can update the status, assign it to a technician, and post comments or internal notes.',
  },
];

const ADMIN_EXTRA_STEPS = [
  {
    target: '[data-tour="subtab-users"]',
    disableBeacon: true,
    title: 'User Administration',
    content: 'As an admin you can promote employees to Technician or Admin roles from this tab.',
  },
  {
    target: '[data-tour="navbar-analytics"]',
    disableBeacon: true,
    title: 'Analytics',
    content: 'View ticket volume, AI escalation rates, and category breakdowns to understand helpdesk health at a glance.',
  },
  {
    target: '[data-tour="navbar-predictions"]',
    disableBeacon: true,
    title: 'Predictive Intelligence',
    content: 'AI-powered forecasts for peak hours, recurring issues, and volume trends — useful for planning IT staff coverage.',
  },
];

const JOYRIDE_STYLES = {
  options: {
    primaryColor: '#18933C',
    zIndex: 10000,
    arrowColor: '#fff',
    backgroundColor: '#fff',
    textColor: '#2A2A2A',
  },
  tooltip: {
    borderRadius: '12px',
    boxShadow: '0 8px 30px rgba(0,0,0,0.15)',
    padding: '20px 24px',
  },
  tooltipTitle: {
    fontSize: '1rem',
    fontWeight: 700,
    color: '#18933C',
    marginBottom: '8px',
  },
  tooltipContent: {
    fontSize: '0.88rem',
    lineHeight: 1.6,
    color: '#475569',
  },
  buttonNext: {
    backgroundColor: '#18933C',
    borderRadius: '6px',
    fontSize: '0.85rem',
    padding: '8px 16px',
  },
  buttonBack: {
    color: '#64748B',
    fontSize: '0.85rem',
    marginRight: '8px',
  },
  buttonSkip: {
    color: '#94A3B8',
    fontSize: '0.8rem',
  },
  progressBar: {
    backgroundColor: '#18933C',
  },
};

const LOCALE = {
  back: 'Back',
  close: 'Close',
  last: 'Done',
  next: 'Next →',
  skip: 'Skip tour',
};

export default function AppTour({ user, runTour, setRunTour }) {
  // Auto-start on first visit per user per role tier
  useEffect(() => {
    if (!user) return;
    const seen = JSON.parse(localStorage.getItem(tourKey(user.user_id)) || '[]');
    const tier = isStaff(user) ? 'staff' : 'employee';
    if (!seen.includes(tier)) {
      // Small delay so the dashboard has time to render the data-tour targets
      const t = setTimeout(() => setRunTour(true), 800);
      return () => clearTimeout(t);
    }
  }, [user]);

  const markSeen = () => {
    if (!user) return;
    const seen = JSON.parse(localStorage.getItem(tourKey(user.user_id)) || '[]');
    const tier = isStaff(user) ? 'staff' : 'employee';
    if (!seen.includes(tier)) {
      localStorage.setItem(tourKey(user.user_id), JSON.stringify([...seen, tier]));
    }
  };

  const handleCallback = ({ status }) => {
    if ([STATUS.FINISHED, STATUS.SKIPPED].includes(status)) {
      setRunTour(false);
      markSeen();
    }
  };

  const steps = isStaff(user)
    ? [...TECHNICIAN_STEPS, ...(isAdmin(user) ? ADMIN_EXTRA_STEPS : [])]
    : EMPLOYEE_STEPS;

  return (
    <Joyride
      steps={steps}
      run={runTour}
      continuous
      showProgress
      showSkipButton
      scrollToFirstStep
      spotlightPadding={6}
      callback={handleCallback}
      styles={JOYRIDE_STYLES}
      locale={LOCALE}
    />
  );
}
