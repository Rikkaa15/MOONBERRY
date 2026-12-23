const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const COMMON_LIMITATIONS = [
  'This is an estimate of a menstrual period start, not a medical prediction.',
  'The date range projects the shortest and longest observed cycle intervals from the latest observed start; it is not a statistically validated prediction interval.',
  'This estimate does not infer ovulation or diagnose or imply a medical condition.',
];

function isValidDateOnly(value) {
  if (typeof value !== 'string') return false;
  const match = DATE_ONLY.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthDays = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day >= 1 && day <= monthDays[month - 1];
}

function addDateOnlyDays(dateKey, days) {
  if (!isValidDateOnly(dateKey) || !Number.isInteger(days)) return null;
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCDate(date.getUTCDate() + days);
  const resultYear = date.getUTCFullYear();
  if (resultYear < 0 || resultYear > 9999) return null;
  return `${String(resultYear).padStart(4, '0')}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function isValidPersonalStats(stats) {
  if (!stats || !Array.isArray(stats.observedPeriodStarts) || !Array.isArray(stats.observedCycleIntervals)) return false;
  const starts = stats.observedPeriodStarts;
  const intervals = stats.observedCycleIntervals;
  if (!Number.isInteger(stats.observedIntervalCount) || stats.observedIntervalCount !== intervals.length) return false;
  if (intervals.length !== Math.max(0, starts.length - 1)) return false;
  if (starts.some((date, index) => !isValidDateOnly(date) || (index > 0 && starts[index - 1] >= date))) return false;
  if (intervals.some(interval => !Number.isInteger(interval) || interval < 1)) return false;

  if (intervals.length === 0) return true;
  const values = stats.statistics;
  return Boolean(values)
    && Number.isFinite(values.medianCycleLength)
    && Number.isInteger(values.shortestCycleLength)
    && Number.isInteger(values.longestCycleLength)
    && values.shortestCycleLength >= 1
    && values.shortestCycleLength <= values.medianCycleLength
    && values.medianCycleLength <= values.longestCycleLength;
}

function emptyResult(status, observedIntervalCount, limitations) {
  return {
    status,
    anchorPeriodStart: null,
    centralEstimatedNextPeriodStart: null,
    earliestDateFromObservedRange: null,
    latestDateFromObservedRange: null,
    medianCycleLengthUsed: null,
    centralOffsetDaysUsed: null,
    observedIntervalCount,
    observedRangeType: null,
    historicalVariability: {
      meanCycleLength: null,
      shortestCycleLength: null,
      longestCycleLength: null,
      populationStandardDeviation: null,
    },
    limitations,
  };
}

/**
 * Estimate the next menstrual period start from calculatePersonalCycleStats output.
 * The central date uses the median observed interval rounded to the nearest
 * whole date-only day (half days round forward). Range boundaries project the
 * shortest and longest observed intervals; they are not a validated prediction
 * interval. No configured 28-day fallback is applied.
 *
 * @param {ReturnType<import('./personalCycleStats.js').calculatePersonalCycleStats>} personalStats
 * @returns {{status: 'invalid_input'|'insufficient_history'|'provisional'|'personal_estimate', anchorPeriodStart: string|null, centralEstimatedNextPeriodStart: string|null, earliestDateFromObservedRange: string|null, latestDateFromObservedRange: string|null, medianCycleLengthUsed: number|null, centralOffsetDaysUsed: number|null, observedIntervalCount: number, observedRangeType: 'observed_historical_extremes'|null, historicalVariability: {meanCycleLength: number|null, shortestCycleLength: number|null, longestCycleLength: number|null, populationStandardDeviation: number|null}, limitations: string[]}}
 */
export function estimateNextPeriodFromStats(personalStats) {
  if (!isValidPersonalStats(personalStats)) {
    return emptyResult('invalid_input', 0, [
      'A valid result from calculatePersonalCycleStats is required; no estimate was produced.',
      ...COMMON_LIMITATIONS,
    ]);
  }

  const intervalCount = personalStats.observedIntervalCount;
  if (intervalCount === 0) {
    return emptyResult('insufficient_history', 0, [
      'No observed cycle intervals are available, so no personal date estimate is returned.',
      ...COMMON_LIMITATIONS,
    ]);
  }

  const { meanCycleLength, medianCycleLength, shortestCycleLength, longestCycleLength, cycleLengthStandardDeviation } = personalStats.statistics;
  const anchorPeriodStart = personalStats.observedPeriodStarts.at(-1);
  const centralOffsetDaysUsed = Math.round(medianCycleLength);
  const centralEstimatedNextPeriodStart = addDateOnlyDays(anchorPeriodStart, centralOffsetDaysUsed);
  const earliestDateFromObservedRange = addDateOnlyDays(anchorPeriodStart, shortestCycleLength);
  const latestDateFromObservedRange = addDateOnlyDays(anchorPeriodStart, longestCycleLength);
  if (!centralEstimatedNextPeriodStart || !earliestDateFromObservedRange || !latestDateFromObservedRange) {
    return emptyResult('invalid_input', intervalCount, [
      'The projected date falls outside the supported YYYY-MM-DD range; no estimate was produced.',
      ...COMMON_LIMITATIONS,
    ]);
  }

  const limitations = intervalCount === 1
    ? ['This provisional estimate is based on one observed interval and does not establish a personal pattern.', ...COMMON_LIMITATIONS]
    : [...COMMON_LIMITATIONS];
  return {
    status: intervalCount === 1 ? 'provisional' : 'personal_estimate',
    anchorPeriodStart,
    centralEstimatedNextPeriodStart,
    earliestDateFromObservedRange,
    latestDateFromObservedRange,
    medianCycleLengthUsed: medianCycleLength,
    centralOffsetDaysUsed,
    observedIntervalCount: intervalCount,
    observedRangeType: 'observed_historical_extremes',
    historicalVariability: {
      meanCycleLength,
      shortestCycleLength,
      longestCycleLength,
      populationStandardDeviation: cycleLengthStandardDeviation,
    },
    limitations,
  };
}
