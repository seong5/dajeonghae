import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

// ============================================================
// 카카오 · Apple 로그인 버튼.
//
// 공용 Button 을 쓰지 않는 이유는 색입니다. 카카오 노랑(#FEE500)과 Apple 검정은
// 우리 테마 색이 아니라 각 사가 가이드로 지정한 브랜드 색이라, variant 로 넣으면
// 시맨틱 토큰(brand/accent/ink/surface) 체계가 오염됩니다.
// 대신 규격(h-14 · rounded-2xl · 16px semibold · 비활성 opacity-40)은 Button lg 와 맞춥니다.
// ============================================================

interface SocialButtonProps {
  provider: 'kakao' | 'apple';
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
}

export function SocialButton({
  provider,
  label,
  onPress,
  disabled = false,
  loading = false,
}: SocialButtonProps) {
  const inactive = disabled || loading;
  const isKakao = provider === 'kakao';

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      className={`h-14 flex-row items-center justify-center gap-2 rounded-2xl ${
        isKakao ? 'bg-[#FEE500] active:bg-[#E5CE00]' : 'bg-black active:bg-[#222222]'
      } ${inactive ? 'opacity-40' : ''}`}
    >
      {loading ? (
        <ActivityIndicator size="small" color={isKakao ? '#191600' : '#FFFFFF'} />
      ) : (
        <>
          <View>{isKakao ? <KakaoMark /> : <Ionicons name="logo-apple" size={20} color="#FFFFFF" />}</View>
          <Text
            className={`text-base font-semibold ${isKakao ? 'text-[#191600]' : 'text-white'}`}
            numberOfLines={1}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/** 카카오 말풍선. Ionicons 에는 없어서 시안의 path 를 그대로 옮겼습니다. */
function KakaoMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path
        d="M12 3.5c-4.8 0-8.7 3-8.7 6.7 0 2.4 1.6 4.5 4 5.7l-.9 3.3c-.1.3.2.5.5.4l3.9-2.5c.4 0 .8.1 1.2.1 4.8 0 8.7-3 8.7-6.9S16.8 3.5 12 3.5z"
        fill="#191600"
      />
    </Svg>
  );
}
