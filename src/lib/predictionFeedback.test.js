import { describe, expect, it } from 'vitest';
import {
  calculatePredictionAccuracy,
  ensurePredictionSnapshot,
  logPeriodStartWithOutcome,
  retractOutcomesForPeriodStart,
} from './predictionFeedback.js';
import { calculatePersonalCycleStats } from './personalCycleStats.js';
import { estimateNextPeriodFromStats } from './personalNextPeriod.js';

const prediction = (overrides = {}) => ({
  status: 'personal_estimate',
  anchorPeriodStart: '2025-01-01',
  centralEstimatedNextPeriodStart: '2025-01-10',
  earliestDateFromObservedRange: '2025-01-08',
  latestDateFromObservedRange: '2025-01-12',
  observedIntervalCount: 3,
  ...overrides,
});
const dataWithPrediction = (estimate = prediction(), periodStarts = ['2025-01-01']) =>
  ensurePredictionSnapshot({ periodStarts, predictionHistory: [], predictionOutcomes: [] }, estimate, '2025-01-01');

describe('prediction feedback snapshots and outcomes', () => {
  it('deduplicates snapshots across repeat calls and retains the original generation date', () => {
    const first = ensurePredictionSnapshot({ periodStarts: [], predictionHistory: [] }, prediction(), '2025-01-02');
    const repeated = ensurePredictionSnapshot(first, prediction(), '2025-01-03');

    expect(repeated).toBe(first);
    expect(repeated.predictionHistory).toHaveLength(1);
    expect(repeated.predictionHistory[0].generatedOn).toBe('2025-01-02');
  });

  it('does not snapshot insufficient history or invalid dates', () => {
    const initial = { predictionHistory: [] };
    expect(ensurePredictionSnapshot(initial, { status: 'insufficient_history' }, '2025-01-01')).toBe(initial);
    expect(ensurePredictionSnapshot(initial, prediction({ centralEstimatedNextPeriodStart: null }), '2025-01-01')).toBe(initial);
    expect(ensurePredictionSnapshot(initial, prediction(), '2025-02-30')).toBe(initial);
    expect(ensurePredictionSnapshot(initial, prediction({ centralEstimatedNextPeriodStart: '2024-12-31' }), '2025-01-01')).toBe(initial);
  });

  it('keeps a prior snapshot and records a new snapshot when history changes the estimate', () => {
    const first = dataWithPrediction();
    const changed = ensurePredictionSnapshot(first, prediction({
      anchorPeriodStart: '2025-01-10',
      centralEstimatedNextPeriodStart: '2025-02-08',
      earliestDateFromObservedRange: '2025-02-05',
      latestDateFromObservedRange: '2025-02-11',
      observedIntervalCount: 4,
    }), '2025-01-10');

    expect(changed.predictionHistory).toHaveLength(2);
    expect(changed.predictionHistory[0].centralEstimatedNextPeriodStart).toBe('2025-01-10');
    expect(changed.predictionHistory[1].centralEstimatedNextPeriodStart).toBe('2025-02-08');
    expect(changed.predictionHistory[1].generatedOn).toBe('2025-01-10');
  });

  it('snapshots a changed engine estimate after new observed cycle history', () => {
    const firstStarts = ['2025-01-01', '2025-01-29'];
    const firstEstimate = estimateNextPeriodFromStats(calculatePersonalCycleStats({ periodStarts: firstStarts }, '2025-01-29'));
    const first = ensurePredictionSnapshot({ periodStarts: firstStarts, predictionHistory: [], predictionOutcomes: [] }, firstEstimate, '2025-01-29');
    const secondStarts = [...firstStarts, '2025-02-27'];
    const secondEstimate = estimateNextPeriodFromStats(calculatePersonalCycleStats({ periodStarts: secondStarts }, '2025-02-27'));
    const second = ensurePredictionSnapshot({ ...first, periodStarts: secondStarts }, secondEstimate, '2025-02-27');

    expect(firstEstimate.status).toBe('provisional');
    expect(secondEstimate.status).toBe('personal_estimate');
    expect(second.predictionHistory).toHaveLength(2);
    expect(second.predictionHistory[0].centralEstimatedNextPeriodStart).toBe('2025-02-26');
    expect(second.predictionHistory[1].centralEstimatedNextPeriodStart).toBe('2025-03-28');
  });

  it.each([
    ['earlier', '2025-01-09', -1, true],
    ['on_date', '2025-01-10', 0, true],
    ['later', '2025-01-14', 4, false],
  ])('records %s outcomes with signed and absolute error', (direction, actual, signed, inRange) => {
    const result = logPeriodStartWithOutcome(dataWithPrediction(), actual, '2025-01-15');
    const outcome = result.predictionOutcomes[0];

    expect(outcome).toMatchObject({
      actualPeriodStart: actual,
      signedErrorDays: signed,
      absoluteErrorDays: Math.abs(signed),
      direction,
      withinObservedRange: inRange,
      status: 'active',
    });
    expect(result.predictionHistory[0]).toEqual(dataWithPrediction().predictionHistory[0]);
  });

  it('does not report a provisional identical boundary as a displayed-range comparison', () => {
    const provisional = prediction({
      status: 'provisional',
      earliestDateFromObservedRange: '2025-01-10',
      latestDateFromObservedRange: '2025-01-10',
      observedIntervalCount: 1,
    });
    const result = logPeriodStartWithOutcome(dataWithPrediction(provisional), '2025-01-10', '2025-01-10');

    expect(result.predictionOutcomes[0].withinObservedRange).toBeNull();
    expect(calculatePredictionAccuracy(result.predictionOutcomes).historicalRangeEligibleOutcomeCount).toBe(0);
  });

  it('matches only the exact preceding anchor for two independent starts less than 15 days apart', () => {
    const firstPrediction = prediction();
    const secondPrediction = prediction({
      anchorPeriodStart: '2025-01-10',
      centralEstimatedNextPeriodStart: '2025-02-08',
      earliestDateFromObservedRange: '2025-02-06',
      latestDateFromObservedRange: '2025-02-11',
      observedIntervalCount: 4,
    });
    const data = ensurePredictionSnapshot({ periodStarts: ['2025-01-01'], predictionHistory: [], predictionOutcomes: [] }, firstPrediction, '2025-01-01');
    const afterFirst = logPeriodStartWithOutcome(data, '2025-01-10', '2025-01-10');
    const afterSecondSnapshot = ensurePredictionSnapshot(afterFirst, secondPrediction, '2025-01-10');
    const afterSecond = logPeriodStartWithOutcome(afterSecondSnapshot, '2025-01-18', '2025-01-18');

    expect(afterFirst.predictionOutcomes[0].predictionId).toBe(data.predictionHistory[0].id);
    expect(afterSecond.predictionOutcomes[1].predictionId).toBe(afterSecondSnapshot.predictionHistory[1].id);
    expect(afterSecond.predictionOutcomes.map(item => item.actualPeriodStart)).toEqual(['2025-01-10', '2025-01-18']);
  });

  it('uses the newest eligible snapshot for an exact anchor and ignores snapshots created after the actual date', () => {
    const older = prediction({ centralEstimatedNextPeriodStart: '2025-01-09' });
    const newer = prediction({ centralEstimatedNextPeriodStart: '2025-01-10' });
    const futureCreated = prediction({ centralEstimatedNextPeriodStart: '2025-01-11' });
    let data = ensurePredictionSnapshot({ periodStarts: ['2025-01-01'], predictionHistory: [], predictionOutcomes: [] }, older, '2025-01-01');
    data = ensurePredictionSnapshot(data, newer, '2025-01-02');
    data = ensurePredictionSnapshot(data, futureCreated, '2025-01-12');

    const result = logPeriodStartWithOutcome(data, '2025-01-10', '2025-01-15');

    expect(result.predictionOutcomes).toHaveLength(1);
    expect(result.predictionOutcomes[0].predictionId).toBe(data.predictionHistory[1].id);
  });

  it('does not match a backdated start to a prediction created after that actual date', () => {
    const data = { periodStarts: ['2025-01-01'], predictionHistory: [], predictionOutcomes: [] };
    const laterSnapshot = ensurePredictionSnapshot(data, prediction({ centralEstimatedNextPeriodStart: '2025-02-01' }), '2025-01-15');

    const result = logPeriodStartWithOutcome(laterSnapshot, '2025-01-10', '2025-01-20');

    expect(result.periodStarts).toContain('2025-01-10');
    expect(result.predictionOutcomes).toEqual([]);
  });

  it('makes duplicate period logging an idempotent no-op', () => {
    const once = logPeriodStartWithOutcome(dataWithPrediction(), '2025-01-10', '2025-01-10');
    const twice = logPeriodStartWithOutcome(once, '2025-01-10', '2025-01-10');

    expect(twice).toBe(once);
    expect(twice.predictionOutcomes).toHaveLength(1);
  });

  it('logs starts normally without an eligible prediction, including insufficient history', () => {
    const data = { periodStarts: ['2025-01-01'], predictionHistory: [], predictionOutcomes: [] };
    const result = logPeriodStartWithOutcome(data, '2025-02-01', '2025-02-01');

    expect(result.periodStarts).toEqual(['2025-01-01', '2025-02-01']);
    expect(result.predictionOutcomes).toEqual([]);
  });

  it('retracts an outcome on period correction while preserving its audit details and prediction', () => {
    const original = dataWithPrediction();
    const logged = logPeriodStartWithOutcome(original, '2025-01-09', '2025-01-09');
    const corrected = retractOutcomesForPeriodStart({ ...logged, periodStarts: ['2025-01-01'] }, '2025-01-09', '2025-01-20');

    expect(corrected.predictionHistory).toEqual(logged.predictionHistory);
    expect(corrected.predictionOutcomes[0]).toMatchObject({
      actualPeriodStart: '2025-01-09', signedErrorDays: -1, absoluteErrorDays: 1,
      status: 'retracted', retractedOn: '2025-01-20',
      retractionReason: 'period_start_removed_or_corrected',
    });
    expect(calculatePredictionAccuracy(corrected.predictionOutcomes).evaluatedPredictionCount).toBe(0);
    expect(retractOutcomesForPeriodStart(corrected, '2025-01-09', '2025-01-21')).toBe(corrected);
  });

  it('allows a new valid matching event after a prior outcome was retracted', () => {
    const first = logPeriodStartWithOutcome(dataWithPrediction(), '2025-01-09', '2025-01-09');
    const retracted = retractOutcomesForPeriodStart({ ...first, periodStarts: ['2025-01-01'] }, '2025-01-09', '2025-01-10');
    const loggedAgain = logPeriodStartWithOutcome(retracted, '2025-01-09', '2025-01-11');

    expect(loggedAgain.predictionOutcomes.map(item => item.status)).toEqual(['retracted', 'active']);
    expect(new Set(loggedAgain.predictionOutcomes.map(item => item.id)).size).toBe(2);
  });

  it('calculates accuracy from active outcomes only and reports historical-range eligibility', () => {
    const stats = calculatePredictionAccuracy([
      { status: 'active', absoluteErrorDays: 1, signedErrorDays: -1, withinObservedRange: true },
      { status: 'active', absoluteErrorDays: 3, signedErrorDays: 3, withinObservedRange: false },
      { status: 'active', absoluteErrorDays: 2, signedErrorDays: 2, withinObservedRange: null },
      { status: 'retracted', absoluteErrorDays: 100, signedErrorDays: 100, withinObservedRange: true },
    ]);

    expect(stats).toEqual({
      evaluatedPredictionCount: 3,
      meanAbsoluteErrorDays: 2,
      averageSignedErrorDays: 4 / 3,
      withinDisplayedHistoricalRangeCount: 1,
      historicalRangeEligibleOutcomeCount: 2,
    });
    expect(calculatePredictionAccuracy([])).toEqual({
      evaluatedPredictionCount: 0,
      meanAbsoluteErrorDays: null,
      averageSignedErrorDays: null,
      withinDisplayedHistoricalRangeCount: 0,
      historicalRangeEligibleOutcomeCount: 0,
    });
  });
});
