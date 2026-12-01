/**
 * ARE-95: the house plans a community's lots name, read through the plan reader (`cachedPlan`),
 * so a house's path is resolved from the project folder and kept inside it, as a fit-out's base
 * is. A refusal comes back as its sentence, for the lot to say. Its own file, so the reading
 * tools and the lot tools both take it without importing each other.
 */
import type { ReadHouse } from '../quantities/lots'
import { cachedPlan } from './planCache'
import { asRefusal, planFileOf, projectOf, type ToolContext } from './toolkit'

/** The house plans of the project, read through the plan reader; a refusal is its sentence. */
export function houseReader(context: ToolContext): ReadHouse {
  const project = projectOf(context)
  return (path) => {
    try {
      return cachedPlan(project, planFileOf(project, path)).plan
    } catch (error) {
      const refused = asRefusal(error)
      throw refused instanceof Error ? refused : new Error(String(refused))
    }
  }
}
