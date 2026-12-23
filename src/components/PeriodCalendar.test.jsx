import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PeriodCalendar from './PeriodCalendar.jsx';

const dateButton = day => screen.getByRole('gridcell', { name: new RegExp(`^2024-01-${String(day).padStart(2, '0')}`) });

function renderCalendar(overrides = {}) {
  const props = {
    open: true,
    onClose: vi.fn(),
    onSaveStart: vi.fn(),
    onRemoveStart: vi.fn(),
    onSaveLength: vi.fn(),
    periodStarts: [],
    periodDurations: {},
    periodLength: 5,
    logs: [],
    todayKey: '2024-01-15',
    ...overrides,
  };
  return { ...render(<PeriodCalendar {...props} />), props };
}

function clickAndWait(button, detail = 1) {
  act(() => {
    fireEvent.click(button, { detail });
    vi.advanceTimersByTime(501);
  });
}

describe('PeriodCalendar existing interactions', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('creates a period with a single click on an unlogged date', async () => {
    vi.useRealTimers();
    const { props } = renderCalendar();
    await userEvent.setup().click(dateButton(10));
    await waitFor(() => expect(props.onSaveStart).toHaveBeenCalledWith('2024-01-10'));

    expect(props.onSaveStart).toHaveBeenCalledTimes(1);
    expect(props.onRemoveStart).not.toHaveBeenCalled();
  });

  it('double-clicks a distinct date inside the adjustment range to add an independent start', async () => {
    vi.useRealTimers();
    const { props } = renderCalendar({ periodStarts: ['2024-01-17'], periodDurations: { '2024-01-17': 5 } });
    await userEvent.setup().dblClick(dateButton(23));
    await waitFor(() => expect(props.onSaveStart).toHaveBeenCalledWith('2024-01-23'));

    expect(props.onSaveStart).toHaveBeenCalledTimes(1);
    expect(props.onSaveLength).not.toHaveBeenCalled();
    expect(props.onRemoveStart).not.toHaveBeenCalled();
  });

  it('removes a logged period with one real click on its darker start date', async () => {
    vi.useRealTimers();
    const { props } = renderCalendar({ periodStarts: ['2024-01-08'] });
    await userEvent.setup().click(dateButton(8));
    await waitFor(() => expect(props.onRemoveStart).toHaveBeenCalledWith('2024-01-08'));

    expect(props.onRemoveStart).toHaveBeenCalledWith('2024-01-08');
    expect(props.onSaveStart).not.toHaveBeenCalled();
    expect(props.onSaveLength).not.toHaveBeenCalled();
  });

  it('shrinks an existing period window when clicking an earlier day inside it', () => {
    const { props } = renderCalendar({ periodStarts: ['2024-01-17'], periodDurations: { '2024-01-17': 5 } });
    clickAndWait(dateButton(20));

    expect(props.onSaveLength).toHaveBeenCalledWith('2024-01-17', 4);
    expect(props.onRemoveStart).not.toHaveBeenCalled();
  });

  it('extends an existing period window when clicking a later day after it', () => {
    const { props } = renderCalendar({ periodStarts: ['2024-01-17'], periodDurations: { '2024-01-17': 5 } });
    clickAndWait(dateButton(23));

    expect(props.onSaveLength).toHaveBeenCalledWith('2024-01-17', 7);
    expect(props.onRemoveStart).not.toHaveBeenCalled();
  });

  it('documents that an overlapping-window date adjusts the latest earlier start', () => {
    const { props } = renderCalendar({
      periodStarts: ['2024-01-17', '2024-01-20'],
      periodDurations: { '2024-01-17': 7, '2024-01-20': 5 },
    });
    clickAndWait(dateButton(22));

    // Existing behavior: the most recent start before the clicked date receives the adjustment.
    expect(props.onSaveLength).toHaveBeenCalledWith('2024-01-20', 3);
    expect(props.onSaveLength).not.toHaveBeenCalledWith('2024-01-17', 6);
  });

  it('keeps the 14-day adjustment boundary and starts a new period after it', () => {
    const { props } = renderCalendar({ periodStarts: ['2024-01-01'] });
    clickAndWait(dateButton(15));
    expect(props.onSaveLength).toHaveBeenCalledWith('2024-01-01', 15);
    expect(props.onSaveStart).not.toHaveBeenCalled();
    clickAndWait(dateButton(16));
    expect(props.onSaveStart).toHaveBeenCalledWith('2024-01-16');
  });

  it('navigates to previous and next months with the arrow buttons', () => {
    renderCalendar();
    expect(screen.getByText('January 2024')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByText('February 2024')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByText('January 2024')).toBeTruthy();
  });

  it('advances a month on a downward touch swipe', () => {
    const { container } = renderCalendar();
    const grid = container.querySelector('.calendar-grid');
    fireEvent.pointerDown(grid, { pointerType: 'touch', clientY: 100 });
    fireEvent.pointerUp(grid, { pointerType: 'touch', clientY: 160 });

    expect(screen.getByText('February 2024')).toBeTruthy();
  });

  it('advances a month on a downward mouse drag', () => {
    const { container } = renderCalendar();
    const grid = container.querySelector('.calendar-grid');
    fireEvent.pointerDown(grid, { pointerType: 'mouse', button: 0, clientY: 100 });
    fireEvent.pointerUp(grid, { pointerType: 'mouse', button: 0, clientY: 160 });

    expect(screen.getByText('February 2024')).toBeTruthy();
  });

  it('advances a month after the wheel threshold is crossed', () => {
    const { container } = renderCalendar();
    fireEvent.wheel(container.querySelector('.calendar-grid'), { deltaY: 80 });

    expect(screen.getByText('February 2024')).toBeTruthy();
  });

  it('keeps a saved period duration override when rendering its window', () => {
    const { props } = renderCalendar({ periodStarts: ['2024-01-08'], periodDurations: { '2024-01-08': 7 }, periodLength: 5 });

    expect(dateButton(14).getAttribute('aria-label')).toContain('period window');
    expect(dateButton(15).getAttribute('aria-label')).not.toContain('period window');
    clickAndWait(dateButton(14));
    expect(props.onSaveLength).toHaveBeenCalledWith('2024-01-08', 7);
  });
});
