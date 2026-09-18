import { Image, Text, View } from 'react-native';

interface AvatarProps {
  nickname: string | null | undefined;
  uri?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

// xs(24) 는 홈의 그룹 타일처럼 좁은 칸에서 얼굴을 여럿 겹칠 때만 쓴다.
// 타일 안쪽이 84px 뿐이라 sm(28)으로는 넷이 안 들어간다 (AvatarStack 주석 참고).
const boxBySize = { xs: 'h-6 w-6', sm: 'h-7 w-7', md: 'h-10 w-10', lg: 'h-16 w-16' } as const;
const textBySize = { xs: 'text-[10px]', sm: 'text-xs', md: 'text-sm', lg: 'text-xl' } as const;

export function Avatar({ nickname, uri, size = 'md' }: AvatarProps) {
  const box = boxBySize[size];

  if (uri) {
    return <Image source={{ uri }} className={`${box} rounded-full bg-brand-100`} />;
  }

  // 사진이 없으면 이름 첫 글자로 대신한다.
  // charAt(0) 은 이모지를 서로게이트 반쪽으로 잘라 � 를 만든다. 길이가 1 이라
  // `|| '?'` 폴백도 안 걸린다. 코드포인트로 자를 것 (Wordmark 와 같은 이유).
  const initial = [...(nickname?.trim() ?? '')][0] || '?';

  return (
    <View className={`${box} items-center justify-center rounded-full bg-brand-100`}>
      <Text className={`font-bold text-brand-700 ${textBySize[size]}`}>{initial}</Text>
    </View>
  );
}
