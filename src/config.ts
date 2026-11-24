export const brand = { name: 'Wavelo' } as const
export const appName = import.meta.env?.VITE_APP_NAME?.trim() || brand.name
