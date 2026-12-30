import { useEffect, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import CarePanel from './components/CarePanel.jsx';
import PhaseOverview from './components/PhaseOverview.jsx';
import PeriodCalendar from './components/PeriodCalendar.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import SymptomLog from './components/SymptomLog.jsx';
import WelcomeScreen from './components/WelcomeScreen.jsx';
import { DEFAULT_SETTINGS, formatDate } from './lib/cycle.js';
import { calculatePersonalCycleStats } from './lib/personalCycleStats.js';
import { estimateNextPeriodFromStats } from './lib/personalNextPeriod.js';
import { ensurePredictionSnapshot, logPeriodStartWithOutcome, retractOutcomesForPeriodStart } from './lib/predictionFeedback.js';
import { loadAppData, saveAppData } from './lib/storage.js';

const INITIAL_DATA = { ...DEFAULT_SETTINGS, periodStarts: [], periodDurations: {}, logs: [], predictionHistory: [], predictionOutcomes: [] };
const today = new Date();
today.setHours(0, 0, 0, 0);
const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

export default function App() {
  const [data, setData] = useState(() => {
    const loaded = loadAppData(INITIAL_DATA);
    const stats = calculatePersonalCycleStats(loaded, todayKey);
    const prediction = estimateNextPeriodFromStats(stats);
    return ensurePredictionSnapshot(loaded, prediction, todayKey);
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [hasEntered, setHasEntered] = useState(false);
  const [transitionStarted, setTransitionStarted] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const welcomeProgress = useMotionValue(0);
  const dashboardOpacity = useTransform(welcomeProgress, [0, 0.72, 1], [0, 0.52, 1]);
  const dashboardY = useTransform(welcomeProgress, [0, 1], prefersReducedMotion ? [0, 0] : [28, 0]);
  const personalCycleStats = calculatePersonalCycleStats(data, todayKey);
  const nextPeriodEstimate = estimateNextPeriodFromStats(personalCycleStats);

  useEffect(() => { saveAppData(data); }, [data]);
  function showToast(message) {
    setToast(message);
    window.setTimeout(() => setToast(''), 2400);
  }
  function saveLog(log) {
    setData(current => ({ ...current, logs: [log, ...current.logs] }));
    showToast('Your check-in is saved on this device.');
  }
  function saveSettings(settings) {
    setData(current => ({ ...current, ...settings }));
    setSettingsOpen(false);
    showToast('Cycle settings updated.');
  }
  function savePeriodStart(date) {
    setData(current => {
      const withOutcome = logPeriodStartWithOutcome(current, date, todayKey);
      if (withOutcome === current) return current;
      const stats = calculatePersonalCycleStats(withOutcome, todayKey);
      const prediction = estimateNextPeriodFromStats(stats);
      return ensurePredictionSnapshot(withOutcome, prediction, todayKey);
    });
    showToast(`Period window logged from ${new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(`${date}T00:00:00`))}.`);
  }
  function removePeriodStart(date) {
    setData(current => {
      const periodStarts = (current.periodStarts || []).filter(start => start !== date);
      const periodDurations = { ...current.periodDurations };
      delete periodDurations[date];
      const lengths = Object.values(periodDurations);
      const periodLength = lengths.length ? Math.round(lengths.reduce((sum, length) => sum + length, 0) / lengths.length) : 5;
      const lastPeriod = periodStarts.filter(start => start <= todayKey).at(-1) || todayKey;
      const updated = { ...current, periodStarts, periodDurations, periodLength, lastPeriod };
      const retracted = retractOutcomesForPeriodStart(updated, date, todayKey);
      const stats = calculatePersonalCycleStats(retracted, todayKey);
      const prediction = estimateNextPeriodFromStats(stats);
      return ensurePredictionSnapshot(retracted, prediction, todayKey);
    });
  }
  function savePeriodLength(startDate, length) {
    setData(current => {
      const periodDurations = { ...current.periodDurations, [startDate]: length };
      const lengths = Object.values(periodDurations);
      const periodLength = Math.round(lengths.reduce((sum, length) => sum + length, 0) / lengths.length);
      return { ...current, periodDurations, periodLength };
    });
    showToast('Window updated. Future periods will use your average.');
  }

  return <>
    {!hasEntered && <WelcomeScreen
      key="welcome"
      progress={welcomeProgress}
      onStart={() => setTransitionStarted(true)}
      onComplete={() => setHasEntered(true)}
    />}
    {transitionStarted && <motion.main
      key="dashboard"
      className="shell"
      aria-hidden={!hasEntered}
      inert={hasEntered ? undefined : ''}
      style={{ opacity: dashboardOpacity, y: dashboardY }}
    >
    <header><div className="brand"><div className="logo">🌙</div>moonberry</div><nav className="nav"><a href="#today">Today</a><a href="#log">My log</a><a href="#care">Care &amp; learn</a><button className="avatar" aria-label="Cycle settings" onClick={() => setSettingsOpen(true)}>⚙️</button></nav></header>
    <section className="greeting" id="today"><div><div className="eyebrow">YOUR CYCLE COMPANION</div><h1>Hi there, take a little moment 🌷</h1></div><div className="date">{formatDate(today)}</div></section>
    <PhaseOverview settings={data} today={today} personalPrediction={nextPeriodEstimate} onLogPeriod={() => setCalendarOpen(true)} />
    <section className="lower"><SymptomLog logs={data.logs} onSave={saveLog} todayKey={todayKey} /><CarePanel /></section>
    <p className="disclaimer">Moonberry is for cycle tracking and general education, not a medical device. Cycle length and ovulation timing vary. If pain is severe, new, worsening, or affecting your daily life—or bleeding is unusually heavy—please contact a healthcare professional. Seek urgent help for fainting, severe sudden pain, or feeling seriously unwell.</p>
    <SettingsModal open={settingsOpen} settings={data} onClose={() => setSettingsOpen(false)} onSave={saveSettings} />
    <PeriodCalendar open={calendarOpen} onClose={() => setCalendarOpen(false)} onSaveStart={savePeriodStart} onRemoveStart={removePeriodStart} onSaveLength={savePeriodLength} periodStarts={data.periodStarts || [data.lastPeriod]} periodDurations={data.periodDurations || {}} periodLength={data.periodLength} logs={data.logs} todayKey={todayKey} />
    <div className={`toast ${toast ? 'show' : ''}`} role="status">{toast}</div>
    </motion.main>}
  </>;
}
