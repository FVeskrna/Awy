import typography from '@tailwindcss/typography';

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './index.tsx',
    './App.tsx',
    './{components,services,config,context,hooks,lib,utils}/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        workspace: {
          canvas: '#FFFFFF',
          panel: '#FFFFFF',
          sidebar: '#F7F8FA',
          border: '#D1D4D9',
          accent: '#2471ED',
          text: '#191E23',
          secondary: '#808080',
          selection: '#EDF3FF',
        },
      },
      borderRadius: {
        xl: '12px',
        '2xl': '16px',
      },
    },
  },
  plugins: [typography],
};
