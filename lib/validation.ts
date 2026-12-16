/**
 * Shared validation utilities across frontend forms and modals.
 */

export const PHONE_REGEX = /^\d{11}$/;
export const PHONE_ERROR_MESSAGE = "Phone number must contain exactly 11 digits.";

/**
 * Validates that the input is exactly 11 numeric digits.
 */
export function isValidPhone(phone: string): boolean {
  return PHONE_REGEX.test(phone.trim());
}

/**
 * Sanitizes phone input to only allow numeric digits up to 11 characters.
 */
export function sanitizePhoneInput(value: string): string {
  return value.replace(/\D/g, "").slice(0, 11);
}

/**
 * Validates whether a DD/MM/YYYY date string is a real calendar date.
 */
export function isValidDateDDMMYYYY(dateStr: string): boolean {
  if (!dateStr) return false;
  const match = dateStr.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return false;

  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);

  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  if (year < 2000 || year > 2100) return false;

  const dateObj = new Date(year, month - 1, day);
  return (
    dateObj.getFullYear() === year &&
    dateObj.getMonth() === month - 1 &&
    dateObj.getDate() === day
  );
}

/**
 * Returns true if the given DD/MM/YYYY date is earlier than today (midnight).
 */
export function isPastDateDDMMYYYY(dateStr: string): boolean {
  const match = dateStr.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return false;

  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);

  const selected = new Date(year, month - 1, day);
  selected.setHours(0, 0, 0, 0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return selected < today;
}

/**
 * Converts a DD/MM/YYYY date string into backend-friendly YYYY-MM-DD.
 * If already in YYYY-MM-DD, returns as-is.
 */
export function convertDDMMYYYYToBackend(dateStr: string): string {
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const match = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return trimmed;

  const day = match[1].padStart(2, "0");
  const month = match[2].padStart(2, "0");
  const year = match[3];

  return `${year}-${month}-${day}`;
}

/**
 * Converts YYYY-MM-DD to DD/MM/YYYY for display.
 */
export function convertBackendToDDMMYYYY(isoStr: string): string {
  if (!isoStr) return "";
  const match = isoStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoStr;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

