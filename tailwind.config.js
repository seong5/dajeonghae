/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        // 따뜻한 코랄 — "다정함"
        brand: {
          50: '#FFF4F1',
          100: '#FFE4DC',
          200: '#FFC7B8',
          300: '#FFA189',
          400: '#FB7D5D',
          500: '#F4603C',
          600: '#DF4522',
          700: '#B9351A',
          800: '#932E19',
          900: '#772A19',
        },
        // 확정/성공을 나타내는 민트 계열 액센트
        accent: {
          100: '#D6F7EE',
          300: '#7FE3CA',
          500: '#22C3A0',
          700: '#12876F',
        },
        ink: {
          DEFAULT: '#1F2430',
          muted: '#6B7280',
          subtle: '#9CA3AF',
        },
        surface: {
          DEFAULT: '#FFFFFF',
          sunken: '#FFF9F6',
          border: '#F0E7E2',
        },
      },
      fontSize: {
        display: ['28px', { lineHeight: '34px', fontWeight: '700' }],
      },
    },
  },
  plugins: [],
};
