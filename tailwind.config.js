/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      colors: {
        // Surfaces / text — themed via CSS vars (light app + dark sidebar)
        navy: {
          950: 'rgb(var(--tf-navy-950) / <alpha-value>)',
          900: 'rgb(var(--tf-navy-900) / <alpha-value>)',
          800: 'rgb(var(--tf-navy-800) / <alpha-value>)',
        },
        steel: {
          600: 'rgb(var(--tf-steel-600) / <alpha-value>)',
          500: 'rgb(var(--tf-steel-500) / <alpha-value>)',
          400: 'rgb(var(--tf-steel-400) / <alpha-value>)',
        },
        fog: {
          100: 'rgb(var(--tf-fog-100) / <alpha-value>)',
          200: 'rgb(var(--tf-fog-200) / <alpha-value>)',
        },
        surface: {
          DEFAULT: 'rgb(var(--tf-surface) / <alpha-value>)',
          raised: 'rgb(var(--tf-surface-raised) / <alpha-value>)',
        },
        // Brand palette (fixed)
        brass: {
          500: 'rgb(145 175 0 / <alpha-value>)',
          400: 'rgb(163 194 24 / <alpha-value>)',
          300: 'rgb(184 212 74 / <alpha-value>)',
        },
        lime: {
          500: 'rgb(145 175 0 / <alpha-value>)',
          400: 'rgb(163 194 24 / <alpha-value>)',
          300: 'rgb(184 212 74 / <alpha-value>)',
        },
        accent: {
          orange: 'rgb(240 113 34 / <alpha-value>)',
          purple: 'rgb(162 98 241 / <alpha-value>)',
          gray: 'rgb(212 212 212 / <alpha-value>)',
        },
        canvas: 'rgb(234 234 234 / <alpha-value>)',
        paper: 'rgb(255 255 255 / <alpha-value>)',
        sidebar: 'rgb(96 105 108 / <alpha-value>)', /* #60696C — fundo do menu */
        ink: {
          DEFAULT: 'rgb(26 26 26 / <alpha-value>)',
          muted: 'rgb(75 85 99 / <alpha-value>)',
        },
        signal: {
          red: { 600: 'rgb(230 67 67 / <alpha-value>)' },
          green: { 600: 'rgb(145 175 0 / <alpha-value>)' },
        },
        chart: {
          1: '#91AF00',
          2: '#F07122',
          3: '#A262F1',
          4: '#D4D4D4',
          5: '#6B7280',
        },
      },
      borderRadius: {
        panel: '0.75rem',
      },
      boxShadow: {
        panel: 'var(--tf-shadow-panel)',
        glow: '0 0 20px rgb(145 175 0 / 0.18)',
      },
    },
  },
  plugins: [],
};
