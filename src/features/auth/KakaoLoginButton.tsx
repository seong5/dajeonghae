import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

// ============================================================
// 카카오 로그인 버튼.
//
// 공용 Button 을 쓰지 않는 이유는 색입니다. 카카오 노랑(#FEE500)은 우리 테마 색이 아니라
// 카카오가 가이드로 못 박은 브랜드 색이라, variant 로 넣으면 시맨틱 토큰
// (brand/accent/ink/surface) 체계가 오염됩니다.
//
// ⚠️ 여기 값은 우리 디자인 시스템이 아니라 **카카오 공식 에셋에서 실측한 값**입니다.
// **색은 가이드 본문과 실제 배포 에셋이 다릅니다.** 본문은 레이블 `#000000 85%` ·
// 심볼 `#000000` 이라고 적어 두었지만 실제 버튼 이미지는 아래와 같습니다. 배포되는 버튼과
// 구분이 안 가는 쪽이 목적이라 **에셋 값을 따릅니다.** 본문만 보고 되돌리지 마세요.
// (radius 는 예외 — 본문과 에셋이 일치합니다. 아래 참고.)
//
// 실측 출처: 카카오 로그인 리소스의 `ko/kakao_login_large_narrow.png` (366×90) ·
//            `ko/kakao_login_medium_narrow.png` (183×45). 두 장에서 같은 비율이 나옵니다.
//
//   컨테이너   #FEE500
//   레이블     #191919
//   심볼       검정 90% (노랑 위에서 (24,22,0) 으로 찍힘)
//   radius     12 (rounded-xl) — ⚠️ 여기만 에셋이 아니라 **가이드 본문**을 따릅니다.
//              본문: "컨테이너 박스의 radius는 12 픽셀(Pixel)로 적용합니다" — 크기 조건이
//                    붙어 있지 않고, 「크기 변경」 섹션도 radius 는 언급하지 않습니다.
//              에셋: PSD 셰이프 메타데이터는 크기마다 다릅니다.
//                    Small 30px→4 · Medium 45px→6 · Large 90px→12 (전부 높이의 13.33%).
//                    이 비율대로면 h-14(56) 에서 7.5 가 나옵니다.
//              → 문구값 12 를 택했습니다. 문서 숫자를 글자 그대로 지키는 쪽이 대조에
//                방어되고, 국내 앱들이 실제로 가장 많이 쓰는 값이기도 합니다.
//                **대가로 56px 에서 21.4% 가 되어 카카오가 배포하는 어떤 버튼보다 둥급니다.**
//                알고 택한 것이니, 에셋을 재보고 "7.5가 맞는데" 하며 되돌리지 마세요.
//   심볼 높이  높이의 37.8% (90px→34)                   → 약 21
//   폰트       높이의 1/3 (90px 버튼에 30pt = 가이드 본문의 "30Pt")  → 56/3 ≈ 18
//   레이블 잉크 높이는 높이의 28.9% 로, "컨테이너의 1/3" 상한 안에 들어옵니다.
//
// 공식 에셋과 나란히 렌더해 실측 대조한 결과 (버튼 높이를 맞춘 뒤):
//   심볼 38.1% : 38.1%  ·  레이블 잉크 28.6% : 29.8%  ·  레이블 폭 289 : 296
// 심볼–레이블 간격만 다릅니다(우리 18.5% : 공식 70.2%). 공식 `_narrow` 에셋은 폭이 고정된
// 좁은 버튼이라 간격이 넓고 좌우 여백도 비대칭인데(좌 14 / 우 43 @45px), 전폭 버튼에는
// 그대로 옮길 수 없습니다. **간격은 규정 항목이 아니라서** 가운데 정렬로 갑니다.
//
// 문구는 완성형 「카카오 로그인」 / 축약형 「로그인」 둘뿐입니다. 「카카오로 시작하기」는
// 카카오싱크(비즈앱 전환 + 별도 신청) 전용이라 쓸 수 없어, 아예 prop 으로 열지 않습니다.
//
// 높이 56 은 카카오 규정이 아니라 **애플 쪽 제약**입니다. Sign in with Apple 버튼은
// "no smaller than other sign-in buttons" 여야 해서, 이 버튼을 키우면 애플 버튼도
// 같이 키워야 하고 줄이면 같이 줄여야 합니다 (app/(auth)/login.tsx).
// ============================================================

/** 공식 에셋에서 실측한 레이블 색. 가이드 본문의 `#000000 85%` 와 다릅니다. */
const LABEL_COLOR = '#191919';

interface KakaoLoginButtonProps {
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
}

export function KakaoLoginButton({
  onPress,
  disabled = false,
  loading = false,
}: KakaoLoginButtonProps) {
  const inactive = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel="카카오 로그인"
      accessibilityState={{ disabled: inactive, busy: loading }}
      // 눌렀을 때 다른 노랑으로 바꾸지 않고 투명도만 낮춥니다 —
      // "위의 색상 규정에 벗어난 색상을 적용해서는 안 됩니다".
      className={`h-14 flex-row items-center justify-center gap-2.5 rounded-xl bg-[#FEE500] active:opacity-90 ${
        inactive ? 'opacity-40' : ''
      }`}
    >
      {loading ? (
        <ActivityIndicator size="small" color={LABEL_COLOR} />
      ) : (
        <>
          <View>
            <KakaoSymbol />
          </View>
          {/* 자간은 건드리지 않습니다 (가이드: 레이블 자간 유지). */}
          <Text
            className="text-[18px] font-medium"
            style={{ color: LABEL_COLOR }}
            numberOfLines={1}
          >
            카카오 로그인
          </Text>
        </>
      )}
    </Pressable>
  );
}

/**
 * 카카오 말풍선 심볼.
 *
 * 가이드가 "심볼의 형태, 비율, 색상은 변경할 수 없습니다" 라고 못 박기 때문에, 이 패스는
 * 눈으로 그린 것이 아니라 **공식 리소스의 PSD(`kakao_login_original.psd`) 안
 * 「국문 › Large and Narrow (366px X 90px) › Shape 2」 벡터 마스크에서 그대로 추출**한 것입니다.
 * 좌표계는 그 셰이프의 자연 크기(36 × 34.014)를 그대로 씁니다.
 *
 * 래스터를 크롭하지 않은 이유: PSD·PNG 를 통틀어 가장 큰 버튼이 90px 이라 심볼이 36×34 밖에
 * 안 나옵니다. 21pt 로 그리려면 @3x 에 63px 이 필요해 한참 모자랍니다.
 *
 * 검증: 이 패스를 래스터화해 `ko/kakao_login_large_narrow.png` 의 심볼 영역(x29..64, y28..61)과
 * 픽셀 비교 → **99.26% 일치** (불일치 9px 은 전부 안티에일리어싱 경계).
 *
 * 색은 순수 검정이 아니라 **90%** 입니다. 노랑 위에서 (24,22,0) 으로 찍히는데, 공식 에셋에서
 * 실측한 값과 같습니다. `fillOpacity` 를 빼면 눈에 띄게 더 검어집니다.
 *
 * preserveAspectRatio 기본값(xMidYMid meet)이 비율을 지켜 주므로 width/height 를 정수로 줘도
 * 형태가 찌그러지지 않습니다.
 */
function KakaoSymbol() {
  return (
    <Svg width={22} height={21} viewBox="0 0 36 34.014">
      <Path
        d="M18 0C8.058 0 0 6.256 0 13.973C0 18.771 3.117 23.003 7.863 25.519C7.863 25.519 5.866 32.849 5.866 32.849C5.689 33.498 6.427 34.014 6.993 33.638C6.993 33.638 15.747 27.833 15.747 27.833C16.485 27.904 17.236 27.946 18 27.946C27.941 27.946 36 21.689 36 13.973C36 6.256 27.941 0 18 0Z"
        fill="#000000"
        fillOpacity={0.9}
      />
    </Svg>
  );
}
