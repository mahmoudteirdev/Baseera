/**
 * Offline Quran Search Engine (البحث الفوري في المصحف الشريف بدون إنترنت).
 * Normalizes Uthmani script (tashkeel, dagger alef, alef wasla, hamza forms, waaw+alef),
 * supports quick jump (Surah:Ayah, Page 1-604, Juz 1-30), and full-text search across 6,236 ayahs.
 */
import { QURAN_PAGES, SURAHS, getPageForAyah, juzName, surah, toArabicDigits } from '@/data/quran';

export interface QuranSearchHit {
  surah: number;
  ayah: number;
  surahName: string;
  page: number;
  text: string;
}

export type QuickJumpTarget =
  | { kind: 'ayah'; surah: number; ayah: number; label: string }
  | { kind: 'page'; surah: number; ayah: number; page: number; label: string }
  | { kind: 'juz'; surah: number; ayah: number; juz: number; label: string };

export const QURAN_QUICK_PICKS: { label: string; surah: number; ayah: number }[] = [
  { label: 'آية الكرسي', surah: 2, ayah: 255 },
  { label: 'أواخر البقرة', surah: 2, ayah: 285 },
  { label: 'الكهف', surah: 18, ayah: 1 },
  { label: 'يس', surah: 36, ayah: 1 },
  { label: 'الملك', surah: 67, ayah: 1 },
];

const EASTERN_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

export function toLatinDigits(s: string): string {
  return s.replace(/[٠-٩]/g, (d) => EASTERN_DIGITS[d] ?? d);
}

/** Normalize standard Arabic or Uthmani script into plain searchable letters. */
export function normalizeArabicQuran(input: string, daggerAlefMode: 'strip' | 'alef' = 'strip'): string {
  let s = toLatinDigits(input).trim();
  if (daggerAlefMode === 'alef') {
    // Handle Uthmani spellings like ٱلصَّلَوٰةَ -> الصلاة and ٱلْكِتَٰبُ -> الكتاب
    s = s.replace(/\u0648[\u064B-\u065F]*\u0670/g, 'ا').replace(/\u0670/g, 'ا');
  } else {
    s = s.replace(/\u0670/g, '');
  }
  return s
    .replace(/[\u064B-\u065F\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Parse quick navigation queries like `2:255`, `ص 50`, `صفحة 50`, or `جزء 30`. */
export function parseQuickJump(rawQuery: string): QuickJumpTarget | null {
  const q = toLatinDigits(rawQuery).trim();
  if (!q) return null;

  // Match Surah:Ayah (e.g. "2:255" or "18:10")
  const refMatch = /^(\d{1,3})\s*[:/\-]\s*(\d{1,3})$/.exec(q);
  if (refMatch) {
    const sNum = Number(refMatch[1]);
    const aNum = Number(refMatch[2]);
    if (sNum >= 1 && sNum <= 114) {
      const sMeta = surah(sNum);
      if (aNum >= 1 && aNum <= sMeta.ayas) {
        return {
          kind: 'ayah',
          surah: sNum,
          ayah: aNum,
          label: `الانتقال إلى سورة ${sMeta.name} · الآية ${toArabicDigits(aNum)}`,
        };
      }
    }
  }

  // Match Page number (e.g. "ص 255" or "صفحة 255")
  const pageMatch = /^(?:ص|صفحة|صفحه|p)\s*(\d{1,3})$/i.exec(q);
  if (pageMatch) {
    const pNum = Number(pageMatch[1]);
    if (pNum >= 1 && pNum <= QURAN_PAGES.length) {
      const entry = QURAN_PAGES[pNum - 1];
      const sMeta = surah(entry.s);
      return {
        kind: 'page',
        surah: entry.s,
        ayah: entry.a,
        page: pNum,
        label: `صفحة ${toArabicDigits(pNum)} · سورة ${sMeta.name}`,
      };
    }
  }

  // Match Juz number (e.g. "جزء 30" or "الجزء 30")
  const juzMatch = /^(?:الجزء|جزء|ج)\s*(\d{1,2})$/.exec(q);
  if (juzMatch) {
    const jNum = Number(juzMatch[1]);
    if (jNum >= 1 && jNum <= 30) {
      const entry = QURAN_PAGES.find((p) => p.j === jNum);
      if (entry) {
        const sMeta = surah(entry.s);
        return {
          kind: 'juz',
          surah: entry.s,
          ayah: entry.a,
          juz: jNum,
          label: `${juzName(jNum)} · يبدأ من سورة ${sMeta.name}`,
        };
      }
    }
  }

  return null;
}

interface IndexedAyah {
  surah: number;
  ayah: number;
  surahName: string;
  plain: string;
  alef: string;
  text: string;
}

let cachedSourceRef: string[] | null = null;
let cachedIndex: IndexedAyah[] = [];

function getIndexedAyahs(allText: string[]): IndexedAyah[] {
  if (cachedSourceRef === allText && cachedIndex.length > 0) return cachedIndex;
  const out: IndexedAyah[] = new Array(allText.length);
  let k = 0;
  for (const s of SURAHS) {
    for (let a = 1; a <= s.ayas; a++) {
      const text = allText[s.start + a - 1] ?? '';
      out[k++] = {
        surah: s.n,
        ayah: a,
        surahName: s.name,
        plain: normalizeArabicQuran(text, 'strip'),
        alef: normalizeArabicQuran(text, 'alef'),
        text,
      };
    }
  }
  cachedSourceRef = allText;
  cachedIndex = out;
  return out;
}

/**
 * Search across all 6,236 ayahs (or inside one surah if `options.surah` is given).
 * Matches multi-word queries or substrings regardless of diacritics and Uthmani dagger alef.
 */
export function searchQuranAyahs(
  allText: string[],
  rawQuery: string,
  options: { surah?: number; limit?: number } = {},
): QuranSearchHit[] {
  const norm = normalizeArabicQuran(rawQuery, 'strip');
  const normAlef = normalizeArabicQuran(rawQuery, 'alef');
  if (!norm && !normAlef) return [];

  const limit = options.limit ?? 40;
  const indexed = getIndexedAyahs(allText);
  const hits: QuranSearchHit[] = [];

  for (let i = 0; i < indexed.length; i++) {
    const item = indexed[i];
    if (options.surah && item.surah !== options.surah) continue;

    if (
      item.plain.includes(norm) ||
      item.alef.includes(norm) ||
      item.plain.includes(normAlef) ||
      item.alef.includes(normAlef)
    ) {
      hits.push({
        surah: item.surah,
        ayah: item.ayah,
        surahName: item.surahName,
        page: getPageForAyah(item.surah, item.ayah),
        text: item.text,
      });
      if (hits.length >= limit) break;
    }
  }
  return hits;
}
