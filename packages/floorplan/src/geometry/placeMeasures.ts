/**
 * ARE-116: the places where a building's gross area is quoted to the outside face of its walls,
 * whatever kind of building it is, and the floor is split by use group beside it: Germany,
 * Austria and Switzerland. There Grid gives the gross area to the outside face first and the one
 * to the inside face after it, and `grid_areas` adds the area table people there quote.
 *
 * This is Grid's own decision about which figure to lead with, not a figure read from any
 * document; the documents whose names the table uses are named only in their records
 * (`packages/rules`, `MEASURING_DOCUMENTS`). `areas.ts` reads this list for its choice of gross
 * measure, so the list stays here.
 *
 * Pure: a country code in, a yes or no out.
 */

/** The places, by two-letter code, that quote the outside face first and split the floor by use group. */
export const OUTSIDE_FACE_FIRST = ['DE', 'AT', 'CH'] as const
export type OutsideFaceFirstPlace = (typeof OUTSIDE_FACE_FIRST)[number]

/** Whether the plan's place quotes the gross area to the outside face first (ARE-116). */
export function outsideFaceFirst(country: string | null | undefined): boolean {
  return outsideFaceFirstPlace(country) !== null
}

/** The place's code when it quotes the outside face first, else null. */
export function outsideFaceFirstPlace(country: string | null | undefined): OutsideFaceFirstPlace | null {
  const code = (country ?? '').trim().toUpperCase()
  return (OUTSIDE_FACE_FIRST as readonly string[]).includes(code) ? (code as OutsideFaceFirstPlace) : null
}
