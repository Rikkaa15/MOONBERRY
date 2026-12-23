import { formatDate, getCycleStatus } from '../lib/cycle.js';

const PHASE_CONTENT = {
  menstrual: { title: 'Your menstrual phase', description: 'A slower pace can feel good today. Your body is shedding its uterine lining.', emoji: '🌷' },
  follicular: { title: 'Your follicular phase', description: 'As your period ends, hormones shift and an egg begins to mature. Notice how your energy feels.', emoji: '🌱' },
  ovulation: { title: 'Around ovulation', description: 'Ovulation timing is an estimate. Some people notice changes in discharge or energy around this time.', emoji: '🌼' },
  luteal: { title: 'Your luteal phase', description: 'After ovulation, your body moves through the luteal phase. Rest and symptom notes can help you spot patterns.', emoji: '🌙' },
};

function displayDate(dateKey) {
  if (typeof dateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const date = new Date(`${dateKey}T00:00:00`);
  const [year, month, day] = dateKey.split('-').map(Number);
  if (Number.isNaN(date.getTime()) || date.getFullYear() !== year || date.getMonth() + 1 !== month || date.getDate() !== day) return null;
  return formatDate(date, { month: 'long', day: 'numeric', year: 'numeric' });
}

function PredictionSummary({ prediction }) {
  const centralDate = displayDate(prediction?.centralEstimatedNextPeriodStart);
  const earliestDate = displayDate(prediction?.earliestDateFromObservedRange);
  const latestDate = displayDate(prediction?.latestDateFromObservedRange);

  if (prediction?.status === 'personal_estimate' && centralDate) {
    return <div className="cycle-foot">
      <strong>Estimated next period: {centralDate}</strong>
      {earliestDate && latestDate && <div>Observed historical range: {earliestDate} – {latestDate}</div>}
      <div>This is an estimate, not a guaranteed date or a validated prediction range.</div>
    </div>;
  }

  if (prediction?.status === 'provisional' && centralDate) {
    return <div className="cycle-foot">
      <strong>Provisional next-period estimate: {centralDate}</strong>
      <div>Based on one observed interval; this does not establish a personal pattern.</div>
    </div>;
  }

  if (prediction?.status === 'insufficient_history') {
    return <div className="cycle-foot">Log more period starts to build enough history for a personal next-period estimate.</div>;
  }

  return <div className="cycle-foot">A personal next-period estimate is not available yet. More valid period history may be needed.</div>;
}

export default function PhaseOverview({ settings, today, onLogPeriod, personalPrediction }) {
  const cycle = getCycleStatus(settings, today);
  const content = PHASE_CONTENT[cycle.phase];
  return <>
    <section className="hero">
      <article className="card phase-card">
        <div className="phase-copy">
          <span className="phase-day">Cycle day {cycle.day} · {cycle.phase === 'ovulation' ? 'estimated ovulation' : cycle.phase}</span>
          <h2>{content.title}</h2>
          <p>{content.description}</p>
        </div>
        <button type="button" className="orb" aria-label="Open the period calendar" onClick={onLogPeriod}>{content.emoji}</button>
        <button type="button" className="primary log-period-cta" onClick={onLogPeriod}>Log period</button>
      </article>
      <article className="card cycle-card">
        <div className="card-title"><h3>Your cycle at a glance</h3><span className="subtle">Estimated</span></div>
        <div className="cycle-ring-wrap">
          <div className="ring"><div className="ring-inner"><b>{cycle.day}</b><span>cycle day</span></div></div>
          <div className="legend">
            <div><i className="dot men" />Menstrual</div><div><i className="dot fol" />Follicular</div>
            <div><i className="dot ovu" />Estimated ovulation</div><div><i className="dot lut" />Luteal</div>
          </div>
        </div>
        <PredictionSummary prediction={personalPrediction} />
      </article>
    </section>
    <section className="bottom">
      <article className="card mini"><div className="mini-icon">📖</div><div><h4>Get to know your cycle</h4><p>Phase dates are estimates, not a diagnosis.</p></div><a className="outline learn-link" href="#care">Learn more</a></article>
    </section>
  </>;
}
