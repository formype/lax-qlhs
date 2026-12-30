import { addDays, endOfMonth, format, parse, startOfMonth } from 'date-fns';

export const getSemesterConfig = (settings) => {
  const s1StartStr = settings?.semester1StartDate || '2026-09-07';
  const s2StartStr = settings?.semester2StartDate || '2027-01-18';
  const s1Weeks = parseInt(settings?.semester1Weeks || 18, 10) || 18;
  const s2Weeks = parseInt(settings?.semester2Weeks || 17, 10) || 17;
  const s1Start = parse(s1StartStr, 'yyyy-MM-dd', new Date());
  const s2Start = parse(s2StartStr, 'yyyy-MM-dd', new Date());
  return { s1StartStr, s2StartStr, s1Weeks, s2Weeks, s1Start, s2Start };
};

export const computeCurrentWeekNumber = (settings) => {
  if (!settings) return 1;
  const { s1Start, s2Start, s1Weeks } = getSemesterConfig(settings);
  const today = new Date();
  let currentWeek = 1;
  if (today >= s2Start) {
    const diffTime = today.getTime() - s2Start.getTime();
    currentWeek = Math.floor(diffTime / (7 * 24 * 60 * 60 * 1000)) + 1 + s1Weeks;
  } else if (today >= s1Start) {
    const diffTime = today.getTime() - s1Start.getTime();
    currentWeek = Math.floor(diffTime / (7 * 24 * 60 * 60 * 1000)) + 1;
  }
  return currentWeek < 1 ? 1 : currentWeek;
};

/**
 * Computes Firestore date range bounds (`yyyy-MM-dd`) for the active time filter.
 * Returns `{ key, startDate, endDate, isAll }`.
 */
export const computeTimeRangeBounds = ({
  timeFilterType,
  timeValueDay,
  timeValueWeek,
  timeValueMonth,
  timeValueSemester,
  settings
}) => {
  if (timeFilterType === 'all') {
    return { key: 'all', startDate: null, endDate: null, isAll: true };
  }

  if (timeFilterType === 'day' && timeValueDay) {
    return {
      key: `day:${timeValueDay}`,
      startDate: timeValueDay,
      endDate: timeValueDay,
      isAll: false
    };
  }

  if (timeFilterType === 'month' && timeValueMonth) {
    try {
      const mDate = parse(`${timeValueMonth}-01`, 'yyyy-MM-dd', new Date());
      return {
        key: `month:${timeValueMonth}`,
        startDate: format(startOfMonth(mDate), 'yyyy-MM-dd'),
        endDate: format(endOfMonth(mDate), 'yyyy-MM-dd'),
        isAll: false
      };
    } catch {
      return { key: 'all', startDate: null, endDate: null, isAll: true };
    }
  }

  if (!settings) {
    return null;
  }

  const { s1Start, s2Start, s1Weeks } = getSemesterConfig(settings);

  if (timeFilterType === 'week') {
    const w = parseInt(timeValueWeek, 10);
    if (isNaN(w) || w < 1) {
      return { key: 'all', startDate: null, endDate: null, isAll: true };
    }
    const isHK1 = w <= s1Weeks;
    const weekIndexInHK = isHK1 ? w - 1 : w - 1 - s1Weeks;
    const baseDate = isHK1 ? s1Start : s2Start;
    const weekStart = addDays(baseDate, weekIndexInHK * 7);
    const weekEnd = addDays(weekStart, 6);
    const startDate = format(weekStart, 'yyyy-MM-dd');
    const endDate = format(weekEnd, 'yyyy-MM-dd');
    return {
      key: `week:${w}`,
      startDate,
      endDate,
      isAll: false
    };
  }

  if (timeFilterType === 'semester') {
    if (String(timeValueSemester) === '1') {
      const calculatedEnd = addDays(s1Start, s1Weeks * 7 - 1);
      const dayBeforeS2 = addDays(s2Start, -1);
      const endObj = dayBeforeS2 > calculatedEnd ? dayBeforeS2 : calculatedEnd;
      return {
        key: 'semester:1',
        startDate: format(s1Start, 'yyyy-MM-dd'),
        endDate: format(endObj, 'yyyy-MM-dd'),
        isAll: false
      };
    }
    return {
      key: 'semester:2',
      startDate: format(s2Start, 'yyyy-MM-dd'),
      endDate: '2099-12-31',
      isAll: false
    };
  }

  return { key: 'all', startDate: null, endDate: null, isAll: true };
};

export const createEmptyRangeCache = () => ({
  byId: new Map(),
  loadedKeys: new Set(),
  allLoaded: false
});

export const isRangeCached = (cache, range) => {
  if (!cache || !range) return false;
  return cache.allLoaded || cache.loadedKeys.has(range.key);
};

export const mergeDocsIntoCache = (cache, docs, range) => {
  if (range?.isAll) {
    cache.byId = new Map();
    (docs || []).forEach((d) => {
      if (d?.id) cache.byId.set(d.id, d);
    });
    cache.allLoaded = true;
    cache.loadedKeys.add('all');
  } else {
    (docs || []).forEach((d) => {
      if (d?.id) cache.byId.set(d.id, d);
    });
    if (range?.key) cache.loadedKeys.add(range.key);
  }
  return Array.from(cache.byId.values());
};
