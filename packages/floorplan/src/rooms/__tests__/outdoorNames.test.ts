/** WRT-105: a room named like outdoor space but written indoors is said in the answer. */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../compile'

const said = (text: string) => {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return result.warnings.filter((w) => w.code === 'rooms/outdoor-name-indoors')
}

const HOUSE = 'walls outside 0.3 inside 0.1 height 2.7\nroom living "Living room" living 5 x 4 at 0,0\n'

describe('a room named like outdoor space written indoors', () => {
  it('says a patio with a use is drawn indoors, with the outdoor words to add', () => {
    const found = said(`${HOUSE}room patio "Patio" living 4 x 4 east of living\n`)
    expect(found).toHaveLength(1)
    expect(found[0]!.message).toContain("room 'patio' is named 'Patio'")
    expect(found[0]!.message).toContain('drawn indoors')
    expect(found[0]!.message).toContain("'outdoor terrace'")
  })

  it('says a colonnade and a loggia, roofed outdoor space', () => {
    const found = said(`${HOUSE}room col "North colonnade" corridor 5 x 2 north of living\nroom lg "Loggia" - 3 x 2 east of living\n`)
    expect(found.map((w) => w.line)).toEqual([3, 4])
    expect(found[0]!.message).toContain("'outdoor other roofed'")
    expect(found[1]!.message).toContain("'outdoor balcony roofed'")
  })

  it('reads the plural, and the courtyard as unroofed', () => {
    const found = said(`${HOUSE}room c "Courtyards" - 4 x 4 south of living\n`)
    expect(found[0]!.message).toContain("'outdoor courtyard unroofed'")
  })

  it('says nothing for outdoor space, a name that ends otherwise, or one closed in', () => {
    expect(said(`${HOUSE}room c "Courtyard" - 4 x 4 east of living outdoor courtyard unroofed\n`)).toEqual([])
    expect(said(`${HOUSE}room b "Courtyard bedroom" bedroom 4 x 4 east of living\n`)).toEqual([])
    expect(said(`${HOUSE}room p "Enclosed porch" - 3 x 2 east of living\n`)).toEqual([])
    expect(said(`${HOUSE}room p "Sun porch" - 3 x 2 east of living\n`)).toEqual([])
  })

  it('says a unit placed many times once, on its line', () => {
    const text = [
      'walls outside 0.3 inside 0.1 height 2.7',
      'unit home flat "One bed" "Flat {n}"',
      '  room living "Flat {n} Living" living 5 x 4',
      '  room bal "Flat {n} Balcony" - 5 x 1.5 south of living',
      'end',
      'repeat home 4 east as A at 0,0',
    ].join('\n')
    const found = said(text)
    expect(found).toHaveLength(1)
    expect(found[0]!.line).toBe(4)
  })
})
