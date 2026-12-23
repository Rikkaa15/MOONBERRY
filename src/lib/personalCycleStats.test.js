import { describe, expect, it } from 'vitest';
import { calculatePersonalCycleStats } from './personalCycleStats.js';

const asOfDate = '2024-12-31';
const statsFor = (periodStarts, date = asOfDate, extraData = {}) =>
  calculatePersonalCycleStats({ ...extraData, periodStarts }, date);

describe('calculatePersonalCycleStats', () => {
  it('returns empty, insufficient statistics with no period history', () => {
    expect(statsFor([])).toEqual({
      normalizedPeriodStarts: [],
      observedPeriodStarts: [],
      observedCycleIntervals: [],
      observedIntervalCount: 0,
      statistics: {
        meanCycleLength: null,
        medianCycleLength: null,
        shortestCycleLength: null,
        longestCycleLength: null,
        cycleLengthStandardDeviation: null,
      },
      hasSufficientHistory: false,
    });
  });

  it('does not infer a cycle interval from one valid period start', () => {
    const result = statsFor(['2024-01-01']);

    expect(result.normalizedPeriodStarts).toEqual(['2024-01-01']);
    expect(result.observedCycleIntervals).toEqual([]);
    expect(result.observedIntervalCount).toBe(0);
    expect(result.statistics.meanCycleLength).toBeNull();
    expect(result.hasSufficientHistory).toBe(false);
  });

  it('calculates one interval from two starts but does not mark it as an established pattern', () => {
    const result = statsFor(['2024-01-01', '2024-01-29']);

    expect(result.observedCycleIntervals).toEqual([28]);
    expect(result.observedIntervalCount).toBe(1);
    expect(result.statistics).toEqual({
      meanCycleLength: 28,
      medianCycleLength: 28,
      shortestCycleLength: 28,
      longestCycleLength: 28,
      cycleLengthStandardDeviation: 0,
    });
    expect(result.hasSufficientHistory).toBe(false);
  });

  it('calculates regular consecutive intervals and population variability', () => {
    const result = statsFor(['2024-01-01', '2024-01-29', '2024-02-26', '2024-03-25']);

    expect(result.observedCycleIntervals).toEqual([28, 28, 28]);
    expect(result.observedIntervalCount).toBe(3);
    expect(result.statistics).toEqual({
      meanCycleLength: 28,
      medianCycleLength: 28,
      shortestCycleLength: 28,
      longestCycleLength: 28,
      cycleLengthStandardDeviation: 0,
    });
    expect(result.hasSufficientHistory).toBe(true);
  });

  it('preserves variable intervals and reports their full range', () => {
    const result = statsFor(['2024-01-01', '2024-01-26', '2024-02-26', '2024-03-25']);

    expect(result.observedCycleIntervals).toEqual([25, 31, 28]);
    expect(result.observedIntervalCount).toBe(3);
    expect(result.statistics.meanCycleLength).toBe(28);
    expect(result.statistics.medianCycleLength).toBe(28);
    expect(result.statistics.shortestCycleLength).toBe(25);
    expect(result.statistics.longestCycleLength).toBe(31);
    expect(result.statistics.cycleLengthStandardDeviation).toBeCloseTo(Math.sqrt(6));
  });

  it('preserves very short observed intervals instead of filtering them out', () => {
    const result = statsFor(['2024-01-01', '2024-01-02', '2024-01-06']);

    expect(result.observedCycleIntervals).toEqual([1, 4]);
    expect(result.observedIntervalCount).toBe(2);
    expect(result.statistics.shortestCycleLength).toBe(1);
    expect(result.statistics.longestCycleLength).toBe(4);
    expect(result.hasSufficientHistory).toBe(true);
  });

  it('deduplicates identical dates before calculating consecutive intervals', () => {
    const result = statsFor(['2024-01-03', '2024-01-01', '2024-01-01']);

    expect(result.normalizedPeriodStarts).toEqual(['2024-01-01', '2024-01-03']);
    expect(result.observedCycleIntervals).toEqual([2]);
  });

  it('discards malformed and impossible date-only strings', () => {
    const result = statsFor(['2024-01-01', '2024-02-30', '2024-2-01', '2023-02-29', '2024-13-01', 'not-a-date', null]);

    expect(result.normalizedPeriodStarts).toEqual(['2024-01-01']);
    expect(result.observedCycleIntervals).toEqual([]);
  });

  it('sorts unsorted input chronologically before calculating intervals', () => {
    const result = statsFor(['2024-03-25', '2024-01-01', '2024-02-26', '2024-01-29']);

    expect(result.normalizedPeriodStarts).toEqual(['2024-01-01', '2024-01-29', '2024-02-26', '2024-03-25']);
    expect(result.observedCycleIntervals).toEqual([28, 28, 28]);
  });

  it('keeps valid future starts normalized but excludes them from observed intervals', () => {
    const result = statsFor(['2024-01-01', '2024-01-29', '2024-02-26'], '2024-02-10');

    expect(result.normalizedPeriodStarts).toEqual(['2024-01-01', '2024-01-29', '2024-02-26']);
    expect(result.observedPeriodStarts).toEqual(['2024-01-01', '2024-01-29']);
    expect(result.observedCycleIntervals).toEqual([28]);
    expect(result.observedIntervalCount).toBe(1);
    expect(result.hasSufficientHistory).toBe(false);
  });

  it('calculates across month and year boundaries', () => {
    const result = statsFor(['2023-12-31', '2024-01-31']);

    expect(result.observedCycleIntervals).toEqual([31]);
  });

  it('validates leap days and calculates leap-year intervals without timezone arithmetic', () => {
    const result = statsFor(['2024-02-28', '2024-02-29', '2024-03-01']);

    expect(result.normalizedPeriodStarts).toEqual(['2024-02-28', '2024-02-29', '2024-03-01']);
    expect(result.observedCycleIntervals).toEqual([1, 1]);
  });

  it('uses legacy lastPeriod data when periodStarts is absent, without mutating input', () => {
    const legacyData = Object.freeze({
      lastPeriod: '2024-01-01',
      cycleLength: 31,
      periodLength: 6,
      periodDurations: Object.freeze({ '2024-01-01': 4 }),
    });

    const result = calculatePersonalCycleStats(legacyData, asOfDate);

    expect(result.normalizedPeriodStarts).toEqual(['2024-01-01']);
    expect(result.observedCycleIntervals).toEqual([]);
    expect(legacyData.periodDurations['2024-01-01']).toBe(4);
    expect(legacyData.periodStarts).toBeUndefined();
  });

  it('does not confuse period duration overrides or configured length with observed cycle intervals', () => {
    const input = {
      periodStarts: ['2024-01-01', '2024-02-01'],
      cycleLength: 28,
      periodLength: 5,
      periodDurations: { '2024-01-01': 12, '2024-02-01': 2 },
    };
    const original = JSON.stringify(input);

    const result = calculatePersonalCycleStats(input, asOfDate);

    expect(result.observedCycleIntervals).toEqual([31]);
    expect(JSON.stringify(input)).toBe(original);
  });

  it('requires a valid explicit as-of date', () => {
    expect(() => calculatePersonalCycleStats({}, '2024-02-30')).toThrow(TypeError);
    expect(() => calculatePersonalCycleStats({})).toThrow(TypeError);
  });
});
