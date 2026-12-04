/**
 * Offline downloads (HANDOFF §7 «عدم الاتصال: المحتوى المنزَّل فقط»). Native only — files live in
 * the app's document directory; on the web the browser cache is not under our control, so the
 * UI explains that downloads are available in the mobile app.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { ayahAudioUrl, getJuzAyahs, juzName, reciterName, surah } from '@/data/quran';
import { DOWNLOAD_QUOTA_MAP, DOWNLOAD_QUOTA_MB, type DownloadQuotaLabel } from '@/data/structural';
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
