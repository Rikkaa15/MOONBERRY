import { useEffect, useMemo, useState } from 'react';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const toKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const fromKey = key => new Date(`${key}T00:00:00`);

export default function PeriodCalendar({ open, onClose, onSaveStart, onRemoveStart, onSaveLength, periodStarts, periodDurations, periodLength, logs, todayKey }) {
  const [selectedDate, setSelectedDate] = useState(null);
  const [draftLength, setDraftLength] = useState(Number(periodLength) || 5);
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const date = fromKey(todayKey);
    return new Date(date.getFullYear(), date.getMonth(), 1);
  });
  const periodStartSet = useMemo(() => new Set(periodStarts), [periodStarts]);
  const loggedDaySet = useMemo(() => new Set(logs.map(log => log.date)), [logs]);
  const predictedPeriodLength = Number(periodLength) || 5;
  const selectedStart = selectedDate && (periodStartSet.has(selectedDate) ? selectedDate : periodStarts.filter(start => {
    const length = Number(periodDurations[start]) || predictedPeriodLength;
    const elapsed = Math.round((Date.parse(selectedDate) - Date.parse(start)) / 86400000);
    return elapsed >= 0 && elapsed < length;
  }).at(-1));
  const selectedIsLogged = Boolean(selectedStart);
  const selectedWindowLength = Number(periodDurations[selectedStart]) || predictedPeriodLength;
  const hasLengthChange = selectedIsLogged && draftLength !== selectedWindowLength;
  const periodDays = useMemo(() => {
    const days = new Set();
    for (const start of periodStarts) {
      const length = start === selectedStart ? draftLength : Number(periodDurations[start]) || predictedPeriodLength;
      const date = fromKey(start);
      for (let day = 0; day < length; day += 1) {
        const periodDay = new Date(date);
        periodDay.setDate(date.getDate() + day);
        days.add(toKey(periodDay));
      }
    }
    return days;
  }, [periodStarts, periodDurations, predictedPeriodLength, selectedStart, draftLength]);
  const previewDays = new Set();
  if (selectedDate && !selectedIsLogged) {
    const start = fromKey(selectedDate);
    for (let day = 0; day < predictedPeriodLength; day += 1) {
      const previewDate = new Date(start);
      previewDate.setDate(start.getDate() + day);
      previewDays.add(toKey(previewDate));
    }
  }

  useEffect(() => {
    if (open) {
      setSelectedDate(null);
      setDraftLength(Number(periodLength) || 5);
      const date = fromKey(todayKey);
      setVisibleMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    }
  }, [open, todayKey]);
  useEffect(() => {
    setDraftLength(Number(periodDurations[selectedStart]) || Number(periodLength) || 5);
  }, [selectedStart, periodDurations, periodLength]);
  if (!open) return null;

  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = Array.from({ length: firstWeekday + daysInMonth }, (_, index) =>
    index < firstWeekday ? null : new Date(year, month, index - firstWeekday + 1),
  );
  const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(visibleMonth);
  const today = fromKey(todayKey);
  const canMoveForward = visibleMonth < new Date(today.getFullYear(), today.getMonth(), 1);
  const selectedLabel = selectedDate ? new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(fromKey(selectedStart || selectedDate)) : '';

  function moveMonth(amount) {
    setVisibleMonth(new Date(year, month + amount, 1));
  }
  function chooseDate(key) {
    if (periodStartSet.has(key)) {
      setSelectedDate(null);
      onRemoveStart(key);
      return;
    }
    setSelectedDate(key);
    if (!periodDays.has(key) && key <= todayKey) {
      setDraftLength(predictedPeriodLength);
      onSaveStart(key);
    }
  }
  function saveLength() {
    if (selectedStart) onSaveLength(selectedStart, draftLength);
  }

  return <div className="modal-back open" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="modal calendar-modal" role="dialog" aria-modal="true" aria-labelledby="calendar-title">
      <div className="calendar-heading"><div><div className="eyebrow">YOUR CYCLE</div><h2 id="calendar-title">Period calendar</h2></div><button className="calendar-close" onClick={onClose} aria-label="Close calendar">×</button></div>
      <p className="calendar-intro">Tap a start date to log its {predictedPeriodLength}-day window. Tap a logged start date again to remove that window. Dates inside an existing window won’t add another period.</p>
      <div className="month-nav"><button type="button" onClick={() => moveMonth(-1)} aria-label="Previous month">‹</button><strong>{monthLabel}</strong><button type="button" onClick={() => moveMonth(1)} disabled={!canMoveForward} aria-label="Next month">›</button></div>
      <div className="calendar-grid" role="grid" aria-label={monthLabel}>
        {WEEKDAYS.map(day => <div className="weekday" role="columnheader" key={day}>{day}</div>)}
        {cells.map((date, index) => {
          if (!date) return <span className="calendar-empty" key={`empty-${index}`} />;
          const key = toKey(date);
          const isFuture = key > todayKey;
          const classes = ['calendar-day', (periodDays.has(key) || previewDays.has(key)) && 'period-day', previewDays.has(key) && 'preview-day', periodStartSet.has(key) && 'period-start', loggedDaySet.has(key) && 'has-log', key === selectedDate && 'chosen', key === todayKey && 'today'].filter(Boolean).join(' ');
          return <button key={key} type="button" role="gridcell" aria-label={`${key}${periodDays.has(key) || previewDays.has(key) ? ', period window' : ''}${periodStartSet.has(key) ? ', period started, tap to remove' : ''}${loggedDaySet.has(key) ? ', symptom log' : ''}`} aria-pressed={key === selectedDate} className={classes} disabled={isFuture} onClick={() => chooseDate(key)}>
            <span>{date.getDate()}</span>{periodStartSet.has(key) && <i className="calendar-mark" />}{loggedDaySet.has(key) && <i className="symptom-mark" />}
          </button>;
        })}
      </div>
      <div className="calendar-legend"><span><i className="legend-period" />Period window</span><span><i className="legend-log" />Symptom log</span></div>
      <div className="calendar-selected"><span>{selectedIsLogged ? 'Period window' : selectedDate ? 'Selected start' : 'Tap a date to log or remove'}</span>{selectedDate && <strong>{selectedLabel} · {selectedIsLogged ? draftLength : predictedPeriodLength} days</strong>}</div>
      {selectedIsLogged && <div className="window-adjust"><span>Adjust this period’s window</span><div className="length-stepper"><button type="button" aria-label="Shorten period window" onClick={() => setDraftLength(length => Math.max(1, length - 1))} disabled={draftLength <= 1}>−</button><strong>{draftLength} days</strong><button type="button" aria-label="Lengthen period window" onClick={() => setDraftLength(length => Math.min(15, length + 1))} disabled={draftLength >= 15}>+</button></div>{hasLengthChange && <button type="button" className="save-length" onClick={saveLength}>Save length</button>}</div>}
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Done</button></div>
    </section>
  </div>;
}
