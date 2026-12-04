/**
/**
 * بيانات وتقسيم صفحات المصحف الشريف — مصحف المدينة النبوية (٦٠٤ صفحات)
 * متطابقة ١٠٠٪ مع مشروع تنزيل ومجمع الملك فهد لطباعة المصحف الشريف.
 */
import rawPages from './pages.json';
import meta from './meta.json';

export interface PageEntry {
  /** رقم الصفحة (1..604) */
  p: number;
  /** رقم السورة التي تبدأ بها الصفحة (1..114) */
  s: number;
  /** رقم الآية التي تبدأ بها الصفحة */
  a: number;
  /** رقم الجزء (1..30) */
  j: number;
}

export interface SurahPageSegment {
  /** رقم الصفحة في المصحف (1..604) */
  page: number;
  /** رقم الجزء (1..30) */
  juz: number;
  /** أول آية من السورة في هذه الصفحة */
  startAyah: number;
  /** آخر آية من السورة في هذه الصفحة */
  endAyah: number;
  /** هل تبدأ السورة في هذه الصفحة وتحتاج البسملة */
  hasBasmala: boolean;
}

export const QURAN_PAGES: PageEntry[] = rawPages as PageEntry[];

const JUZ_NAMES = [
  'الجزء الأول',
  'الجزء الثاني',
  'الجزء الثالث',
  'الجزء الرابع',
  'الجزء الخامس',
  'الجزء السادس',
  'الجزء السابع',
  'الجزء الثامن',
  'الجزء التاسع',
  'الجزء العاشر',
  'الجزء الحادي عشر',
  'الجزء الثاني عشر',
  'الجزء الثالث عشر',
  'الجزء الرابع عشر',
  'الجزء الخامس عشر',
  'الجزء السادس عشر',
  'الجزء السابع عشر',
  'الجزء الثامن عشر',
  'الجزء التاسع عشر',
  'الجزء العشرون',
  'الجزء الحادي والعشرون',
  'الجزء الثاني والعشرون',
  'الجزء الثالث والعشرون',
  'الجزء الرابع والعشرون',
  'الجزء الخامس والعشرون',
  'الجزء السادس والعشرون',
  'الجزء السابع والعشرون',
  'الجزء الثامن والعشرون',
  'الجزء التاسع والعشرون',
  'الجزء الثلاثون',
];

/** اسم الجزء باللغة العربية */
export function juzName(juz: number): string {
  return JUZ_NAMES[Math.max(1, Math.min(30, juz)) - 1];
}

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

/** تحويل الرقم إلى الأرقام المشرقية العربية (١، ٢، ٣...) */
export function toArabicDigits(n: number | string): string {
  return String(n).replace(/[0-9]/g, (d) => ARABIC_DIGITS[Number(d)]);
}

const TANZIL_BASMALA_RE =
  /^ب[\u064B-\u065F]*س[\u064B-\u065F]*م[\u064B-\u065F]*\s+ٱللَّهِ\s+ٱلرَّحْمَٰنِ\s+ٱلرَّحِيمِ\s*/;

/** Strip Tanzil's inline Basmala prefix on ayah 1 of surahs 2..114 (except 9 At-Tawbah), including shadda variants (بِّسْمِ). */
export function displayAyahText(surahNum: number, ayahNum: number, text: string): string {
  if (ayahNum === 1 && surahNum !== 1 && surahNum !== 9) {
    return text.replace(TANZIL_BASMALA_RE, '').trimStart();
  }
  return text;
}

/** تحديد رقم صفحة المصحف لآية معينة في سورة معينة */
export function getPageForAyah(surah: number, ayah: number): number {
  for (let i = QURAN_PAGES.length - 1; i >= 0; i--) {
    const p = QURAN_PAGES[i];
    if (p.s < surah || (p.s === surah && p.a <= ayah)) {
      return p.p;
    }
  }
  return 1;
}

/** تحديد مقاطع صفحات المصحف لسورة محددة بالكامل */
export function getPagesForSurah(surah: number): SurahPageSegment[] {
  const surahs = meta.sura;
  const sMeta = surahs[Math.max(1, Math.min(114, surah)) - 1];
  const totalAyas = sMeta.ayas;
  const segments: SurahPageSegment[] = [];

  let curAyah = 1;
  while (curAyah <= totalAyas) {
    const pageNum = getPageForAyah(surah, curAyah);
    const pageData = QURAN_PAGES[pageNum - 1];
    const nextPageData = QURAN_PAGES[pageNum];

    let endAyah: number;
    if (nextPageData) {
      if (nextPageData.s === surah) {
        endAyah = nextPageData.a - 1;
      } else {
        endAyah = totalAyas;
      }
    } else {
      endAyah = totalAyas;
    }

    segments.push({
      page: pageNum,
      juz: pageData.j,
      startAyah: curAyah,
      endAyah: Math.min(endAyah, totalAyas),
      hasBasmala: curAyah === 1 && surah !== 9 && surah !== 1,
    });

    curAyah = endAyah + 1;
  }

  return segments;
}

export interface JuzEntry {
  juz: number;
  name: string;
  page: number;
  surah: number;
  surahName: string;
  ayah: number;
}

/** Build the 30-Juz index from Madinah Mushaf page data. */
export function getJuzList(): JuzEntry[] {
  const out: JuzEntry[] = [];
  for (let j = 1; j <= 30; j++) {
    const entry = QURAN_PAGES.find((p) => p.j === j);
    if (!entry) continue;
    const sMeta = meta.sura[Math.max(1, Math.min(114, entry.s)) - 1];
    out.push({
      juz: j,
      name: juzName(j),
      page: entry.p,
      surah: entry.s,
      surahName: sMeta?.name ?? '',
      ayah: entry.a,
    });
  }
  return out;
}

export interface JuzAyahRef {
  s: number;
  a: number;
}

/** Enumerate all `{ s, a }` verses belonging to a given Juz (1..30) from Madinah Mushaf bounds. */
export function getJuzAyahs(juz: number): JuzAyahRef[] {
  const j = Math.max(1, Math.min(30, juz));
  const startPage = QURAN_PAGES.find((p) => p.j === j);
  if (!startPage) return [];
  const nextPage = j < 30 ? QURAN_PAGES.find((p) => p.j === j + 1) : undefined;

  const endSurah = nextPage ? (nextPage.a === 1 ? nextPage.s - 1 : nextPage.s) : 114;
  const endSurahMeta = meta.sura[Math.max(1, Math.min(114, endSurah)) - 1];
  const endAyah = nextPage
    ? nextPage.a === 1
      ? endSurahMeta.ayas
      : nextPage.a - 1
    : endSurahMeta.ayas;

  const list: JuzAyahRef[] = [];
  for (let s = startPage.s; s <= endSurah; s++) {
    const sMeta = meta.sura[s - 1];
    if (!sMeta) continue;
    const fromAyah = s === startPage.s ? startPage.a : 1;
    const toAyah = s === endSurah ? Math.min(endAyah, sMeta.ayas) : sMeta.ayas;
    for (let a = fromAyah; a <= toAyah; a++) {
      list.push({ s, a });
    }
  }
  return list;
}

export interface SurahJuzCoverage {
  juz: number;
  fromAyah: number;
  toAyah: number;
}

let surahJuzCache: Map<number, SurahJuzCoverage[]> | null = null;

function buildSurahJuzCache(): Map<number, SurahJuzCoverage[]> {
  if (surahJuzCache) return surahJuzCache;
  const map = new Map<number, SurahJuzCoverage[]>();
  for (let j = 1; j <= 30; j++) {
    const bounds = new Map<number, { fromAyah: number; toAyah: number }>();
    for (const { s, a } of getJuzAyahs(j)) {
      const cur = bounds.get(s);
      if (!cur) bounds.set(s, { fromAyah: a, toAyah: a });
      else {
        if (a < cur.fromAyah) cur.fromAyah = a;
        if (a > cur.toAyah) cur.toAyah = a;
      }
    }
    for (const [s, range] of bounds) {
      const arr = map.get(s) ?? [];
      arr.push({ juz: j, fromAyah: range.fromAyah, toAyah: range.toAyah });
      map.set(s, arr);
    }
  }
  surahJuzCache = map;
  return map;
}

/** Return every Juz (with its ayah range) covering any part of `surahNum`. */
export function getJuzCoverageForSurah(surahNum: number): SurahJuzCoverage[] {
  return buildSurahJuzCache().get(surahNum) ?? [];
}
