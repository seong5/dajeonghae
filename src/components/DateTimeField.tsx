import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';

import { formatDateTime } from '@/lib/format';

interface DateTimeFieldProps {
  label: string;
  value: Date;
  onChange: (next: Date) => void;
  minimumDate?: Date;
  hint?: string;
  /** 가로 2열로 놓을 때처럼 폭이 좁을 때. 아이콘을 빼고 글자를 줄인다. */
  compact?: boolean;
}

/**
 * 날짜+시간 하나를 고르는 입력.
 *
 * 필드 모양은 양 플랫폼이 같다 — 캘린더 아이콘 + 값 + chevron (와이어프레임 6.2/10a).
 * 예전에는 iOS 만 필드 안에 피커 위젯을 박아 뒀는데, 그러면 폭이 좁은 자리
 * (일정 등록의 시작/종료 2열)에 들어가지 않고 안드로이드와 생김새도 달랐다.
 *
 * 누른 뒤가 다르다:
 *   iOS      — 모달 + inline 피커(달력 + 시간이 한 화면에)
 *   Android  — 시스템 다이얼로그를 날짜 → 시간 순서로 두 번 (Material 캘린더)
 */
export function DateTimeField({
  label,
  value,
  onChange,
  minimumDate,
  hint,
  compact = false,
}: DateTimeFieldProps) {
  const [open, setOpen] = useState(false);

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

  const handlePress = () => {
    if (Platform.OS === 'android') {
      openAndroidPicker();
    } else {
      setOpen(true);
    }
  };

  return (
    <View className="gap-1.5">
      <Text className="text-sm font-semibold text-ink">{label}</Text>

      <Pressable
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={`${label} ${formatDateTime(value)}`}
        className="h-12 flex-row items-center gap-2 rounded-xl border border-surface-border bg-surface px-4 active:bg-surface-sunken"
      >
        {compact ? null : <Ionicons name="calendar-outline" size={17} color="#9CA3AF" />}

        <Text
          className={`flex-1 text-ink ${compact ? 'text-[15px]' : 'text-base'}`}
          numberOfLines={1}
        >
          {formatDateTime(value)}
        </Text>

        <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
      </Pressable>

      {hint ? <Text className="text-xs text-ink-subtle">{hint}</Text> : null}

      {Platform.OS === 'ios' ? (
        <Modal
          visible={open}
          transparent
          animationType="fade"
          onRequestClose={() => setOpen(false)}
        >
          {/* 바깥을 눌러도 닫힌다 */}
          <Pressable className="flex-1 justify-end bg-black/30" onPress={() => setOpen(false)}>
            {/* 시트 안쪽 터치가 바깥으로 새지 않게 빈 onPress 로 막는다 */}
            <Pressable
              onPress={() => undefined}
              className="rounded-t-3xl border-t border-surface-border bg-surface px-5 pb-8 pt-4"
            >
              <View className="flex-row items-center justify-between pb-2">
                <Text className="text-base font-bold text-ink">{label}</Text>
                <Pressable onPress={() => setOpen(false)} hitSlop={12}>
                  <Text className="text-sm font-semibold text-brand-600">완료</Text>
                </Pressable>
              </View>

              <DateTimePicker
                value={value}
                mode="datetime"
                // inline 은 iOS 14+ 전용이고 미지원이면 spinner 로 폴백된다.
                display="inline"
                locale="ko-KR"
                minimumDate={minimumDate}
                onChange={(_event, picked) => {
                  if (picked) onChange(picked);
                }}
              />
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
    </View>
  );
}
