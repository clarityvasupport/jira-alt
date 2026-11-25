/**
 * Tiny className joiner. Filters falsy values.
 * cn('a', false, 'b') -> 'a b'
 */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}
