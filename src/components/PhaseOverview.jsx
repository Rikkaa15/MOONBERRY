import { formatDate, getCycleStatus } from '../lib/cycle.js';

const PHASE_CONTENT = {
  menstrual: { title: 'Your menstrual phase', description: 'A slower pace can feel good today. Your body is shedding its uterine lining.', emoji: '🌷' },
  follicular: { title: 'Your follicular phase', description: 'As your period ends, hormones shift and an egg begins to mature. Notice how your energy feels.', emoji: '🌱' },
  ovulation: { title: 'Around ovulation', description: 'Ovulation timing is an estimate. Some people notice changes in discharge or energy around this time.', emoji: '🌼' },
  luteal: { title: 'Your luteal phase', description: 'After ovulation, your body moves through the luteal phase. Rest and symptom notes can help you spot patterns.', emoji: '🌙' },
};

export default function PhaseOverview({ settings, today, onLogPeriod }) {
  const cycle = getCycleStatus(settings, today);
  const content = PHASE_CONTENT[cycle.phase];
  return <>
    <section className="hero">
      <article className="card phase-card">
        <div className="phase-copy">
          <span className="phase-day">Cycle day {cycle.day} · {cycle.phase}</span>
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
            <div><i className="dot ovu" />Ovulation</div><div><i className="dot lut" />Luteal</div>
          </div>
        </div>
        <div className="cycle-foot">Next period estimate: {formatDate(cycle.nextPeriod)} · Based on a {cycle.cycleLength}-day cycle. This is only an estimate.</div>
      </article>
    </section>
    <section className="bottom">
      <article className="card mini"><div className="mini-icon">📖</div><div><h4>Get to know your cycle</h4><p>Phase dates are estimates, not a diagnosis.</p></div><a className="outline learn-link" href="#care">Learn more</a></article>
    </section>
  </>;
}
