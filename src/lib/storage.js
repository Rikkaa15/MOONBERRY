const STORAGE_KEY = 'moonberry-data';

export function loadAppData(defaults) {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return defaults;
    const saved = JSON.parse(stored);
    return {
      ...defaults,
      ...saved,
      periodStarts: saved.periodStarts ?? (saved.lastPeriod ? [saved.lastPeriod] : []),
      predictionHistory: Array.isArray(saved.predictionHistory) ? saved.predictionHistory : (defaults.predictionHistory || []),
      predictionOutcomes: Array.isArray(saved.predictionOutcomes) ? saved.predictionOutcomes : (defaults.predictionOutcomes || []),
    };
  } catch {
    return defaults;
  }
}

export function saveAppData(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}
