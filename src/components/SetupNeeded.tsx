import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { missingEnvKeys } from '@/lib/env';

/**
 * .env 가 아직 안 채워졌을 때 보여 주는 안내 화면.
 * 앱이 그냥 죽어 버리면 무엇이 문제인지 알 수 없어서 이 화면을 대신 띄웁니다.
 */
export function SetupNeeded() {
  const missing = missingEnvKeys();

  return (
    <SafeAreaView className="flex-1 bg-surface-sunken">
      <ScrollView contentContainerClassName="gap-4 px-6 py-10">
        <Text className="text-4xl">🛠️</Text>
        <Text className="text-2xl font-bold text-ink">설정이 조금 더 필요해요</Text>
        <Text className="text-base leading-6 text-ink-muted">
          Supabase 연결 정보가 아직 없어요. 프로젝트 루트에 {'\n'}
          <Text className="font-semibold text-ink">.env</Text> 파일을 만들고 아래 값을 채운 뒤 개발
          서버를 다시 시작해 주세요.
        </Text>

        <View className="gap-2 rounded-2xl border border-surface-border bg-surface p-4">
          <Text className="text-sm font-semibold text-ink">비어 있는 값</Text>
          {missing.map((key) => (
            <Text key={key} className="font-mono text-sm text-brand-600">
              {key}
            </Text>
          ))}
        </View>

        <View className="gap-2 rounded-2xl border border-surface-border bg-surface p-4">
          <Text className="text-sm font-semibold text-ink">이렇게 하면 돼요</Text>
          <Text className="font-mono text-xs leading-5 text-ink-muted">
            cp .env.example .env{'\n'}
            # Supabase 대시보드 → Project Settings → API{'\n'}
            # URL 과 anon key 를 붙여 넣기{'\n'}
            npx expo start --clear
          </Text>
        </View>

        <Text className="text-xs leading-5 text-ink-subtle">
          자세한 순서는 README.md 의 &ldquo;처음 연결하기&rdquo; 를 봐 주세요.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
