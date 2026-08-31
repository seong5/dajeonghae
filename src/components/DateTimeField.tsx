import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { roundToNearestMinutes, startOfDay } from 'date-fns';
import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { Sheet } from '@/components/ui';
import { formatDay, formatTime } from '@/lib/format';

/** 약속 시간은 10분 단위면 충분하다. "7시 23분" 같은 값이 들어가는 걸 막는다. */
export const MINUTE_STEP = 10;

/**
 * 이 필드를 통과한 값은 언제나 10분 단위라는 걸 보장한다.
 * 피커의 minuteInterval 만 믿지 않는 이유: 플랫폼마다 직접 입력 경로가 있어
 * 임의의 분이 들어올 수 있다. 초·밀리초도 여기서 0이 된다.
 */
export function snapToStep(value: Date): Date {
  return roundToNearestMinutes(value, { nearestTo: MINUTE_STEP });
}

/** 기본값용. 올림이라 minimumDate={new Date()} 를 절대 앞지르지 않는다. */
export function snapUpToStep(value: Date): Date {
  return roundToNearestMinutes(value, { nearestTo: MINUTE_STEP, roundingMethod: 'ceil' });
}

/** 날짜만 갈아 끼운다 — 시각은 그대로. */
function withDate(base: Date, picked: Date): Date {
  const next = new Date(base);
  next.setFullYear(picked.getFullYear(), picked.getMonth(), picked.getDate());
  return next;
}

/** 시각만 갈아 끼운다 — 날짜는 그대로. */
function withTime(base: Date, picked: Date): Date {
  const next = new Date(base);
  next.setHours(picked.getHours(), picked.getMinutes(), 0, 0);
  return next;
}

type Picking = 'date' | 'time';

interface DateTimeFieldProps {
  /** 없으면 라벨 줄을 그리지 않는다 — 바로 위에 섹션 제목이 이미 있는 자리용. */
  label?: string;
  value: Date;
  onChange: (next: Date) => void;
  minimumDate?: Date;
  hint?: string;
  /** 가로 2열로 놓을 때처럼 폭이 좁을 때. 아이콘을 빼고 두 칸을 세로로 쌓는다. */
  compact?: boolean;
}

/**
 * 날짜와 시간을 고르는 입력.
 *
 * 두 칸으로 나눠 둔 이유: 하나로 합쳐 두면 iOS 는 달력 그리드와 시간이 한꺼번에 뜨고,
 * 시간만 고치고 싶어도 달력을 지나야 했다. 안드로이드는 반대로 날짜 다이얼로그 뒤에
 * 시간 다이얼로그가 연달아 떠서 두 플랫폼 동작도 어긋나 있었다.
 *
 * 이제 누른 칸에 해당하는 피커만 뜬다:
 *   iOS      — 시트 + 날짜는 inline 달력 / 시간은 spinner 휠
 *   Android  — 시스템 다이얼로그 하나 (날짜 또는 시간)
 */
export function DateTimeField({
  label,
  value,
  onChange,
  minimumDate,
  hint,
  compact = false,
}: DateTimeFieldProps) {
  const [picking, setPicking] = useState<Picking | null>(null);

  /**
   * 칸을 나누면서 생긴 구멍을 막는다.
   * 예전에는 datetime 피커 하나에 minimumDate 를 줘서 피커가 알아서 막았지만,
   * 이제는 "내일 10시" 에서 날짜만 오늘로 바꾸면 지난 시각이 만들어질 수 있다.
   */
  const emit = (next: Date) => {
    const snapped = snapToStep(next);
    onChange(minimumDate && snapped < minimumDate ? snapUpToStep(minimumDate) : snapped);
  };

  const openAndroid = (mode: Picking) => {
    DateTimePickerAndroid.open({
      value,
      mode,
      is24Hour: false,
      // 날짜 최소값은 그날 0시로 내린다. 안 그러면 "오늘" 자체가 잿빛이 되어
      // 오늘 늦은 시각을 고르려는 사람이 막힌다.
      minimumDate: minimumDate ? startOfDay(minimumDate) : undefined,
      // Material 시계는 아무 분이나 끌 수 있고, 라이브러리가 그 뒤 눈에 보이게 보정한다.
      minuteInterval: MINUTE_STEP,
      // onChange 가 아니라 onValueChange 다. 둘의 차이가 취소 동작에서 드러난다 —
      // onChange 는 취소해도 불리고, 그때 두 번째 인자로 undefined 가 아니라 **원래 값**이
      // 온다(DateTimePickerAndroid.android.js 의 DISMISS_ACTION 분기). 그래서 예전의
      // `if (!picked) return` 가드는 한 번도 발동한 적이 없고, 취소가 같은 값을 다시
      // 내보내고 있었다. onValueChange 는 실제로 고른 경우에만 불린다.
      onValueChange: (_event, picked) => {
        emit(mode === 'date' ? withDate(value, picked) : withTime(value, picked));
      },
    });
  };

  const open = (mode: Picking) => {
    if (Platform.OS === 'android') openAndroid(mode);
    else setPicking(mode);
  };

  // 라벨이 없으면 "undefined 날짜" 로 읽히지 않게 앞머리를 통째로 뺀다.
  const describe = (slot: string, text: string) =>
    label ? `${label} ${slot}, ${text}` : `${slot}, ${text}`;

  return (
    <View className="gap-1.5">
      {label ? <Text className="text-sm font-semibold text-ink">{label}</Text> : null}

      {/* compact 는 이미 가로 2열 안에 놓이는 자리라(일정 등록의 시작/종료) 또 나누면 글자가 잘린다. */}
      <View className={compact ? 'gap-1.5' : 'flex-row gap-2'}>
        <SlotButton
          onPress={() => open('date')}
          icon="calendar-outline"
          text={formatDay(value)}
          accessibilityLabel={describe('날짜', formatDay(value))}
          compact={compact}
          className={compact ? '' : 'flex-[1.4]'}
        />
        <SlotButton
          onPress={() => open('time')}
          icon="time-outline"
          text={formatTime(value)}
          accessibilityLabel={describe('시간', formatTime(value))}
          compact={compact}
          className={compact ? '' : 'flex-1'}
        />
      </View>

      {hint ? <Text className="text-xs text-ink-subtle">{hint}</Text> : null}

      {Platform.OS === 'ios' ? (
        <Sheet visible={picking !== null} onClose={() => setPicking(null)}>
          <View className="px-5 pb-4 pt-2">
            <View className="flex-row items-center justify-between pb-2">
              <Text className="text-base font-bold text-ink">
                {label ? `${label} · ` : ''}
                {picking === 'time' ? '시간' : '날짜'}
              </Text>
              <Pressable onPress={() => setPicking(null)} hitSlop={12}>
                <Text className="text-sm font-semibold text-brand-600">완료</Text>
              </Pressable>
            </View>

            {picking === 'time' ? (
              <DateTimePicker
                value={value}
                mode="time"
                // time 모드의 inline 은 작은 숫자 입력이라 휠로 둔다. minuteInterval 도 확실히 걸린다.
                display="spinner"
                locale="ko-KR"
                minuteInterval={MINUTE_STEP}
                onValueChange={(_event, picked) => emit(withTime(value, picked))}
              />
            ) : picking === 'date' ? (
              <DateTimePicker
                value={value}
                mode="date"
                // inline 은 iOS 14+ 전용이고 미지원이면 spinner 로 폴백된다.
                display="inline"
                locale="ko-KR"
                minimumDate={minimumDate ? startOfDay(minimumDate) : undefined}
                onValueChange={(_event, picked) => emit(withDate(value, picked))}
              />
            ) : null}
          </View>
        </Sheet>
      ) : null}
    </View>
  );
}

function SlotButton({
  onPress,
  icon,
  text,
  accessibilityLabel,
  compact,
  className,
}: {
  onPress: () => void;
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
  accessibilityLabel: string;
  compact: boolean;
  className: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      className={`h-12 flex-row items-center gap-2 rounded-xl border border-surface-border bg-surface px-4 active:bg-surface-sunken ${className}`}
    >
      {compact ? null : <Ionicons name={icon} size={17} color="#898F9A" />}

      <Text className={`flex-1 text-ink ${compact ? 'text-[15px]' : 'text-base'}`} numberOfLines={1}>
        {text}
      </Text>

      <Ionicons name="chevron-forward" size={16} color="#898F9A" />
    </Pressable>
  );
}
