import { Image, Text, View } from 'react-native';

/**
 * 그룹의 얼굴.
 *
 * 사람의 `ui/Avatar` 와 따로 두는 이유는 모양입니다 — 사람은 동그라미(`rounded-full`),
 * 그룹은 모서리를 둥글린 네모(`rounded-xl`)입니다. 목록에서 사람 얼굴과 그룹이 섞여도
 * 무엇이 무엇인지 형태로 먼저 구별됩니다.
 *
 * 사진이 없으면 이름 첫 글자 — 대표 이미지가 생기기 전의 모습 그대로입니다.
 */

interface GroupAvatarProps {
  name: string | null | undefined;
  uri?: string | null;
  size?: 'md' | 'lg';
}

const boxBySize = { md: 'h-9 w-9 rounded-xl', lg: 'h-14 w-14 rounded-2xl' } as const;
const textBySize = { md: 'text-[15px]', lg: 'text-2xl' } as const;

export function GroupAvatar({ name, uri, size = 'md' }: GroupAvatarProps) {
  const box = boxBySize[size];

  if (uri) {
    return <Image source={{ uri }} className={`${box} bg-brand-100`} />;
  }

  // 이름이 이모지·공백으로 시작할 수도 있어 빈 문자열이면 네잎클로버로 받는다.
  // 코드포인트로 자른다 — charAt(0) 은 이모지를 서로게이트 반쪽으로 잘라 � 를 만들고,
  // 그 반쪽은 길이가 1 이라 아래 폴백도 안 걸린다 (Wordmark 와 같은 이유).
  const initial = [...(name?.trim() ?? '')][0] || '🍀';

  return (
    <View className={`${box} items-center justify-center bg-brand-100`}>
      <Text className={`font-extrabold text-brand-700 ${textBySize[size]}`}>{initial}</Text>
    </View>
  );
}
