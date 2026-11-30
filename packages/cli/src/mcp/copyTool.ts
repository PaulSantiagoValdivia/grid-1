/**
 * CMD-60: `grid_copy_plan` starts an option from a plan: the plan file, as written, copied to a
 * new file in the project, which the edits then change by naming it as `plan`. The plan read is
 * never changed. The copy's change log starts with the copy (`versions/history.ts`), so it says
 * where the option came from and a copy written over an earlier one can be undone; the brief
 * beside the plan goes with it, its other files beside it stay with the plan.
 */
import { planFloors } from '@ongrid/floorplan/geometry'
import { briefFileOf } from '../brief/brief'
import { PlanRefused } from '../command/plan'
import { refusePlanTarget } from '../command/planFile'
import { PLAN_FILE_MAX_BYTES } from '../command/planText'
import { PlanBusy, readRevision, withPlanLock } from '../edit/revision'
import { PATH_MAX, PathRefused } from '../fs/projectFiles'
import { recordChange } from '../versions/history'
import { VIA_SERVER } from './revisions'
import { listSchema, NUMBER, objectSchema, readPlan, STRING, ToolRefusal, PLAN_ARG, type GridTool } from './toolkit'

const COPY_PLAN_OUTPUT = objectSchema({
  written: STRING,
  from: STRING,
  name: { type: ['string', 'null'] },
  rooms: NUMBER,
  floors: listSchema(STRING),
  brief: { type: ['string', 'null'] },
})

const quoted = (text: string): string => JSON.stringify(text)

export const COPY_PLAN_TOOL: GridTool = {
  name: 'grid_copy_plan',
  title: 'Copy a plan to a new option file',
  hint: 'write-file',
  description:
    'Use this when the person wants another option or version of the plan to work on and keep the one there is: "try a version with the study as a third bedroom", "option B with the kitchen at the back", "save a copy before we change it". '
    + 'It writes the plan file, as written, to out, a new file inside the project; then change the copy with any edit tool by naming it as plan, and compare the two with grid_compare. The plan itself is never changed. name gives the copy a plan name of its own, the only thing it changes. '
    + 'The brief beside the plan is copied beside the copy, unless the copy has one; the start markers, seen marks and change log stay with the plan, and the copy\'s change log starts with the copy. A plan already at out is refused unless replace is true, and can then be undone with grid_undo on the copy. '
    + 'Do not use to change the plan and write the result to another file in one call (any edit tool with out), to start a fit-out in a shell (grid_start_fit_out) or to keep the plan as it is now to compare with later (grid_mark_start).',
  args: {
    plan: PLAN_ARG,
    out: { type: 'string', required: true, maxLength: PATH_MAX, description: 'The copy to write, inside the project folder, ending in .json.', examples: ['option-b.json', 'options/study-as-bedroom.json'] },
    name: { type: 'string', maxLength: 200, description: 'The copy\'s plan name. The plan\'s own when left out.', examples: ['Option B'] },
    replace: { type: 'boolean', description: 'true to write over a plan already at out. Refused when left out.', examples: [true] },
  },
  outputSchema: COPY_PLAN_OUTPUT,
  run(args, context) {
    const { project, file, loaded } = readPlan(context, args['plan'], { whole: true, leftOutKept: true })
    const out = args['out'] as string
    const name = args['name'] as string | undefined
    if (!out.toLowerCase().endsWith('.json')) throw new ToolRefusal('out must name a .json file. Nothing was written.')
    try {
      if (project.resolve(out) === project.resolve(file)) throw new ToolRefusal('out is the plan itself: name a new file for the copy. Nothing was written.')
      // CMD-45: never one of Grid's own files, nor a file there already that holds no plan.
      refusePlanTarget(project, out)
      if (args['replace'] !== true && project.exists(out)) throw new ToolRefusal(`${quoted(out)} holds a plan already: pass replace=true to write the copy over it, or name another file. Nothing was written.`)
      return withPlanLock(project, out, () => {
        const before = readRevision(project, out)
        // The file's own bytes, so nothing the reader leaves out or reads otherwise is lost.
        const bytes = project.readBytes(file, PLAN_FILE_MAX_BYTES)
        const raw = name === undefined ? null : (JSON.parse(project.readText(file, PLAN_FILE_MAX_BYTES).text) as Record<string, unknown>)
        const written = project.relative(project.writeFile(out, raw === null ? bytes : `${JSON.stringify({ ...raw, name }, null, 2)}\n`))
        const briefFrom = briefFileOf(file)
        const briefTo = briefFileOf(out)
        const brief = project.exists(briefFrom) && !project.exists(briefTo) ? project.relative(project.writeFile(briefTo, project.readBytes(briefFrom, PLAN_FILE_MAX_BYTES))) : null
        recordChange(project, out, before, { tool: 'grid_copy_plan', via: VIA_SERVER })
        const rooms = loaded.plan.rooms.length
        const floors = planFloors(loaded.plan).map((floor) => floor.id)
        const from = project.relative(project.resolve(file))
        const lines = [
          `Copied ${quoted(from)} to ${quoted(written)}: ${rooms} room${rooms === 1 ? '' : 's'} on ${floors.length} floor${floors.length === 1 ? '' : 's'}${name === undefined ? '' : `, named ${quoted(name)}`}.`,
          ...(brief === null ? [] : [`Copied its brief to ${quoted(brief)}.`]),
          `Change the copy by naming plan ${quoted(written)}; ${quoted(from)} stays as it is.`,
        ]
        return { text: lines.join('\n'), data: { written, from, name: name ?? null, rooms, floors, brief } }
      })
    } catch (error) {
      if (error instanceof PlanBusy) throw new ToolRefusal(error.message, { cause: error })
      // refusePlanTarget's words say nothing was written, some of them already.
      if (error instanceof PlanRefused || error instanceof PathRefused) throw new ToolRefusal(/nothing (was|is) written/i.test(error.message) ? error.message : `${error.message} Nothing was written.`, { cause: error })
      throw error
    }
  },
}
