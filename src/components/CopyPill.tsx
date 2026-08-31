import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text } from 'react-native';

// ============================================================
// 「복사」 배지.
//
// 눈에 보이는 크기는 30px 이지만 hitSlop 으로 터치 영역을 44px 까지 넓힙니다 —
// 시각 크기와 히트 영역을 나누면 옆에 붙은 줄(주소·초대코드)을 밀어내지 않고도 누르기
// 쉬워집니다.
//
// 색을 반투명 흰색으로 두지 않는 것도 이유가 있습니다. 짙은 머리 위에서 반투명 흰 면은
// 합성 결과가 본문 대비 4.5:1 에 못 미칩니다. 그래서 tone 마다 불투명한 토큰을 씁니다.
// ============================================================

/** 「복사됐어요」로 바뀌어 있는 시간. */
const REVERT_MS = 1500;

type Tone = 'accent' | 'brand';

const toneStyles: Record<Tone, { idle: string; copied: string; text: string; icon: string }> = {
  // 짙은 초록 머리 위 (확정 상세). 눌리면 흰 면으로 바뀌어 확실히 달라 보인다.
  accent: { idle: 'bg-accent-100', copied: 'bg-surface', text: 'text-accent-800', icon: '#0E6B58' },
  // 흰 카드 위 (그룹 정보). 흰 면으로 바꾸면 배경에 묻히므로 배경은 두고 글자만 바꾼다.
  brand: { idle: 'bg-brand-50', copied: 'bg-brand-50', text: 'text-brand-700', icon: '#B9351A' },
};

interface CopyPillProps {
  /** 클립보드에 담을 값 */
  value: string;
  label: string;
  copiedLabel: string;
  tone?: Tone;
  /** 복사에 성공했을 때. 화면이 토스트를 띄우라고 알려 준다. */
  onCopied?: () => void;
}

export function CopyPill({
  value,
  label,
  copiedLabel,
  tone = 'brand',
  onCopied,
}: CopyPillProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const style = toneStyles[tone];

  // 복사하고 바로 뒤로 나가면 언마운트된 컴포넌트를 건드리게 된다.
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const handlePress = async () => {
    try {
      await Clipboard.setStringAsync(value);
    } catch {
      // 클립보드가 막힌 기기도 있다. 조용히 넘어간다 — 값은 화면에 그대로 보인다.
      return;
    }

    setCopied(true);
    onCopied?.();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), REVERT_MS);
  };

  return (
    <Pressable
      onPress={() => void handlePress()}
      hitSlop={{ top: 7, bottom: 7, left: 8, right: 8 }}
      accessibilityRole="button"
      accessibilityLabel={copied ? copiedLabel : label}
      className={`h-[30px] flex-row items-center gap-1.5 rounded-full px-3 active:opacity-70 ${
        copied ? style.copied : style.idle
      }`}
    >
      <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={13} color={style.icon} />
      <Text className={`text-xs font-semibold ${style.text}`}>{copied ? copiedLabel : label}</Text>
    </Pressable>
  );
}
