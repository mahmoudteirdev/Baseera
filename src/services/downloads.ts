/**
 * Offline downloads (HANDOFF §7 «عدم الاتصال: المحتوى المنزَّل فقط»). Native only — files live in
 * the app's document directory; on the web the browser cache is not under our control, so the
 * UI explains that downloads are available in the mobile app.
 */
import { Directory, File, Paths } from 'expo-file-system';
import type { Href } from 'expo-router';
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
import { DOWNLOAD_QUOTA_MAP, type DownloadQuotaLabel } from '@/data/structural';
import type { Track } from '@/services/audio';
import { useApp, type Download } from '@/state/app-store';
import type { LibraryItem } from '@/state/content-store';

import { isOnWifi } from './network';
import { runProtectedDownload } from './backgroundDownloadBridge';

export const downloadsSupported = Platform.OS !== 'web';

export type DownloadError = 'web' | 'wifi-only' | 'quota' | 'network' | 'cancelled';
export const DOWNLOAD_ERRORS: Record<DownloadError, string> = {
  web: 'التنزيل للاستماع بلا اتصال متاح في تطبيق الجوال.',
  'wifi-only': 'التنزيل مضبوط على الواي فاي فقط. اتصل بشبكة واي فاي أو غيّر الإعداد.',
  quota: 'تجاوزت مساحة التنزيلات المحددة. يمكنك زيادتها من الإعدادات أو حذف بعض التنزيلات.',
  network: 'تعذّر التنزيل. تحقّق من الاتصال ثم أعد المحاولة.',
  cancelled: 'تم إلغاء التنزيل.',
};

export interface DownloadSignal {
  cancelled: boolean;
  listeners?: Set<() => void>;
}

const MIN_AUDIO_BYTES = 512;
const AYAH_CONCURRENCY = 3;
const AYAH_MAX_ATTEMPTS = 4;
const AYAH_RETRY_BACKOFF_MS = [600, 1500, 3500];

const RECITER_MB_PER_AYAH: Record<string, number> = {
  Husary_128kbps: 0.53,
  Minshawy_Murattal_128kbps: 0.48,
  Abdul_Basit_Murattal_192kbps: 0.52,
  Alafasy_128kbps: 0.28,
  'Abdurrahmaan_As-Sudais_192kbps': 0.30,
  'Saood_ash-Shuraym_128kbps': 0.22,
  MaherAlMuaiqly128kbps: 0.22,
  Ghamadi_40kbps: 0.08,
};

/** Estimate offline storage needed for a reciter's ayah selection (accounts for slow vs fast reciters). */
export function estimateAudioDownloadMb(reciterId: string, ayahCount: number): number {
  const perAyah = RECITER_MB_PER_AYAH[reciterId] ?? 0.28;
  return Math.max(0.2, Math.round(ayahCount * perAyah * 10) / 10);
}

/** Cancel a running batch download and immediately abort all in-flight HTTP requests. */
export function cancelDownloadSignal(signal: DownloadSignal | null | undefined): void {
  if (!signal || signal.cancelled) return;
  signal.cancelled = true;
  if (signal.listeners) {
    for (const fn of [...signal.listeners]) {
      try {
        fn();
      } catch {}
    }
    signal.listeners.clear();
  }
}

function addCancelListener(signal: DownloadSignal | undefined, fn: () => void): () => void {
  if (!signal) return () => {};
  if (signal.cancelled) {
    fn();
    return () => {};
  }
  if (!signal.listeners) signal.listeners = new Set();
  signal.listeners.add(fn);
  return () => {
    signal.listeners?.delete(fn);
  };
}

export type BatchDownloadResult =
  | { ok: true }
  | {
      ok: false;
      error: DownloadError;
      completed?: number;
      total?: number;
      failedRef?: { s: number; a: number };
    };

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

/** Check if a downloaded Surah OR downloaded Juz covers `(reciter, s, a)` offline (rejects empty/corrupt remnants). */
export function localAyahUri(reciter: string, s: number, a: number): string | null {
  if (!downloadsSupported) return null;
  const f = new File(surahDir(reciter, s), ayahFileName(s, a));
  return f.exists && f.size > MIN_AUDIO_BYTES ? f.uri : null;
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

function waitWithCancel(ms: number, signal?: DownloadSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.cancelled) {
      resolve(false);
      return;
    }
    let settled = false;
    const detach = addCancelListener(signal, () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(false);
    });
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      detach();
      resolve(!signal?.cancelled);
    }, ms);
  });
}

async function downloadAyahWithRetry(
  reciter: string,
  s: number,
  a: number,
  targetFile: File,
  dir: Directory,
  signal?: DownloadSignal,
): Promise<{ ok: true; size: number } | { ok: false; cancelled: boolean }> {
  const name = ayahFileName(s, a);
  const url = ayahAudioUrl(reciter, s, a, 'عالية');

  for (let attempt = 0; attempt < AYAH_MAX_ATTEMPTS; attempt++) {
    if (signal?.cancelled) return { ok: false, cancelled: true };

    const partFile = new File(dir, `${name}.part`);
    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const detach = addCancelListener(signal, () => ac?.abort());

    try {
      let expectedBytes = -1;
      const downloaded = await File.downloadFileAsync(url, partFile, {
        idempotent: true,
        ...(ac ? { signal: ac.signal } : null),
        onProgress: (p) => {
          if (p.totalBytes > 0) expectedBytes = p.totalBytes;
        },
      });

      if (signal?.cancelled) {
        try {
          if (downloaded.exists) downloaded.delete();
        } catch {}
        return { ok: false, cancelled: true };
      }

      if (!downloaded.exists || downloaded.size <= MIN_AUDIO_BYTES) {
        throw new Error('empty_or_small_file');
      }
      if (expectedBytes > 0 && downloaded.size < expectedBytes) {
        throw new Error(`incomplete_${downloaded.size}_of_${expectedBytes}`);
      }

      const finalSize = downloaded.size;
      if (typeof downloaded.move === 'function') {
        await downloaded.move(targetFile, { overwrite: true });
      } else if (typeof targetFile.write === 'function') {
        await targetFile.write(await downloaded.bytes());
        try {
          downloaded.delete();
        } catch {}
      }
      return { ok: true, size: finalSize };
    } catch {
      try {
        if (partFile.exists) partFile.delete();
      } catch {}
      if (signal?.cancelled) return { ok: false, cancelled: true };
      if (attempt < AYAH_MAX_ATTEMPTS - 1) {
        const cont = await waitWithCancel(AYAH_RETRY_BACKOFF_MS[attempt] ?? 3000, signal);
        if (!cont) return { ok: false, cancelled: true };
      }
    } finally {
      detach();
    }
  }

  return { ok: false, cancelled: false };
}

/**
 * Download any list of `{ s, a }` verses at High Quality (`عالية`) using a 3-worker pool,
 * atomic `.part` files with `idempotent: true`, automatic 4x backoff retries, and instant resume.
 */
async function downloadAyahBatch(
  reciter: string,
  ayahs: { s: number; a: number }[],
  onProgress?: (done: number, total: number) => void,
  signal?: DownloadSignal,
): Promise<{ ok: true; mb: number } | Extract<BatchDownloadResult, { ok: false }>> {
  const pre = await preflight(estimateAudioDownloadMb(reciter, ayahs.length));
  if (pre) return { ok: false, error: pre };

  const dirsBySurah = new Map<number, Directory>();
  try {
    for (let i = 0; i < ayahs.length; i++) {
      const { s } = ayahs[i];
      if (!dirsBySurah.has(s)) {
        const d = surahDir(reciter, s);
        d.create({ intermediates: true, idempotent: true });
        dirsBySurah.set(s, d);
      }
    }
  } catch {
    return { ok: false, error: 'network', completed: 0, total: ayahs.length };
  }

  const batchSignal: DownloadSignal = { cancelled: Boolean(signal?.cancelled) };
  const detachExternal = addCancelListener(signal, () => cancelDownloadSignal(batchSignal));

  let cursor = 0;
  let bytes = 0;
  let completed = 0;
  let failedRef: { s: number; a: number } | undefined;
  let stopped = false;

  const runWorker = async () => {
    while (!stopped && !batchSignal.cancelled) {
      const idx = cursor++;
      if (idx >= ayahs.length) break;
      const { s, a } = ayahs[idx];
      const dir = dirsBySurah.get(s)!;
      const targetFile = new File(dir, ayahFileName(s, a));

      if (targetFile.exists && targetFile.size > MIN_AUDIO_BYTES) {
        bytes += targetFile.size;
        completed++;
        onProgress?.(completed, ayahs.length);
        continue;
      }

      // Remove empty or corrupt leftovers before clean `.part` download
      if (targetFile.exists && targetFile.size <= MIN_AUDIO_BYTES) {
        try {
          targetFile.delete();
        } catch {}
      }

      const res = await downloadAyahWithRetry(reciter, s, a, targetFile, dir, batchSignal);
      if (res.ok) {
        bytes += res.size;
        completed++;
        onProgress?.(completed, ayahs.length);
      } else {
        stopped = true;
        if (!res.cancelled && !failedRef) {
          failedRef = { s, a };
        }
        cancelDownloadSignal(batchSignal);
        break;
      }
    }
  };

  try {
    const workerCount = Math.min(AYAH_CONCURRENCY, Math.max(1, ayahs.length));
    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  } finally {
    detachExternal();
  }

  if (signal?.cancelled) {
    return { ok: false, error: 'cancelled', completed, total: ayahs.length };
  }
  if (failedRef || completed < ayahs.length) {
    return { ok: false, error: 'network', completed, total: ayahs.length, failedRef };
  }
  return { ok: true, mb: Math.max(0.1, Math.round((bytes / 1e6) * 10) / 10) };
}

export async function downloadSurah(
  reciter: string,
  n: number,
  onProgress?: (done: number, total: number) => void,
  signal?: DownloadSignal,
): Promise<BatchDownloadResult> {
  const s = surah(n);
  const ayahs = Array.from({ length: s.ayas }, (_, i) => ({ s: n, a: i + 1 }));
  const sig = signal ?? { cancelled: false };
  const dlId = surahDownloadId(reciter, n);
  const label = `سورة ${s.name} · ${reciterName(reciter)}`;
  const res = await runProtectedDownload(
    {
      id: dlId,
      title: label,
      total: s.ayas,
      onCancel: () => cancelDownloadSignal(sig),
    },
    (update) =>
      downloadAyahBatch(
        reciter,
        ayahs,
        (done, total) => {
          update(done, total);
          onProgress?.(done, total);
        },
        sig,
      ),
    (r) => r.ok,
  );
  if (!res.ok) return res;
  const d: Omit<Download, 'at'> = {
    id: dlId,
    name: label,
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
): Promise<BatchDownloadResult> {
  const ayahs = getJuzAyahs(juz);
  if (!ayahs.length) return { ok: false, error: 'network' };
  const sig = signal ?? { cancelled: false };
  const dlId = juzDownloadId(reciter, juz);
  const label = `${juzName(juz)} · ${reciterName(reciter)}`;
  const res = await runProtectedDownload(
    {
      id: dlId,
      title: label,
      total: ayahs.length,
      onCancel: () => cancelDownloadSignal(sig),
    },
    (update) =>
      downloadAyahBatch(
        reciter,
        ayahs,
        (done, total) => {
          update(done, total);
          onProgress?.(done, total);
        },
        sig,
      ),
    (r) => r.ok,
  );
  if (!res.ok) return res;
  const d: Omit<Download, 'at'> = {
    id: dlId,
    name: label,
    kind: 'جزء',
    mb: res.mb,
    uri: new Directory(Paths.document, 'audio', reciter).uri,
  };
  const st = useApp.getState();
  if (!st.downloads.some((x) => x.id === d.id)) st.toggleDownload(d);
  return { ok: true };
}

type FileDownloadResult = { ok: true } | { ok: false; error: DownloadError };
const activeFiles = new Map<string, Promise<FileDownloadResult>>();

/** Generic single-file download (library books / recordings). A second tap joins the running download. */
export function downloadFile(id: string, url: string, name: string, kind: Download['kind'], estimateMb: number): Promise<FileDownloadResult> {
  const running = activeFiles.get(id);
  if (running) return running;
  const job = runFileDownload(id, url, name, kind, estimateMb).finally(() => activeFiles.delete(id));
  activeFiles.set(id, job);
  return job;
}

async function runFileDownload(
  id: string,
  url: string,
  name: string,
  kind: Download['kind'],
  estimateMb: number,
): Promise<FileDownloadResult> {
  const pre = await preflight(estimateMb);
  if (pre) return { ok: false, error: pre };

  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let cancelled = false;

  return runProtectedDownload(
    {
      id,
      title: name,
      total: 100,
      onCancel: () => {
        cancelled = true;
        ac?.abort();
      },
    },
    async (update) => {
      try {
        const dir = new Directory(Paths.document, 'library');
        dir.create({ intermediates: true, idempotent: true });
        const target = new File(dir, id.replace(/[^a-z0-9_-]/gi, '_'));
        const f = await File.downloadFileAsync(url, target, {
          idempotent: true,
          ...(ac ? { signal: ac.signal } : null),
          onProgress: (p) => {
            if (p.totalBytes > 0) {
              const pct = Math.min(100, Math.round((p.bytesWritten / p.totalBytes) * 100));
              update(pct, 100, `تم تنزيل ${pct}% في الخلفية...`);
            }
          },
        });
        useApp.getState().removeDownload(id);
        useApp.getState().toggleDownload({ id, name, kind, mb: Math.round((f.size / 1e6) * 10) / 10, uri: f.uri });
        return { ok: true as const };
      } catch {
        return { ok: false as const, error: (cancelled ? 'cancelled' : 'network') as DownloadError };
      }
    },
    (r) => r.ok,
  );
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

/** The screen that plays or opens a download. */
export function downloadHref(id: string): Href | null {
  const [kind, a, b] = id.split(':');
  if (kind === 'q') return { pathname: '/reader/[surah]', params: { surah: b } };
  if (kind === 'j') {
    const first = getJuzAyahs(Number(b))[0];
    return first ? { pathname: '/reader/[surah]', params: { surah: String(first.s), ayah: String(first.a) } } : null;
  }
  if (kind === 'b') return { pathname: '/book/[id]', params: { id: a } };
  if (kind === 'a') return { pathname: '/player/[id]', params: { id: a } };
  return null;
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
            const dir = surahDir(reciter, sNum);
            const name = ayahFileName(sNum, a);
            const f = new File(dir, name);
            if (f.exists) f.delete();
            const part = new File(dir, `${name}.part`);
            if (part.exists) part.delete();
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
            const dir = surahDir(reciter, ref.s);
            const name = ayahFileName(ref.s, ref.a);
            const f = new File(dir, name);
            if (f.exists) f.delete();
            const part = new File(dir, `${name}.part`);
            if (part.exists) part.delete();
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
