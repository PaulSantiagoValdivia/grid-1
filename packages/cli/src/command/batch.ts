/**
 * `grid batch` (CMD-98): the tool server without the handshake, for shells and CI. It reads one
 * JSON line per tool call on standard input and writes one JSON line per answer, in order.
 *
 * A call is `{"tool": "grid_areas", "arguments": {...}, "id": 7}`; `arguments` and `id` are
 * optional. Every call goes through the tool server's own `handleLine` over the same tools, so
 * its answer, refusals and limits are the server's. A call that is refused, or a line that is no
 * call, is answered and the batch goes on; the exit code says whether any failed.
 */
import { createInterface } from 'readline'
import { handleLine, LINE_MAX_BYTES } from '../mcp/protocol'
import { projectTools } from '../mcp/serveTools'
import { readToolGroups, TOOL_GROUPS } from '../mcp/toolGroups'
import { openProject, PathRefused, type Project } from '../fs/projectFiles'
import { PROJECT_OPTION, UsageError, type OptionSpecs } from './options'

export const BATCH_OPTIONS: OptionSpecs = {
  ...PROJECT_OPTION,
  '--tools': { takesValue: true, help: `The tool groups to allow, split at commas: ${TOOL_GROUPS.join(', ')}. Every tool when left out.` },
}

interface Answer {
  readonly [key: string]: unknown
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The answer line for one call's tools/call reply. */
function answerOf(line: number, tool: string, id: unknown, reply: string): Answer {
  const result = (JSON.parse(reply) as { result?: Record<string, unknown>; error?: { message?: string } })
  const head = { line, ...(id === undefined ? {} : { id }), tool }
  if (result.result === undefined) return { ...head, ok: false, text: result.error?.message ?? 'The tool server refused the call.' }
  const content = Array.isArray(result.result['content']) ? (result.result['content'] as Array<Record<string, unknown>>) : []
  const text = content.filter((block) => block['type'] === 'text').map((block) => String(block['text'])).join('\n')
  const images = content.filter((block) => block['type'] === 'image').length
  const data = result.result['structuredContent']
  return { ...head, ok: result.result['isError'] !== true, text, ...(data === undefined ? {} : { data }), ...(images === 0 ? {} : { images }) }
}

/** Runs the calls on `stdin` one at a time; returns whether every one worked. */
export async function runBatch(args: { project: string | undefined; tools: string | undefined; cwd: string; stdin: NodeJS.ReadableStream | undefined; out: (text: string) => void }): Promise<boolean> {
  if (args.stdin === undefined) throw new UsageError('batch reads its calls from standard input: one JSON line each, {"tool": "grid_check", "arguments": {}}.')
  let project: Project | PathRefused
  try {
    project = openProject(args.project, args.cwd, 'project')
  } catch (error) {
    if (!(error instanceof PathRefused) || args.project !== undefined) throw error
    project = error
  }
  const groups = args.tools === undefined ? undefined : readToolGroups(args.tools)
  const tools = projectTools(project, groups)
  let allWorked = true
  let number = 0
  const send = (answer: Answer): void => {
    if (answer['ok'] !== true) allWorked = false
    args.out(`${JSON.stringify(answer)}\n`)
  }
  const lines = createInterface({ input: args.stdin, crlfDelay: Infinity })
  for await (const text of lines) {
    if (!text.trim()) continue
    number++
    if (text.length > LINE_MAX_BYTES) {
      send({ line: number, ok: false, error: `The line is longer than ${LINE_MAX_BYTES} bytes (1 MiB), the most a call may be.` })
      continue
    }
    let call: unknown
    try {
      call = JSON.parse(text)
    } catch {
      send({ line: number, ok: false, error: 'The line is not JSON.' })
      continue
    }
    const tool = isObject(call) ? call['tool'] : undefined
    const given = isObject(call) ? call['arguments'] : undefined
    if (typeof tool !== 'string' || (given !== undefined && !isObject(given))) {
      send({ line: number, ok: false, error: 'A call is an object with "tool", the tool\'s name, and "arguments", an object, when it takes any.' })
      continue
    }
    const id = (call as Record<string, unknown>)['id']
    const request = JSON.stringify({ jsonrpc: '2.0', id: number, method: 'tools/call', params: { name: tool, arguments: given ?? {} } })
    send(answerOf(number, tool, id, await handleLine(request, tools) ?? '{}'))
  }
  return allWorked
}
