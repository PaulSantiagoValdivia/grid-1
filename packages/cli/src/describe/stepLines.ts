/**
 * VEW-112: the line a write answers with when the plan has a step inside a floor (LVL-7): each
 * pair of rooms a step joins, once, said from the room further off its storey's floor, the room
 * the drawing puts the level mark in (`stepLevelMarks`). "Genkan 150 mm below Hall". Nothing on a
 * plan whose rooms all stand on their storeys. Never throws.
 */
import { planFloors, planForFloor, planSteps, stepLevelMarks, type FloorPlan } from '@ongrid/floorplan/geometry'
import { joined, name, say, sayValue, type Language } from '@ongrid/floorplan/messages'

export function stepLines(plan: FloorPlan, language: Language): string[] {
  try {
    const each = planFloors(plan).flatMap((floor) => {
      const storey = planForFloor(plan, floor.id)
      const rooms = new Map(storey.rooms.map((room) => [room.id, room.name] as const))
      return stepLevelMarks(storey, planSteps(storey)).map((mark) =>
        say(language, mark.by < 0 ? 'write.step.below' : 'write.step.above', {
          room: name(rooms.get(mark.room) ?? mark.room),
          drop: Math.round(Math.abs(mark.by) * 1000),
          other: name(rooms.get(mark.other) ?? mark.other),
        })
      )
    })
    return each.length === 0 ? [] : [say(language, 'write.steps', { steps: sayValue(language, joined(each, 'join.comma', 'join.and')) })]
  } catch {
    return []
  }
}
