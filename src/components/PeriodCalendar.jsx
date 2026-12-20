import { useEffect, useMemo, useRef, useState } from 'react';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_MS = 86400000;
const toKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const fromKey = key => new Date(`${key}T00:00:00`);
const daysBetween = (start, end) => Math.round((Date.parse(end) - Date.parse(start)) / DAY_MS);

export default function PeriodCalendar({ open, onClose, onSaveStart, onRemoveStart, onSaveLength, periodStarts, periodDurations, periodLength, logs, todayKey }) {
  const [selectedStart, setSelectedStart] = useState(null);
  const [selectedEnd, setSelectedEnd] = useState(null);
  const [slideDirection, setSlideDirection] = useState('');
  const clickTimer = useRef(null);
  const touchStartY = useRef(null);
  const didSwipe = useRef(false);
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const date = fromKey(todayKey);
    return new Date(date.getFullYear(), date.getMonth(), 1);
  });
  const periodStartSet = useMemo(() => new Set(periodStarts), [periodStarts]);
  const loggedDaySet = useMemo(() => new Set(logs.map(log => log.date)), [logs]);
  const predictedPeriodLength = Number(periodLength) || 5;
  const periodDays = useMemo(() => {
    const days = new Set();
    for (const start of periodStarts) {
      const length = Number(periodDurations[start]) || predictedPeriodLength;
      const date = fromKey(start);
      for (let day = 0; day < length; day += 1) {
        const periodDay = new Date(date);
        periodDay.setDate(date.getDate() + day);
        days.add(toKey(periodDay));
      }
    }
    return days;
  }, [periodStarts, periodDurations, predictedPeriodLength]);

  useEffect(() => {
    if (open) {
      window.clearTimeout(clickTimer.current);
      clickTimer.current = null;
      setSelectedStart(null);
      setSelectedEnd(null);
      setSlideDirection('');
      const date = fromKey(todayKey);
      setVisibleMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    }
  }, [open, todayKey]);
  useEffect(() => () => window.clearTimeout(clickTimer.current), []);
  if (!open) return null;

  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = Array.from({ length: firstWeekday + daysInMonth }, (_, index) =>
    index < firstWeekday ? null : new Date(year, month, index - firstWeekday + 1),
  );
  const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(visibleMonth);
  const selectedLength = selectedStart && selectedEnd ? daysBetween(selectedStart, selectedEnd) + 1 : 0;
  const selectedStartLabel = selectedStart ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(fromKey(selectedStart)) : '';
  const selectedEndLabel = selectedEnd ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(fromKey(selectedEnd)) : '';

  function moveMonth(amount) {
    setSlideDirection(amount > 0 ? 'next' : 'previous');
    setVisibleMonth(new Date(year, month + amount, 1));
  }
  function chooseDate(key) {
    if (periodStartSet.has(key)) {
      const currentLength = Number(periodDurations[key]) || predictedPeriodLength;
      const end = fromKey(key);
      end.setDate(end.getDate() + currentLength - 1);
      setSelectedStart(key);
      setSelectedEnd(toKey(end));
      return;
    }

    const earlierStarts = periodStarts.filter(start => start < key && daysBetween(start, key) < 15);
    const existingStart = earlierStarts.at(-1);
    if (existingStart) {
      onSaveLength(existingStart, daysBetween(existingStart, key) + 1);
      setSelectedStart(existingStart);
      setSelectedEnd(key);
      return;
    }

    if (periodDays.has(key)) return;
    onSaveStart(key);
    const end = fromKey(key);
    end.setDate(end.getDate() + predictedPeriodLength - 1);
    setSelectedStart(key);
    setSelectedEnd(toKey(end));
  }
  function handleClick(event, key) {
    if (didSwipe.current) {
      didSwipe.current = false;
      return;
    }
    if (event.detail > 1) return;
    window.clearTimeout(clickTimer.current);
    clickTimer.current = window.setTimeout(() => {
      clickTimer.current = null;
      chooseDate(key);
    }, 500);
  }
  function handleDoubleClick(key) {
    window.clearTimeout(clickTimer.current);
    clickTimer.current = null;
    if (periodStartSet.has(key)) return;
    onSaveStart(key);
    const end = fromKey(key);
    end.setDate(end.getDate() + predictedPeriodLength - 1);
    setSelectedStart(key);
    setSelectedEnd(toKey(end));
  }
  function handleTouchStart(event) {
    touchStartY.current = event.touches[0].clientY;
  }
  function handleTouchEnd(event) {
    if (touchStartY.current === null) return;
    const distance = event.changedTouches[0].clientY - touchStartY.current;
    touchStartY.current = null;
    if (Math.abs(distance) < 45) return;
    didSwipe.current = true;
    window.clearTimeout(clickTimer.current);
    clickTimer.current = null;
    moveMonth(distance > 0 ? 1 : -1);
    window.setTimeout(() => { didSwipe.current = false; }, 500);
  }
  function removeSelectedPeriod() {
    if (!selectedStart) return;
    onRemoveStart(selectedStart);
    setSelectedStart(null);
    setSelectedEnd(null);
  }

  return <div className="modal-back open" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="modal calendar-modal" role="dialog" aria-modal="true" aria-labelledby="calendar-title">
      <div className="calendar-heading"><div><div className="eyebrow">YOUR CYCLE</div><h2 id="calendar-title">Period calendar</h2></div><button className="calendar-close" onClick={onClose} aria-label="Close calendar">×</button></div>
      <p className="calendar-intro">Tap a date after an existing start to set that window’s last day. Double-click or double-tap a date to log another {predictedPeriodLength}-day period window. Swipe down for the next month.</p>
      <div className="month-nav"><button type="button" onClick={() => moveMonth(-1)} aria-label="Previous month">‹</button><strong>{monthLabel}</strong><button type="button" onClick={() => moveMonth(1)} aria-label="Next month">›</button></div>
      <div key={`${year}-${month}`} className={`calendar-grid ${slideDirection ? `slide-${slideDirection}` : ''}`} role="grid" aria-label={monthLabel} onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
        {WEEKDAYS.map(day => <div className="weekday" role="columnheader" key={day}>{day}</div>)}
        {cells.map((date, index) => {
          if (!date) return <span className="calendar-empty" key={`empty-${index}`} />;
          const key = toKey(date);
          const selectedRange = selectedStart && selectedEnd && key >= selectedStart && key <= selectedEnd;
          const classes = ['calendar-day', periodDays.has(key) && 'period-day', periodStartSet.has(key) && 'period-start', selectedRange && 'chosen', loggedDaySet.has(key) && 'has-log', key === todayKey && 'today'].filter(Boolean).join(' ');
          return <button key={key} type="button" role="gridcell" aria-label={`${key}${periodDays.has(key) ? ', period window' : ''}${periodStartSet.has(key) ? ', period started' : ''}${loggedDaySet.has(key) ? ', symptom log' : ''}`} aria-pressed={Boolean(selectedRange)} className={classes} onClick={event => handleClick(event, key)} onDoubleClick={() => handleDoubleClick(key)}>
            <span>{date.getDate()}</span>{periodStartSet.has(key) && <i className="calendar-mark" />}{loggedDaySet.has(key) && <i className="symptom-mark" />}
          </button>;
        })}
      </div>
      <div className="calendar-legend"><span><i className="legend-period" />Period window</span><span><i className="legend-log" />Symptom log</span></div>
      <div className="calendar-selected"><span>{selectedStart ? 'Selected period window' : 'Tap a date to log or adjust'}</span>{selectedStart && <strong>{selectedStartLabel}–{selectedEndLabel} · {selectedLength} days</strong>}</div>
      {selectedStart && <div className="window-actions"><span>Period starts {selectedStartLabel}</span><button type="button" className="remove-period" onClick={removeSelectedPeriod}>Remove period</button></div>}
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Done</button></div>
    </section>
  </div>;
}
