/**
 * CMD-101: figure packs, read beside the plan (or one of Grid's samples), set against it and
 * said: what `grid_measure what=figures` answers.
 */
import type { Project } from '../fs/projectFiles'
import type { Survey } from '../quantities/survey'
import { figuresAnswer, type FiguresAnswer } from './answer'
import { setPacks } from './measure'
import { readPacks } from './read'
import { samplePack } from './samples'

export { FIGURES_HEAD, FIGURES_RULE } from './answer'
export { SAMPLE_PACK_NAMES, samplePack } from './samples'

/**
 * The packs beside `planFile` set against the plan, or, with `sample`, that sample pack alone.
 * Null when `sample` names no sample pack.
 */
export function packFigures(project: Project, planFile: string, survey: Survey, sample: string | null, L: (metres: number) => string): FiguresAnswer | null {
  if (sample !== null) {
    const pack = samplePack(sample)
    if (pack === null) return null
    return figuresAnswer(survey, setPacks(survey, [pack]), { folder: '', problems: [], leftOut: 0 }, sample, L)
  }
  const read = readPacks(project, planFile)
  return figuresAnswer(survey, setPacks(survey, read.packs.map((p) => p.pack)), read, null, L)
}
