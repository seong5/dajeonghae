import { Text, TextInput, View, type TextInputProps } from 'react-native';

interface FieldProps extends Omit<TextInputProps, 'className'> {
  label?: string;
  /** 입력 아래 회색 안내 문구 */
  hint?: string;
  /** 있으면 빨갛게 보여 준다 */
  error?: string | null;
}

export function Field({ label, hint, error, ...inputProps }: FieldProps) {
  return (
    <View className="gap-1.5">
      {label ? <Text className="text-sm font-semibold text-ink">{label}</Text> : null}

      <TextInput
        placeholderTextColor="#9CA3AF"
        className={`rounded-xl border bg-surface px-4 py-3 text-base text-ink ${
          error ? 'border-brand-400' : 'border-surface-border'
        }`}
        {...inputProps}
      />

      {error ? (
        <Text className="text-xs text-brand-600">{error}</Text>
      ) : hint ? (
        <Text className="text-xs text-ink-subtle">{hint}</Text>
      ) : null}
    </View>
  );
}
