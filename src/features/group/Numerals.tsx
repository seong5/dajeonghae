import { Text } from 'react-native';

// ============================================================
// 티켓의 숫자 서체(Archivo)를 붙이는 자리.
//
// RN 은 fontFamily 를 지정하면 글리프 단위 폴백을 보장하지 않습니다. Archivo 에는 한글
// 글리프가 없으므로, 한글이 섞인 문자열에 이 서체를 씌우면 Android 에서 두부(□)가 됩니다.
// 그래서 **문자열을 보고** 정합니다 — ASCII 뿐이면 서체를 붙이고, 아니면 그냥 둡니다.
//
// formatDDay 가 'D-5' 도 '5일 지남' 도 돌려주기 때문에 필요한 장치입니다.
// 호출하는 쪽에서 매번 판단하게 두면 언젠가 빠뜨립니다.
// ============================================================

const ASCII_ONLY = /^[\x20-\x7E]+$/;

interface NumeralsProps {
  children: string;
  /** 크기·색은 부르는 쪽에서. 여기서는 서체만 얹는다. */
  className?: string;
  numberOfLines?: number;
}

export function Numerals({ children, className = '', numberOfLines }: NumeralsProps) {
  const font = ASCII_ONLY.test(children) ? 'font-ticket' : 'font-bold';
  return (
    <Text className={`${font} ${className}`} numberOfLines={numberOfLines}>
      {children}
    </Text>
  );
}
