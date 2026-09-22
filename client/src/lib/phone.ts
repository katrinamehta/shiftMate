// Mirrors the server's PhoneNumberNormalizer: a North American number, typed with
// any mix of spaces, dashes, dots or parentheses and an optional leading +1.
const ALLOWED_CHARACTERS = /^\+?[\d\s().-]+$/
// Area code and exchange can't start with 0 or 1.
const NANP_DIGITS = /^1?([2-9]\d{2}[2-9]\d{6})$/

function nationalDigits(value: string): string | null {
  if (!ALLOWED_CHARACTERS.test(value)) return null
  return value.replace(/\D/g, '').match(NANP_DIGITS)?.[1] ?? null
}

export function isValidPhoneNumber(value: string): boolean {
  return nationalDigits(value) !== null
}

// The server stores numbers as E.164 (+14165550123); show them as (416) 555-0123.
// Anything that isn't a 10-digit NANP number (e.g. legacy rows) is shown as stored.
export function formatPhoneNumber(value: string): string {
  const digits = value.replace(/\D/g, '').match(/^1?(\d{10})$/)?.[1]
  if (!digits) return value
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
}
