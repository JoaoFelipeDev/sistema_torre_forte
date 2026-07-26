/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Archivo', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      colors: {
        navy: {
          950: '#0B1521',
          900: '#0f2035',
          800: '#162d4a',
        },
        steel: {
          600: '#4A5A68',
          500: '#5c6d7b',
          400: '#7a8996',
        },
        fog: {
          100: '#EDF1F4',
          200: '#dde4ea',
        },
        brass: {
          500: '#C08A3E',
          400: '#d4a05a',
          300: '#e8bc7a',
        },
        signal: {
          red: { 600: '#C23B3B' },
          green: { 600: '#2E7D5B' },
        },
      },
      borderRadius: {
        panel: '0.625rem',
      },
      boxShadow: {
        panel: '0 1px 3px 0 rgb(11 21 33 / 0.06)',
      },
    },
  },
  plugins: [],
};
