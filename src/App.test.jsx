import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from './App.jsx';

function renderApp() {
  return render(<App />);
}

async function enterDashboard() {
  const view = renderApp();
  fireEvent.click(screen.getByRole('button', { name: 'Open the Moonberry dashboard' }));
  await screen.findByRole('navigation', {}, { timeout: 4500 });
  return view;
}

describe('Moonberry existing app behavior', () => {
  it('shows a dedicated welcome screen before the dashboard and enters without changing saved cycle data', async () => {
    const saved = {
      lastPeriod: '2025-03-01', cycleLength: 30, periodLength: 5,
      periodStarts: ['2025-02-01', '2025-03-01'], periodDurations: { '2025-02-01': 4 },
      logs: [{ date: '2025-03-02', note: 'A little rest' }],
    };
    localStorage.setItem('moonberry-data', JSON.stringify(saved));
    renderApp();

    expect(screen.getByRole('heading', { name: 'A little space to understand your cycle.' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open the Moonberry dashboard' })).toBeTruthy();
    expect(screen.getByRole('img', { name: /watercolour botanical scene/i }).getAttribute('src')).toBe('/images/moonberry-welcome.png');
    expect(screen.getByText("Your body has its own rhythm. Let's get to know it together.")).toBeTruthy();
    expect(document.querySelector('.welcome-screen svg')).toBeNull();
    expect(screen.queryByRole('navigation')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Open the Moonberry dashboard' }));

    expect(await screen.findByRole('navigation', {}, { timeout: 4500 })).toBeTruthy();
    await waitFor(() => expect(JSON.parse(localStorage.getItem('moonberry-data'))).toMatchObject(saved));
  });

  it('keeps the welcome layer visible after a small scroll so the reveal can be continued', () => {
    renderApp();
    const welcome = screen.getByRole('button', { name: 'Open the Moonberry dashboard' });

    fireEvent.wheel(welcome, { deltaY: 12 });

    expect(document.querySelector('.shell')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open the Moonberry dashboard' })).toBeTruthy();
  });

  it('creates one prediction snapshot across repeated renders and reloads', async () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const periodStarts = [56, 28, 0].map(offset => {
      const date = new Date(today);
      date.setDate(date.getDate() - offset);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    });
    localStorage.setItem('moonberry-data', JSON.stringify({
      lastPeriod: periodStarts.at(-1), cycleLength: 28, periodLength: 5,
      periodStarts, periodDurations: {}, logs: [],
    }));

    const firstMount = await enterDashboard();
    await waitFor(() => expect(JSON.parse(localStorage.getItem('moonberry-data')).predictionHistory).toHaveLength(1));
    firstMount.rerender(<App />);
    firstMount.unmount();
    await enterDashboard();

    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem('moonberry-data'));
      expect(saved.predictionHistory).toHaveLength(1);
      expect(saved.predictionOutcomes).toEqual([]);
      expect(saved.periodStarts).toEqual(periodStarts);
    });
  });

  it('connects logged cycle history to the personal next-period estimate', async () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const periodStarts = [];
    for (let cycle = 4; cycle >= 0; cycle -= 1) {
      const start = new Date(today);
      start.setDate(start.getDate() - cycle * 28);
      periodStarts.push(`${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`);
    }
    localStorage.setItem('moonberry-data', JSON.stringify({
      lastPeriod: periodStarts.at(-1),
      cycleLength: 28,
      periodLength: 5,
      periodStarts,
      periodDurations: {},
      logs: [],
    }));

    await enterDashboard();

    expect(screen.getByText(/Estimated next period:/)).toBeTruthy();
    expect(screen.getByText(/Observed historical range:/)).toBeTruthy();
  });

  it('shows the more-history message instead of a default personalized date when history is empty', async () => {
    localStorage.setItem('moonberry-data', JSON.stringify({
      lastPeriod: '2024-01-01', cycleLength: 28, periodLength: 5,
      periodStarts: [], periodDurations: {}, logs: [],
    }));

    await enterDashboard();

    expect(screen.getByText(/Log more period starts/)).toBeTruthy();
    expect(screen.queryByText(/Estimated next period:/)).toBeNull();
  });

  it('keeps the existing in-page navigation links', async () => {
    await enterDashboard();

    const todayLink = screen.getByRole('link', { name: 'Today' });
    const logLink = screen.getByRole('link', { name: 'My log' });
    const careLink = screen.getByRole('link', { name: 'Care & learn' });
    expect(todayLink.getAttribute('href')).toBe('#today');
    expect(logLink.getAttribute('href')).toBe('#log');
    expect(careLink.getAttribute('href')).toBe('#care');
    expect(document.querySelector('#today')).toBeTruthy();
    expect(document.querySelector('#log')).toBeTruthy();
    expect(document.querySelector('#care')).toBeTruthy();
    fireEvent.click(logLink);
    fireEvent.click(careLink);
    fireEvent.click(todayLink);
    expect(todayLink.getAttribute('href')).toBe('#today');
  });

  it('saves a symptom log and retrieves it after remounting the app', async () => {
    const firstMount = await enterDashboard();
    fireEvent.click(screen.getByRole('button', { name: 'Cramps' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Add a note' }), { target: { value: 'Warm tea helped.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save log' }));

    await waitFor(() => {
      const data = JSON.parse(localStorage.getItem('moonberry-data'));
      expect(data.logs).toHaveLength(1);
      expect(data.logs[0]).toMatchObject({ symptoms: ['Cramps'], note: 'Warm tea helped.' });
    });
    expect(screen.getByText(/Saved .* Cramps/)).toBeTruthy();

    firstMount.unmount();
    await enterDashboard();
    expect(await screen.findByText(/Saved .* Cramps/)).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('moonberry-data')).logs[0].note).toBe('Warm tea helped.');
  });

  it('opens and saves cycle settings using the existing settings control', async () => {
    await enterDashboard();
    fireEvent.click(screen.getByRole('button', { name: 'Cycle settings' }));
    expect(screen.getByRole('heading', { name: 'Your cycle settings' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Typical cycle length (days)'), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save settings' }));

    await waitFor(() => expect(JSON.parse(localStorage.getItem('moonberry-data')).cycleLength).toBe(30));
    expect(screen.queryByRole('heading', { name: 'Your cycle settings' })).toBeNull();
  });

  it('removes the complete stored period window when its start date is clicked', async () => {
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    localStorage.setItem('moonberry-data', JSON.stringify({
      lastPeriod: todayKey,
      cycleLength: 28,
      periodLength: 5,
      periodStarts: [todayKey],
      periodDurations: { [todayKey]: 5 },
      logs: [],
    }));
    await enterDashboard();

    fireEvent.click(screen.getByRole('button', { name: 'Log period' }));
    const startCell = await screen.findByRole('gridcell', { name: new RegExp(`^${todayKey}`) });
    const visibleWindowKeys = [];
    for (let offset = 0; offset < 5; offset += 1) {
      const date = new Date(`${todayKey}T00:00:00`);
      date.setDate(date.getDate() + offset);
      if (date.getMonth() === today.getMonth()) {
        visibleWindowKeys.push(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`);
      }
    }
    expect(startCell.getAttribute('aria-label')).toContain('period started');
    visibleWindowKeys.forEach(key => expect(screen.getByRole('gridcell', { name: new RegExp(`^${key}`) }).getAttribute('aria-label')).toContain('period window'));

    await userEvent.setup().click(startCell);
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem('moonberry-data'));
      expect(saved.periodStarts).toEqual([]);
      expect(saved.periodDurations).toEqual({});
    });
    visibleWindowKeys.forEach(key => expect(screen.getByRole('gridcell', { name: new RegExp(`^${key}`) }).getAttribute('aria-label')).not.toContain('period window'));
  });

  it('keeps a nearby double-click period independent and removes either start separately', async () => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const firstStart = `${year}-${month}-01`;
    const secondStart = `${year}-${month}-07`;
    localStorage.setItem('moonberry-data', JSON.stringify({
      lastPeriod: firstStart,
      cycleLength: 28,
      periodLength: 5,
      periodStarts: [firstStart],
      periodDurations: { [firstStart]: 6 },
      logs: [],
    }));
    await enterDashboard();
    fireEvent.click(screen.getByRole('button', { name: 'Log period' }));
    const user = userEvent.setup();

    await user.dblClick(screen.getByRole('gridcell', { name: new RegExp(`^${secondStart}`) }));
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem('moonberry-data'));
      expect(saved.periodStarts).toEqual([firstStart, secondStart]);
      expect(saved.periodDurations).toEqual({ [firstStart]: 6 });
    });

    await user.click(screen.getByRole('gridcell', { name: new RegExp(`^${firstStart}`) }));
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem('moonberry-data'));
      expect(saved.periodStarts).toEqual([secondStart]);
      expect(saved.periodDurations).toEqual({});
    });

    await user.click(screen.getByRole('gridcell', { name: new RegExp(`^${secondStart}`) }));
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem('moonberry-data'));
      expect(saved.periodStarts).toEqual([]);
      expect(saved.periodDurations).toEqual({});
    });
  });

  it('preserves all period settings, duration overrides, and logs after remounting', async () => {
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const existingData = {
      lastPeriod: '2024-01-08',
      cycleLength: 31,
      periodLength: 6,
      periodStarts: ['2023-12-10', '2024-01-08'],
      periodDurations: { '2023-12-10': 4, '2024-01-08': 7 },
      logs: [{ date: todayKey, time: '9:30 AM', symptoms: ['Cramps'], note: 'Rested' }],
    };
    localStorage.setItem('moonberry-data', JSON.stringify(existingData));

    const firstMount = await enterDashboard();
    await waitFor(() => expect(JSON.parse(localStorage.getItem('moonberry-data'))).toMatchObject(existingData));
    expect(JSON.parse(localStorage.getItem('moonberry-data')).predictionHistory).toEqual([]);
    firstMount.unmount();
    await enterDashboard();

    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem('moonberry-data'));
      expect(saved).toMatchObject(existingData);
      expect(saved.predictionHistory).toEqual([]);
      expect(saved.predictionOutcomes).toEqual([]);
    });
    expect(screen.getByText(/Saved 9:30 AM: Cramps/)).toBeTruthy();
  });
});
