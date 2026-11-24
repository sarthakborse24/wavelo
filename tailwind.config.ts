import type { Config } from 'tailwindcss'
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        base: 'var(--base)',
        'surface-1': 'var(--surface-1)',
        'surface-2': 'var(--surface-2)',
        'surface-3': 'var(--surface-3)',
        line: 'var(--border)',
        primary: 'var(--text)',
        secondary: 'var(--secondary)',
        muted: 'var(--muted)',
        accent: 'var(--accent)',
        pink: 'var(--pink)',
        success: 'var(--success)',
        danger: 'var(--danger)',
        warning: 'var(--warning)',
      },
      fontFamily: {
        heading: ['Plus Jakarta Sans Variable', 'Inter Variable', 'sans-serif'],
        sans: ['Inter Variable', 'sans-serif'],
      },
      borderRadius: { input: '8px', card: '12px', panel: '16px' },
      fontSize: { '2xs': '12px', '5xl': '48px', '7xl': '64px' },
      transitionDuration: { 175: '175ms' },
    },
  },
  plugins: [],
} satisfies Config
