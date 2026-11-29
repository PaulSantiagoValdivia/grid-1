/** CMD-66: a change's verdict with what it did to the outside of the building (`outsideChange`) after it. */
import { outsideChange, type FloorPlan, type OutsideChangeOptions } from '@ongrid/floorplan/geometry'
import { english } from '@ongrid/floorplan/messages'

/** The sentences about the outside outline, in English; empty when it stayed. */
export function outsideLines(before: FloorPlan, after: FloorPlan, options: OutsideChangeOptions = {}): string[] {
  return outsideChange(before, after, options).map((sentence) => english(sentence))
}

/** The verdict, then what the change did to the outside outline, when it did anything. */
export function withOutside(verdict: string, before: FloorPlan, after: FloorPlan, options: OutsideChangeOptions = {}): string {
  return [verdict, ...outsideLines(before, after, options)].join(' ')
}
