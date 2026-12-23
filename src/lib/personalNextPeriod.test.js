import { describe, expect, it } from 'vitest';
import { calculatePersonalCycleStats } from './personalCycleStats.js';
import { estimateNextPeriodFromStats } from './personalNextPeriod.js';

const statsFor = (periodStarts, asOfDate = '2025-12-31') =>
  calculatePersonalCycleStats({ periodStarts }, asOfDate);
const predict = (periodStarts, asOfDate) =>
  estimateNextPeriodFromStats(statsFor(periodStarts, asOfDate));

describe('estimateNextPeriodFromStats', () => {
  it('returns no personal date estimate when there is no observed history', () => {
    const stats = calculatePersonalCycleStats({ periodStarts: [], cycleLength: 28 }, '2024-12-31');
    const result = estimateNextPeriodFromStats(stats);

    expect(result.status).toBe('insufficient_history');
    expect(result.anchorPeriodStart).toBeNull();
    expect(result.centralEstimatedNextPeriodStart).toBeNull();
    expect(result.earliestDateFromObservedRange).toBeNull();
    expect(result.latestDateFromObservedRange).toBeNull();
    expect(result.medianCycleLengthUsed).toBeNull();
    expect(result.observedIntervalCount).toBe(0);
    expect(result.limitations[0]).toMatch(/No observed cycle intervals/);
  });

  it('returns a provisional date from one observed interval', () => {
    const result = predict(['2024-01-01', '2024-01-29']);

    expect(result.status).toBe('provisional');
    expect(result.anchorPeriodStart).toBe('2024-01-29');
    expect(result.centralEstimatedNextPeriodStart).toBe('2024-02-26');
    expect(result.earliestDateFromObservedRange).toBe('2024-02-26');
    expect(result.latestDateFromObservedRange).toBe('2024-02-26');
    expect(result.medianCycleLengthUsed).toBe(28);
    expect(result.observedIntervalCount).toBe(1);
    expect(result.limitations[0]).toMatch(/one observed interval/);
  });

  it('uses the median and observed boundaries for multiple consistent intervals', () => {
    const result = predict(['2024-01-01', '2024-01-29', '2024-02-26', '2024-03-25']);

    expect(result.status).toBe('personal_estimate');
    expect(result.anchorPeriodStart).toBe('2024-03-25');
    expect(result.centralEstimatedNextPeriodStart).toBe('2024-04-22');
    expect(result.earliestDateFromObservedRange).toBe('2024-04-22');
    expect(result.latestDateFromObservedRange).toBe('2024-04-22');
    expect(result.medianCycleLengthUsed).toBe(28);
    expect(result.observedIntervalCount).toBe(3);
    expect(result.observedRangeType).toBe('observed_historical_extremes');
    expect(result.limitations.join(' ')).toMatch(/not a statistically validated prediction interval/);
    expect(result).not.toHaveProperty('confidence');
  });

  it('uses the median as the central estimate and projects minimum/maximum observed boundaries', () => {
    const result = predict(['2024-01-01', '2024-01-26', '2024-02-26', '2024-03-25']);

    expect(result.medianCycleLengthUsed).toBe(28);
    expect(result.centralOffsetDaysUsed).toBe(28);
    expect(result.centralEstimatedNextPeriodStart).toBe('2024-04-22');
    expect(result.earliestDateFromObservedRange).toBe('2024-04-19');
    expect(result.latestDateFromObservedRange).toBe('2024-04-25');
    expect(result.historicalVariability).toEqual({
      meanCycleLength: 28,
      shortestCycleLength: 25,
      longestCycleLength: 31,
      populationStandardDeviation: Math.sqrt(6),
    });
  });

  it.each([
    { name: 'regular history', intervals: [28, 29, 28, 29], median: 28.5, central: 29, shortest: 28, longest: 29 },
    { name: 'moderately variable history', intervals: [27, 30, 32, 29], median: 29.5, central: 30, shortest: 27, longest: 32 },
    { name: 'highly variable history', intervals: [24, 35, 29, 40], median: 32, central: 32, shortest: 24, longest: 40 },
    { name: 'one unusually long interval', intervals: [28, 28, 28, 45], median: 28, central: 28, shortest: 28, longest: 45 },
  ])('uses the median and preserves the full range for $name', ({ intervals, median, central, shortest, longest }) => {
    const periodStarts = ['2020-01-01'];
    intervals.forEach(interval => {
      const previous = new Date(`${periodStarts.at(-1)}T00:00:00Z`);
      previous.setUTCDate(previous.getUTCDate() + interval);
      periodStarts.push(previous.toISOString().slice(0, 10));
    });
    const result = predict(periodStarts);

    expect(result.status).toBe('personal_estimate');
    expect(result.medianCycleLengthUsed).toBe(median);
    expect(result.centralOffsetDaysUsed).toBe(central);
    expect(result.earliestDateFromObservedRange).toBe(addDays(periodStarts.at(-1), shortest));
    expect(result.latestDateFromObservedRange).toBe(addDays(periodStarts.at(-1), longest));
  });

  it('preserves short and irregular intervals and rounds a half-day median forward', () => {
    const result = predict(['2024-01-01', '2024-01-02', '2024-01-06']);

    expect(result.status).toBe('personal_estimate');
    expect(result.medianCycleLengthUsed).toBe(2.5);
    expect(result.centralOffsetDaysUsed).toBe(3);
    expect(result.centralEstimatedNextPeriodStart).toBe('2024-01-09');
    expect(result.earliestDateFromObservedRange).toBe('2024-01-07');
    expect(result.latestDateFromObservedRange).toBe('2024-01-10');
    expect(result.historicalVariability.shortestCycleLength).toBe(1);
    expect(result.historicalVariability.longestCycleLength).toBe(4);
  });

  it('projects a one-interval estimate across a year boundary', () => {
    const result = predict(['2023-11-30', '2023-12-31']);

    expect(result.centralEstimatedNextPeriodStart).toBe('2024-01-31');
    expect(result.earliestDateFromObservedRange).toBe('2024-01-31');
    expect(result.latestDateFromObservedRange).toBe('2024-01-31');
  });

  it('projects estimates across leap days using date-only calendar arithmetic', () => {
    const result = predict(['2024-01-31', '2024-02-29', '2024-03-30']);

    expect(result.medianCycleLengthUsed).toBe(29.5);
    expect(result.centralEstimatedNextPeriodStart).toBe('2024-04-29');
    expect(result.earliestDateFromObservedRange).toBe('2024-04-28');
    expect(result.latestDateFromObservedRange).toBe('2024-04-29');
  });

  it('anchors only to starts observed on or before asOfDate', () => {
    const result = predict(['2024-01-01', '2024-01-29', '2024-02-26'], '2024-02-10');

    expect(result.status).toBe('provisional');
    expect(result.anchorPeriodStart).toBe('2024-01-29');
    expect(result.centralEstimatedNextPeriodStart).toBe('2024-02-26');
    expect(result.observedIntervalCount).toBe(1);
  });

  it('handles insufficient and invalid statistics without fabricating dates', () => {
    const insufficient = estimateNextPeriodFromStats(statsFor(['2024-01-01']));
    const invalid = estimateNextPeriodFromStats({
      observedPeriodStarts: ['2024-02-30'],
      observedCycleIntervals: [30],
      observedIntervalCount: 1,
      statistics: { medianCycleLength: 30, shortestCycleLength: 30, longestCycleLength: 30 },
    });

    expect(insufficient.status).toBe('insufficient_history');
    expect(insufficient.centralEstimatedNextPeriodStart).toBeNull();
    expect(invalid.status).toBe('invalid_input');
    expect(invalid.centralEstimatedNextPeriodStart).toBeNull();
    expect(estimateNextPeriodFromStats(null).status).toBe('invalid_input');
  });

  it('returns invalid input if a projected date leaves the supported date-only range', () => {
    const result = predict(['9999-11-30', '9999-12-31'], '9999-12-31');

    expect(result.status).toBe('invalid_input');
    expect(result.centralEstimatedNextPeriodStart).toBeNull();
    expect(result.limitations[0]).toMatch(/outside the supported YYYY-MM-DD range/);
  });
});

function addDays(dateKey, days) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
