import { describe, expect, it } from 'vitest'
import { countItemProgress } from './itemProgress.js'

describe('countItemProgress', () => {
  const items = [{ status: 'done' }, { status: '' }, { status: ['x'] }, {}]

  it('counts items with a value in the edited basis field', () => {
    expect(countItemProgress(items, 'status', [1, 3])).toEqual({ total: 4, edited: 2, suspended: 2 })
  })

  it('reports no edited count when no basis field is configured', () => {
    expect(countItemProgress(items, '  ', []).edited).toBeNull()
  })

  it('counts each suspended index once and tolerates missing input', () => {
    expect(countItemProgress(items, 'status', [2, 2]).suspended).toBe(1)
    expect(countItemProgress(null, 'status', null)).toEqual({ total: 0, edited: 0, suspended: 0 })
  })
})

describe('countItemProgress with a known edited set', () => {
  it('takes the edited count from the set instead of scanning the items', () => {
    const items = [{ status: 'done' }, { status: '' }]
    expect(countItemProgress(items, 'status', [], new Set([0, 1])).edited).toBe(2)
    expect(countItemProgress(items, '', [], new Set([0, 1])).edited).toBeNull()
  })
})
