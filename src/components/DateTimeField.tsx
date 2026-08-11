import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { Platform, Pressable, Text, View } from 'react-native';

import { formatDateTime } from '@/lib/format';

interface DateTimeFieldProps {
  label: string;
  value: Date;
  onChange: (next: Date) => void;
  minimumDate?: Date;
  hint?: string;
}

/**
 * 날짜+시간 하나를 고르는 입력.
 * iOS 는 인라인 피커가 있고, 안드로이드는 날짜 → 시간 순서로 두 번 띄워야 해서
 * 그 차이를 여기서 흡수합니다.
 */
export function DateTimeField({ label, value, onChange, minimumDate, hint }: DateTimeFieldProps) {
  const openAndroidPicker = () => {
    DateTimePickerAndroid.open({
      value,
      mode: 'date',
      minimumDate,
      onChange: (_event: DateTimePickerEvent, pickedDate?: Date) => {
        if (!pickedDate) return;

        DateTimePickerAndroid.open({
          value: pickedDate,
          mode: 'time',
          is24Hour: false,
          onChange: (__: DateTimePickerEvent, pickedTime?: Date) => {
            if (!pickedTime) return;
            const merged = new Date(pickedDate);
            merged.setHours(pickedTime.getHours(), pickedTime.getMinutes(), 0, 0);
            onChange(merged);
          },
        });
      },
    });
  };

  return (
    <View className="gap-1.5">
      <Text className="text-sm font-semibold text-ink">{label}</Text>

      {Platform.OS === 'android' ? (
        <Pressable
          onPress={openAndroidPicker}
          className="rounded-xl border border-surface-border bg-surface px-4 py-3 active:bg-surface-sunken"
        >
          <Text className="text-base text-ink">{formatDateTime(value)}</Text>
        </Pressable>
      ) : (
        <View className="flex-row items-center justify-between rounded-xl border border-surface-border bg-surface px-3 py-2">
          <Text className="text-base text-ink-muted">{formatDateTime(value)}</Text>
          <DateTimePicker
            value={value}
            mode="datetime"
            display="compact"
            locale="ko-KR"
            minimumDate={minimumDate}
            onChange={(_event, picked) => {
              if (picked) onChange(picked);
            }}
          />
        </View>
      )}

      {hint ? <Text className="text-xs text-ink-subtle">{hint}</Text> : null}
    </View>
  );
}
