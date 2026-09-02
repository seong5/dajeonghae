import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Button, Field, Sheet } from '@/components/ui';
import { useModerationStore } from '@/stores/moderationStore';
import type { ReportReason, ReportTargetType } from '@/types/database';

// ============================================================
// 신고 시트.
//
// App Store 지침 1.2 가 요구하는 신고 창구다. 사유를 고르게 하는 이유는
// 운영자가 24시간 안에 판단해야 하기 때문이다 — 자유 서술만 받으면
// 무엇이 문제인지 읽어 내는 데만 시간이 걸린다.
//
// 완료 문구가 「가려 뒀어요」까지 말하는 것이 중요하다. 신고했는데 아무 일도
// 안 일어난 것처럼 보이면 사용자는 같은 것을 계속 신고하고, 심사자도 조치가
// 없다고 본다. 실제로 그 순간 화면에서 사라진다(moderationStore.report).
// ============================================================

/** 대상별로 시트 제목을 바꾼다. 무엇을 신고하는지가 첫 줄에 보여야 한다. */
const TITLE_BY_TARGET: Record<ReportTargetType, string> = {
  option: '이 후보를 신고할까요?',
  plan: '이 정하기를 신고할까요?',
  event: '이 일정을 신고할까요?',
  group: '이 모임을 신고할까요?',
  user: '이 분을 신고할까요?',
};

const REASONS: { value: ReportReason; label: string }[] = [
  { value: 'sexual', label: '성적인 내용이에요' },
  { value: 'violence', label: '폭력적이거나 위협적이에요' },
  { value: 'hate', label: '혐오 표현이에요' },
  { value: 'harassment', label: '괴롭히거나 따돌리고 있어요' },
  { value: 'spam', label: '광고나 스팸이에요' },
  { value: 'privacy', label: '개인정보가 드러나 있어요' },
  { value: 'other', label: '그 밖의 문제예요' },
];

const DETAIL_MAX = 500;

export interface ReportTarget {
  type: ReportTargetType;
  id: string;
}

interface ReportSheetProps {
  /** null 이면 닫혀 있다. 화면마다 상태 하나로 여닫게 하려고 대상 자체를 받는다. */
  target: ReportTarget | null;
  onClose: () => void;
  /** 접수된 뒤. 화면이 목록을 다시 그릴 기회를 준다. */
  onReported?: () => void;
}

export function ReportSheet({ target, onClose, onReported }: ReportSheetProps) {
  const report = useModerationStore((state) => state.report);

  const [reason, setReason] = useState<ReportReason | null>(null);
  const [detail, setDetail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // 다음에 다른 것을 신고할 때 앞의 선택이 남아 있으면 안 된다.
  useEffect(() => {
    if (!target) {
      setReason(null);
      setDetail('');
      setSubmitting(false);
    }
  }, [target]);

  const handleSubmit = async () => {
    if (!target || !reason) return;

    setSubmitting(true);
    try {
      await report({ targetType: target.type, targetId: target.id, reason, detail });
      onClose();
      onReported?.();
      Alert.alert(
        '신고를 접수했어요',
        '24시간 안에 확인할게요. 이 내용은 이제 회원님께 보이지 않아요.',
      );
    } catch (caught) {
      Alert.alert(
        '신고하지 못했어요',
        caught instanceof Error ? caught.message : '잠시 뒤에 다시 시도해 주세요.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet visible={target !== null} onClose={onClose}>
      <View className="gap-4 px-5 pb-2 pt-3">
        <View className="gap-1">
          <Text className="text-lg font-bold text-ink">
            {target ? TITLE_BY_TARGET[target.type] : ''}
          </Text>
          <Text className="text-[13px] leading-5 text-ink-muted">
            어떤 점이 문제인지 알려 주시면 24시간 안에 확인할게요. 신고한 내용은 바로 가려 드려요.
          </Text>
        </View>

        {/* 사유가 일곱이라 작은 기기에서는 넘친다. 시트가 화면을 다 먹지 않게 높이를 묶는다. */}
        <ScrollView className="max-h-80" keyboardShouldPersistTaps="handled">
          <View className="gap-1.5">
            {REASONS.map((item) => {
              const selected = reason === item.value;
              return (
                <Pressable
                  key={item.value}
                  onPress={() => setReason(item.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  className={`flex-row items-center gap-2.5 rounded-xl border px-4 py-3 active:opacity-60 ${
                    selected ? 'border-brand-500 bg-brand-50' : 'border-surface-border bg-surface'
                  }`}
                >
                  <Ionicons
                    name={selected ? 'radio-button-on' : 'radio-button-off'}
                    size={19}
                    color={selected ? '#F4603C' : '#898F9A'}
                  />
                  <Text className="flex-1 text-[15px] text-ink">{item.label}</Text>
                </Pressable>
              );
            })}

            {reason === 'other' ? (
              <View className="pt-1.5">
                <Field
                  label="어떤 점이 문제였나요?"
                  placeholder="자세히 적어 주시면 확인에 도움이 돼요"
                  value={detail}
                  onChangeText={(text) => setDetail(text.slice(0, DETAIL_MAX))}
                  multiline
                  numberOfLines={3}
                  maxLength={DETAIL_MAX}
                />
              </View>
            ) : null}
          </View>
        </ScrollView>

        <View className="gap-2 pt-1">
          <Button
            label="신고하기"
            onPress={() => void handleSubmit()}
            disabled={reason === null}
            loading={submitting}
          />
          <Button label="취소" variant="ghost" onPress={onClose} disabled={submitting} />
        </View>
      </View>
    </Sheet>
  );
}
