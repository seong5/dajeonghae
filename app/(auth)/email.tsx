import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Checkbox, Field } from '@/components/ui';
import { PRIVACY_URL, TERMS_URL, openLegal } from '@/lib/legal';
import { markTermsAgreed, useAuthStore } from '@/stores/authStore';

// ============================================================
// 이메일 로그인 · 가입.
//
// 로그인 화면(login.tsx)에서 「이메일로 계속하기」로 넘어옵니다. 처음 오는 사람에게
// 입력란부터 보이지 않도록 한 단계 뒤로 물린 화면이라, 여기서는 브랜드를 다시 세우지 않고
// 폼만 둡니다.
//
// Screen 에는 KeyboardAvoidingView 가 없어서 골격을 직접 짭니다.
//
// 가입 모드에만 무관용 정책 동의 체크박스를 둡니다. 로그인 화면에서 이미 한 번
// 받지만(login.tsx 의 ConsentNote), **계정이 실제로 만들어지는 순간**은 여기라
// 동의도 여기서 다시 확인합니다. 로그인 모드에는 두지 않습니다 — 이미 동의한
// 사람에게 매번 다시 물을 이유가 없습니다.
// ============================================================

type Mode = 'signIn' | 'signUp';

export default function EmailScreen() {
  const signInWithEmail = useAuthStore((state) => state.signInWithEmail);
  const signUpWithEmail = useAuthStore((state) => state.signUpWithEmail);
  const signingIn = useAuthStore((state) => state.signingIn);

  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);

  const isSignUp = mode === 'signUp';
  const canSubmit =
    email.trim().length > 0 &&
    password.length > 0 &&
    (!isSignUp || (nickname.trim().length > 0 && agreed));

  const handleSubmit = async () => {
    setError(null);
    try {
      if (isSignUp) {
        markTermsAgreed();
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
    // 모드를 오갈 때 체크가 남아 있으면 "동의한 적 없는데 체크돼 있다" 가 된다.
    setAgreed(false);
  };

  return (
    // 헤더가 있는 화면이라 top 을 뺀다.
    <SafeAreaView className="flex-1 bg-surface-sunken" edges={['left', 'right', 'bottom']}>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerClassName="grow gap-3 px-6 py-6"
          keyboardShouldPersistTaps="handled"
        >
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

          {isSignUp ? (
            <View className="px-0.5 py-1">
              <Checkbox
                checked={agreed}
                onChange={setAgreed}
                accessibilityLabel="이용약관과 개인정보 처리방침, 불쾌한 콘텐츠 무관용 원칙에 동의"
              >
                <Text className="text-[12px] leading-[19px] text-ink-muted">
                  <Text
                    className="underline"
                    accessibilityRole="link"
                    onPress={TERMS_URL ? () => openLegal(TERMS_URL) : undefined}
                  >
                    이용약관
                  </Text>
                  과{' '}
                  <Text
                    className="underline"
                    accessibilityRole="link"
                    onPress={PRIVACY_URL ? () => openLegal(PRIVACY_URL) : undefined}
                  >
                    개인정보 처리방침
                  </Text>
                  에 동의해요. 욕설·혐오·선정적인 내용과 괴롭힘에는 무관용 원칙이 적용돼요.
                </Text>
              </Checkbox>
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
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
