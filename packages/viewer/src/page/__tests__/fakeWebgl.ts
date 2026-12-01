/**
 * VEW-110: a stand-in for WebGL in jsdom, which has none: every call is counted, every object made
 * is a plain object, and `readPixels` reads back the colour `pixel` is set to, so a test says which
 * part a click on the id buffer meets.
 */
export interface FakeWebgl {
  readonly gl: WebGLRenderingContext
  /** The colour the next `readPixels` gives: red, green, blue, alpha. */
  pixel: [number, number, number, number]
  /** Every call, by name, with its arguments. */
  readonly calls: Array<{ name: string; args: unknown[] }>
  /** The `drawArrays` calls since the count was last cleared. */
  draws(): number
  clear(): void
}

export function fakeWebgl(): FakeWebgl {
  const calls: Array<{ name: string; args: unknown[] }> = []
  const state = { pixel: [0, 0, 0, 0] as [number, number, number, number] }
  let constants = 1
  const known = new Map<string, number>()
  const gl = new Proxy({}, {
    get(_target, key) {
      if (typeof key !== 'string') return undefined
      if (/^[A-Z0-9_]+$/.test(key)) {
        if (!known.has(key)) known.set(key, constants++)
        return known.get(key)
      }
      return (...args: unknown[]) => {
        calls.push({ name: key, args })
        if (key.startsWith('create')) return { made: key }
        if (key === 'getAttribLocation') return 0
        if (key === 'getUniformLocation') return { uniform: args[1] }
        if (key === 'readPixels') (args[6] as Uint8Array).set(state.pixel)
        return undefined
      }
    },
  }) as WebGLRenderingContext
  return {
    gl,
    get pixel() { return state.pixel },
    set pixel(value) { state.pixel = value },
    calls,
    draws: () => calls.filter((c) => c.name === 'drawArrays').length,
    clear: () => { calls.length = 0 },
  }
}

/** The pixel `readPixels` gives for the part at `index` of the model's parts. */
export const idColour = (index: number): [number, number, number, number] => {
  const n = index + 1
  return [n & 255, (n >> 8) & 255, (n >> 16) & 255, 255]
}
