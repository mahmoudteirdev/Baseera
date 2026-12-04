/**
 * Offline downloads (HANDOFF §7 «عدم الاتصال: المحتوى المنزَّل فقط»). Native only — files live in
 * the app's document directory; on the web the browser cache is not under our control, so the
 * UI explains that downloads are available in the mobile app.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import {
  ayahAudioUrl,
  RECITERS,
  reciterName,
  reciterShortName,
  surah,
} from '@/data/quran/catalog';
import {
  getJuzAyahs,
  getJuzCoverageForSurah,
  juzName,
  toArabicDigits,
} from '@/data/quran/pages';
import { DOWNLOAD_QUOTA_MAP, DOWNLOAD_QUOTA_MB, type DownloadQuotaLabel } from '@/data/structural';
import type { Track } from '@/services/audio';
import { useApp, type Download } from '@/state/app-store';
import type { LibraryItem } from '@/state/content-store';

import { isOnWifi } from './network';

export const downloadsSupported = Platform.OS !== 'web';

export type DownloadError = 'web' | 'wifi-only' | 'quota' | 'network' | 'cancelled';
export const DOWNLOAD_ERRORS: Record<DownloadError, string> = {
  web: 'التنزيل للاستماع بلا اتصال متاح في تطبيق الجوال.',
  'wifi-only': 'التنزيل مضبوط على الواي فاي فقط. اتصل بشبكة واي فاي أو غيّر الإعداد.',
  quota: `تجاوزت مساحة التنزيلات (${DOWNLOAD_QUOTA_MB} MB). يمكنك زيادتها من الإعدادات أو حذف بعض التنزيلات.`,
  network: 'تعذّر التنزيل. تحقّق من الاتصال ثم أعد المحاولة.',
  cancelled: 'تم إلغاء التنزيل.',
};

export interface DownloadSignal {
  cancelled: boolean;
}

export function usedMb(): number {
  return Math.round(useApp.getState().downloads.reduce((a, d) => a + d.mb, 0) * 10) / 10;
}

export function activeDownloadQuotaMb(): number {
  const label = useApp.getState().setting('dlQuota') as DownloadQuotaLabel;
  return DOWNLOAD_QUOTA_MAP[label] ?? Number.POSITIVE_INFINITY;
}

export function downloadErrorMessage(err: DownloadError): string {
  if (err !== 'quota') return DOWNLOAD_ERRORS[err];
  const cap = activeDownloadQuotaMb();
  const label = Number.isFinite(cap) ? `${cap} MB` : 'المتاحة';
  return `تجاوزت مساحة التنزيلات المحددة (${label}). يمكنك رفعها إلى «بلا حد» من الإعدادات أو حذف بعض التنزيلات.`;
}

async function preflight(estimateMb: number): Promise<DownloadError | null> {
  if (!downloadsSupported) return 'web';
  if (useApp.getState().setting('wifi') && !(await isOnWifi())) return 'wifi-only';
  const quota = activeDownloadQuotaMb();
  if (Number.isFinite(quota) && usedMb() + estimateMb > quota) return 'quota';
  return null;
}

function surahDir(reciter: string, n: number): Directory {
  return new Directory(Paths.document, 'audio', reciter, String(n));
}

function ayahFileName(s: number, a: number): string {
  return `${String(s).padStart(3, '0')}${String(a).padStart(3, '0')}.mp3`;
}

export function surahDownloadId(reciter: string, n: number) {
  return `q:${reciter}:${n}`;
}

export function juzDownloadId(reciter: string, juz: number) {
  return `j:${reciter}:${juz}`;
}

/** Check if a downloaded Surah OR downloaded Juz covers `(reciter, s, a)` offline. */
export function localAyahUri(reciter: string, s: number, a: number): string | null {
  if (!downloadsSupported) return null;
  const f = new File(surahDir(reciter, s), ayahFileName(s, a));
  return f.exists ? f.uri : null;
}

export interface AyahRange {
  from: number;
  to: number;
}

export interface SurahOfflineCoverage {
  reciterId: string;
  complete: boolean;
  juzList: number[];
  ranges: AyahRange[];
}

function mergeRanges(ranges: AyahRange[]): AyahRange[] {
  if (ranges.length <= 1) return ranges;
  const sorted = [...ranges].sort((a, b) => a.from - b.from || a.to - b.to);
  const out: AyahRange[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const prev = out[out.length - 1];
    const cur = sorted[i];
    if (cur.from <= prev.to + 1) {
      prev.to = Math.max(prev.to, cur.to);
    } else {
      out.push({ ...cur });
    }
  }
  return out;
}

function sortByReciterOrder(ids: Iterable<string>): string[] {
  const rank = new Map<string, number>(RECITERS.map((r, i) => [r.id, i]));
  return [...ids].sort((a, b) => (rank.get(a) ?? 999) - (rank.get(b) ?? 999));
}

/** List all reciter IDs downloaded for a given Juz (`1..30`). */
export function downloadedRecitersForJuz(downloads: Download[], juz: number): string[] {
  const found = new Set<string>();
  const suffix = `:${juz}`;
  for (const d of downloads) {
    if (d.id.startsWith('j:') && d.id.endsWith(suffix)) {
      const recId = d.id.slice(2, d.id.length - suffix.length);
      if (recId) found.add(recId);
    }
  }
  return sortByReciterOrder(found);
}

/**
 * List all reciters having offline coverage for `surahNum` (either complete Surah download
 * or partial/full coverage through one or more downloaded Juzs).
 */
export function downloadedRecitersForSurah(downloads: Download[], surahNum: number): SurahOfflineCoverage[] {
  const sMeta = surah(surahNum);
  const juzCovMap = new Map<number, { fromAyah: number; toAyah: number }>();
  for (const cov of getJuzCoverageForSurah(surahNum)) {
    juzCovMap.set(cov.juz, { fromAyah: cov.fromAyah, toAyah: cov.toAyah });
  }

  const byReciter = new Map<string, { complete: boolean; juzSet: Set<number>; ranges: AyahRange[] }>();
  const ensure = (recId: string) => {
    let entry = byReciter.get(recId);
    if (!entry) {
      entry = { complete: false, juzSet: new Set<number>(), ranges: [] };
      byReciter.set(recId, entry);
    }
    return entry;
  };

  const qSuffix = `:${surahNum}`;
  for (const d of downloads) {
    if (d.id.startsWith('q:') && d.id.endsWith(qSuffix)) {
      const recId = d.id.slice(2, d.id.length - qSuffix.length);
      if (!recId) continue;
      const entry = ensure(recId);
      entry.complete = true;
      entry.ranges.push({ from: 1, to: sMeta.ayas });
    } else if (d.id.startsWith('j:')) {
      const parts = d.id.split(':');
      if (parts.length !== 3) continue;
      const recId = parts[1];
      const juzNum = Number(parts[2]);
      const cov = juzCovMap.get(juzNum);
      if (!cov || !recId) continue;
      const entry = ensure(recId);
      entry.juzSet.add(juzNum);
      entry.ranges.push({ from: cov.fromAyah, to: cov.toAyah });
    }
  }

  return sortByReciterOrder(byReciter.keys()).map((reciterId) => {
    const entry = byReciter.get(reciterId)!;
    const ranges = mergeRanges(entry.ranges);
    const complete =
      entry.complete || (ranges.length === 1 && ranges[0].from === 1 && ranges[0].to >= sMeta.ayas);
    return {
      reciterId,
      complete,
      juzList: [...entry.juzSet].sort((a, b) => a - b),
      ranges,
    };
  });
}

/** Human-readable Arabic label of downloaded reciter(s) for Surah/Juz cards. */
export function formatDownloadedReciters(reciterIds: string[], shortWhenMultiple = true): string {
  if (!reciterIds.length) return '';
  if (reciterIds.length === 1) return reciterName(reciterIds[0]);
  return reciterIds.map((id) => (shortWhenMultiple ? reciterShortName(id) : reciterName(id))).join('، ');
}

/** Format offline ayah coverage ranges, e.g. `١–١٤١`. */
export function formatAyahRanges(ranges: AyahRange[]): string {
  return ranges
    .map((rng) => `${toArabicDigits(rng.from)}–${toArabicDigits(rng.to)}`)
    .join('، ');
}

/** Build a continuous multi-Surah Track queue for all ayahs of Juz `1..30`. */
export function buildJuzTracks(reciterId: string, juz: number, quality = 'عالية'): Track[] {
  const recName = reciterName(reciterId);
  const album = juzName(juz);
  const surahNames = new Map<number, string>();
  return getJuzAyahs(juz).map((ref) => {
    let sName = surahNames.get(ref.s);
    if (!sName) {
      sName = surah(ref.s).name;
      surahNames.set(ref.s, sName);
    }
    return {
      id: `ayah:${ref.s}:${ref.a}`,
      title: `سورة ${sName} · الآية ${ref.a}`,
      artist: recName,
      album,
      artworkUrl: 'https://images.unsplash.com/photo-1609599006353-e629aaabfeae?auto=format&fit=crop&w=600&q=80',
      uri: localAyahUri(reciterId, ref.s, ref.a) ?? ayahAudioUrl(reciterId, ref.s, ref.a, quality),
      meta: { surah: ref.s, ayah: ref.a, juz },
    };
  });
}

/** Download any list of `{ s, a }` verses cleanly at High Quality (`عالية`) with cancellation. */
async function downloadAyahBatch(
  reciter: string,
  ayahs: { s: number; a: number }[],
  onProgress?: (done: number, total: number) => void,
  signal?: DownloadSignal,
): Promise<{ ok: true; mb: number } | { ok: false; error: DownloadError }> {
  const pre = await preflight(ayahs.length * 0.08);
  if (pre) return { ok: false, error: pre };
  try {
    let bytes = 0;
    const dirsCreated = new Set<number>();
    for (let i = 0; i < ayahs.length; i++) {
      if (signal?.cancelled) return { ok: false, error: 'cancelled' };
      const { s, a } = ayahs[i];
      const dir = surahDir(reciter, s);
      if (!dirsCreated.has(s)) {
        dir.create({ intermediates: true, idempotent: true });
        dirsCreated.add(s);
      }
      let f = new File(dir, ayahFileName(s, a));
      if (!f.exists || f.size === 0) {
        f = await File.downloadFileAsync(ayahAudioUrl(reciter, s, a, 'عالية'), f);
      }
      bytes += f.size;
      onProgress?.(i + 1, ayahs.length);
    }
    return { ok: true, mb: Math.max(0.1, Math.round((bytes / 1e6) * 10) / 10) };
  } catch {
    return { ok: false, error: 'network' };
  }
}

export async function downloadSurah(
  reciter: string,
  n: number,
  onProgress?: (done: number, total: number) => void,
  signal?: DownloadSignal,
): Promise<{ ok: true } | { ok: false; error: DownloadError }> {
  const s = surah(n);
  const ayahs = Array.from({ length: s.ayas }, (_, i) => ({ s: n, a: i + 1 }));
  const res = await downloadAyahBatch(reciter, ayahs, onProgress, signal);
  if (!res.ok) return res;
  const d: Omit<Download, 'at'> = {
    id: surahDownloadId(reciter, n),
    name: `سورة ${s.name} · ${reciterName(reciter)}`,
    kind: 'سورة',
    mb: res.mb,
    uri: surahDir(reciter, n).uri,
  };
  const st = useApp.getState();
  if (!st.downloads.some((x) => x.id === d.id)) st.toggleDownload(d);
  return { ok: true };
}

export async function downloadJuz(
  reciter: string,
  juz: number,
  onProgress?: (done: number, total: number) => void,
  signal?: DownloadSignal,
): Promise<{ ok: true } | { ok: false; error: DownloadError }> {
  const ayahs = getJuzAyahs(juz);
  if (!ayahs.length) return { ok: false, error: 'network' };
  const res = await downloadAyahBatch(reciter, ayahs, onProgress, signal);
  if (!res.ok) return res;
  const d: Omit<Download, 'at'> = {
    id: juzDownloadId(reciter, juz),
    name: `${juzName(juz)} · ${reciterName(reciter)}`,
    kind: 'جزء',
    mb: res.mb,
    uri: new Directory(Paths.document, 'audio', reciter).uri,
  };
  const st = useApp.getState();
  if (!st.downloads.some((x) => x.id === d.id)) st.toggleDownload(d);
  return { ok: true };
}

/** Generic single-file download (library books / recordings). */
export async function downloadFile(
  id: string,
  url: string,
  name: string,
  kind: Download['kind'],
  estimateMb: number,
): Promise<{ ok: true } | { ok: false; error: DownloadError }> {
  const pre = await preflight(estimateMb);
  if (pre) return { ok: false, error: pre };
  try {
    const dir = new Directory(Paths.document, 'library');
    dir.create({ intermediates: true, idempotent: true });
    const f = await File.downloadFileAsync(url, new File(dir, id.replace(/[^a-z0-9_-]/gi, '_')));
    useApp.getState().toggleDownload({ id, name, kind, mb: Math.round((f.size / 1e6) * 10) / 10, uri: f.uri });
    return { ok: true };
  } catch {
    return { ok: false, error: 'network' };
  }
}

/** Check download constraints (platform, wifi-only, quota). */
export async function checkDownloadPreflight(estimateMb: number, ignoreWifi = false): Promise<DownloadError | null> {
  if (!downloadsSupported) return 'web';
  if (!ignoreWifi && useApp.getState().setting('wifi') && !(await isOnWifi())) return 'wifi-only';
  const quota = activeDownloadQuotaMb();
  if (Number.isFinite(quota) && usedMb() + estimateMb > quota) return 'quota';
  return null;
}

/** Save a complete book JSON permanently in `Paths.document/books` and record it in `downloads`. */
export async function saveOfflineBook(item: LibraryItem): Promise<{ ok: true } | { ok: false; error: DownloadError }> {
  const payload = JSON.stringify(item);
  const estMb = Math.max(0.1, Math.round((payload.length / 1e6) * 10) / 10);
  const pre = await checkDownloadPreflight(item.size_mb ?? estMb, true);
  if (pre) return { ok: false, error: pre };
  try {
    const dir = new Directory(Paths.document, 'books');
    dir.create({ intermediates: true, idempotent: true });
    const safeName = `${item.id.replace(/[^a-z0-9_-]/gi, '_')}.json`;
    const file = new File(dir, safeName);
    await file.write(payload);
    const mb = Math.max(0.1, Math.round(((file.size || payload.length) / 1e6) * 10) / 10);
    const dlId = `b:${item.id}`;
    const st = useApp.getState();
    if (!st.downloads.some((x) => x.id === dlId)) {
      st.toggleDownload({ id: dlId, name: item.title, kind: 'كتاب', mb, uri: file.uri });
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'network' };
  }
}

/** Read a downloaded book JSON from `Paths.document/books`. */
export async function readOfflineBook(id: string): Promise<LibraryItem | null> {
  if (!downloadsSupported) return null;
  try {
    const safeName = `${id.replace(/[^a-z0-9_-]/gi, '_')}.json`;
    const file = new File(new Directory(Paths.document, 'books'), safeName);
    if (!file.exists) return null;
    const text = await file.text();
    return JSON.parse(text) as LibraryItem;
  } catch {
    return null;
  }
}

/** Collect all `(s, a)` keys still protected by remaining Quran downloads for a reciter. */
function protectedAyahKeys(reciter: string, excludeId: string): Set<string> {
  const keep = new Set<string>();
  const remaining = useApp.getState().downloads.filter((x) => x.id !== excludeId);
  for (const x of remaining) {
    if (x.id.startsWith(`q:${reciter}:`)) {
      const sNum = Number(x.id.split(':')[2]);
      const meta = surah(sNum);
      for (let a = 1; a <= meta.ayas; a++) keep.add(`${sNum}:${a}`);
    } else if (x.id.startsWith(`j:${reciter}:`)) {
      const jNum = Number(x.id.split(':')[2]);
      for (const ref of getJuzAyahs(jNum)) keep.add(`${ref.s}:${ref.a}`);
    }
  }
  return keep;
}

export function deleteDownload(id: string) {
  const d = useApp.getState().downloads.find((x) => x.id === id);
  if (downloadsSupported && d) {
    try {
      if (d.kind === 'سورة') {
        const parts = id.split(':');
        const reciter = parts[1];
        const sNum = Number(parts[2]);
        const keep = protectedAyahKeys(reciter, id);
        const sMeta = surah(sNum);
        let keptAny = false;
        for (let a = 1; a <= sMeta.ayas; a++) {
          if (keep.has(`${sNum}:${a}`)) {
            keptAny = true;
          } else {
            const f = new File(surahDir(reciter, sNum), ayahFileName(sNum, a));
            if (f.exists) f.delete();
          }
        }
        if (!keptAny && d.uri) {
          new Directory(d.uri).delete();
        }
      } else if (d.kind === 'جزء') {
        const parts = id.split(':');
        const reciter = parts[1];
        const jNum = Number(parts[2]);
        const keep = protectedAyahKeys(reciter, id);
        for (const ref of getJuzAyahs(jNum)) {
          if (!keep.has(`${ref.s}:${ref.a}`)) {
            const f = new File(surahDir(reciter, ref.s), ayahFileName(ref.s, ref.a));
            if (f.exists) f.delete();
          }
        }
      } else if (d.uri) {
        new File(d.uri).delete();
      }
    } catch {
      // already gone
    }
  }
  useApp.getState().removeDownload(id);
}
