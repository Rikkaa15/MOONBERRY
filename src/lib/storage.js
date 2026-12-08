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
    };
  } catch {
    return defaults;
  }
}

export function saveAppData(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}
