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
  const pointerStartY = useRef(null);
  const wheelDistance = useRef(0);
  const wheelLock = useRef(null);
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
      window.clearTimeout(wheelLock.current);
      clickTimer.current = null;
      wheelLock.current = null;
      wheelDistance.current = 0;
      setSelectedStart(null);
      setSelectedEnd(null);
      setSlideDirection('');
      const date = fromKey(todayKey);
      setVisibleMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    }
  }, [open, todayKey]);
  useEffect(() => () => {
    window.clearTimeout(clickTimer.current);
    window.clearTimeout(wheelLock.current);
  }, []);
  if (!open) return null;

  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = Array.from({ length: firstWeekday + daysInMonth }, (_, index) =>
    index < firstWeekday ? null : new Date(year, month, index - firstWeekday + 1),
  );
  const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(visibleMonth);
  function moveMonth(amount) {
    window.clearTimeout(clickTimer.current);
    clickTimer.current = null;
    setSlideDirection(amount > 0 ? 'next' : 'previous');
    setVisibleMonth(new Date(year, month + amount, 1));
  }
  function chooseDate(key) {
    if (periodStartSet.has(key)) {
      onRemoveStart(key);
      setSelectedStart(null);
      setSelectedEnd(null);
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
    const clickCount = event.detail;
    window.clearTimeout(clickTimer.current);
    clickTimer.current = window.setTimeout(() => {
      clickTimer.current = null;
      if (clickCount === 2) {
        if (periodStartSet.has(key)) return;
        onSaveStart(key);
        const end = fromKey(key);
        end.setDate(end.getDate() + predictedPeriodLength - 1);
        setSelectedStart(key);
        setSelectedEnd(toKey(end));
        return;
      }
      chooseDate(key);
    }, 500);
  }
  function handlePointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointerStartY.current = event.clientY;
  }
  function handlePointerUp(event) {
    if (pointerStartY.current === null) return;
    const distance = event.clientY - pointerStartY.current;
    pointerStartY.current = null;
    if (Math.abs(distance) < 45) return;
    didSwipe.current = true;
    window.clearTimeout(clickTimer.current);
    clickTimer.current = null;
    moveMonth(distance > 0 ? 1 : -1);
    window.setTimeout(() => { didSwipe.current = false; }, 500);
  }
  function handleWheel(event) {
    wheelDistance.current += event.deltaY;
    if (Math.abs(wheelDistance.current) < 75 || wheelLock.current) return;
    const direction = wheelDistance.current > 0 ? 1 : -1;
    wheelDistance.current = 0;
    event.preventDefault();
    moveMonth(direction);
    wheelLock.current = window.setTimeout(() => {
      wheelLock.current = null;
      wheelDistance.current = 0;
    }, 450);
  }
  function closeCalendar() {
    window.clearTimeout(clickTimer.current);
    clickTimer.current = null;
    onClose();
  }

  return <div className="modal-back open" onMouseDown={event => { if (event.target === event.currentTarget) closeCalendar(); }}>
    <section className="modal calendar-modal" role="dialog" aria-modal="true" aria-labelledby="calendar-title">
      <div className="calendar-heading"><div><div className="eyebrow">YOUR CYCLE</div><h2 id="calendar-title">Period calendar</h2></div><button className="calendar-close" onClick={closeCalendar} aria-label="Close calendar">×</button></div>
      <p className="calendar-intro">Single-click an unshaded date to log or adjust a period. Click the darker start date again to remove its whole window; click another shaded date to change the last day. Double-click to add another {predictedPeriodLength}-day window. Swipe down for the next month.</p>
      <div className="month-nav"><button type="button" onClick={() => moveMonth(-1)} aria-label="Previous month">‹</button><strong>{monthLabel}</strong><button type="button" onClick={() => moveMonth(1)} aria-label="Next month">›</button></div>
      <div key={`${year}-${month}`} className={`calendar-grid ${slideDirection ? `slide-${slideDirection}` : ''}`} role="grid" aria-label={monthLabel} onPointerDown={handlePointerDown} onPointerUp={handlePointerUp} onPointerCancel={() => { pointerStartY.current = null; }} onWheel={handleWheel}>
        {WEEKDAYS.map(day => <div className="weekday" role="columnheader" key={day}>{day}</div>)}
        {cells.map((date, index) => {
          if (!date) return <span className="calendar-empty" key={`empty-${index}`} />;
          const key = toKey(date);
          const selectedRange = selectedStart && selectedEnd && key >= selectedStart && key <= selectedEnd;
          const classes = ['calendar-day', periodDays.has(key) && 'period-day', periodStartSet.has(key) && 'period-start', selectedRange && 'chosen', loggedDaySet.has(key) && 'has-log', key === todayKey && 'today'].filter(Boolean).join(' ');
          return <button key={key} type="button" role="gridcell" aria-label={`${key}${periodDays.has(key) ? ', period window' : ''}${periodStartSet.has(key) ? ', period started' : ''}${loggedDaySet.has(key) ? ', symptom log' : ''}`} aria-pressed={Boolean(selectedRange)} className={classes} onClick={event => handleClick(event, key)}>
            <span>{date.getDate()}</span>{periodStartSet.has(key) && <i className="calendar-mark" />}{loggedDaySet.has(key) && <i className="symptom-mark" />}
          </button>;
        })}
      </div>
      <div className="calendar-legend"><span><i className="legend-period" />Period window</span><span><i className="legend-log" />Symptom log</span></div>
      <div className="modal-actions"><button type="button" className="secondary" onClick={closeCalendar}>Done</button></div>
    </section>
  </div>;
}
