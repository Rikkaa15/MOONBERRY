const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDateOnly(value) {
  if (typeof value !== 'string') return null;
  const match = DATE_ONLY.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return null;
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthDays = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day < 1 || day > monthDays[month - 1]) return null;
  return { year, month, day };
}

// Gregorian day ordinal; avoids timezone, daylight-saving, and elapsed-millisecond differences.
function dayOrdinal({ year, month, day }) {
  const adjustedYear = year - (month <= 2 ? 1 : 0);
  const era = Math.floor(adjustedYear / 400);
  const yearOfEra = adjustedYear - era * 400;
  const adjustedMonth = month + (month > 2 ? -3 : 9);
  const dayOfYear = Math.floor((153 * adjustedMonth + 2) / 5) + day - 1;
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra;
}

function median(values) {
  const middle = Math.floor(values.length / 2);
  return values.length % 2 === 1 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
}

/**
 * Calculate observed cycle statistics from period start dates.
 * `periodStarts` and legacy `lastPeriod` are read only; period duration fields
 * are intentionally excluded because cycle intervals are start-to-start days.
 * All distinct valid starts are returned, while only starts on/before
 * `asOfDate` contribute to observed intervals. Two intervals (three starts)
 * are required to mark history sufficient for a personal pattern. Standard
 * deviation is population SD over all observed intervals; no valid interval
 * is removed as an outlier.
 *
 * @param {{periodStarts?: unknown, lastPeriod?: unknown, cycleLength?: unknown, periodLength?: unknown, periodDurations?: unknown}} appData
 * @param {string} asOfDate Valid `YYYY-MM-DD` date-only key.
 * @returns {{normalizedPeriodStarts: string[], observedPeriodStarts: string[], observedCycleIntervals: number[], observedIntervalCount: number, statistics: {meanCycleLength: number|null, medianCycleLength: number|null, shortestCycleLength: number|null, longestCycleLength: number|null, cycleLengthStandardDeviation: number|null}, hasSufficientHistory: boolean}}
 */
export function calculatePersonalCycleStats(appData, asOfDate) {
  const asOf = parseDateOnly(asOfDate);
  if (!asOf) throw new TypeError('asOfDate must be a valid YYYY-MM-DD date-only string');

  const startsInput = appData?.periodStarts ?? (appData?.lastPeriod ? [appData.lastPeriod] : []);
  const normalizedPeriodStarts = [...new Set(Array.isArray(startsInput) ? startsInput.filter(start => parseDateOnly(start)) : [])].sort();
  const observedPeriodStarts = normalizedPeriodStarts.filter(start => start <= asOfDate);
  const observedCycleIntervals = [];
  for (let index = 1; index < observedPeriodStarts.length; index += 1) {
    observedCycleIntervals.push(dayOrdinal(parseDateOnly(observedPeriodStarts[index])) - dayOrdinal(parseDateOnly(observedPeriodStarts[index - 1])));
  }

  const observedIntervalCount = observedCycleIntervals.length;
  let statistics = {
    meanCycleLength: null,
    medianCycleLength: null,
    shortestCycleLength: null,
    longestCycleLength: null,
    cycleLengthStandardDeviation: null,
  };
  if (observedIntervalCount > 0) {
    const meanCycleLength = observedCycleIntervals.reduce((total, interval) => total + interval, 0) / observedIntervalCount;
    const sortedIntervals = [...observedCycleIntervals].sort((left, right) => left - right);
    const variance = observedCycleIntervals.reduce((total, interval) => total + (interval - meanCycleLength) ** 2, 0) / observedIntervalCount;
    statistics = {
      meanCycleLength,
      medianCycleLength: median(sortedIntervals),
      shortestCycleLength: sortedIntervals[0],
      longestCycleLength: sortedIntervals.at(-1),
      cycleLengthStandardDeviation: Math.sqrt(variance),
    };
  }

  return {
    normalizedPeriodStarts,
    observedPeriodStarts,
    observedCycleIntervals,
    observedIntervalCount,
    statistics,
    hasSufficientHistory: observedIntervalCount >= 2,
  };
}
