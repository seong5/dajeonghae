import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Field } from '@/components/ui';
import { useAuthStore } from '@/stores/authStore';

// 웹에서 로그인 팝업이 스스로 닫히도록.
WebBrowser.maybeCompleteAuthSession();

type Mode = 'signIn' | 'signUp';

export default function LoginScreen() {
  const signInWithEmail = useAuthStore((state) => state.signInWithEmail);
  const signUpWithEmail = useAuthStore((state) => state.signUpWithEmail);
  const signingIn = useAuthStore((state) => state.signingIn);

  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState<string | null>(null);

  const isSignUp = mode === 'signUp';
  const canSubmit =
    email.trim().length > 0 && password.length > 0 && (!isSignUp || nickname.trim().length > 0);

  const handleSubmit = async () => {
    setError(null);
    try {
      if (isSignUp) {
        await signUpWithEmail(email, password, nickname);
      } else {
        await signInWithEmail(email, password);
      }
      // 성공하면 onAuthStateChange 가 세션을 잡고 화면이 알아서 넘어간다.
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '로그인에 실패했어요');
    }
  };

  const switchMode = () => {
    setMode(isSignUp ? 'signIn' : 'signUp');
    setError(null);
  };

  return (
    <SafeAreaView className="flex-1 bg-surface-sunken">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerClassName="grow justify-between px-6 py-8"
          keyboardShouldPersistTaps="handled"
        >
          <View className="gap-2 pb-8 pt-6">
            <Text className="text-5xl">🍚</Text>
            <Text className="text-display text-ink">다정해</Text>
            <Text className="text-base leading-6 text-ink-muted">
              언제, 어디서 만날지{' '}
              {/* 홈 인사와 같은 규칙 — 앞 세 글자는 로고 그대로, 어미 「요」만 톤을 낮춘다 */}
              <Text className="font-semibold">
                <Text className="text-ink">다</Text>
                <Text className="text-brand-500">정</Text>
                <Text className="text-ink">해</Text>
                <Text className="text-ink-muted">요</Text>
              </Text>
            </Text>
          </View>

          <View className="gap-3">
            <Field
              label="이메일"
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
            />

            <Field
              label="비밀번호"
              value={password}
              onChangeText={setPassword}
              placeholder={isSignUp ? '6자 이상' : ''}
              secureTextEntry
              autoCapitalize="none"
              textContentType={isSignUp ? 'newPassword' : 'password'}
            />

            {isSignUp ? (
              <Field
                label="이름"
                value={nickname}
                onChangeText={setNickname}
                placeholder="친구들에게 보일 이름"
                maxLength={20}
                hint="나중에 언제든 바꿀 수 있어요"
              />
            ) : null}

            {error ? (
              <View className="rounded-xl border border-brand-200 bg-brand-50 p-3">
                <Text className="text-sm leading-5 text-brand-700">{error}</Text>
              </View>
            ) : null}

            <Button
              label={isSignUp ? '가입하고 시작하기' : '로그인'}
              size="lg"
              loading={signingIn}
              disabled={!canSubmit}
              onPress={() => void handleSubmit()}
            />

            <Pressable onPress={switchMode} hitSlop={8} className="py-2">
              <Text className="text-center text-sm text-ink-muted">
                {isSignUp ? '이미 계정이 있어요 · ' : '처음이신가요? · '}
                <Text className="font-semibold text-brand-600">
                  {isSignUp ? '로그인하기' : '가입하기'}
                </Text>
              </Text>
            </Pressable>

            <View className="mt-2 flex-row items-center gap-3">
              <View className="h-px flex-1 bg-surface-border" />
              <Text className="text-xs text-ink-subtle">또는</Text>
              <View className="h-px flex-1 bg-surface-border" />
            </View>

            {/* 카카오 로그인은 개발자 콘솔 설정이 끝나면 열립니다. */}
            <Button label="카카오로 시작하기 (준비 중)" variant="ghost" size="lg" disabled />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
