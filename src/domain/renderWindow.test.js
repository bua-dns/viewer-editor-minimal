import { describe, expect, it } from 'vitest'
import { RENDER_BATCH_SIZE, nextRenderLimit, renderLimitFor } from './renderWindow'

describe('renderLimitFor', () => {
  it('starts with one batch', () => {
    expect(renderLimitFor({ current: 0, total: 193584 })).toBe(RENDER_BATCH_SIZE)
  })

  it('renders a short list completely', () => {
    expect(renderLimitFor({ current: 0, total: 12 })).toBe(12)
    expect(renderLimitFor({ current: 0, total: 0 })).toBe(0)
  })

  it('keeps a limit the reader has already scrolled to', () => {
    expect(renderLimitFor({ current: 600, total: 5000 })).toBe(600)
  })

  it('caps the limit when the list got shorter', () => {
    expect(renderLimitFor({ current: 800, total: 50 })).toBe(50)
  })
})

describe('nextRenderLimit', () => {
  it('adds one batch', () => {
    expect(nextRenderLimit(200, 5000)).toBe(400)
  })

  it('stops at the end of the list', () => {
    expect(nextRenderLimit(4900, 5000)).toBe(5000)
    expect(nextRenderLimit(5000, 5000)).toBe(5000)
  })
})
