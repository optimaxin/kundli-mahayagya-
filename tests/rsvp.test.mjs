// Pure validation helpers for the RSVP form. Run with: npm test
import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeMobile, isIndianMobile, isValidName, parseAge, parseMembers, validateRsvp, rsvpSignature, toAsciiDigits } from '../src/lib/rsvp.js'
import { EVENTS, eventById } from '../src/lib/events.js'

test('mobile numbers are normalised and checked (Indian 10 digits starting 6-9)', () => {
  for (const ok of ['9876543210', '+91 98765 43210', '098765 43210', '919876543210', '98765-43210', '९८७६५४३२१०']) assert.equal(isIndianMobile(ok), true, ok)
  for (const bad of ['', '12345', '5876543210', '98765432101', 'abcdefghij', '+91 1234567890']) assert.equal(isIndianMobile(bad), false, bad)
  assert.equal(normalizeMobile('+91 98765 43210'), '9876543210')
})

test('names: letters (any script), spaces and . \' - only', () => {
  for (const ok of ['Ramesh Sharma', 'रमेश शर्मा', "D'Souza", 'A. K. Singh', 'Anne-Marie']) assert.equal(isValidName(ok), true, ok)
  for (const bad of ['', 'R', '12345', 'Ramesh<script>', '  ', '--', 'a'.repeat(101)]) assert.equal(isValidName(bad), false, bad)
})

test('age 1-110 and head-count 1-20 (optional), Devanagari digits accepted', () => {
  assert.equal(parseAge('45'), 45); assert.equal(parseAge('४५'), 45); assert.equal(parseAge('110'), 110)
  for (const bad of ['0', '111', '-5', '4.5', 'abc', '']) assert.equal(parseAge(bad), null, bad)
  assert.equal(parseMembers(''), 1); assert.equal(parseMembers('20'), 20)
  for (const bad of ['0', '21', 'x']) assert.equal(parseMembers(bad), null, bad)
  assert.equal(toAsciiDigits('१२३'), '123')
})

test('validateRsvp returns an error code per invalid field and {} when valid', () => {
  assert.deepEqual(validateRsvp({ name: '', mobile: '', age: '', members: '' }), { name: 'required', mobile: 'required', age: 'required' })
  assert.deepEqual(validateRsvp({ name: 'R', mobile: '123', age: '0', members: '99' }), { name: 'invalid', mobile: 'invalid', age: 'invalid', members: 'invalid' })
  assert.deepEqual(validateRsvp({ name: 'रमेश शर्मा', mobile: '9876543210', age: '45', members: '' }), {})
})

test('idempotency signature changes with the answer and the mobile, not with formatting', () => {
  assert.equal(rsvpSignature('YES', '+91 98765 43210'), rsvpSignature('YES', '9876543210'))
  assert.notEqual(rsvpSignature('YES', '9876543210'), rsvpSignature('YES', '9876543211'))
  assert.notEqual(rsvpSignature('YES', '9876543210'), rsvpSignature('NO'))
})

test('the three events have the ids, dates and times the brief specifies', () => {
  assert.deepEqual(EVENTS.map((e) => [e.id, e.date, e.time.hi]), [
    ['12-december-2026', '2026-12-12', 'प्रातः 10 बजे से'],
    ['13-december-2026', '2026-12-13', 'प्रातः 11 बजे से'],
    ['14-december-2026', '2026-12-14', 'प्रातः 10 बजे से'],
  ])
  assert.equal(eventById('13-december-2026').activities.length, 0, 'no invented programme on 13 Dec')
  assert.equal(eventById('nope'), null)
})
