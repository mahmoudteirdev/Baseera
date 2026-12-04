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
