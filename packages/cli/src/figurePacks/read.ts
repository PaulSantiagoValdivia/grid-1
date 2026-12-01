/**
 * CMD-101: the figure packs kept beside a plan, in `figure-packs/` in its folder, read through
 * the project as every file is. Grid writes nothing there: a pack is the person's own file, and
 * confirming a figure is their edit of it.
 *
 * A file that can't be read is named with why, and the others are read all the same; a path the
 * project refuses throws `PathRefused`, as the firm's standards file does.
 */
import path from 'path'
import { PathRefused, type Project } from '../fs/projectFiles'
import { TextNotDecoded } from '../fs/textEncoding'
import { PACK_FILE_MAX_BYTES, PACKS_FOLDER, PACKS_MAX, PackRefused, parsePack, type FigurePack } from './pack'

/** A pack file Grid could not read: its path in the project and why. */
export interface PackProblem {
  readonly file: string
  readonly problem: string
}

export interface PacksRead {
  /** The folder, relative to the project. */
  readonly folder: string
  readonly packs: ReadonlyArray<{ readonly file: string; readonly pack: FigurePack }>
  readonly problems: readonly PackProblem[]
  /** Pack files past the most Grid reads, left unread. */
  readonly leftOut: number
}

const NAME = /^[A-Za-z0-9._-]{1,64}\.json$/

function oneLine(message: string): string {
  return message.replace(/\s+/g, ' ').trim()
}

/** The packs folder of a plan file: `figure-packs/` in its folder. */
export function packsFolderOf(planFile: string): string {
  return path.join(path.dirname(planFile), PACKS_FOLDER)
}

/** Every pack beside `planFile`, in the order of their names. */
export function readPacks(project: Project, planFile: string): PacksRead {
  const folder = packsFolderOf(planFile)
  const shownFolder = project.relative(project.resolve(folder))
  const names = project.folderNames(folder).filter((name) => name.toLowerCase().endsWith('.json'))
  const packs: Array<{ file: string; pack: FigurePack }> = []
  const problems: PackProblem[] = []
  for (const name of names.slice(0, PACKS_MAX)) {
    const file = path.join(folder, name)
    const shown = `${shownFolder}/${name}`
    const problem = (why: string): void => {
      problems.push({ file: shown, problem: why })
    }
    if (!NAME.test(name)) {
      problem('its name must be letters, digits, dots, dashes or underscores, at most 64, then .json')
      continue
    }
    let text: string
    try {
      text = project.readText(file, PACK_FILE_MAX_BYTES).text
    } catch (error) {
      if (error instanceof PathRefused) throw error
      if (error instanceof TextNotDecoded) {
        problem(oneLine(error.message))
        continue
      }
      const code = (error as NodeJS.ErrnoException).code
      if (code === 'EISDIR') problem('it is a folder, not a figure pack')
      else if (code === 'EFBIG') problem(`it is larger than ${PACK_FILE_MAX_BYTES / 1024 / 1024} MB, the most Grid reads in a figure pack`)
      else if (code === 'EACCES' || code === 'EPERM') problem("it can't be read: permission denied")
      else if (code !== 'ENOENT') throw error
      continue
    }
    let raw: unknown
    try {
      raw = JSON.parse(text)
    } catch {
      // The parser's message quotes the text around the fault, and the text is the person's.
      problem('it is not JSON')
      continue
    }
    try {
      packs.push({ file: shown, pack: parsePack(raw, name.slice(0, -'.json'.length)) })
    } catch (error) {
      if (error instanceof PackRefused) problem(error.message)
      else throw error
    }
  }
  return { folder: shownFolder, packs, problems, leftOut: Math.max(0, names.length - PACKS_MAX) }
}
