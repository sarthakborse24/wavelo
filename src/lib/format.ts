import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
export const cn = (...items: ClassValue[]) => twMerge(clsx(items))
export function coverFallback(id: string) {
  const index = Array.from(id).reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 6, 0)
  return '/art/fallback-' + index + '.jpg'
}
export function timestamp(seconds: number) {
  const time = Math.floor(Number.isFinite(seconds) ? Math.max(0, seconds) : 0)
  return `${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}`
}
export const clean = (value: string, max = 120) =>
  value
    .replace(/\p{Cc}/gu, '')
    .trim()
    .slice(0, max)
export function safeUrl(value?: string) {
  if (!value) return undefined
  if (/^\/(?!\/)[\w./-]+(?:\?[\w%=&.-]*)?$/.test(value)) return value
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.href : undefined
  } catch {
    return undefined
  }
}
