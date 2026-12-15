import { Platform } from 'react-native';
import Constants from 'expo-constants';

// Expo Go (SDK 54) ships react-native-screens 4.16 native on Android where
// fullScreenSwipeEnabled expects Boolean, whereas JS 4.19 (pinned for iOS 26)
// serializes it as 'undefined' | 'true' | 'false'. Only shim inside Android Expo Go.
if (Platform.OS === 'android' && Constants.executionEnvironment === 'storeClient') {
  for (const modPath of [
    'react-native-screens/src/utils',
    'react-native-screens/lib/module/utils',
    'react-native-screens/lib/commonjs/utils',
  ]) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = modPath === 'react-native-screens/src/utils'
        ? require('react-native-screens/src/utils')
        : modPath === 'react-native-screens/lib/module/utils'
          ? require('react-native-screens/lib/module/utils')
          : require('react-native-screens/lib/commonjs/utils');
      if (mod && typeof mod.parseBooleanToOptionalBooleanNativeProp === 'function') {
        mod.parseBooleanToOptionalBooleanNativeProp = (prop?: boolean) => Boolean(prop);
      }
    } catch {
      /* ignore missing build variants */
    }
  }
}
