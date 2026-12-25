/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef4ff',
          100: '#dbe6ff',
          200: '#bccdff',
          300: '#95b3ff',
          400: '#6b8cff',
          500: '#5070ff',
          600: '#3d5bf5',
          700: '#3349d9',
          800: '#2b3ea8',
          900: '#28367f',
        },
      },
      boxShadow: {
        soft: '0 20px 60px -30px rgba(15, 23, 42, 0.35)',
      },
    },
  },
  plugins: [],
};
