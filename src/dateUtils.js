export function getTodayDateInputValue() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isDateBeforeToday(value) {
  return Boolean(value) && value < getTodayDateInputValue();
}

export function formatDayFirstDateInput(value) {
  const digits = String(value).replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;

  const monthDigits = digits.slice(2, 4);
  const month = Number(monthDigits) > 12 ? '12' : monthDigits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${month}`;

  return `${digits.slice(0, 2)}/${month}/${digits.slice(4)}`;
}

export function formatIsoDateAsDayFirst(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
}

export function parseDayFirstDate(value) {
  if (!value) return '';

  const match = String(value).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;

  const [, day, month, year] = match;
  const dayNumber = Number(day);
  const monthNumber = Number(month);
  const yearNumber = Number(year);
  if (monthNumber < 1 || monthNumber > 12) return null;

  const parsedDate = new Date(yearNumber, monthNumber - 1, dayNumber);
  if (
    parsedDate.getFullYear() !== yearNumber
    || parsedDate.getMonth() !== monthNumber - 1
    || parsedDate.getDate() !== dayNumber
  ) {
    return null;
  }

  return `${year}-${month}-${day}`;
}

export function formatDueDate(date, time) {
  if (!date || !time || time === '00:00') return null;
  return `${date} ${time}:00`;
}

export function formatBakuDateTime(value) {
  if (!value) return ''; // Leaves missing date values empty for caller-specific fallbacks.
  const rawValue = String(value).trim(); // Normalizes backend date values before parsing.
  const localDateTime = rawValue.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/); // Detects wall-clock timestamps without a timezone.
  if (localDateTime) { // Preserves naive database timestamps without applying a UTC offset.
    const [, year, month, day, hour = '00', minute = '00'] = localDateTime; // Extracts the date and minute fields.
    return `${day}.${month}.${year} ${hour}:${minute}`; // Formats the timestamp as DD.MM.YYYY HH:mm.
  }

  const date = new Date(value); // Parses explicit timezone and Date-compatible values.
  if (Number.isNaN(date.getTime())) return rawValue; // Keeps unparseable backend values readable.
  const parts = new Intl.DateTimeFormat('en-GB', { // Formats timezone-aware values in Baku.
    timeZone: 'Asia/Baku',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date); // Extracts stable date parts independent of browser locale.
  const dateParts = Object.fromEntries(parts.map((part) => [part.type, part.value])); // Indexes date parts by their format tokens.
  return `${dateParts.day}.${dateParts.month}.${dateParts.year} ${dateParts.hour}:${dateParts.minute}`; // Returns the requested Bakı display format.
}

export function formatBakuDateTimeSlash(value) {
  return formatBakuDateTime(value).replace(/^(\d{2})\.(\d{2})\.(\d{4})/, '$1/$2/$3');
}
