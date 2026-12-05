/**
 * TypeScript bridge to the native Android `AdhanAlarm` module (ForegroundService + AlarmManager).
 * Keeps prayer Adhan playing uninterrupted across notification shade pull-downs and screen locks,
 * with a persistent «إيقاف الأذان» notification button. Gracefully no-ops on web/iOS/Expo Go.
 */
import { NativeModules, Platform } from 'react-native';

export interface ScheduledAdhanAlarm {
  triggerAtMs: number;
  soundName: string;
  title: string;
  body: string;
}

interface NativeAdhanModule {
  scheduleAlarms(alarmsJson: string): Promise<boolean>;
  cancelAllAlarms(): Promise<boolean>;
  stopAdhan(): Promise<boolean>;
  testAdhan(soundName: string, title: string, body: string): Promise<boolean>;
  isAdhanPlaying(): Promise<boolean>;
  canScheduleExactAlarms(): Promise<boolean>;
  getConstants?: () => { resUris?: Record<string, string> };
  resUris?: Record<string, string>;
}

const nativeAdhan: NativeAdhanModule | undefined =
  Platform.OS === 'android' ? (NativeModules.AdhanAlarm as NativeAdhanModule | undefined) : undefined;

export function isAdhanAlarmAvailable(): boolean {
  return Boolean(nativeAdhan?.scheduleAlarms);
}

export async function scheduleNativeAdhanAlarms(alarms: ScheduledAdhanAlarm[]): Promise<boolean> {
  if (!nativeAdhan?.scheduleAlarms) return false;
  try {
    return await nativeAdhan.scheduleAlarms(JSON.stringify(alarms));
  } catch {
    return false;
  }
}

export async function cancelNativeAdhanAlarms(): Promise<void> {
  if (!nativeAdhan?.cancelAllAlarms) return;
  try {
    await nativeAdhan.cancelAllAlarms();
  } catch {}
}

export async function stopNativeAdhan(): Promise<void> {
  if (!nativeAdhan?.stopAdhan) return;
  try {
    await nativeAdhan.stopAdhan();
  } catch {}
}

export async function testNativeAdhan(soundName: string, title: string, body: string): Promise<boolean> {
  if (!nativeAdhan?.testAdhan) return false;
  try {
    return await nativeAdhan.testAdhan(soundName, title, body);
  } catch {
    return false;
  }
}

export async function isNativeAdhanPlaying(): Promise<boolean> {
  if (!nativeAdhan?.isAdhanPlaying) return false;
  try {
    return await nativeAdhan.isAdhanPlaying();
  } catch {
    return false;
  }
}

/**
 * Resolve the canonical `android.resource://<pkg>/<intResId>` URI for a bundled Adhan raw MP3.
 * Uses static native R.raw.* IDs exposed via module constants so Media3 never hits resource stripping or name-lookup issues.
 * Returns null on non-Android platforms or when running without the custom dev/release build (e.g. Expo Go).
 */
export function getNativeAdhanUri(soundName: string): string | null {
  if (Platform.OS !== 'android' || !nativeAdhan) return null;
  const cleanName = soundName.replace(/\.mp3$/i, '');
  try {
    const resUris = nativeAdhan.getConstants?.()?.resUris ?? nativeAdhan.resUris;
    const uri = resUris?.[cleanName];
    return typeof uri === 'string' && uri.length > 0 ? uri : null;
  } catch {
    return null;
  }
}
