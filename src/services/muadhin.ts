/**
 * خدمة المؤذنين وصوت الأذان لمواقيت الصلاة — تطبيق بصيرة.
 * على أندرويد يُشغَّل الصوت مباشرة من `res/raw` دون تكراره في أصول Metro لتقليل حجم الـ APK.
 */
import { Platform } from 'react-native';

import { getNativeAdhanUri } from './adhanAlarm';
import { MUADHIN_BUNDLED_ASSETS } from './muadhinAssets';

export interface MuadhinInfo {
  id: string;
  name: string;
  place: string;
  audioUrl: string;
  /** Bundled local MP3 module on iOS/Web (undefined on Android where res/raw is used directly). */
  localAsset?: number;
  soundName: string;
  isFajrOnly?: boolean;
}

export const MUADHINS: MuadhinInfo[] = [
  {
    id: 'makkah',
    name: 'الشيخ علي أحمد ملا',
    place: 'المسجد الحرام بمكة المكرمة (شيخ مؤذني الحرم)',
    audioUrl: 'https://raw.githubusercontent.com/abodehq/Athan-MP3/master/Sounds/Athan%20Makkah.mp3',
    localAsset: MUADHIN_BUNDLED_ASSETS.makkah,
    soundName: 'adhan_makkah',
  },
  {
    id: 'abdulbasit',
    name: 'الشيخ عبد الباسط عبد الصمد رحمه الله',
    place: 'الأذان المصري الخاشع',
    audioUrl: 'https://raw.githubusercontent.com/abodehq/Athan-MP3/master/Sounds/Athan%20Abed%20Albase6.mp3',
    localAsset: MUADHIN_BUNDLED_ASSETS.abdulbasit,
    soundName: 'adhan_abdulbasit',
  },
  {
    id: 'alafasy',
    name: 'الشيخ مشاري راشد العفاسي',
    place: 'أذان الكويت',
    audioUrl: 'https://raw.githubusercontent.com/abodehq/Athan-MP3/master/Sounds/Athan%20Mishary%20Alafasi.mp3',
    localAsset: MUADHIN_BUNDLED_ASSETS.alafasy,
    soundName: 'adhan_alafasy',
  },
  {
    id: 'qatami',
    name: 'الشيخ ناصر القطامي',
    place: 'أذان الرياض',
    audioUrl: 'https://raw.githubusercontent.com/abodehq/Athan-MP3/master/Sounds/Athan%20Nasser%20Alqatami.mp3',
    localAsset: MUADHIN_BUNDLED_ASSETS.qatami,
    soundName: 'adhan_qatami',
  },
  {
    id: 'fajr',
    name: 'أذان الفجر (الصلاة خير من النوم)',
    place: 'أذان الفجر بمقام الحجاز · الشيخ مشاري العفاسي',
    audioUrl: 'https://archive.org/download/adhan-call-to-prayer-mishary-rashid-alafasy-fajr-maqam-hijaz-hd-320-kbps-1/Adhan%20(Call%20to%20prayer)%20_%20Mishary%20Rashid%20Alafasy%20_%20Fajr%20_%20Maqam%20Hijaz%20%E1%B4%B4%E1%B4%B0%20(320%20kbps)%20(1).mp3',
    localAsset: MUADHIN_BUNDLED_ASSETS.fajr,
    soundName: 'adhan_fajr',
    isFajrOnly: true,
  },
  {
    id: 'zahrani',
    name: 'الشيخ منصور الزهراني',
    place: 'الأذان المكي والنجدي',
    audioUrl: 'https://raw.githubusercontent.com/abodehq/Athan-MP3/master/Sounds/Athan%20Mansoor%20Az-Zahrani.mp3',
    localAsset: MUADHIN_BUNDLED_ASSETS.zahrani,
    soundName: 'adhan_zahrani',
  },
];

export const DEFAULT_MUADHIN = MUADHINS[0];

/** Resolve offline Track `{ uri, source }` cleanly per platform (`res/raw` numeric URI on Android, online URL fallback in Expo Go). */
export function muadhinTrackSource(m: MuadhinInfo): { uri: string; source?: number } {
  if (Platform.OS === 'android') {
    return { uri: getNativeAdhanUri(m.soundName) ?? m.audioUrl };
  }
  return { uri: m.audioUrl, source: m.localAsset };
}

export function getMuadhinInfo(idOrName?: string | null): MuadhinInfo {
  if (!idOrName) return DEFAULT_MUADHIN;
  const q = idOrName.trim().toLowerCase();
  return (
    MUADHINS.find(
      (m) =>
        m.id.toLowerCase() === q ||
        m.name.toLowerCase() === q ||
        m.name.includes(idOrName) ||
        idOrName.includes(m.name),
    ) ?? DEFAULT_MUADHIN
  );
}
