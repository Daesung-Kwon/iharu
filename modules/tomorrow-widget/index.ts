import { requireOptionalNativeModule } from 'expo-modules-core';

type TomorrowWidgetNative = {
  writeSnapshot(json: string): void | Promise<void>;
};

/** No-op when the native module is not linked (tests, web). */
export async function writeTomorrowWidgetSnapshot(json: string): Promise<void> {
  const native = requireOptionalNativeModule<TomorrowWidgetNative>('TomorrowWidget');
  if (!native) return;
  await native.writeSnapshot(json);
}
