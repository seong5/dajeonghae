import * as ImagePicker from 'expo-image-picker';
import { useCallback } from 'react';
import { Alert, Linking } from 'react-native';

export type PickSource = 'library' | 'camera';

// ============================================================
// 사진 한 장 고르기.
//
// 프로필 사진과 모임 대표 사진이 같은 흐름을 씁니다 — 권한 확인 → 앨범/카메라 →
// base64. 정사각 크롭 + quality 0.5 로 리사이즈를 대신합니다 (아이콘엔 충분).
//
// base64 를 바로 받아 오는 이유: RN 에서는 Blob 업로드가 미덥지 않아, 스토어가
// 이걸 ArrayBuffer 로 바꿔 올립니다 (src/lib/imageUpload.ts).
//
// 사진첩·카메라 권한은 **이 두 곳에서만** 씁니다. 용도를 하나 더 늘리면
// app.json 의 권한 문구와 docs/legal/privacy.md 2장을 반드시 같이 고쳐야 합니다
// (docs/legal/README.md 대조표).
// ============================================================

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  allowsEditing: true,
  aspect: [1, 1],
  quality: 0.5,
  base64: true,
};

export interface PickedImage {
  /** 업로드용. 스토어가 ArrayBuffer 로 바꿔 올린다. */
  base64: string;
  /** 미리보기용 로컬 파일 주소. 올리기 전에 보여 줄 때 base64 대신 이걸 쓴다 —
      수백 KB 짜리 data: 문자열을 <Image> 에 넘기지 않기 위해서다. */
  uri: string;
}

/**
 * 사진을 고르게 한다.
 *
 * 취소·권한 거절·읽기 실패는 전부 `null` 입니다 — 셋 다 "그냥 없던 일" 이고,
 * 알려야 할 것(권한 안내 · 읽기 실패)은 훅 안에서 이미 알렸습니다.
 */
export function usePickImage() {
  return useCallback(async (from: PickSource): Promise<PickedImage | null> => {
    const permission =
      from === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert(
        from === 'camera' ? '카메라를 쓸 수 없어요' : '사진에 접근할 수 없어요',
        '기기 설정에서 권한을 켜 주세요.',
        [
          { text: '닫기', style: 'cancel' },
          { text: '설정 열기', onPress: () => void Linking.openSettings() },
        ],
      );
      return null;
    }

    const result =
      from === 'camera'
        ? await ImagePicker.launchCameraAsync(OPTIONS)
        : await ImagePicker.launchImageLibraryAsync(OPTIONS);

    if (result.canceled) return null;

    const asset = result.assets[0];
    if (!asset?.base64) {
      Alert.alert('앗', '사진을 읽지 못했어요. 다른 사진으로 해 볼까요?');
      return null;
    }

    return { base64: asset.base64, uri: asset.uri };
  }, []);
}
