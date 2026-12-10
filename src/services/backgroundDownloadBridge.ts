/**
 * Bridge between JS offline downloads (`downloads.ts`) and Android's native
 * `BackgroundDownloadService` (`foregroundServiceType="dataSync"` + WakeLock).
 * Prevents Android from throttling sockets or suspending batch Surah/Juz/Library downloads
 * when the user minimizes the app or locks the screen, and handles notification cancel taps.
 */
import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { create } from 'zustand';

interface BackgroundDownloadNative {
  startOrUpdate(title: string, body: string, done: number, total: number): Promise<boolean>;
  finish(title: string, body: string, succeeded: boolean): Promise<boolean>;
  addListener?(eventName: string): void;
  removeListeners?(count: number): void;
}

export interface ActiveBatchDownloadJob {
  id: string;
  title: string;
  done: number;
  total: number;
}

interface BatchDownloadStoreState {
  activeJob: ActiveBatchDownloadJob | null;
}

export const useActiveBatchDownload = create<BatchDownloadStoreState>(() => ({
  activeJob: null,
}));

const CANCEL_EVENT = 'BaseerahBackgroundDownloadCancel';
let activeCancelCb: (() => void) | null = null;
let cancelSubBound = false;

function getNativeDownload(): BackgroundDownloadNative | null {
  if (Platform.OS !== 'android') return null;
  return (NativeModules.BackgroundDownload as BackgroundDownloadNative | undefined) ?? null;
}

function ensureCancelListener() {
  if (cancelSubBound) return;
  const mod = getNativeDownload();
  if (!mod || typeof NativeEventEmitter !== 'function') return;
  cancelSubBound = true;
  try {
    const emitter = new NativeEventEmitter(mod as ConstructorParameters<typeof NativeEventEmitter>[0]);
    emitter.addListener(CANCEL_EVENT, () => {
      activeCancelCb?.();
    });
  } catch {
    // Ignore in environments without native event emitter support
  }
}

export function cancelActiveBatchDownload() {
  activeCancelCb?.();
}

export async function runProtectedDownload<T>(
  opts: {
    id: string;
    title: string;
    total?: number;
    onCancel?: () => void;
    completionTitle?: string;
    completionBody?: string;
  },
  task: (update: (done: number, total: number, body?: string) => void) => Promise<T>,
  isSuccess?: (result: T) => boolean,
): Promise<T> {
  const mod = getNativeDownload();
  ensureCancelListener();
  activeCancelCb = opts.onCancel ?? null;

  const initialTotal = Math.max(0, opts.total ?? 0);
  useActiveBatchDownload.setState({
    activeJob: { id: opts.id, title: opts.title, done: 0, total: initialTotal },
  });

  let lastPushAt = 0;
  let lastDone = -1;

  const pushNative = (done: number, total: number, body?: string, force = false) => {
    const safeDone = Math.max(0, Math.round(done));
    const safeTotal = Math.max(0, Math.round(total));
    useActiveBatchDownload.setState((prev) =>
      prev.activeJob?.id === opts.id
        ? { activeJob: { id: opts.id, title: opts.title, done: safeDone, total: safeTotal } }
        : prev,
    );

    if (!mod) return;
    const now = Date.now();
    if (!force && safeDone === lastDone) return;
    if (!force && now - lastPushAt < 450 && safeDone < safeTotal) return;
    lastPushAt = now;
    lastDone = safeDone;

    const statusLine =
      body ??
      (safeTotal > 0
        ? `تم تنزيل ${safeDone} من ${safeTotal} (${Math.round((safeDone / safeTotal) * 100)}%)`
        : 'جارٍ التنزيل في الخلفية...');

    mod.startOrUpdate(opts.title, statusLine, safeDone, safeTotal).catch(() => {});
  };

  pushNative(0, initialTotal, 'جارٍ التحضير والتنزيل في الخلفية...', true);

  try {
    const result = await task((done, total, body) => pushNative(done, total, body, false));
    const ok = isSuccess ? isSuccess(result) : true;
    if (mod) {
      mod
        .finish(
          opts.completionTitle ?? opts.title,
          ok ? (opts.completionBody ?? 'اكتمل التنزيل وهو جاهز للاستخدام بدون إنترنت ✓') : '',
          ok,
        )
        .catch(() => {});
    }
    return result;
  } catch (err) {
    if (mod) {
      mod.finish(opts.title, '', false).catch(() => {});
    }
    throw err;
  } finally {
    if (activeCancelCb === (opts.onCancel ?? null)) {
      activeCancelCb = null;
    }
    useActiveBatchDownload.setState((prev) =>
      prev.activeJob?.id === opts.id ? { activeJob: null } : prev,
    );
  }
}
