import { Text } from 'react-native';

/**
 * 브랜드 워드마크 — 가운데 글자만 코랄로 띄운다 (design.md 워드마크 규칙).
 * "다정해" / "다모여" 처럼 가운데 글자가 뜻을 지고 있는 이름에 쓴다.
 */
export function Wordmark({ label }: { label: string }) {
  // 한글에는 서로게이트가 없지만, 이모지가 섞여도 안 깨지게 코드포인트로 자른다.
  const chars = Array.from(label);
  const accentAt = Math.floor(chars.length / 2);

  return (
    <Text
      className="text-[20px] font-extrabold text-ink"
      style={{ letterSpacing: -0.3 }}
      // 헤더 높이는 44pt 로 고정이라 큰 글씨 설정에서 제목이 잘린다. 본문에는 쓰지 말 것.
      allowFontScaling={false}
    >
      {chars.map((char, index) => (
        <Text key={index} className={index === accentAt ? 'text-brand-500' : undefined}>
          {char}
        </Text>
      ))}
    </Text>
  );
}
