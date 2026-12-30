import { describe, expect, it } from 'vitest'
import { titleFor } from './xp'

describe('level titles', () => {
  it('changes at the set levels', () => {
    expect(titleFor(1)).toBe('Starter')
    expect(titleFor(5)).toBe('Regular')
    expect(titleFor(29)).toBe('Iron')
    expect(titleFor(30)).toBe('Relentless')
    expect(titleFor(50)).toBe('Legend')
  })
  it('adds a star every 25 levels past Legend', () => {
    expect(titleFor(74)).toBe('Legend')
    expect(titleFor(75)).toBe('Legend ★')
    expect(titleFor(100)).toBe('Legend ★★')
  })
})
