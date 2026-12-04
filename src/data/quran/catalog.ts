/** Pure Quran Surah catalog & reciter URL/name metadata (safe for Node/Jest without asset loading). */
import meta from './meta.json';

export interface SurahMeta {
  n: number;
  start: number;
  ayas: number;
  order: number;
  name: string;
  type: 'مكية' | 'مدنية';
}

export const SURAHS = meta.sura as SurahMeta[];
export const QURAN_SOURCE = meta.source;

export function surah(n: number): SurahMeta {
  return SURAHS[Math.max(1, Math.min(114, n)) - 1];
}

export const RECITERS = [
  { id: 'Alafasy_128kbps', name: 'مشاري راشد العفاسي' },
  { id: 'Husary_128kbps', name: 'محمود خليل الحصري' },
  { id: 'Minshawy_Murattal_128kbps', name: 'محمد صديق المنشاوي (مرتّل)' },
  { id: 'Abdul_Basit_Murattal_192kbps', name: 'عبد الباسط عبد الصمد (مرتّل)' },
  { id: 'Abdurrahmaan_As-Sudais_192kbps', name: 'عبد الرحمن السديس' },
  { id: 'Saood_ash-Shuraym_128kbps', name: 'سعود الشريم' },
  { id: 'MaherAlMuaiqly128kbps', name: 'ماهر المعيقلي' },
  { id: 'Ghamadi_40kbps', name: 'سعد الغامدي' },
] as const;

export function reciterName(id: string): string {
  return RECITERS.find((r) => r.id === id)?.name ?? RECITERS[0].name;
}

const RECITER_SHORT: Record<string, string> = {
  Alafasy_128kbps: 'العفاسي',
  Husary_128kbps: 'الحصري',
  Minshawy_Murattal_128kbps: 'المنشاوي',
  Abdul_Basit_Murattal_192kbps: 'عبد الباسط',
  'Abdurrahmaan_As-Sudais_192kbps': 'السديس',
  'Saood_ash-Shuraym_128kbps': 'الشريم',
  MaherAlMuaiqly128kbps: 'المعيقلي',
  Ghamadi_40kbps: 'الغامدي',
};

export function reciterShortName(id: string): string {
  return RECITER_SHORT[id] ?? reciterName(id);
}

const CDN = process.env.EXPO_PUBLIC_RECITATION_CDN ?? 'https://everyayah.com/data';
const pad = (n: number) => String(n).padStart(3, '0');

/** «جودة الصوت: توفير» — lower-bitrate folders that exist on the CDN (verified). */
const LOW: Record<string, string> = {
  Alafasy_128kbps: 'Alafasy_64kbps',
  Husary_128kbps: 'Husary_64kbps',
  Abdul_Basit_Murattal_192kbps: 'Abdul_Basit_Murattal_64kbps',
  'Abdurrahmaan_As-Sudais_192kbps': 'Abdurrahmaan_As-Sudais_64kbps',
  'Saood_ash-Shuraym_128kbps': 'Saood_ash-Shuraym_64kbps',
};

export function reciterFolder(reciter: string, quality: string): string {
  return quality === 'توفير' ? (LOW[reciter] ?? reciter) : reciter;
}

export function ayahAudioUrl(reciter: string, s: number, a: number, quality = 'عالية'): string {
  return `${CDN}/${reciterFolder(reciter, quality)}/${pad(s)}${pad(a)}.mp3`;
}

/** Approximate size of one ayah file for the download quota display (≈ 60 KB at 128 kbps). */
export const AYAH_MB = 0.06;
