import { describe, it, expect } from 'vitest'
import { cn } from './cn'

describe('cn', () => {
  it('joins truthy strings', () => {
    expect(cn('a', 'b')).toBe('a b')
  })
  it('filters out falsy values', () => {
    expect(cn('a', false, null, undefined, 'b')).toBe('a b')
  })
  it('returns empty string when all falsy', () => {
    expect(cn(false, null)).toBe('')
  })
})
