module.exports = function (api) {
  // 아래에서 NODE_ENV 를 읽으므로 그 값으로 캐시를 무효화해야 합니다.
  // cache(true) 로 두면 처음 계산한 설정이 영구히 재사용되어, 개발 중 캐시가
  // 릴리스 빌드에 그대로 쓰이거나 그 반대가 됩니다.
  api.cache.using(() => process.env.NODE_ENV);
  return {
    presets: [
      ['babel-preset-expo', { jsxImportSource: 'nativewind' }],
      'nativewind/babel',
    ],
    plugins: [
      // 릴리스 빌드에서 console.log/warn/info 를 지웁니다.
      //
      // babel-preset-expo 는 이것을 해 주지 않아서, 지금까지 스토어들의
      // console.warn 이 그대로 OS 로그(logcat / Console.app)에 남았습니다.
      // 토큰이나 키는 찍히지 않지만 사용자·그룹 UUID 와 PostgREST 의 error.hint
      // 가 들어 있고, 기기 버그리포트나 adb 로 읽힙니다.
      //
      // error 는 남깁니다 — 크래시 원인을 좇을 마지막 단서라서, 여기까지 지우면
      // 릴리스에서 무슨 일이 났는지 알 방법이 사라집니다.
      ...(process.env.NODE_ENV === 'production'
        ? [['transform-remove-console', { exclude: ['error'] }]]
        : []),

      // react-native-worklets/plugin must stay last (Reanimated 4 requirement).
      'react-native-worklets/plugin',
    ],
  };
};
