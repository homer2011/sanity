/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      // Same design language as the main Sanity site: Inter for text,
      // Space Grotesk for headings, JetBrains Mono for labels and numbers.
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        sn: {
          bg: '#050913',
          deep: '#0a1120',
          head: '#0e1729',
          cyan: '#22d3ee',
          ice: '#a5f3fc',
          indigo: '#818cf8',
          gold: '#fbbf24',
          emerald: '#34d399',
          rose: '#fb7185',
          muted: '#94a3b8',
          faint: '#64748b',
          text: '#e2e8f0',
          line: 'rgb(148 163 184 / 0.13)',
          'line-soft': 'rgb(148 163 184 / 0.08)',
          'line-strong': 'rgb(148 163 184 / 0.24)',
          raised: 'rgb(148 163 184 / 0.06)',
          inset: 'rgb(2 6 23 / 0.45)',
          hover: 'rgb(34 211 238 / 0.05)',
        },
      },
    },
  },
  plugins: [],
}
