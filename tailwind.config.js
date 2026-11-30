/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Deep navy — primary brand identity
        navy: {
          50: '#F5F7FA',
          100: '#E8EDF3',
          200: '#D2DCE8',
          300: '#AABBD0',
          400: '#7C93B1',
          500: '#547296',
          600: '#3B587D',
          700: '#2A4264',
          800: '#1B2F4D',
          900: '#142A46',
          950: '#0B1B32',
        },
        // Champagne gold — accent
        gold: {
          50: '#FBF8F1',
          100: '#F4EBD8',
          200: '#E8D6AF',
          300: '#DCC086',
          400: '#C9A96E',
          500: '#C9A96E',
          600: '#B08D52',
          700: '#8E6E3C',
          800: '#715631',
          900: '#5B452B',
        },
        // Supporting neutrals
        canvas: '#F7F8FA',
        ink: '#172337',
        muted: '#738093',
        line: '#E5EAF0',
        // Customer portal — premium light theme
        portal: {
          bg: '#F6F8FB',
          surface: '#FFFFFF',
          ink: '#14233B',
          muted: '#667085',
          line: '#E6EAF0',
          accent: {
            DEFAULT: '#315F95',
            soft: '#EDF4FB',
            subtle: '#F5F9FD',
          },
          gold: {
            DEFAULT: '#C7A56B',
            soft: '#FBF6EC',
          },
          success: {
            DEFAULT: '#2E7D5B',
            soft: '#EAF6F0',
          },
          danger: {
            DEFAULT: '#B42318',
            soft: '#FEF3F2',
          },
        },
      },
      fontFamily: {
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(11, 27, 50, 0.04), 0 12px 32px -16px rgba(11, 27, 50, 0.18)',
        'card-hover': '0 8px 24px -8px rgba(11, 27, 50, 0.16), 0 28px 56px -24px rgba(11, 27, 50, 0.28)',
        float: '0 12px 40px -12px rgba(11, 27, 50, 0.30)',
      },
      borderRadius: {
        '4xl': '2rem',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-400px 0' },
          '100%': { backgroundPosition: '400px 0' },
        },
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'soft-pulse': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.55' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.4s ease-in-out infinite',
        'fade-up': 'fade-up 0.5s ease-out both',
        'soft-pulse': 'soft-pulse 2.4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
