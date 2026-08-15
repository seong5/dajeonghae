import { Text, TextInput, View, type TextInputProps } from 'react-native';

interface FieldProps extends Omit<TextInputProps, 'className'> {
  label?: string;
  /** 입력 아래 회색 안내 문구 */
  hint?: string;
  /** 있으면 빨갛게 보여 준다 */
  error?: string | null;
}

export function Field({ label, hint, error, ...inputProps }: FieldProps) {
  // RN 에는 <label for> 이 없다. 라벨을 형제 Text 로만 두면 스크린리더가
  // placeholder 만 읽으므로 입력에 직접 얹는다. 에러도 붙여야 포커스했을 때 들린다.
  const spoken = [label, inputProps.accessibilityLabel, error].filter(Boolean).join(', ');

  return (
    <View className="gap-1.5">
      {label ? <Text className="text-sm font-semibold text-ink">{label}</Text> : null}

      <TextInput
        placeholderTextColor="#898F9A"
        accessibilityHint={hint}
        className={`rounded-xl border bg-surface px-4 py-3 text-base text-ink ${
          error ? 'border-brand-400' : 'border-surface-border'
        }`}
        {...inputProps}
        // spread 뒤에 둔다 — 호출부의 accessibilityLabel 은 이미 spoken 에 합쳐져 있다.
        accessibilityLabel={spoken || undefined}
      />

      {error ? (
        // 조용히 나타나면 스크린리더가 놓친다.
        <Text className="text-xs text-brand-600" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text className="text-xs text-ink-muted">{hint}</Text>
      ) : null}
    </View>
  );
}
