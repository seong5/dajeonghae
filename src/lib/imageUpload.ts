import { decode } from 'base64-arraybuffer';
import * as Crypto from 'expo-crypto';

import { reportError } from '@/lib/report';
import { supabase } from '@/lib/supabase';

// ============================================================
// 공개 버킷에 사진 한 장 올리고 지우기.
//
// 프로필 사진(avatars)과 모임 대표 사진(group-images)이 같은 규칙을 씁니다.
// 두 버킷 다 public 이라 **경로가 유일한 방어선**입니다 — URL 을 아는 사람은
// 권한과 무관하게 파일을 볼 수 있습니다. 그래서 파일명은 추측할 수 없어야 하고,
// 옛 파일은 반드시 지워야 합니다 (안 지우면 옛 URL 이 영원히 열려 있습니다).
//
// 이 근거가 두 스토어에 각각 적혀 있으면 언젠가 한쪽만 고쳐집니다. 한곳에 둡니다.
// ============================================================

export const AVATAR_BUCKET = 'avatars';
export const GROUP_IMAGE_BUCKET = 'group-images';

/**
 * 추측할 수 없는 파일명.
 *
 * 공개 버킷에서 파일명이 예측 가능하면 남의 사진을 찾아낼 수 있습니다.
 * 앞의 시각은 정렬·디버깅용이고, 뒤의 난수가 방어선입니다.
 *
 * Math.random() 을 쓰지 않습니다 — Hermes 의 것은 암호학적으로 안전하지 않고,
 * base36 8자면 유효 엔트로피가 41비트뿐이었습니다. randomUUID 는 122비트이고,
 * expo-crypto 는 이미 PKCE 폴리필(webcrypto.ts)로 들어와 있습니다.
 */
export function randomFileName(): string {
  return `${Date.now().toString(36)}-${Crypto.randomUUID()}`;
}

/** base64 한 장을 `<폴더>/<랜덤>.jpg` 로 올리고 공개 URL 을 돌려준다. */
export async function uploadPublicImage(
  bucket: string,
  folder: string,
  base64: string,
): Promise<string> {
  // 경로 첫 칸으로 Storage 정책이 권한을 판정합니다.
  // avatars 는 uid, group-images 는 group_id 입니다.
  const path = `${folder}/${randomFileName()}.jpg`;

  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, decode(base64), { contentType: 'image/jpeg' });

  if (error) {
    reportError(`사진을 올리지 못했어요 (${bucket})`, error);
    throw new Error('사진을 올리지 못했어요. 잠시 후 다시 시도해 주세요.');
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from(bucket).getPublicUrl(path);

  return publicUrl;
}

/**
 * 우리 버킷에 있는 사진이면 지운다.
 *
 * URL 이 항상 우리 파일인 것은 아닙니다 — 카카오로 가입하면 `handle_new_user()` 가
 * 카카오 CDN 주소를 `avatar_url` 에 넣습니다. 그건 우리가 지울 수도 없고 지워서도
 * 안 되므로, 우리 경로 표식이 있을 때만 손댑니다.
 */
export async function removeUploadedImage(
  bucket: string,
  url: string | null | undefined,
): Promise<void> {
  if (!url) return;

  const mark = `/storage/v1/object/public/${bucket}/`;
  const at = url.indexOf(mark);
  if (at < 0) return;

  const path = url.slice(at + mark.length).split('?')[0];
  if (!path) return;

  const { error } = await supabase.storage.from(bucket).remove([path]);
  if (error) throw new Error(error.message);
}
