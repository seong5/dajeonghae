const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const { withNativeWind } = require('nativewind/metro');

// Sentry 직렬화기가 번들에 Debug ID 를 박아야 소스맵이 심볼화된다.
// NativeWind 는 그 바깥에서 감싼다 (docs/sentry.md 4-2).
const config = getSentryExpoConfig(__dirname);

module.exports = withNativeWind(config, { input: './global.css' });
