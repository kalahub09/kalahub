import type { ExpoConfig, ConfigContext } from 'expo/config'

export default ({ config }: ConfigContext): ExpoConfig => {
  const googleMapsApiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY
  const plugins: NonNullable<ExpoConfig['plugins']> = [
    ...(config.plugins ?? []),
    'expo-router',
    'expo-secure-store',
    '@react-native-community/datetimepicker',
    ['expo-location', {
      locationWhenInUsePermission: 'Kalahub uses your location to find nearby professionals and share your position during an accepted job.',
    }],
    ['expo-image-picker', {
      photosPermission: 'Kalahub lets you choose a profile or completed-work photo from your photo library.',
      cameraPermission: 'Kalahub uses the camera to take profile and completed-work photos.',
      microphonePermission: false,
    }],
  ]

  if (googleMapsApiKey) {
    plugins.push(['react-native-maps', { androidGoogleMapsApiKey: googleMapsApiKey }])
  }

  return {
    ...config,
    name: 'Kalahub',
    slug: 'kalahub',
    scheme: 'kalahub',
    version: '1.0.0',
    orientation: 'portrait',
    platforms: ['ios', 'android', 'web'],
    userInterfaceStyle: 'automatic',
    ios: {
      ...config.ios,
      supportsTablet: false,
      bundleIdentifier: 'com.kalahub.app',
      buildNumber: '1',
      infoPlist: {
        ...config.ios?.infoPlist,
        NSLocationWhenInUseUsageDescription: 'Kalahub uses your location to find nearby professionals and share your position during an accepted job.',
      },
    },
    android: {
      ...config.android,
      package: 'com.kalahub.app',
      versionCode: 1,
    },
    plugins,
  }
}
