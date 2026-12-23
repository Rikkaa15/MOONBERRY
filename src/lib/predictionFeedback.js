const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateKey(value) {
  if (typeof value !== 'string' || !DATE_ONLY.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthDays = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return month >= 1 && month <= 12 && day >= 1 && day <= monthDays[month - 1];
}

function dayOrdinal(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const adjustedYear = year - (month <= 2 ? 1 : 0);
  const era = Math.floor(adjustedYear / 400);
  const yearOfEra = adjustedYear - era * 400;
  const adjustedMonth = month + (month > 2 ? -3 : 9);
  const dayOfYear = Math.floor((153 * adjustedMonth + 2) / 5) + day - 1;
  return era * 146097 + yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
}

function predictionSnapshotFields(prediction) {
  if (!prediction || !['provisional', 'personal_estimate'].includes(prediction.status)) return null;
  if (!isValidDateKey(prediction.anchorPeriodStart) || !isValidDateKey(prediction.centralEstimatedNextPeriodStart)) return null;
  const hasRange = isValidDateKey(prediction.earliestDateFromObservedRange)
    && isValidDateKey(prediction.latestDateFromObservedRange);
  return {
    anchorPeriodStart: prediction.anchorPeriodStart,
    centralEstimatedNextPeriodStart: prediction.centralEstimatedNextPeriodStart,
    earliestDateFromObservedRange: hasRange ? prediction.earliestDateFromObservedRange : null,
    latestDateFromObservedRange: hasRange ? prediction.latestDateFromObservedRange : null,
    observedIntervalCount: prediction.observedIntervalCount,
    status: prediction.status,
  };
}

/**
 * Ensure a single immutable snapshot exists for this meaningful estimate.
 * The deterministic ID excludes `generatedOn`, so repeated visits with the
 * same estimate retain its original generation date. A changed anchor, date,
 * boundary, count, or status creates a separate snapshot. Called at app load
 * and after a period start is logged, removed, or corrected, never per render.
 * Already-expired central dates are not stored as upcoming predictions.
 */
export function ensurePredictionSnapshot(data, prediction, generatedOn) {
  const fields = predictionSnapshotFields(prediction);
  if (!fields || !isValidDateKey(generatedOn) || fields.centralEstimatedNextPeriodStart < generatedOn) return data;
  const id = `prediction:${encodeURIComponent(JSON.stringify([
    fields.anchorPeriodStart,
    fields.centralEstimatedNextPeriodStart,
    fields.earliestDateFromObservedRange,
    fields.latestDateFromObservedRange,
    fields.observedIntervalCount,
    fields.status,
  ]))}`;
  const history = Array.isArray(data.predictionHistory) ? data.predictionHistory : [];
  if (history.some(record => record.id === id)) return data;
  return { ...data, predictionHistory: [...history, { id, generatedOn, ...fields }] };
}

/**
 * Add a new period start and, when eligible, evaluate the newest pending
 * prediction whose anchor is the nearest earlier logged start. A duplicate
 * period start is an idempotent no-op. Backdated starts cannot match snapshots
 * generated after their actual date. Existing prediction snapshots are never
 * changed.
 */
export function logPeriodStartWithOutcome(data, actualPeriodStart, recordedOn) {
  if (!isValidDateKey(actualPeriodStart) || !isValidDateKey(recordedOn)) return data;
  const existingStarts = Array.isArray(data.periodStarts) ? data.periodStarts : (data.lastPeriod ? [data.lastPeriod] : []);
  if (existingStarts.includes(actualPeriodStart)) return data;

  const previousAnchor = existingStarts
    .filter(start => isValidDateKey(start) && start < actualPeriodStart)
    .sort()
    .at(-1);
  const predictionHistory = Array.isArray(data.predictionHistory) ? data.predictionHistory : [];
  const predictionOutcomes = Array.isArray(data.predictionOutcomes) ? data.predictionOutcomes : [];
  const activePredictionIds = new Set(predictionOutcomes.filter(outcome => outcome.status === 'active').map(outcome => outcome.predictionId));
  const candidate = previousAnchor
    ? predictionHistory
      .filter(prediction => prediction.anchorPeriodStart === previousAnchor
        && typeof prediction.id === 'string'
        && ['provisional', 'personal_estimate'].includes(prediction.status)
        && isValidDateKey(prediction.generatedOn)
        && prediction.generatedOn <= actualPeriodStart
        && isValidDateKey(prediction.centralEstimatedNextPeriodStart)
        && !activePredictionIds.has(prediction.id))
      .sort((left, right) => right.generatedOn.localeCompare(left.generatedOn) || right.id.localeCompare(left.id))[0]
    : null;

  let nextOutcomes = predictionOutcomes;
  if (candidate) {
    const signedErrorDays = dayOrdinal(actualPeriodStart) - dayOrdinal(candidate.centralEstimatedNextPeriodStart);
    const hasDisplayedRange = candidate.status === 'personal_estimate'
      && isValidDateKey(candidate.earliestDateFromObservedRange)
      && isValidDateKey(candidate.latestDateFromObservedRange);
    const priorRevisions = predictionOutcomes.filter(outcome => outcome.predictionId === candidate.id && outcome.actualPeriodStart === actualPeriodStart).length;
    nextOutcomes = [...predictionOutcomes, {
      id: `outcome:${encodeURIComponent(candidate.id)}:${actualPeriodStart}:${priorRevisions + 1}`,
      predictionId: candidate.id,
      actualPeriodStart,
      recordedOn,
      signedErrorDays,
      absoluteErrorDays: Math.abs(signedErrorDays),
      direction: signedErrorDays < 0 ? 'earlier' : signedErrorDays > 0 ? 'later' : 'on_date',
      withinObservedRange: hasDisplayedRange
        ? actualPeriodStart >= candidate.earliestDateFromObservedRange && actualPeriodStart <= candidate.latestDateFromObservedRange
        : null,
      status: 'active',
    }];
  }

  const periodStarts = [...new Set([...existingStarts, actualPeriodStart])].sort();
  return {
    ...data,
    periodStarts,
    lastPeriod: periodStarts.filter(start => start <= recordedOn).at(-1) || data.lastPeriod,
    predictionOutcomes: nextOutcomes,
  };
}

/** Preserve the original outcome as an audit record and mark it retracted. */
export function retractOutcomesForPeriodStart(data, periodStart, retractedOn) {
  const outcomes = Array.isArray(data.predictionOutcomes) ? data.predictionOutcomes : [];
  let changed = false;
  const predictionOutcomes = outcomes.map(outcome => {
    if (outcome.status !== 'active' || outcome.actualPeriodStart !== periodStart) return outcome;
    changed = true;
    return { ...outcome, status: 'retracted', retractedOn, retractionReason: 'period_start_removed_or_corrected' };
  });
  return changed ? { ...data, predictionOutcomes } : data;
}

/** Descriptive local accuracy only; retracted and malformed outcomes are ignored. */
export function calculatePredictionAccuracy(outcomes) {
  const evaluated = (Array.isArray(outcomes) ? outcomes : []).filter(outcome => outcome.status === 'active'
    && Number.isFinite(outcome.absoluteErrorDays)
    && Number.isFinite(outcome.signedErrorDays));
  const count = evaluated.length;
  const rangeEligible = evaluated.filter(outcome => typeof outcome.withinObservedRange === 'boolean');
  return {
    evaluatedPredictionCount: count,
    meanAbsoluteErrorDays: count ? evaluated.reduce((sum, outcome) => sum + outcome.absoluteErrorDays, 0) / count : null,
    averageSignedErrorDays: count ? evaluated.reduce((sum, outcome) => sum + outcome.signedErrorDays, 0) / count : null,
    withinDisplayedHistoricalRangeCount: rangeEligible.filter(outcome => outcome.withinObservedRange).length,
    historicalRangeEligibleOutcomeCount: rangeEligible.length,
  };
}
