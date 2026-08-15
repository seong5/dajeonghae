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
          // 브랜드 색. 흰 글자를 얹으면 3.19:1 이라 본문 기준(4.5)에는 못 미치지만,
          // 어둡게 하면 코랄이 죽는다. 밝기를 지키기로 한 선택이다 (아래 900 까지 동일).
          500: '#F4603C',
          600: '#CB3F1F',
          700: '#B9351A',
          800: '#932E19',
          900: '#772A19',
        },
        // 확정/성공을 나타내는 민트 계열 액센트
        accent: {
          100: '#D6F7EE',
          300: '#7FE3CA',
          // 500 은 배경·아이콘 전용이다 (흰 배경에서 2.24:1).
          500: '#22C3A0',
          700: '#118069',
        },
        // 읽어야 하는 텍스트는 DEFAULT 나 muted 만 쓴다.
        // subtle 은 아이콘·플레이스홀더·구분선 전용 — 3:1 은 넘지만 본문 4.5 에는 못 미친다.
        // (세 단계를 다 4.5 로 맞추면 muted 와 subtle 이 같은 색이 되어 계층이 사라진다.)
        ink: {
          DEFAULT: '#1F2430',
          muted: '#6B7280',
          subtle: '#898F9A',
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
