import { describe, expect, it } from 'vitest'
import { formatPhoneNumber, isValidPhoneNumber } from './phone'

describe('isValidPhoneNumber', () => {
  it.each(['4167678988', '416-767-8988', '(416) 767-8988', '416.767.8988', '+1 416 767 8988', '14167678988'])(
    'accepts %s',
    (value) => expect(isValidPhoneNumber(value)).toBe(true),
  )

  it.each([
    ['too short', '767-8988'],
    ['too long', '416-767-89881'],
    ['area code starting with 1', '116-767-8988'],
    ['exchange starting with 0', '416-067-8988'],
    ['letters', '416-CALL-NOW'],
    ['a non-1 country code', '+44 416 767 8988'],
  ])('rejects %s', (_, value) => expect(isValidPhoneNumber(value)).toBe(false))
})

describe('formatPhoneNumber', () => {
  it('formats stored E.164 numbers', () => {
    expect(formatPhoneNumber('+14167678988')).toBe('(416) 767-8988')
  })

  it('formats legacy unformatted 10-digit numbers', () => {
    expect(formatPhoneNumber('4167678988')).toBe('(416) 767-8988')
  })

  it("leaves numbers it can't interpret unchanged", () => {
    expect(formatPhoneNumber('555-0101')).toBe('555-0101')
  })
})
