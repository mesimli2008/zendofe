import {
  formatDayFirstDateInput,
  formatIsoDateAsDayFirst,
  formatBakuDateTime,
  formatDueDate,
  parseDayFirstDate,
} from './dateUtils';

test('limits the entered month to 12 while keeping day/month/year order', () => {
  expect(formatDayFirstDateInput('15152028')).toBe('15/12/2028');
});

test('parses day/month/year dates into the API date format', () => {
  expect(parseDayFirstDate('27/12/2026')).toBe('2026-12-27');
  expect(parseDayFirstDate('29/02/2028')).toBe('2028-02-29');
});

test('formats native ISO dates for the day-first date input', () => {
  expect(formatIsoDateAsDayFirst('2026-12-17')).toBe('17/12/2026');
  expect(formatIsoDateAsDayFirst('')).toBe('');
});

test('rejects invalid day/month/year dates', () => {
  expect(parseDayFirstDate('31/02/2026')).toBeNull();
  expect(parseDayFirstDate('01/13/2026')).toBeNull();
  expect(parseDayFirstDate('01/00/2026')).toBeNull();
  expect(parseDayFirstDate('1/2/2026')).toBeNull();
  expect(parseDayFirstDate('')).toBe('');
});

test('combines date and time in the Laravel datetime format', () => {
  expect(formatDueDate('2026-12-12', '19:56')).toBe('2026-12-12 19:56:00');
});

test('does not create a due date when its time is missing or midnight', () => {
  expect(formatDueDate('2026-12-12', '')).toBeNull();
  expect(formatDueDate('2026-12-12', '00:00')).toBeNull();
});

test('keeps due_date empty when either date or time is missing', () => {
  expect(formatDueDate('', '19:56')).toBeNull();
  expect(formatDueDate('2026-12-12', '')).toBeNull();
});

test('formats unzoned backend timestamps without shifting their wall-clock time', () => { // Preserves Laravel timestamps that contain no timezone.
  expect(formatBakuDateTime('2026-12-01 17:32:00')).toBe('01.12.2026 17:32'); // Keeps the original hour and uses day-first order.
});

test('formats timezone-aware timestamps in Bakı time', () => { // Converts explicit UTC values to the requested timezone.
  expect(formatBakuDateTime('2026-12-01T13:32:00Z')).toBe('01.12.2026 17:32'); // Applies Bakı offset only when the source has a timezone.
});
