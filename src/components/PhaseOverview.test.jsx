import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import PhaseOverview from './PhaseOverview.jsx';

const settings = { lastPeriod: '2024-01-01', periodStarts: ['2024-01-01'], cycleLength: 28, periodLength: 5 };
const today = new Date('2024-01-15T12:00:00');
const basePrediction = {
  status: 'personal_estimate',
  centralEstimatedNextPeriodStart: '2024-02-12',
  earliestDateFromObservedRange: '2024-02-11',
  latestDateFromObservedRange: '2024-02-13',
};

function renderOverview(prediction) {
  return render(<PhaseOverview settings={settings} today={today} onLogPeriod={() => {}} personalPrediction={prediction} />);
}

describe('PhaseOverview personal prediction summary', () => {
  it('shows the central date and observed historical range for personal estimates', () => {
    renderOverview(basePrediction);

    expect(screen.getByText(/Estimated next period:/).textContent).toContain('February 12, 2024');
    expect(screen.getByText(/Observed historical range:/).textContent).toContain('February 11, 2024 – February 13, 2024');
    expect(screen.getByText(/not a guaranteed date/)).toBeTruthy();
  });

  it('shows a provisional estimate with the one-interval limitation and no range', () => {
    renderOverview({ ...basePrediction, status: 'provisional', earliestDateFromObservedRange: '2024-02-12', latestDateFromObservedRange: '2024-02-12' });

    expect(screen.getByText(/Provisional next-period estimate:/).textContent).toContain('February 12, 2024');
    expect(screen.getByText(/one observed interval/)).toBeTruthy();
    expect(screen.queryByText(/Observed historical range:/)).toBeNull();
  });

  it('asks for more history when no observed intervals are available', () => {
    renderOverview({ status: 'insufficient_history', centralEstimatedNextPeriodStart: null });

    expect(screen.getByText(/Log more period starts/)).toBeTruthy();
    expect(screen.queryByText(/Estimated next period:/)).toBeNull();
  });

  it('renders a safe unavailable message when an estimate status has no valid date', () => {
    renderOverview({ ...basePrediction, centralEstimatedNextPeriodStart: null });

    expect(screen.getByText(/estimate is not available yet/)).toBeTruthy();
    expect(screen.queryByText(/Estimated next period:/)).toBeNull();
  });
});
