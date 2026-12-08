import { useEffect, useState } from 'react';

export default function SettingsModal({ open, settings, onClose, onSave }) {
  const [form, setForm] = useState(settings);
  useEffect(() => { setForm(settings); }, [settings, open]);
  if (!open) return null;
  function update(key, value) { setForm(current => ({ ...current, [key]: value })); }
  function submit(event) {
    event.preventDefault();
    const cycleLength = Number(form.cycleLength), periodLength = Number(form.periodLength);
    if (!form.lastPeriod || cycleLength < 15 || cycleLength > 60 || periodLength < 1 || periodLength > 15) return;
    onSave({ lastPeriod: form.lastPeriod, cycleLength, periodLength });
  }
  return <div className="modal-back open" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <form className="modal" onSubmit={submit}>
      <h2>Your cycle settings</h2>
      <label htmlFor="lastPeriod">First day of your last period</label><input id="lastPeriod" type="date" value={form.lastPeriod} onChange={event => update('lastPeriod', event.target.value)} required />
      <label htmlFor="cycleLength">Typical cycle length (days)</label><input id="cycleLength" type="number" min="15" max="60" value={form.cycleLength} onChange={event => update('cycleLength', event.target.value)} required />
      <label htmlFor="periodLength">Typical period length (days)</label><input id="periodLength" type="number" min="1" max="15" value={form.periodLength} onChange={event => update('periodLength', event.target.value)} required />
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary">Save settings</button></div>
    </form>
  </div>;
}
