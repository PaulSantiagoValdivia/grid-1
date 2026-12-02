/**
 * WRT-103: a row of rooms and the walls between them checked against the overall taped across
 * it. A row that adds up is said in the answer; one that does not is refused with its chain
 * written out, so the size that is wrong can be found.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText, type RoomsResult } from '../compile'
import { readRoomsText } from '../read'
import { parseFloorPlan } from '../../types/floorplan'

const ROW = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'room living "Living" living 4 x 3 at 0,0',
  'room hall "Hall" corridor 1.2 x 3 east of living',
  'room bed "Bed" bedroom 3.5 x 3 east of hall',
  'room bath "Bath" bathroom 4 x 2 north of living align west',
  '',
].join('\n')

const write = (line: string): RoomsResult => compileRoomsText(`${ROW}${line}\n`)
const refusedWith = (line: string): string => {
  const result = write(line)
  expect(result.plan, line).toBeNull()
  expect(result.problems).toHaveLength(1)
  expect(result.problems[0]).toMatchObject({ code: 'rooms/overall', line: 6 })
  return result.problems[0]!.message
}

describe('a row of rooms checked against its overall (WRT-103)', () => {
  it('says a row that adds up, inside faces and outside faces, from either end', () => {
    for (const line of ['overall living hall bed east-west 8.9', 'overall bed hall living east-west 8900mm inside', 'overall living hall bed east-west 9.5 outside', 'overall living bath north-south 5.1']) {
      const result = write(line)
      expect(result.problems, line).toEqual([])
      expect(result.guesses.some((g) => g.startsWith('Line 6: the row')), line).toBe(true)
    }
    expect(write('overall living hall bed east-west 9.5 outside').guesses).toContain(
      'Line 6: the row living, hall, bed adds up to 9.5 m east-west, outside face to outside face (outside wall 0.3 + living 4 + wall 0.1 + hall 1.2 + wall 0.1 + bed 3.5 + outside wall 0.3), as its overall says. Nothing is drawn or kept from the line.'
    )
  })

  it('refuses a row 100 mm out, writing out the chain and the difference', () => {
    expect(refusedWith('overall living hall bed east-west 9.0')).toBe(
      'Line 6: the row living, hall, bed measures 8.9 m east-west, inside face to inside face: living 4 + wall 0.1 + hall 1.2 + wall 0.1 + bed 3.5. The overall written is 9 m, 0.1 m more than the row, past 0.01 m. Change the size or the wall that is wrong so the row adds up, or the overall if it was misread; within <m> takes a looser check.'
    )
    expect(refusedWith('overall bed hall living east-west 8.8')).toContain('bed 3.5 + wall 0.1 + hall 1.2 + wall 0.1 + living 4. The overall written is 8.8 m, 0.1 m less than the row')
  })

  it('takes a looser check with within', () => {
    expect(write('overall living hall bed east-west 9.0 within 0.15').problems).toEqual([])
  })

  it('refuses a row out of order, a room left out of it and a room the plan does not have', () => {
    expect(refusedWith('overall hall living bed east-west 8.9')).toContain('do not stand side by side east-west in that order')
    expect(refusedWith('overall living bed east-west 8.9')).toContain('room hall stands between living and bed')
    expect(refusedWith('overall living bath east-west 8.9')).toContain('do not stand side by side east-west')
    expect(refusedWith('overall living den east-west 8.9')).toContain("no room 'den'")
    expect(refusedWith('overall living hall east-west')).toContain("write 'overall <room> <room> ...")
  })

  it('keeps nothing in the plan: the plan is the one written without the line', () => {
    const plain = parseFloorPlan(compileRoomsText(ROW).plan)
    const checked = parseFloorPlan(write('overall living hall bed east-west 8.9').plan)
    expect(checked).toEqual(plain)
    expect(readRoomsText(checked).text).not.toContain('overall')
  })
})
