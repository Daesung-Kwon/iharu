import Module from 'node:module';
import { createRequire } from 'node:module';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const require = createRequire(import.meta.url);
const reactNative = require('./rn-mock-react-native.mjs');
const svg = require('./rn-mock-svg.mjs');
const asyncStorage = require('./rn-mock-async-storage.mjs');

const original = (Module as unknown as { _load: (request: string, parent: unknown, isMain: boolean) => unknown })._load;
(Module as unknown as { _load: (request: string, parent: unknown, isMain: boolean) => unknown })._load = function load(
  request: string,
  parent: unknown,
  isMain: boolean,
) {
  if (request === 'react-native') return reactNative;
  if (request === 'react-native-svg') return svg;
  if (request === '@react-native-async-storage/async-storage') return asyncStorage;
  if (request === 'expo-haptics') {
    return {
      impactAsync: async () => undefined,
      notificationAsync: async () => undefined,
      ImpactFeedbackStyle: { Light: 'light' },
      NotificationFeedbackType: { Success: 'success' },
    };
  }
  return original.call(this, request, parent, isMain);
};
