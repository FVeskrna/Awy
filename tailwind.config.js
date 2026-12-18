import typography from '@tailwindcss/typography';

/** @type {import('tailwindcss').Config} */
export default {
  // Gate hover: styles behind (hover: hover) so taps on phones don't leave stuck hover states.
  future: {
    hoverOnlyWhenSupported: true,
  },
  content: [
    './index.html',
    './index.tsx',
    './App.tsx',
    './{components,services,config,context,hooks,lib,utils}/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        // The self-hosted variable builds register these names; the static names
        // are kept as a fallback for anyone who has the fonts installed locally.
        sans: ['Inter Variable', 'Inter', 'sans-serif'],
        mono: ['JetBrains Mono Variable', 'JetBrains Mono', 'monospace'],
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
