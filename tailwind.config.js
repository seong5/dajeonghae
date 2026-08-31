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
          // 800 은 accent-100 위에 글자를 얹을 때 쓴다. 700 은 그 조합에서 4.5 에 못 미치고
          // 800 은 5.6:1 이다. 확정 화면의 머리와 민트 버튼들이 이 값을 쓴다.
          800: '#0E6B58',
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
          // 짙은 면. ink(#1F2430)는 푸른 기가 있는 먹색이라, 배경(#FFF9F6)과 테두리(#F0E7E2)가
          // 전부 붉은 계열인 이 팔레트에서는 살짝 겉돈다. 같은 계열의 먹색으로 둔다.
          // 흰 글자 13.8:1, 흰색 75% 8.5:1, 코랄 별(brand-200) 9.3:1.
          dark: '#332B28',
        },
      },
      fontSize: {
        display: ['28px', { lineHeight: '34px', fontWeight: '700' }],
        // 온보딩 전용. display 와 역할이 다르다 — display 는 화면 제목(「마이페이지」)이고
        // 이건 넘겨 보는 세 장의 표제라 한 급 크다. display 를 키우면 마이 탭이 같이 커진다.
        // letterSpacing 은 RN 이 px 만 받는다. 디자인의 -.04em × 30px = -1.2px.
        hero: ['30px', { lineHeight: '38px', fontWeight: '800', letterSpacing: '-1.2px' }],
      },
      fontFamily: {
        // 티켓의 숫자 전용. 한글에는 쓰지 마세요 — RN 은 fontFamily 를 지정하면 글리프
        // 단위 폴백을 보장하지 않아 Android 에서 한글이 두부(□)로 빠집니다.
        // 그래서 src/features/group/Numerals.tsx 가 ASCII 일 때만 이 폰트를 붙입니다.
        ticket: ['Archivo_700Bold'],
      },
    },
  },
  plugins: [],
};
