export const DEFAULT_SETTINGS = {
  lastPeriod: new Date().toISOString().slice(0, 10),
  cycleLength: 28,
  periodLength: 5,
};

export function getCycleStatus(settings, today = new Date()) {
  const date = new Date(today);
  date.setHours(0, 0, 0, 0);
  const todayKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const startKey = (settings.periodStarts || []).filter(start => start <= todayKey).sort().at(-1) || settings.lastPeriod;
  const start = new Date(`${startKey}T00:00:00`);
  const daysSinceStart = Math.max(0, Math.floor((date - start) / 86400000));
  const cycleLength = Number(settings.cycleLength) || 28;
  const periodLength = Number(settings.periodLength) || 5;
  const day = (daysSinceStart % cycleLength) + 1;
  const estimatedOvulationDay = Math.max(periodLength + 2, cycleLength - 14);
  const follicularEnd = Math.max(periodLength, estimatedOvulationDay - 3);

  let phase;
  if (day <= periodLength) phase = 'menstrual';
  else if (day < follicularEnd) phase = 'follicular';
  else if (day <= estimatedOvulationDay + 1) phase = 'ovulation';
  else phase = 'luteal';

  const nextPeriod = new Date(start);
  nextPeriod.setDate(start.getDate() + (Math.floor(daysSinceStart / cycleLength) + 1) * cycleLength);
  return { day, phase, cycleLength, periodLength, nextPeriod, estimatedOvulationDay };
}

export function formatDate(date, options = { weekday: 'long', month: 'long', day: 'numeric' }) {
  return new Intl.DateTimeFormat(undefined, options).format(date);
}
