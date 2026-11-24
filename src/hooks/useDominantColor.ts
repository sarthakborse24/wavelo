import { useEffect, useState } from 'react'
const colors = new Map<string, string>()
export function useDominantColor(src?: string) {
  const [color, setColor] = useState('#382466')
  useEffect(() => {
    setColor((src && colors.get(src)) || '#382466')
    if (!src || colors.has(src)) return
    const picture = new Image()
    picture.crossOrigin = 'anonymous'
    picture.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = 20
        canvas.height = 20
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) return
        ctx.drawImage(picture, 0, 0, 20, 20)
        const { data } = ctx.getImageData(0, 0, 20, 20)
        const buckets = new Map<string, { count: number; r: number; g: number; b: number }>()
        for (let i = 0; i < data.length; i += 4) {
          const [r, g, b, a] = data.subarray(i, i + 4),
            max = Math.max(r, g, b),
            min = Math.min(r, g, b)
          if (a < 200 || max < 45 || min > 215) continue
          const key = [r, g, b].map((c) => Math.floor(c / 50)).join(',')
          const item = buckets.get(key) || { count: 0, r: 0, g: 0, b: 0 }
          item.count += 1 + (max - min) / 128
          item.r = r
          item.g = g
          item.b = b
          buckets.set(key, item)
        }
        const dominant = [...buckets.values()].sort((a, b) => b.count - a.count)[0]
        if (dominant) {
          const value = `rgb(${dominant.r} ${dominant.g} ${dominant.b})`
          if (colors.size > 128) colors.clear()
          colors.set(src, value)
          setColor(value)
        }
      } catch {
        /* artwork host does not grant canvas access */
      }
    }
    picture.src = src
    return () => {
      picture.onload = null
    }
  }, [src])
  return color
}
