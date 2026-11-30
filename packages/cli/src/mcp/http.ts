/**
 * CMD-68: Grid's tool server over MCP's streamable HTTP transport, for an app that serves many
 * people from one process, or a client that is not on the end of a pipe: `grid mcp --http`.
 *
 * One endpoint, `/mcp`. A POST carries one JSON-RPC message, answered by the same `handleLine`
 * the stdio loop uses, as `application/json` (never an event stream: progress notes are not sent
 * over HTTP). `initialize` starts a session, named by a random `Mcp-Session-Id` the client sends
 * back; a request with no session id is served on its own, as a 2026-07-28 client sends them.
 * DELETE ends a session; GET is refused, since the server sends nothing unasked.
 *
 * The project. Started with one project folder, every session and call has it. Started with a
 * projects folder (`--projects`), each session, or each call with no session, names its own as
 * `?project=<name>` on the endpoint's address: a folder below the projects folder, checked by the
 * project resolver (`fs/projectFiles.ts`) as any path is, so `..`, an absolute path or a link out
 * is refused, and so is the projects folder itself. A session keeps the project it started with.
 *
 * Written files. An export's or a sheet's answer carries a `resource_link` for each file the call
 * wrote: `/files/<token>` on this server, a random token made then and kept with the session (or,
 * for a call with no session, among the last few such calls'), which serves that one file, read
 * again through the project resolver, and nothing else. `resources/read` on the link gives it too.
 *
 * Who may reach it. It listens on 127.0.0.1 unless another address is named, and any address that
 * is not a loopback one is refused without `openToNetwork`. Every request's Host must be the
 * address and port it listens on, so a page whose name was pointed at this computer is refused
 * (421); an Origin, when a browser sends one, must be that same address (403). A body longer than
 * the stdio line limit is refused unread (413).
 *
 * Calls run one at a time across the whole server, in the order they came: some of the tool
 * server's state is held per process (the plan's words, the plans kept), and no session may see
 * another's.
 */
import { randomBytes, randomUUID } from 'crypto'
import { createServer, type IncomingMessage, type ServerResponse } from 'http'
import { isIP, type AddressInfo } from 'net'
import path from 'path'
import { openProject, PathRefused, pathProblem, quoted, TEXT_FILE_MAX_BYTES, type Project } from '../fs/projectFiles'
import { base64, handleLine, LINE_MAX_BYTES, PER_REQUEST_VERSIONS, PROTOCOL_VERSIONS, type ResourceLink, type ServerResource, type ServerTool } from './protocol'
import { projectResources, projectTools } from './serveTools'
import type { ToolGroup } from './toolGroups'
import { EXPORT_TOOL_NAME, SHEET_TOOL_NAME } from './writeTools'

/** The port `grid mcp --http` listens on when none is named. */
export const HTTP_PORT = 4179
/** The address it listens on when none is named: this computer only. */
export const HTTP_HOST = '127.0.0.1'
/** The endpoint's path. */
export const HTTP_ENDPOINT = '/mcp'
/** Where the written files are served, each at `/files/<token>`. */
export const FILES_PATH = '/files/'
/** The sessions held at once; a new one past it drops the one used longest ago. */
export const HTTP_SESSIONS_MAX = 64
/** The file links one session keeps, and the calls with no session keep between them; the oldest go first. */
export const FILE_LINKS_MAX = 256
/** The largest written file a link serves. */
export const FILE_LINK_MAX_BYTES = TEXT_FILE_MAX_BYTES
/** The projects whose tools are kept made, the one used longest ago dropped first. */
const PROJECT_TOOLS_KEPT = 16
const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost'])
/** The tools whose answers name the files they wrote. */
const FILE_TOOLS = new Set([EXPORT_TOOL_NAME, SHEET_TOOL_NAME])
/** JSON-RPC's error for parameters it cannot take. */
const INVALID_PARAMS = -32602
/** A file's type by its extension; anything else is served as bytes. */
const MIME_TYPES: Readonly<Record<string, string>> = {
  '.pdf': 'application/pdf',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.dxf': 'image/vnd.dxf',
  '.ifc': 'application/x-step',
  '.obj': 'model/obj',
  '.mtl': 'model/mtl',
  '.glb': 'model/gltf-binary',
  '.geojson': 'application/geo+json',
  '.json': 'application/json',
  '.csv': 'text/csv',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}

/** Why the server cannot start as asked. The message is one line. */
export class HttpRefused extends Error {
  override readonly name = 'HttpRefused'
}

export interface HttpServerOptions {
  /** The one project every session has, or the reason there is none. */
  readonly project?: Project | PathRefused
  /** The folder each session's project is a folder below (`--projects`), in place of `project`. */
  readonly projects?: Project
  readonly groups?: readonly ToolGroup[]
  readonly host?: string
  /** 0 takes any free port. */
  readonly port?: number
  /** Whether an address other than a loopback one may be listened on. */
  readonly openToNetwork?: boolean
}

export interface HttpToolServer {
  /** The endpoint's address, such as http://127.0.0.1:4179/mcp. */
  readonly url: string
  readonly port: number
  close(): Promise<void>
}

/** One file a call wrote, served at its token. */
interface FileLink {
  readonly token: string
  readonly project: Project
  /** Its path in the project folder. */
  readonly file: string
  readonly link: ResourceLink
}

interface Session {
  readonly project: Project | PathRefused
  /** The project's name as the session's address gave it, or null for the server's one project. */
  readonly named: string | null
  readonly files: Map<string, FileLink>
}

/**
 * The address the server is told to listen on, checked: an IP address, or localhost. Any but a
 * loopback one needs `openToNetwork`; one that means every address of the computer is refused,
 * because the Host a request carries could then not be checked.
 */
export function listenAddress(host: string | undefined, openToNetwork: boolean): string {
  const asked = host ?? HTTP_HOST
  if (asked !== 'localhost' && isIP(asked) === 0) throw new HttpRefused(`--host takes an IP address of this computer, such as ${HTTP_HOST}: ${quoted(asked.slice(0, 64))} is none.`)
  if (everyAddress(asked)) throw new HttpRefused(`--host ${asked} means every address of this computer; name the one address to listen on.`)
  if (!LOOPBACK.has(asked) && !openToNetwork) {
    throw new HttpRefused(`--host ${asked} would let other computers reach every project this server has, with no sign-in and no encryption; add --open-to-network to mean it, or leave --host out for this computer only.`)
  }
  return asked
}

/**
 * Whether an address means every address of the computer, however it is spelled: `0.0.0.0`, `::`,
 * `::0`, `0:0:0:0:0:0:0:0`, `::ffff:0.0.0.0` (its zone, after `%`, set aside).
 */
function everyAddress(address: string): boolean {
  const plain = address.split('%')[0]!.toLowerCase().replace(/^::ffff:/, '')
  return /^[0:.]+$/.test(plain)
}

/** The Host values a request to this server may carry. */
function hostsOf(address: string, port: number): Set<string> {
  const shown = (name: string): string => `${isIP(name) === 6 ? `[${name}]` : name}:${port}`
  if (LOOPBACK.has(address)) return new Set([shown('127.0.0.1'), shown('localhost'), shown('::1')])
  return new Set([shown(address)])
}

function send(response: ServerResponse, status: number, type: string, body: string | Uint8Array, extra: Record<string, string> = {}): void {
  response.writeHead(status, {
    ...(body.length === 0 ? {} : { 'content-type': type }),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    ...extra,
  })
  response.end(body)
}

function sendText(response: ServerResponse, status: number, text: string, extra: Record<string, string> = {}): void {
  send(response, status, 'text/plain; charset=utf-8', `${text}\n`, extra)
}

/** A JSON-RPC error, with no id: what the transport itself refuses. */
function sendError(response: ServerResponse, status: number, code: number, message: string, id: unknown = null): void {
  send(response, status, 'application/json; charset=utf-8', JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }))
}

/** The request's body, or null when it is longer than the tool server reads. */
function bodyOf(request: IncomingMessage): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const declared = Number(request.headers['content-length'])
    if (Number.isFinite(declared) && declared > LINE_MAX_BYTES) {
      request.resume()
      resolve(null)
      return
    }
    const chunks: Buffer[] = []
    let size = 0
    request.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > LINE_MAX_BYTES) {
        resolve(null)
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    request.on('error', reject)
  })
}

/** The project a session or call names, inside the projects folder or refused. */
export function projectBelow(projects: Project, name: string): Project {
  const refused = (why: string): PathRefused => new PathRefused(`The project ${quoted(name.slice(0, 64))} is refused: ${why}. Name a folder inside the projects folder, as ?project=<folder>.`)
  if (/^[\\/]/.test(name) || /^[A-Za-z]:/.test(name)) throw refused('it is an absolute path')
  const problem = pathProblem(name)
  if (problem !== null) throw refused(problem)
  let real: string
  try {
    real = projects.resolve(name, 'project')
  } catch (error) {
    if (error instanceof PathRefused) throw refused('it leads outside the projects folder')
    throw error
  }
  if (projects.relative(real) === '') throw refused('it is the projects folder itself')
  try {
    return openProject(real, projects.folder, 'project')
  } catch (error) {
    if (error instanceof PathRefused) throw refused('there is no such folder')
    throw error
  }
}

/**
 * Starts the tool server over HTTP. Resolves once it listens; `close` stops it and every
 * connection it holds.
 */
export async function startHttpToolServer(options: HttpServerOptions): Promise<HttpToolServer> {
  if ((options.project === undefined) === (options.projects === undefined)) throw new HttpRefused('The HTTP tool server takes one project folder or a projects folder.')
  const address = listenAddress(options.host, options.openToNetwork === true)
  let port = 0
  let hosts = new Set<string>()
  const base = projectResources()
  const sessions = new Map<string, Session>()
  /** The links written by calls with no session, kept apart by project, so one project's call never lists another's. */
  const loose = new Map<string, Map<string, FileLink>>()
  const looseOf = (project: Project): Map<string, FileLink> => {
    let found = loose.get(project.folder)
    if (found === undefined) loose.set(project.folder, (found = new Map()))
    return found
  }
  /** The links the call being run keeps its files in: calls run one at a time. */
  let shelf: { readonly project: Project; readonly files: Map<string, FileLink> } | null = null

  const linkFiles = (tool: string, data: Record<string, unknown> | undefined): ResourceLink[] => {
    if (!FILE_TOOLS.has(tool) || shelf === null || data === undefined) return []
    return writtenFiles(data).map((file) => {
      const token = randomBytes(24).toString('base64url')
      const link: ResourceLink = { uri: `http://${[...hosts][0]}${FILES_PATH}${token}`, name: file, mimeType: MIME_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream' }
      shelf!.files.set(token, { token, project: shelf!.project, file, link })
      while (shelf!.files.size > FILE_LINKS_MAX) shelf!.files.delete(shelf!.files.keys().next().value!)
      return link
    })
  }

  /** The tools of each project, made once and kept a while: a session's calls reuse them. */
  const toolsKept = new Map<string, ServerTool[]>()
  const toolsFor = (project: Project | PathRefused): ServerTool[] => {
    if (project instanceof PathRefused) return projectTools(project, options.groups, linkFiles)
    const known = toolsKept.get(project.folder)
    if (known !== undefined) {
      toolsKept.delete(project.folder)
      toolsKept.set(project.folder, known)
      return known
    }
    const made = projectTools(project, options.groups, linkFiles)
    toolsKept.set(project.folder, made)
    while (toolsKept.size > PROJECT_TOOLS_KEPT) toolsKept.delete(toolsKept.keys().next().value!)
    return made
  }

  /** The project the request's address names, or why it names none Grid can use. */
  const projectAsked = (url: URL): { readonly project: Project | PathRefused; readonly named: string | null } | string => {
    const names = url.searchParams.getAll('project')
    if (options.projects === undefined) {
      if (names.length > 0) return 'This server has one project folder: leave ?project out of its address.'
      return { project: options.project!, named: null }
    }
    if (names.length !== 1 || names[0] === '') return 'Name the project in the address, once, as ?project=<folder>: a folder inside the projects folder this server was started with.'
    try {
      return { project: projectBelow(options.projects, names[0]!), named: names[0]! }
    } catch (error) {
      if (error instanceof PathRefused) return error.message
      throw error
    }
  }

  let queue: Promise<unknown> = Promise.resolve()
  const oneAtATime = <T>(run: () => Promise<T>): Promise<T> => {
    const next = queue.then(run, run)
    queue = next.catch(() => undefined)
    return next
  }

  const fileResources = (files: ReadonlyMap<string, FileLink>): ServerResource[] => [...files.values()].map((held) => ({
    definition: { uri: held.link.uri, name: held.link.name, mimeType: held.link.mimeType },
    read: async () => ({ blob: base64(held.project.readBytes(held.file, FILE_LINK_MAX_BYTES)) }),
  }))

  const post = async (request: IncomingMessage, response: ServerResponse, url: URL): Promise<void> => {
    if (!(request.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) return sendText(response, 415, 'A request is one JSON-RPC message, sent as application/json.')
    const version = request.headers['mcp-protocol-version']
    if (typeof version === 'string' && ![...PROTOCOL_VERSIONS, ...PER_REQUEST_VERSIONS].includes(version as never)) {
      return sendError(response, 400, INVALID_PARAMS, `Unsupported MCP-Protocol-Version. Grid speaks ${[...PROTOCOL_VERSIONS, ...PER_REQUEST_VERSIONS].join(', ')}.`)
    }
    const text = await bodyOf(request)
    if (text === null) return sendError(response, 413, -32600, `Request refused unread: the body is longer than ${LINE_MAX_BYTES} bytes (1 MiB), the most Grid's tool server reads.`)
    let message: unknown
    try {
      message = JSON.parse(text)
    } catch {
      message = undefined
    }
    const fields = typeof message === 'object' && message !== null && !Array.isArray(message) ? (message as Record<string, unknown>) : null
    const id = fields?.['id']
    // A notification or a reply to the server is taken and answered with nothing.
    if (fields !== null && id === undefined) return send(response, 202, '', '')

    const sessionId = request.headers['mcp-session-id']
    const asked = projectAsked(url)
    let session: Session | null = null
    let started: string | null = null
    if (fields?.['method'] === 'initialize') {
      if (typeof asked === 'string') return sendError(response, 400, INVALID_PARAMS, asked, id ?? null)
      started = randomUUID()
      session = { project: asked.project, named: asked.named, files: new Map() }
      sessions.set(started, session)
      while (sessions.size > HTTP_SESSIONS_MAX) sessions.delete(sessions.keys().next().value!)
    } else if (typeof sessionId === 'string') {
      session = sessions.get(sessionId) ?? null
      if (session === null) return sendError(response, 404, -32001, 'Session not found: it ended or was never started. Start again with initialize.', id ?? null)
      // Used now: kept the longest.
      sessions.delete(sessionId)
      sessions.set(sessionId, session)
      const named = url.searchParams.getAll('project')
      if (options.projects !== undefined && named.length > 0 && (named.length !== 1 || named[0] !== session.named)) {
        return sendError(response, 400, INVALID_PARAMS, 'This session has the project it was started with; start another session for another project.', id ?? null)
      }
    } else if (typeof asked === 'string') {
      return sendError(response, 400, INVALID_PARAMS, asked, id ?? null)
    }
    const project = session?.project ?? (asked as { project: Project | PathRefused }).project
    const files = session?.files ?? (project instanceof PathRefused ? new Map<string, FileLink>() : looseOf(project))
    const answer = await oneAtATime(async () => {
      shelf = project instanceof PathRefused ? null : { project, files }
      try {
        return await handleLine(text, toolsFor(project), [...base, ...fileResources(files)])
      } finally {
        shelf = null
      }
    })
    const extra: Record<string, string> = started === null ? {} : { 'mcp-session-id': started }
    if (answer === null) return send(response, 202, '', '', extra)
    // What could not be read as a request at all is refused as a bad request.
    const status = fields === null ? 400 : 200
    send(response, status, 'application/json; charset=utf-8', answer, extra)
  }

  const file = (response: ServerResponse, token: string): void => {
    const held = [...loose.values()].map((files) => files.get(token)).find((found) => found !== undefined) ?? [...sessions.values()].map((session) => session.files.get(token)).find((found) => found !== undefined)
    if (held === undefined) return sendText(response, 404, 'No such file: a link serves only a file its session wrote, while the session lasts.')
    let bytes: Uint8Array
    try {
      bytes = held.project.readBytes(held.file, FILE_LINK_MAX_BYTES)
    } catch {
      return sendText(response, 404, 'The file is no longer there to serve.')
    }
    send(response, 200, held.link.mimeType, bytes, {
      'content-disposition': `attachment; filename="${path.basename(held.file).replace(/[^\w.-]/g, '_')}"`,
      'content-security-policy': "default-src 'none'; sandbox",
    })
  }

  const server = createServer((request, response) => {
    void (async () => {
      // A name another site gave this computer is not this server's.
      if (!hosts.has((request.headers.host ?? '').toLowerCase())) return sendText(response, 421, 'This server answers only at its own address.')
      const origin = request.headers.origin
      if (origin !== undefined && !(/^http:\/\//i.test(origin) && hosts.has(origin.slice(7).toLowerCase()))) return sendText(response, 403, 'Only a page of this server may call it from a browser.')
      const url = new URL(request.url ?? '/', `http://${[...hosts][0]}`)
      if (url.pathname.startsWith(FILES_PATH) && request.method === 'GET') return file(response, url.pathname.slice(FILES_PATH.length))
      if (url.pathname !== HTTP_ENDPOINT) return sendText(response, 404, `Not here: Grid's tool server is at ${HTTP_ENDPOINT}.`)
      if (request.method === 'POST') return await post(request, response, url)
      if (request.method === 'DELETE') {
        const sessionId = request.headers['mcp-session-id']
        if (typeof sessionId !== 'string' || !sessions.delete(sessionId)) return sendText(response, 404, 'Session not found.')
        return send(response, 204, '', '')
      }
      // GET would open a stream for what the server sends unasked, and it sends nothing unasked.
      return sendText(response, 405, 'POST a JSON-RPC message, or DELETE a session.', { allow: 'POST, DELETE' })
    })().catch(() => {
      if (!response.headersSent) sendText(response, 500, 'Something went wrong inside Grid.')
      else response.end()
    })
  })
  // The whole body of a request is read before it is answered; a client that never finishes is let go.
  server.requestTimeout = 60_000

  port = await new Promise<number>((resolve, reject) => {
    const failed = (error: Error): void => reject(error)
    server.once('error', failed)
    server.listen(options.port ?? HTTP_PORT, address, () => {
      server.off('error', failed)
      resolve((server.address() as AddressInfo).port)
    })
  })
  hosts = hostsOf(address, port)
  return {
    url: `http://${[...hosts][0]}${HTTP_ENDPOINT}`,
    port,
    close: () => new Promise<void>((resolve) => {
      server.closeAllConnections()
      server.close(() => resolve())
    }),
  }
}

/** The files an export's or a sheet's answer says it wrote, in the order it names them. */
export function writtenFiles(data: Record<string, unknown>): string[] {
  const named: string[] = []
  const add = (value: unknown): void => {
    if (typeof value === 'string' && value !== '' && !named.includes(value)) named.push(value)
  }
  add(data['written'])
  for (const file of Array.isArray(data['files']) ? data['files'] : []) add((file as Record<string, unknown> | null)?.['written'])
  add(data['materials'])
  for (const list of [data['svgs'], data['pngs']]) for (const file of Array.isArray(list) ? list : []) add(file)
  return named
}
