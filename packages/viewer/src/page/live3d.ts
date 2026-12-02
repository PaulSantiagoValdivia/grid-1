/**
 * VEW-110: the preview page's own 3D view, drawn in the page with WebGL from the model the tool
 * server gives (`liveModel`, `drawing.model`), so turning, zooming, panning, walking and cutting a
 * floor away answer at once, with no picture asked of the server.
 *
 * A small renderer of its own, no Three: the page loads nothing from anywhere, and the command that
 * serves it stays small. Each part is flat-shaded in its material's colour, glass and water seen
 * through, the selected parts and those the agent picked out tinted as the 2D drawing tints them.
 * A click is read from an id buffer drawn off screen, one colour per part, and given back as the
 * part's plan id, the id the 2D drawing writes as `data-id`.
 *
 * The camera is the camera record's (VEW-3): a target, a bearing (clockwise on the drawing), a tilt
 * down from level and a distance, in the plan's metres with Z up. The view is turned by the
 * difference from the record it was given, so the bearing given back is the record's own.
 *
 * `live3dMain` is written into the page as its own text (`previewPageHtml`), so, like
 * `previewPageMain`, it refers to nothing outside its own body: no import, no constant of this module.
 */

/** A camera record as the page holds it: the fields the view reads and gives back. */
export interface LiveCamera {
  readonly target: { readonly room: string | null; readonly point: readonly number[] }
  readonly bearing: number
  readonly tilt: number
  readonly distance: number
  readonly direction: readonly number[]
  readonly up: readonly number[]
  readonly fieldOfView: number
  readonly [key: string]: unknown
}

/** The model as `liveModel` gives it. */
export interface LiveModelData {
  readonly materials: ReadonlyArray<{ readonly colour: readonly number[]; readonly opacity: number }>
  readonly floors: ReadonlyArray<{ readonly id: string; readonly elevation: number; readonly shows: readonly string[] }>
  readonly parts: ReadonlyArray<{ readonly id: string | null; readonly kind: string; readonly floor: string | null; readonly material: number; readonly points: readonly number[]; readonly faces: readonly number[] }>
  readonly box: { readonly min: readonly number[]; readonly max: readonly number[] } | null
}

/** What the view tells the page. */
export interface LiveHooks {
  /** A click on the model: the plan id of the part it met (null for nothing, or a part no click selects), and whether shift was held. */
  pick(id: string | null, add: boolean): void
  /** The person let the view go: the camera it was left at, the record given last with its target, bearing, tilt and distance changed. */
  moved(camera: LiveCamera): void
  /** The page's paper, red, green and blue from 0 to 1. */
  paper(): readonly number[]
}

export interface LiveView {
  /** False when the page has no WebGL: it keeps the stills. */
  readonly ok: boolean
  load(model: LiveModelData, eyeHeight: number): void
  /** Looks through a camera record. */
  look(camera: LiveCamera): void
  /** Cuts the model at a floor: that floor and those under it, its roof and parapet left off; null shows every floor. */
  cut(floor: string | null): void
  mark(selected: readonly string[], highlight: readonly string[]): void
  /** Walks at eye height (true) or turns round the target again (false); gives back whether it walks. */
  walk(on: boolean): boolean
  /** The camera the view looks through now, as a record. */
  camera(): LiveCamera | null
  /** The id of the part drawn at a point of the canvas, in CSS pixels from its top-left corner. */
  pickAt(x: number, y: number): string | null
  draw(): void
  stop(): void
}

export function live3dMain(win: Window & typeof globalThis, canvas: HTMLCanvasElement, hooks: LiveHooks): LiveView {
  const DEG = Math.PI / 180
  const STILL_CLICK = 4
  const TURN = 0.4
  const TILT = 0.3
  const ZOOM = 1.1
  const WALK_SPEED = 1.4
  const SELECTED = [0.15, 0.39, 0.92]
  const PICKED = [0.95, 0.72, 0.02]
  type V3 = [number, number, number]

  let gl: WebGLRenderingContext | null = null
  const none: LiveView = { ok: false, load() {}, look() {}, cut() {}, mark() {}, walk: () => false, camera: () => null, pickAt: () => null, draw() {}, stop() {} }
  // A browser with no WebGL at all is not asked for a context.
  if (typeof (win as { WebGLRenderingContext?: unknown }).WebGLRenderingContext === 'undefined') return none
  try {
    gl = (canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: false }) ?? canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null
  } catch {
    gl = null
  }
  if (!gl) return none
  const g = gl

  // -- vector and matrix arithmetic (column-major 4 x 4) -------------------------------------------
  const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const unit = (a: V3): V3 => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1
    return [a[0] / l, a[1] / l, a[2] / l]
  }
  const lookAt = (eye: V3, ahead: V3, up: V3): number[] => {
    const f = unit(ahead)
    const s = unit(cross(f, up))
    const u = cross(s, f)
    return [s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, eye), -dot(u, eye), dot(f, eye), 1]
  }
  const perspective = (fov: number, aspect: number, near: number, far: number): number[] => {
    const f = 1 / Math.tan((fov * DEG) / 2)
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]
  }
  const times = (a: number[], b: number[]): number[] => {
    const out = new Array<number>(16).fill(0)
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      let sum = 0
      for (let k = 0; k < 4; k++) sum += a[k * 4 + r]! * b[c * 4 + k]!
      out[c * 4 + r] = sum
    }
    return out
  }

  // -- the program ---------------------------------------------------------------------------------
  const shader = (type: number, source: string): WebGLShader => {
    const s = g.createShader(type)!
    g.shaderSource(s, source)
    g.compileShader(s)
    return s
  }
  const program = g.createProgram()!
  g.attachShader(program, shader(g.VERTEX_SHADER, 'attribute vec3 p;attribute vec3 n;uniform mat4 m;varying vec3 v;void main(){v=n;gl_Position=m*vec4(p,1.0);}'))
  g.attachShader(program, shader(g.FRAGMENT_SHADER, 'precision mediump float;uniform vec4 c;uniform float lit;varying vec3 v;void main(){float l=0.62+0.38*abs(dot(normalize(v),normalize(vec3(0.35,-0.55,0.76))));gl_FragColor=vec4(c.rgb*mix(1.0,l,lit),c.a);}'))
  g.linkProgram(program)
  const at = { p: g.getAttribLocation(program, 'p'), n: g.getAttribLocation(program, 'n'), m: g.getUniformLocation(program, 'm'), c: g.getUniformLocation(program, 'c'), lit: g.getUniformLocation(program, 'lit') }
  const positions = g.createBuffer()
  const normals = g.createBuffer()

  // -- what is drawn -------------------------------------------------------------------------------
  type Drawn = { id: string | null; kind: string; floor: string | null; colour: number[]; opacity: number; first: number; count: number }
  let model: LiveModelData | null = null
  let drawn: Drawn[] = []
  let eye = 0
  let shown: Set<string> | null = null
  let cutFloor: string | null = null
  let selected = new Set<string>()
  let picked = new Set<string>()

  // The camera: the record it was given, and the orbit (or the walk) turned from it.
  let given: LiveCamera | null = null
  let yaw0 = 0
  let target: V3 = [0, 0, 0]
  let yaw = 0
  let tilt = 30
  let distance = 20
  let fov = 50
  let walking = false
  let feet: V3 = [0, 0, 0]
  let heading = 0
  let pitch = 0

  const load = (data: LiveModelData, eyeHeight: number): void => {
    model = data
    eye = eyeHeight
    const p: number[] = []
    const n: number[] = []
    drawn = []
    for (const part of data.parts) {
      const first = p.length / 3
      for (let i = 0; i + 2 < part.faces.length; i += 3) {
        const corner = (k: number): V3 => [part.points[k * 3]! / 1000, part.points[k * 3 + 1]! / 1000, part.points[k * 3 + 2]! / 1000]
        const a = corner(part.faces[i]!)
        const b = corner(part.faces[i + 1]!)
        const c = corner(part.faces[i + 2]!)
        const normal = unit(cross(sub(b, a), sub(c, a)))
        p.push(...a, ...b, ...c)
        n.push(...normal, ...normal, ...normal)
      }
      const material = data.materials[part.material] ?? { colour: [0.8, 0.8, 0.8], opacity: 1 }
      drawn.push({ id: part.id, kind: part.kind, floor: part.floor, colour: [...material.colour], opacity: material.opacity, first, count: p.length / 3 - first })
    }
    g.bindBuffer(g.ARRAY_BUFFER, positions)
    g.bufferData(g.ARRAY_BUFFER, new Float32Array(p), g.STATIC_DRAW)
    g.bindBuffer(g.ARRAY_BUFFER, normals)
    g.bufferData(g.ARRAY_BUFFER, new Float32Array(n), g.STATIC_DRAW)
    cut(cutFloor)
  }

  const look = (camera: LiveCamera): void => {
    given = camera
    const d = camera.direction as V3
    const up = camera.up as V3
    // Seen from straight above the line of sight has no bearing of its own: its up gives it.
    const flat = Math.hypot(d[0], d[1]) > 1e-6 ? [-d[0], -d[1]] : [-up[0], -up[1]]
    yaw0 = Math.atan2(flat[1]!, flat[0]!)
    yaw = yaw0
    tilt = camera.tilt
    distance = Math.max(0.1, camera.distance)
    fov = camera.fieldOfView > 1 && camera.fieldOfView < 170 ? camera.fieldOfView : 50
    target = [camera.target.point[0] ?? 0, camera.target.point[1] ?? 0, camera.target.point[2] ?? 0]
    walking = false
    draw()
  }

  /** Where the eye is and the way it looks, from the orbit or the walk. */
  const view = (): { eye: V3; ahead: V3 } => {
    if (walking) {
      const cos = Math.cos(pitch * DEG)
      return { eye: [feet[0], feet[1], feet[2] + eye], ahead: [Math.cos(heading) * cos, Math.sin(heading) * cos, Math.sin(pitch * DEG)] }
    }
    const cos = Math.cos(tilt * DEG)
    const sin = Math.sin(tilt * DEG)
    const u: V3 = [Math.cos(yaw), Math.sin(yaw), 0]
    return { eye: [target[0] + distance * cos * u[0], target[1] + distance * cos * u[1], target[2] + distance * sin], ahead: [-cos * u[0], -cos * u[1], -sin] }
  }

  const span = (): number => (model?.box ? Math.hypot(model.box.max[0]! - model.box.min[0]!, model.box.max[1]! - model.box.min[1]!, model.box.max[2]! - model.box.min[2]!) : 50)

  const matrix = (width: number, height: number): number[] => {
    const { eye: from, ahead } = view()
    const near = walking ? 0.05 : Math.max(0.05, distance / 500)
    const far = (walking ? 0 : distance) + span() * 2 + 10
    const up: V3 = Math.abs(ahead[2]) > 0.999 ? [Math.cos(walking ? heading : yaw + Math.PI), Math.sin(walking ? heading : yaw + Math.PI), 0] : [0, 0, 1]
    return times(perspective(fov, width / Math.max(1, height), near, far), lookAt(from, ahead, up))
  }

  const visible = (part: Drawn): boolean => {
    if (part.floor === null) return true
    if (shown !== null && !shown.has(part.floor)) return false
    // The floor cut at shows inside: its roof and parapet are left off.
    return !(cutFloor !== null && part.floor === cutFloor && (part.kind === 'roof' || part.kind === 'parapet'))
  }

  const size = (): { width: number; height: number } => {
    const ratio = win.devicePixelRatio || 1
    const width = Math.max(1, Math.round((canvas.clientWidth || 300) * ratio))
    const height = Math.max(1, Math.round((canvas.clientHeight || 150) * ratio))
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    return { width, height }
  }

  const bind = (): void => {
    g.useProgram(program)
    g.bindBuffer(g.ARRAY_BUFFER, positions)
    g.enableVertexAttribArray(at.p)
    g.vertexAttribPointer(at.p, 3, g.FLOAT, false, 0, 0)
    g.bindBuffer(g.ARRAY_BUFFER, normals)
    g.enableVertexAttribArray(at.n)
    g.vertexAttribPointer(at.n, 3, g.FLOAT, false, 0, 0)
  }

  const tint = (part: Drawn): number[] => {
    const over = part.id !== null && selected.has(part.id) ? SELECTED : part.id !== null && picked.has(part.id) ? PICKED : null
    return over === null ? part.colour : part.colour.map((c, i) => c * 0.35 + over[i]! * 0.65)
  }

  let frame = 0
  const render = (): void => {
    frame = 0
    if (!model) return
    const { width, height } = size()
    g.viewport(0, 0, width, height)
    const paper = hooks.paper()
    g.clearColor(paper[0] ?? 1, paper[1] ?? 1, paper[2] ?? 1, 1)
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT)
    g.enable(g.DEPTH_TEST)
    bind()
    g.uniformMatrix4fv(at.m, false, new Float32Array(matrix(width, height)))
    g.uniform1f(at.lit, 1)
    g.disable(g.BLEND)
    g.depthMask(true)
    for (const part of drawn) {
      if (part.opacity < 1 || !visible(part)) continue
      const c = tint(part)
      g.uniform4f(at.c, c[0]!, c[1]!, c[2]!, 1)
      g.drawArrays(g.TRIANGLES, part.first, part.count)
    }
    // What is seen through comes last, over what stands behind it.
    g.enable(g.BLEND)
    g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA)
    g.depthMask(false)
    for (const part of drawn) {
      if (part.opacity >= 1 || !visible(part)) continue
      const c = tint(part)
      g.uniform4f(at.c, c[0]!, c[1]!, c[2]!, part.opacity)
      g.drawArrays(g.TRIANGLES, part.first, part.count)
    }
    g.depthMask(true)
    g.disable(g.BLEND)
  }

  function draw(): void {
    if (frame !== 0) return
    frame = win.requestAnimationFrame ? win.requestAnimationFrame(render) : (win.setTimeout(render, 16) as unknown as number)
  }

  function cut(floor: string | null): void {
    const known = floor === null ? undefined : model?.floors.find((f) => f.id === floor)
    cutFloor = known ? floor : null
    shown = known ? new Set(known.shows) : null
    draw()
  }

  // -- picking: each part drawn in a colour of its own, off screen ----------------------------------
  let offscreen: { fb: WebGLFramebuffer | null; tex: WebGLTexture | null; depth: WebGLRenderbuffer | null; width: number; height: number } | null = null
  const pickAt = (x: number, y: number): string | null => {
    if (!model) return null
    const { width, height } = size()
    if (!offscreen || offscreen.width !== width || offscreen.height !== height) {
      if (offscreen) {
        g.deleteFramebuffer(offscreen.fb)
        g.deleteTexture(offscreen.tex)
        g.deleteRenderbuffer(offscreen.depth)
      }
      const tex = g.createTexture()
      g.bindTexture(g.TEXTURE_2D, tex)
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, width, height, 0, g.RGBA, g.UNSIGNED_BYTE, null)
      const depth = g.createRenderbuffer()
      g.bindRenderbuffer(g.RENDERBUFFER, depth)
      g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT16, width, height)
      const fb = g.createFramebuffer()
      g.bindFramebuffer(g.FRAMEBUFFER, fb)
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex, 0)
      g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, depth)
      offscreen = { fb, tex, depth, width, height }
    }
    g.bindFramebuffer(g.FRAMEBUFFER, offscreen.fb)
    g.viewport(0, 0, width, height)
    g.clearColor(0, 0, 0, 0)
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT)
    g.enable(g.DEPTH_TEST)
    g.disable(g.BLEND)
    bind()
    g.uniformMatrix4fv(at.m, false, new Float32Array(matrix(width, height)))
    g.uniform1f(at.lit, 0)
    drawn.forEach((part, i) => {
      if (!visible(part)) return
      const n = i + 1
      g.uniform4f(at.c, (n & 255) / 255, ((n >> 8) & 255) / 255, ((n >> 16) & 255) / 255, 1)
      g.drawArrays(g.TRIANGLES, part.first, part.count)
    })
    const ratio = width / Math.max(1, canvas.clientWidth || 300)
    const pixel = new Uint8Array(4)
    g.readPixels(Math.floor(x * ratio), Math.floor(height - 1 - y * ratio), 1, 1, g.RGBA, g.UNSIGNED_BYTE, pixel)
    g.bindFramebuffer(g.FRAMEBUFFER, null)
    draw()
    const n = pixel[0]! + (pixel[1]! << 8) + (pixel[2]! << 16)
    return n > 0 ? (drawn[n - 1]?.id ?? null) : null
  }

  // -- the camera given back -----------------------------------------------------------------------
  const wrap = (degrees: number): number => ((degrees % 360) + 360) % 360
  const camera = (): LiveCamera | null => {
    if (!given) return null
    if (walking) {
      const { eye: from, ahead } = view()
      const reach = 3
      const point = [from[0] + ahead[0] * reach, from[1] + ahead[1] * reach, from[2] + ahead[2] * reach]
      return { ...given, target: { room: null, point }, bearing: wrap(given.bearing + (yaw0 - (heading + Math.PI)) / DEG), tilt: -pitch, distance: reach }
    }
    const moved = target.some((v, i) => Math.abs(v - (given!.target.point[i] ?? 0)) > 1e-6)
    return { ...given, target: { room: moved ? null : given.target.room, point: [...target] }, bearing: wrap(given.bearing + (yaw0 - yaw) / DEG), tilt, distance }
  }

  const walk = (on: boolean): boolean => {
    if (on === walking) return walking
    if (on) {
      const floor = cutFloor ?? model?.floors.find((f) => f.elevation === 0)?.id ?? model?.floors[0]?.id
      const level = model?.floors.find((f) => f.id === floor)?.elevation ?? 0
      feet = [target[0], target[1], level]
      heading = yaw + Math.PI
      pitch = 0
      walking = true
    } else walking = false
    draw()
    return walking
  }

  // -- the person's hands --------------------------------------------------------------------------
  let down: { x: number; y: number; lastX: number; lastY: number; pan: boolean } | null = null
  const rect = (): DOMRect => canvas.getBoundingClientRect()
  const onDown = (event: PointerEvent): void => {
    event.preventDefault()
    down = { x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, pan: event.button === 2 || event.ctrlKey || event.metaKey }
    try {
      canvas.setPointerCapture(event.pointerId)
    } catch {
      // A pointer the page did not see start cannot be held.
    }
  }
  const onMove = (event: PointerEvent): void => {
    if (!down || event.buttons === 0) return
    const dx = event.clientX - down.lastX
    const dy = event.clientY - down.lastY
    down.lastX = event.clientX
    down.lastY = event.clientY
    if (walking) {
      heading -= dx * TURN * DEG
      pitch = Math.max(-80, Math.min(80, pitch - dy * TILT))
    } else if (down.pan) {
      const { ahead } = view()
      const right = unit(cross(ahead, [0, 0, 1]))
      const up = cross(right, ahead)
      const scale = (2 * distance * Math.tan((fov * DEG) / 2)) / Math.max(1, canvas.clientHeight || 150)
      target = [target[0] - (right[0] * dx - up[0] * dy) * scale, target[1] - (right[1] * dx - up[1] * dy) * scale, target[2] - (right[2] * dx - up[2] * dy) * scale]
    } else {
      yaw += dx * TURN * DEG
      tilt = Math.max(-10, Math.min(89, tilt + dy * TILT))
    }
    draw()
  }
  const onUp = (event: PointerEvent): void => {
    if (!down) return
    const still = Math.hypot(event.clientX - down.x, event.clientY - down.y) <= STILL_CLICK
    down = null
    if (still) {
      const box = rect()
      hooks.pick(pickAt(event.clientX - box.left, event.clientY - box.top), event.shiftKey)
      return
    }
    const now = camera()
    if (now) hooks.moved(now)
  }
  let wheelTimer: ReturnType<typeof setTimeout> | null = null
  const onWheel = (event: WheelEvent): void => {
    event.preventDefault()
    if (walking) {
      const step = event.deltaY > 0 ? -0.5 : 0.5
      feet = [feet[0] + Math.cos(heading) * step, feet[1] + Math.sin(heading) * step, feet[2]]
    } else distance = Math.max(0.5, Math.min(span() * 10 + 10, distance * (event.deltaY > 0 ? ZOOM : 1 / ZOOM)))
    draw()
    if (wheelTimer) clearTimeout(wheelTimer)
    wheelTimer = setTimeout(() => {
      const now = camera()
      if (now) hooks.moved(now)
    }, 400)
  }

  // Walking: the arrow keys or W, A, S and D, as long as they are held.
  const held = new Set<string>()
  let last = 0
  let stepping = 0
  const step = (time: number): void => {
    stepping = 0
    if (!walking || held.size === 0) return
    const seconds = last === 0 ? 0 : Math.min(0.1, (time - last) / 1000)
    last = time
    const forward = (held.has('w') || held.has('arrowup') ? 1 : 0) - (held.has('s') || held.has('arrowdown') ? 1 : 0)
    const aside = (held.has('d') ? 1 : 0) - (held.has('a') ? 1 : 0)
    heading -= ((held.has('arrowright') ? 1 : 0) - (held.has('arrowleft') ? 1 : 0)) * seconds * 1.5
    const go = WALK_SPEED * seconds
    feet = [feet[0] + (Math.cos(heading) * forward + Math.sin(heading) * aside) * go, feet[1] + (Math.sin(heading) * forward - Math.cos(heading) * aside) * go, feet[2]]
    render()
    stepping = win.requestAnimationFrame ? win.requestAnimationFrame(step) : 0
  }
  const keys = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']
  const onKey = (event: KeyboardEvent): void => {
    const key = event.key.toLowerCase()
    if (!walking || !keys.includes(key) || canvas.hidden) return
    const focus = event.target as HTMLElement | null
    if (focus && (focus.tagName === 'INPUT' || focus.tagName === 'SELECT' || focus.tagName === 'TEXTAREA')) return
    event.preventDefault()
    if (event.type === 'keydown') {
      held.add(key)
      if (stepping === 0) {
        last = 0
        stepping = win.requestAnimationFrame ? win.requestAnimationFrame(step) : 0
      }
    } else {
      held.delete(key)
      if (held.size === 0) {
        const now = camera()
        if (now) hooks.moved(now)
      }
    }
  }

  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('contextmenu', (event) => event.preventDefault())
  canvas.addEventListener('wheel', onWheel, { passive: false })
  win.addEventListener('keydown', onKey)
  win.addEventListener('keyup', onKey)
  win.addEventListener('resize', () => draw())

  return {
    ok: true,
    load,
    look,
    cut,
    mark(nowSelected, nowPicked) {
      selected = new Set(nowSelected)
      picked = new Set(nowPicked)
      draw()
    },
    walk,
    camera,
    pickAt,
    draw,
    stop() {
      win.removeEventListener('keydown', onKey)
      win.removeEventListener('keyup', onKey)
      held.clear()
    },
  }
}
