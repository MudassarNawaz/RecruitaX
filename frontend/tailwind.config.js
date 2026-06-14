/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        void: '#030B18',
        deep: '#070F1E',
        surface: '#0D1626',
        elevated: '#111E30',
        primary: '#1B4FD8',
        interactive: '#2563EB',
        cyan: '#00D4FF',
        violet: '#818CF8',
        success: '#10B981',
        warning: '#F59E0B',
        danger: '#EF4444',
        'text-primary': '#E8F0FF',
        'text-secondary': '#8BA3C7',
        'text-muted': '#3D5A80',
      },
      fontFamily: {
        sora: ['Sora', 'sans-serif'],
        sans: ['DM Sans', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      borderRadius: {
        card: '16px',
        btn: '10px',
      },
      animation: {
        'shimmer': 'shimmer 1.5s ease infinite',
        'pulse-scale': 'pulse-scale 1s ease-in-out infinite',
        'spin-slow': 'spin 3s linear infinite',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
        'pulse-scale': {
          '0%, 100%': { transform: 'scale(1)', opacity: '1' },
          '50%': { transform: 'scale(1.4)', opacity: '0.7' },
        },
      },
    },
  },
  plugins: [],
}
