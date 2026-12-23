import { beforeEach, describe, expect, it } from 'vitest';
import { loadAppData, saveAppData } from './storage.js';

const defaults = { lastPeriod: '2024-01-01', cycleLength: 28, periodLength: 5, periodStarts: [], periodDurations: {}, logs: [], predictionHistory: [], predictionOutcomes: [] };

describe('Moonberry local storage', () => {
  beforeEach(() => localStorage.clear());

  it('saves and retrieves all cycle, period duration, and symptom log data', () => {
    const data = {
      ...defaults,
      lastPeriod: '2024-01-08',
      cycleLength: 31,
      periodLength: 6,
      periodStarts: ['2023-12-10', '2024-01-08'],
      periodDurations: { '2023-12-10': 4, '2024-01-08': 7 },
      logs: [{ date: '2024-01-12', time: '9:30 AM', symptoms: ['Cramps'], note: 'Rested' }],
    };
    saveAppData(data);

    expect(loadAppData(defaults)).toEqual(data);
  });

  it('keeps existing stored fields when loading older records without periodStarts', () => {
    localStorage.setItem('moonberry-data', JSON.stringify({ lastPeriod: '2024-02-03', cycleLength: 30, logs: [] }));

    expect(loadAppData(defaults)).toEqual({ ...defaults, lastPeriod: '2024-02-03', cycleLength: 30, logs: [], periodStarts: ['2024-02-03'] });
  });

  it('adds empty prediction collections to legacy data without changing period or symptom data', () => {
    const legacy = { lastPeriod: '2024-02-03', cycleLength: 30, periodLength: 6, periodDurations: { '2024-02-03': 6 }, logs: [{ date: '2024-02-04', note: 'rest' }] };
    localStorage.setItem('moonberry-data', JSON.stringify(legacy));

    expect(loadAppData(defaults)).toEqual({
      ...defaults,
      ...legacy,
      periodStarts: ['2024-02-03'],
      predictionHistory: [],
      predictionOutcomes: [],
    });
  });

  it('round trips prediction snapshots and outcomes alongside existing local data', () => {
    const data = {
      ...defaults,
      periodStarts: ['2024-01-01', '2024-01-29'],
      periodDurations: { '2024-01-01': 6 },
      logs: [{ date: '2024-01-10', symptoms: ['Cramps'], note: 'Warmth helped' }],
      predictionHistory: [{ id: 'p1', generatedOn: '2024-01-29', anchorPeriodStart: '2024-01-29', centralEstimatedNextPeriodStart: '2024-02-26', earliestDateFromObservedRange: null, latestDateFromObservedRange: null, observedIntervalCount: 1, status: 'provisional' }],
      predictionOutcomes: [{ id: 'o1', predictionId: 'p1', actualPeriodStart: '2024-02-27', signedErrorDays: 1, absoluteErrorDays: 1, direction: 'later', withinObservedRange: null, status: 'active' }],
    };
    saveAppData(data);

    expect(loadAppData(defaults)).toEqual(data);
  });
});
