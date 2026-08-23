/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}', './public/index.html'],
  theme: {
    extend: {
      colors: {
        brand: {
          indigo: '#6366F1',
          purple: '#8B5CF6',
          slate: '#0F172A',
        },
      },
      boxShadow: {
        glow: '0 0 36px rgba(99, 102, 241, 0.28)',
        glass: '0 24px 70px rgba(2, 6, 23, 0.48)',
      },
    },
  },
  plugins: [],
};
