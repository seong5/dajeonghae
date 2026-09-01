import { Ionicons } from '@expo/vector-icons';
import { addHours, addMinutes } from 'date-fns';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { DateTimeField, snapUpToStep } from '@/components/DateTimeField';
import { Button, Card, Field, Screen } from '@/components/ui';
import { formatDateTime, formatDistance } from '@/lib/format';
import { searchPlaces, type PlaceResult } from '@/lib/kakao';
import { useEventStore } from '@/stores/eventStore';
import { usePlanStore } from '@/stores/planStore';

export default function AddOptionScreen() {
  const { id: groupId, planId } = useLocalSearchParams<{ id: string; planId: string }>();
  const detail = usePlanStore((state) => state.detailByPlan[planId]);

  // 시간을 정하는 투표는 후보 자체가 "시각" 이라 입력 방식이 완전히 다르다.
  if (detail?.plan.kind === 'datetime') {
    return <DateTimeOption planId={planId} groupId={groupId} />;
  }
  return <PlaceOption planId={planId} searchable={detail?.plan.kind !== 'activity'} />;
}

// ── 장소 · 메뉴 · 활동 후보 ──────────────────────────────────
function PlaceOption({ planId, searchable }: { planId: string; searchable: boolean }) {
  const router = useRouter();
  const addOption = usePlanStore((state) => state.addOption);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [manualTitle, setManualTitle] = useState('');
  const [memo, setMemo] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async () => {
    if (!query.trim()) return;
    setSearching(true);
    setSearchError(null);
    try {
      const result = await searchPlaces(query);
      setResults(result.places);
      if (result.places.length === 0) setSearchError('찾는 곳이 안 보여요. 다르게 적어 볼까요?');
    } catch (caught) {
      setSearchError(caught instanceof Error ? caught.message : '검색하지 못했어요');
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const addPlace = async (place: PlaceResult) => {
    setSaving(true);
    setError(null);
    try {
      const { distance: _distance, ...placeColumns } = place;
      await addOption({
        planId,
        title: place.place_name,
        memo: memo || null,
        place: placeColumns,
      });
      router.back();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '후보를 올리지 못했어요');
    } finally {
      setSaving(false);
    }
  };

  const addManual = async () => {
    setSaving(true);
    setError(null);
    try {
      await addOption({ planId, title: manualTitle, memo: memo || null });
      router.back();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '후보를 올리지 못했어요');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <ScrollView contentContainerClassName="gap-4 pb-8 pt-2" keyboardShouldPersistTaps="handled">
        {searchable ? (
          <View className="gap-2">
            <Field
              label="장소 찾기"
              value={query}
              onChangeText={setQuery}
              placeholder="예) 성수동 파스타"
              returnKeyType="search"
              onSubmitEditing={() => void handleSearch()}
              error={searchError}
            />
            <Button
              label="검색"
              variant="secondary"
              loading={searching}
              disabled={!query.trim()}
              onPress={() => void handleSearch()}
              icon={<Ionicons name="search" size={16} color="#B9351A" />}
            />
          </View>
        ) : null}

        {searching ? <ActivityIndicator color="#F4603C" /> : null}

        {results.map((place) => (
          <Card key={place.kakao_place_id} onPress={() => void addPlace(place)}>
            <View className="flex-row items-center gap-3">
              <View className="flex-1 gap-0.5">
                <Text className="text-base font-semibold text-ink">{place.place_name}</Text>
                <Text className="text-xs text-ink-subtle" numberOfLines={1}>
                  {place.road_address ?? place.address ?? ''}
                </Text>
                <View className="flex-row gap-2">
                  {place.category_name ? (
                    <Text className="text-xs text-ink-subtle" numberOfLines={1}>
                      {place.category_name}
                    </Text>
                  ) : null}
                  {formatDistance(place.distance) ? (
                    <Text className="text-xs text-brand-600">
                      {formatDistance(place.distance)}
                    </Text>
                  ) : null}
                </View>
              </View>
              <Ionicons name="add-circle-outline" size={22} color="#F4603C" />
            </View>
          </Card>
        ))}

        {/*
          카카오 로컬 API 의 이용 조건이라 디자인 판단으로 지우면 안 됩니다.
          장소 데이터를 화면에 내보내는 지점이 여기라 여기에만 답니다 — 확정 카드나
          후보 목록에 보이는 주소는 사용자가 여기서 고른 한 건이 따라간 것입니다.
          ink.subtle 이 아니라 ink.muted 인 이유는 읽어야 하는 글자이기 때문입니다.
        */}
        {results.length > 0 ? (
          <Text className="px-1 text-xs text-ink-muted">장소 정보 제공: 카카오</Text>
        ) : null}

        <View className="gap-3 rounded-2xl border border-surface-border bg-surface p-4">
          <Text className="text-sm font-semibold text-ink">
            {searchable ? '직접 적어도 돼요' : '후보 적기'}
          </Text>

          <Field
            value={manualTitle}
            onChangeText={setManualTitle}
            placeholder="예) 집 앞 국밥집"
            maxLength={60}
            error={error}
            accessibilityLabel="후보 이름"
          />
          <Field
            label="메모 (선택)"
            value={memo}
            onChangeText={setMemo}
            placeholder="예) 주차 가능, 예약 필요"
            maxLength={200}
          />

          <Button
            label="이걸로 올리기"
            loading={saving}
            disabled={!manualTitle.trim()}
            onPress={() => void addManual()}
          />
        </View>
      </ScrollView>
    </Screen>
  );
}

// ── 시간 후보 ────────────────────────────────────────────────
function DateTimeOption({ planId, groupId }: { planId: string; groupId: string }) {
  const router = useRouter();
  const addOption = usePlanStore((state) => state.addOption);
  const detail = usePlanStore((state) => state.detailByPlan[planId]);
  const countConflictingMembers = useEventStore((state) => state.countConflictingMembers);

  const durationMinutes = detail?.plan.duration_minutes ?? 120;

  const [startsAt, setStartsAt] = useState(() => snapUpToStep(addHours(new Date(), 24)));
  const [conflicts, setConflicts] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const endsAt = addMinutes(startsAt, durationMinutes);

  // 이 시간대에 이미 일정이 있는 멤버가 몇 명인지 알려 준다.
  useEffect(() => {
    let cancelled = false;
    setConflicts(null);

    void countConflictingMembers(groupId, startsAt, endsAt).then((count) => {
      if (!cancelled) setConflicts(count);
    });

    return () => {
      cancelled = true;
    };
    // endsAt 은 startsAt 에서 파생되므로 의존성에 넣지 않는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, startsAt, durationMinutes, countConflictingMembers]);

  const handleAdd = async () => {
    setSaving(true);
    setError(null);
    try {
      await addOption({
        planId,
        title: formatDateTime(startsAt),
        startsAt,
        endsAt,
      });
      router.back();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '후보를 올리지 못했어요');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      scroll
      edges={['left', 'right', 'bottom']}
      footer={
        <Button
          label="이 시간으로 올리기"
          size="lg"
          loading={saving}
          onPress={() => void handleAdd()}
        />
      }
    >
      <DateTimeField
        label="언제 만날까요?"
        value={startsAt}
        onChange={setStartsAt}
        minimumDate={new Date()}
        hint={`${durationMinutes / 60}시간 정도 만나는 걸로 잡아 둘게요`}
      />

      {conflicts === null ? (
        <Card>
          <Text className="text-sm text-ink-subtle">겹치는 일정을 확인하는 중이에요…</Text>
        </Card>
      ) : conflicts === 0 ? (
        <Card>
          <View className="flex-row items-center gap-2">
            <Ionicons name="checkmark-circle" size={18} color="#22C3A0" />
            <Text className="text-sm font-semibold text-accent-700">
              이 시간엔 다들 괜찮아 보여요
            </Text>
          </View>
        </Card>
      ) : (
        // 일정 등록 화면(event/new)의 겹침 카드와 같은 셸을 쓴다 (design.md §6.3-d).
        // 겹치는 멤버를 아바타 칩으로 보여 주는 건 아직 못 한다 —
        // count_conflicting_members 가 숫자만 돌려주기 때문. 이름을 쓰려면 RPC 를 고쳐야 한다.
        <View className="gap-2.5 rounded-2xl border border-brand-200 bg-brand-100 p-4">
          <View className="flex-row items-center gap-2">
            <Ionicons name="alert-circle-outline" size={18} color="#932E19" />
            <Text className="flex-1 text-[15px] font-bold text-brand-800">
              {conflicts}명이 비슷한 시간에 다른 일정이 있어요
            </Text>
          </View>

          <Text className="text-[13px] leading-5 text-brand-800">
            그래도 후보로 올릴 수 있어요. 투표로 정하면 돼요.
          </Text>
        </View>
      )}

      {error ? <Text className="text-xs text-brand-600">{error}</Text> : null}
    </Screen>
  );
}
