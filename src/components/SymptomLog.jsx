import { useState } from 'react';

const SYMPTOMS = ['Cramps', 'Bloating', 'Headache', 'Low energy', 'Tender breasts', 'Mood changes', 'Acne', 'Other'];

export default function SymptomLog({ logs, onSave, todayKey }) {
  const [selected, setSelected] = useState([]);
  const [note, setNote] = useState('');
  function toggle(symptom) {
    setSelected(current => current.includes(symptom) ? current.filter(item => item !== symptom) : [...current, symptom]);
  }
  function submit() {
    onSave({ date: todayKey, time: new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date()), symptoms: selected, note: note.trim() });
    setSelected([]);
    setNote('');
  }
  const todaysLogs = logs.filter(log => log.date === todayKey);
  return <article className="card panel" id="log">
    <div className="card-title"><h3>How are you feeling?</h3><span className="subtle">Log for today</span></div>
    <div className="symptom-grid">{SYMPTOMS.map(symptom => <button key={symptom} type="button" aria-pressed={selected.includes(symptom)} className={`chip ${selected.includes(symptom) ? 'selected' : ''}`} onClick={() => toggle(symptom)}>{symptom}</button>)}</div>
    <div className="field"><textarea value={note} onChange={event => setNote(event.target.value)} placeholder="Add a note (optional)…" aria-label="Add a note" /><button className="primary" onClick={submit}>Save log</button></div>
    <div className="logged">{todaysLogs.length ? todaysLogs.map((log, index) => <div className="log-row" key={`${log.date}-${log.time}-${index}`}>Saved {log.time}: {log.symptoms.join(', ') || 'No symptoms selected'}{log.note && <> · “{log.note}”</>}</div>) : 'Your saved notes stay on this device.'}</div>
  </article>;
}
