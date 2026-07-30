/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      colors: {
        navy: {
          950: '#0b0d11',
          900: '#16181d',
          800: '#1b1e23',
        },
        steel: {
          600: '#5a6068',
          500: '#727880',
          400: '#999fa7',
        },
        fog: {
          100: '#eff2f5',
          200: '#c8ced6',
        },
        brass: {
          500: '#d9ec39',
          400: '#c5e030',
          300: '#e8f56a',
        },
        lime: {
          500: '#d9ec39',
          400: '#c5e030',
          300: '#e8f56a',
        },
        surface: {
          DEFAULT: '#1b1e23',
          raised: '#23272c',
        },
        accent: {
          purple: '#9964e5',
        },
        signal: {
          red: { 600: '#e64343' },
          green: { 600: '#7cb87a' },
        },
        chart: {
          1: '#d9ec39',
          2: '#89b559',
          3: '#4c8141',
          4: '#9964e5',
          5: '#00b8e1',
        },
      },
      borderRadius: {
        panel: '0.75rem',
      },
      boxShadow: {
        panel: '0 4px 24px rgb(0 0 0 / 0.35)',
        glow: '0 0 20px rgb(217 236 57 / 0.15)',
      },
    },
  },
  plugins: [],
};
