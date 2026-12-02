import { describe, expect, test } from 'vitest';
import {
	addDays,
	formatDay,
	formatShortDay,
	formatDayRange,
	formatWeek,
	formatWeekParam,
	isDay,
	mondayOf,
	parseWeekParam,
	weekDays,
	weekOf,
	weekStart
} from './week';

describe('week', () => {
	test('finds the ISO week, also around the turn of the year', () => {
		expect(weekOf('2026-12-02')).toEqual({ year: 2026, week: 49 });
		expect(weekOf('2027-01-01')).toEqual({ year: 2026, week: 53 });
		expect(weekOf('2025-12-29')).toEqual({ year: 2026, week: 1 });
		expect(weekStart({ year: 2026, week: 1 })).toBe('2025-12-29');
		expect(weekStart({ year: 2026, week: 49 })).toBe('2026-11-30');
	});

	test('starts weeks on Monday and is not shifted by daylight saving time', () => {
		expect(mondayOf('2026-12-06')).toBe('2026-11-30');
		expect(mondayOf('2026-11-30')).toBe('2026-11-30');
		expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
		expect(weekDays('2026-03-23')).toHaveLength(7);
		expect(weekDays('2026-03-23')[6]).toBe('2026-03-29');
	});

	test('reads and writes weeks in addresses', () => {
		expect(formatWeekParam({ year: 2026, week: 9 })).toBe('2026-09');
		expect(parseWeekParam('2026-53')).toEqual({ year: 2026, week: 53 });
		expect(parseWeekParam('2025-53')).toBeNull();
		expect(parseWeekParam('2026-00')).toBeNull();
		expect(parseWeekParam('2026-w4')).toBeNull();
		expect(parseWeekParam(undefined)).toBeNull();
	});

	test('accepts only real days', () => {
		expect(isDay('2026-12-02')).toBe(true);
		expect(isDay('2026-02-30')).toBe(false);
		expect(isDay('2026-2-3')).toBe(false);
		expect(isDay(42)).toBe(false);
	});

	test('formats days and weeks in German', () => {
		expect(formatDay('2026-12-02')).toBe('Mi 2. Dez');
		expect(formatShortDay('2026-03-08')).toBe('So 8.');
		expect(formatWeek('2026-11-30')).toBe('KW 49 · 30. Nov – 6. Dez');
		expect(formatDayRange('2026-12-02', '2026-12-06')).toBe('Mi 2. – So 6. Dez');
		expect(formatDayRange('2026-12-06', '2026-12-06')).toBe('So 6. Dez');
	});
});
