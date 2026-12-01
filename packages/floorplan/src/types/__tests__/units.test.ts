import { describe, expect, it } from 'vitest'
import { areaIn, displayOf, LengthRefused, matArea, readLength, readMat, showArea, showLength, shownAreaUnit, statedDisplay } from '../units'
import { parseFloorPlan } from '../floorplan'

describe('reading a length (WRT-7)', () => {
  it('stores 12\'6", 3810 mm, 381 cm and 3,81 with the decimal comma as 3.81 m', () => {
    for (const text of [`12'6"`, `12' 6"`, `12'-6"`, '12 ft 6 in', '150"', '150 in', '3810 mm', '381 cm', '3.81 m', '3.81']) {
      expect(readLength(text), text).toBeCloseTo(3.81, 9)
    }
    expect(readLength('3,81', 'comma')).toBeCloseTo(3.81, 9)
    expect(readLength('381,0 cm', 'comma')).toBeCloseTo(3.81, 9)
    expect(readLength(3.81)).toBe(3.81)
    expect(readLength('6 1/2"')).toBeCloseTo(6.5 * 0.0254, 12)
  })

  it('reads kilometres (WRT-22)', () => {
    for (const text of ['10km', '10 km', '10 kilometres', '10 kilometers']) expect(readLength(text), text).toBeCloseTo(10000, 9)
    expect(readLength('0,25 km', 'comma')).toBeCloseTo(250, 9)
  })

  it('names the decimal comma when it is not chosen', () => {
    expect(() => readLength('3,45')).toThrow(/decimal comma/)
  })

  it('refuses what it cannot read, and a length past the largest, in words', () => {
    expect(() => readLength('three metres')).toThrow(LengthRefused)
    expect(() => readLength('1e9 m')).toThrow(LengthRefused)
    expect(() => readLength(2e7)).toThrow(/past the largest length/)
    expect(() => readLength(`12'13"`)).toThrow(/inches after the feet/)
  })
})

describe('showing a length (WRT-7)', () => {
  it('prints feet and inches, a sill in inches, millimetres and the decimal comma', () => {
    const feet = displayOf('ft-in')
    expect(showLength(3.81, feet)).toBe(`12'-6"`)
    expect(showLength(1.2192, feet, { kind: 'height' })).toBe('48"')
    expect(showLength(2.86, displayOf('mm'), { unit: false })).toBe('2860')
    expect(showLength(2.86, displayOf('mm'))).toBe('2860 mm')
    expect(showLength(2.4, displayOf('m', 'comma'))).toBe('2,40 m')
    expect(showLength(2.4)).toBe('2.40 m')
    expect(showLength(0.0254 * 7.5, displayOf('ft-in', 'point', undefined, 1))).toBe(`0'-7 1/2"`)
  })

  it('rounds a half away from zero, whatever the float behind it (MSG-37)', () => {
    const feet = displayOf('ft-in')
    // 1 1/2" and 1'-0 1/2" summed from feet and inches land a hair under the half.
    expect(showLength(0.0254 + 0.0127, feet, { kind: 'height' })).toBe('2"')
    expect(showLength(0.3048 + 0.0127, feet)).toBe(`1'-1"`)
    expect(showLength(0.1143, feet, { kind: 'height' })).toBe('5"')
    // 0.5005 m is 500.49999… mm in floating point.
    expect(showLength(0.5005, displayOf('mm'))).toBe('501 mm')
    expect(showLength(-0.5005, displayOf('mm'))).toBe('-501 mm')
    expect(showLength(0, displayOf('mm'))).toBe('0 mm')
  })

  it('prints areas in square metres or square feet', () => {
    expect(showArea(12.4)).toBe('12.40 m²')
    expect(showArea(12.4, displayOf('m', 'comma'))).toBe('12,40 m²')
    expect(showArea(10, displayOf('ft-in'))).toBe('107.6 sq ft')
  })
})

describe('Japanese measures (ARE-109)', () => {
  const shaku = 10 / 33
  it('reads shaku and ken, in words or characters, with or without a space', () => {
    for (const text of ['9 shaku', '9shaku', '9 Shaku', '9尺', '1.5 ken', '1.5ken', '1.5間']) expect(readLength(text), text).toBeCloseTo(9 * shaku, 9)
    expect(readLength('3 ken')).toBeCloseTo(18 * shaku, 9)
    expect(readLength('1,5 ken', 'comma')).toBeCloseTo(9 * shaku, 9)
    expect(() => readLength('9 shakus')).toThrow(/9 shaku, 3 ken/)
  })

  it('shows lengths in shaku and ken, with areas in tsubo unless another is given', () => {
    expect(showLength(2.73, displayOf('shaku'))).toBe('9.0 shaku')
    expect(showLength(5.46, displayOf('ken'))).toBe('3.00 ken')
    expect(showLength(5.46, displayOf('ken', 'comma'), { unit: false })).toBe('3,00')
    expect(displayOf('ken').area).toBe('tsubo')
    expect(displayOf('shaku', 'point', 'm2').area).toBe('m2')
  })

  it('shows areas in tsubo, a ken square, and in jo by the mat', () => {
    const tsubo = (18 * shaku) ** 2 / 9
    expect(showArea(tsubo * 4, displayOf('m', 'point', 'tsubo'))).toBe('4.00 tsubo')
    expect(showArea(6 * 1.82 * 0.91, displayOf('m', 'point', 'jo', undefined, 'chukyoma'))).toBe('6.0 jo')
    expect(showArea(6 * 1.62, displayOf('m', 'comma', 'jo', undefined, 'listing'))).toBe('6,0 jo')
    expect(showArea(4.5 * 1.5, displayOf('m', 'point', 'jo', undefined, 1.5))).toBe('4.5 jo')
    expect(matArea('kyoma')).toBeCloseTo(1.91 * 0.955, 9)
    expect(matArea('edoma')).toBeCloseTo(1.76 * 0.88, 9)
    expect(matArea('danchi')).toBeCloseTo(1.7 * 0.85, 9)
    expect(areaIn(6 * 1.62, { area: 'jo', mat: 'listing' })).toBeCloseTo(6, 9)
  })

  it('reads a mat by its kind or its square metres, and nothing else', () => {
    expect(readMat('Edoma')).toBe('edoma')
    expect(readMat('1.62')).toBe(1.62)
    expect(readMat('1.62 m²')).toBe(1.62)
    expect(readMat(1.5)).toBe(1.5)
    for (const bad of ['tatami', '0', '-1', '', 'kyoma mat', 0]) expect(readMat(bad), String(bad)).toBeNull()
  })

  it('writes a jo with no mat in square metres, as it cannot be counted', () => {
    expect(shownAreaUnit({ area: 'jo' })).toBe('m2')
    expect(statedDisplay({ area: 'jo' }).area).toBe('m2')
    expect(statedDisplay({ area: 'jo', mat: 'edoma' })).toMatchObject({ area: 'jo', mat: 'edoma' })
    expect(showArea(10, { length: 'm', area: 'jo', decimal: 'point' })).toBe('10.00 m²')
  })

  it('reads a plan display in tsubo or jo with its mat, and drops a mat the reader cannot take', () => {
    const base = { version: '1', units: 'm', walls: [], openings: [], rooms: [] }
    expect(parseFloorPlan({ ...base, display: { area: 'jo', mat: 'chukyoma' } }).display).toEqual({ area: 'jo', mat: 'chukyoma' })
    expect(parseFloorPlan({ ...base, display: { area: 'jo', mat: 1.62 } }).display).toEqual({ area: 'jo', mat: 1.62 })
    expect(parseFloorPlan({ ...base, display: { area: 'tsubo' } }).display).toEqual({ area: 'tsubo' })
    expect(parseFloorPlan({ ...base, display: { area: 'jo', mat: -1 } }).display).toBeUndefined()
  })
})
