// Pure validation helpers for the event RSVP form (no React, so they can be unit-tested in plain Node).
// They mirror the backend rules (backend/app/utils/validators.py and app/schemas/event_rsvp.py); the server
// re-checks everything, so these only give instant, friendly feedback.

const DEVANAGARI_DIGITS = '०१२३४५६७८९'
// Visitors on a Hindi keyboard type ४५ for 45. Convert so they are not told "enter a number".
export const toAsciiDigits = (s) => String(s ?? '').replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)))

export function normalizeMobile(raw) {
  let d = toAsciiDigits(raw).replace(/[\s\-()]/g, '')
  if (d.startsWith('+91')) d = d.slice(3)
  else if (d.length === 12 && d.startsWith('91')) d = d.slice(2)
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1)
  return d
}
export const isIndianMobile = (raw) => /^[6-9]\d{9}$/.test(normalizeMobile(raw))

const NAME_CHARS = /^[\p{L}\p{M} .'-]+$/u
export function isValidName(raw) {
  const v = String(raw ?? '').trim().replace(/\s+/g, ' ')
  if (v.length < 2 || v.length > 100 || !NAME_CHARS.test(v)) return false
  return (v.match(/\p{L}/gu) || []).length >= 2
}

const wholeNumber = (raw) => {
  const v = toAsciiDigits(raw).trim()
  return /^\d{1,3}$/.test(v) ? Number(v) : null
}
export const parseAge = (raw) => { const n = wholeNumber(raw); return n !== null && n >= 1 && n <= 110 ? n : null }
export const parseMembers = (raw) => {
  if (String(raw ?? '').trim() === '') return 1 // optional: defaults to the respondent alone
  const n = wholeNumber(raw)
  return n !== null && n >= 1 && n <= 20 ? n : null
}

// Returns { name?, mobile?, age?, members? } with an error CODE for every invalid field ({} means valid).
export function validateRsvp({ name, mobile, age, members }) {
  const e = {}
  if (!String(name ?? '').trim()) e.name = 'required'
  else if (!isValidName(name)) e.name = 'invalid'
  if (!String(mobile ?? '').trim()) e.mobile = 'required'
  else if (!isIndianMobile(mobile)) e.mobile = 'invalid'
  if (!String(age ?? '').trim()) e.age = 'required'
  else if (parseAge(age) === null) e.age = 'invalid'
  if (parseMembers(members) === null) e.members = 'invalid'
  return e
}

// The idempotency key must stay the same while a retry could duplicate the same answer, and change when the
// answer changes. The backend compares answer + mobile number, so the signature is exactly that.
export const rsvpSignature = (response, mobile) => `${response}|${response === 'YES' ? normalizeMobile(mobile) : ''}`
