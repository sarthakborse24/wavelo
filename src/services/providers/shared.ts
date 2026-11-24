import { safeUrl } from '@/lib/format'
import type { ArtworkUrls, Provider } from '@/types/music'
export const artwork = (sm?: string, md?: string, lg?: string): ArtworkUrls => {
  const sizes = [safeUrl(sm), safeUrl(md), safeUrl(lg)]
  const fallback = sizes.find(Boolean) || ''
  return { sm: sizes[0] || fallback, md: sizes[1] || fallback, lg: sizes[2] || sizes[1] || fallback }
}
export function parseId(id: string) {
  const [source, ...rest] = id.split(':')
  return { provider: source as Provider, externalId: rest.join(':') }
}
export async function request<T>(
  provider: Provider,
  action: string,
  params: Record<string, string | number> = {},
  signal?: AbortSignal,
): Promise<T> {
  const query = new URLSearchParams({ provider, action })
  for (const [key, value] of Object.entries(params)) query.set(key, String(value))
  const response = await fetch('/api/catalog?' + query, { signal })
  if (!response.ok) throw new Error(provider + ' catalog unavailable')
  return response.json() as Promise<T>
}
export function unique<T extends { id: string }>(items: T[]): T[] {
  return Array.from(new Map(items.map((item) => [item.id, item])).values())
}
