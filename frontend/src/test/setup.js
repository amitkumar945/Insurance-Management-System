import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

/**
 * jsdom has no canvas, and Chart.js calls a long tail of 2D-context methods.
 * These tests assert on the page around the chart, not on pixels, so any
 * unknown method resolves to a no-op instead of being listed one by one.
 * The few members Chart.js reads a value from are given real ones.
 */
const CONTEXT_VALUES = {
  measureText: () => ({ width: 0 }),
  createLinearGradient: () => ({ addColorStop: () => {} }),
  createRadialGradient: () => ({ addColorStop: () => {} }),
  createPattern: () => null,
  getImageData: () => ({ data: new Uint8ClampedArray(4) }),
}

HTMLCanvasElement.prototype.getContext = vi.fn(function mockContext() {
  const canvas = this
  const state = {}
  return new Proxy(state, {
    get(target, property) {
      if (property === 'canvas') return canvas
      if (property in CONTEXT_VALUES) return CONTEXT_VALUES[property]
      if (property in target) return target[property]
      // Style/state properties are written and read back; methods are no-ops.
      return typeof property === 'string' && property.startsWith('_')
        ? undefined
        : () => {}
    },
    set(target, property, value) {
      target[property] = value
      return true
    },
  })
})

globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock')
globalThis.URL.revokeObjectURL = vi.fn()

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.clearAllMocks()
})
