/** WRT-103: `--section` reads its line's lengths as every length is typed, a unit with each. */
import { describe, expect, it } from 'vitest'
import { UsageError } from '../options'
import { readSectionOption } from '../section'

describe('--section with lengths in their unit (WRT-103)', () => {
  it('reads metres, and feet and inches as drawings write them', () => {
    expect(readSectionOption('0,2.5:9,2.5', 'left')).toEqual({ from: { x: 0, y: 2.5 }, to: { x: 9, y: 2.5 }, toward: 'left' })
    const line = readSectionOption(`0,8'-6 1/2":30',8'6-1/2"`, 'right')
    expect(line.from.y).toBeCloseTo((8 * 12 + 6.5) * 0.0254, 9)
    expect(line.to.x).toBeCloseTo(9.144, 9)
    expect(line.to.y).toBeCloseTo(line.from.y, 9)
  })

  it('refuses a length it cannot read, with the form it takes', () => {
    expect(() => readSectionOption('0,2.5:9,two', 'left')).toThrow(UsageError)
    expect(() => readSectionOption('0,2.5:9,two', 'left')).toThrow(/x1,y1:x2,y2/)
  })
})
