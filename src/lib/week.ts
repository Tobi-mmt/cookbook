/**
 * Days of the week planner as `YYYY-MM-DD` without time and zone, calculated in UTC so that
 * daylight saving time never shifts a day. Weeks are ISO weeks, they start on Monday.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export const TIME_ZONE = 'Europe/Berlin';

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);

export const isDay = (value: unknown): value is string =>
	typeof value === 'string' &&
	/^\d{4}-\d{2}-\d{2}$/.test(value) &&
	!Number.isNaN(toDate(value).getTime()) &&
	toDay(toDate(value)) === value;

export const addDays = (day: string, days: number) =>
	toDay(new Date(toDate(day).getTime() + days * DAY_MS));

/** The day in a time zone, by default the one of the site */
export const today = (timeZone: string = TIME_ZONE, now = new Date()) =>
	new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);

/** The day in the time zone of the browser */
export const localToday = (now = new Date()) =>
	[now.getFullYear(), now.getMonth() + 1, now.getDate()]
		.map((part) => String(part).padStart(2, '0'))
		.join('-');

/** Monday is 0, Sunday is 6 */
const weekday = (day: string) => (toDate(day).getUTCDay() + 6) % 7;

export const mondayOf = (day: string) => addDays(day, -weekday(day));

export type Week = { year: number; week: number };

/** The ISO week of a day: the week belongs to the year of its Thursday */
export const weekOf = (day: string): Week => {
	const thursday = addDays(mondayOf(day), 3);
	const year = Number(thursday.slice(0, 4));
	const firstThursday = addDays(mondayOf(`${year}-01-04`), 3);
	return {
		year,
		week:
			Math.round((toDate(thursday).getTime() - toDate(firstThursday).getTime()) / (7 * DAY_MS)) + 1
	};
};

/** The Monday of an ISO week */
export const weekStart = ({ year, week }: Week) =>
	addDays(mondayOf(`${year}-01-04`), (week - 1) * 7);

export const weekDays = (start: string) =>
	Array.from({ length: 7 }, (_, index) => addDays(start, index));

/** `2026-49` in addresses */
export const formatWeekParam = ({ year, week }: Week) => `${year}-${String(week).padStart(2, '0')}`;

export const parseWeekParam = (param: string | undefined): Week | null => {
	const match = param?.match(/^(\d{4})-(\d{2})$/);
	if (!match) return null;
	const week = { year: Number(match[1]), week: Number(match[2]) };
	if (week.week < 1) return null;
	// a week that does not exist in the year lands in the next one
	const actual = weekOf(weekStart(week));
	return actual.year === week.year && actual.week === week.week ? week : null;
};

const WEEKDAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const MONTHS = [
	'Jan',
	'Feb',
	'März',
	'Apr',
	'Mai',
	'Juni',
	'Juli',
	'Aug',
	'Sept',
	'Okt',
	'Nov',
	'Dez'
];

const dayAndMonth = (day: string) =>
	`${Number(day.slice(8))}. ${MONTHS[Number(day.slice(5, 7)) - 1]}`;

/** „Mittwoch“ */
export const formatWeekday = (day: string) => WEEKDAYS[weekday(day)];

/** „Mi 2.“ for the chips of a week */
export const formatShortDay = (day: string) =>
	`${formatWeekday(day).slice(0, 2)} ${Number(day.slice(8))}.`;

/** „Mi 2. Dez“ */
export const formatDay = (day: string) => `${formatWeekday(day).slice(0, 2)} ${dayAndMonth(day)}`;

/** „KW 49 · 30. Nov – 6. Dez“ */
export const formatWeek = (start: string) =>
	`KW ${weekOf(start).week} · ${dayAndMonth(start)} – ${dayAndMonth(addDays(start, 6))}`;

/** e.g. "Mi 2. – So 6. Dez" */
export const formatDayRange = (from: string, to: string) =>
	from === to ? formatDay(from) : `${formatShortDay(from)} – ${formatDay(to)}`;
