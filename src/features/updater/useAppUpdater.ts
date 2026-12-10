/**
 * Updater Store & Hook — Manages In-App Auto-Update state, background DownloadManager
 * progress sync across app minimize/exit, permission guidance, and prompts.
 */
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import {
  cancelNativeApkDownload,
  checkRemoteUpdate,
  cleanupDownloadedApk,
  CURRENT_APP_VERSION,
  downloadAndInstallApk,
  getNativeApkDownloadStatus,
  hasNativeBackgroundUpdater,
  installNativeDownloadedApk,
  openInstallPermissionSettings,
  startNativeApkDownload,
  type AppUpdateData,
} from '@/services/updater';
import { useUi } from '@/state/ui-store';

let pollTimer: ReturnType<typeof setInterval> | null = null;
let waitingForInstallPerm = false;
let appStateListenerBound = false;

function stopPollTimer() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

interface UpdaterState {
  isChecking: boolean;
  updateAvailable: boolean;
  updateData: AppUpdateData | null;
  isDownloading: boolean;
  downloadReady: boolean;
  needsInstallPermission: boolean;
  downloadProgress: number; // 0 to 1
  downloadedBytes: number;
  totalBytes: number;
  modalVisible: boolean;
  error: string | null;

  checkUpdate: (silent?: boolean) => Promise<boolean>;
  syncNativeDownload: (openModalIfReady?: boolean) => Promise<void>;
  openModal: () => void;
  dismissModal: () => void;
  minimizeDuringDownload: () => void;
  startDownloadAndInstall: () => Promise<void>;
  installReadyUpdate: () => Promise<void>;
  openInstallSettings: () => Promise<void>;
  cancelDownload: () => Promise<void>;
}

function ensureAppStateListener() {
  if (appStateListenerBound || Platform.OS !== 'android') return;
  appStateListenerBound = true;
  AppState.addEventListener('change', (nextState) => {
    if (nextState === 'active') {
      useAppUpdater.getState().syncNativeDownload(true).catch(() => {});
    } else {
      stopPollTimer();
    }
  });
}

function ensurePollTimer() {
  if (pollTimer || Platform.OS !== 'android') return;
  pollTimer = setInterval(() => {
    if (AppState.currentState !== 'active') {
      stopPollTimer();
      return;
    }
    useAppUpdater.getState().syncNativeDownload(true).catch(() => {});
  }, 850);
}

export const useAppUpdater = create<UpdaterState>((set, get) => ({
  isChecking: false,
  updateAvailable: false,
  updateData: null,
  isDownloading: false,
  downloadReady: false,
  needsInstallPermission: false,
  downloadProgress: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  modalVisible: false,
  error: null,

  syncNativeDownload: async (openModalIfReady = false) => {
    if (Platform.OS !== 'android' || !hasNativeBackgroundUpdater()) return;
    ensureAppStateListener();

    const status = await getNativeApkDownloadStatus();
    if (!status) {
      stopPollTimer();
      if (get().isDownloading) {
        set({ isDownloading: false });
      }
      return;
    }

    // Ignore stale notification/file if user already updated to this version
    const currentClean = CURRENT_APP_VERSION.replace(/^v/i, '');
    if (status.version && status.version === currentClean) {
      cleanupDownloadedApk();
      stopPollTimer();
      set({ isDownloading: false, downloadReady: false, downloadProgress: 0 });
      return;
    }

    const total = status.totalBytes > 0 ? status.totalBytes : get().updateData?.fileSizeBytes ?? 0;
    const progress = total > 0 ? Math.min(1, status.bytesWritten / total) : get().downloadProgress;

    if (status.status === 'pending' || status.status === 'running' || status.status === 'paused') {
      set((prev) => ({
        isDownloading: true,
        downloadReady: false,
        needsInstallPermission: false,
        downloadProgress: progress,
        downloadedBytes: status.bytesWritten,
        totalBytes: total,
        updateAvailable: true,
        updateData: prev.updateData ?? {
          latestVersion: status.version,
          latestVersionCode: 0,
          apkUrl: status.apkUrl,
          releaseNotes: '',
          isMandatory: false,
        },
      }));
      ensurePollTimer();
      return;
    }

    stopPollTimer();

    if (status.status === 'successful' && status.fileExists) {
      const wasActiveOrPermReturn =
        get().isDownloading || waitingForInstallPerm || (openModalIfReady && !status.autoOpened);
      waitingForInstallPerm = false;
      set((prev) => ({
        isDownloading: false,
        downloadReady: true,
        needsInstallPermission: !status.canInstall,
        downloadProgress: 1,
        downloadedBytes: status.bytesWritten || total,
        totalBytes: total || status.bytesWritten,
        error: null,
        updateAvailable: true,
        modalVisible: openModalIfReady ? true : prev.modalVisible,
        updateData: prev.updateData ?? {
          latestVersion: status.version,
          latestVersionCode: 0,
          apkUrl: status.apkUrl,
          releaseNotes: '',
          isMandatory: false,
        },
      }));

      if (status.canInstall && wasActiveOrPermReturn) {
        const res = await installNativeDownloadedApk();
        if (res.needsPermission) {
          set({ needsInstallPermission: true, modalVisible: true });
        }
      } else if (!status.canInstall && openModalIfReady) {
        set({ needsInstallPermission: true, modalVisible: true });
      }
      return;
    }

    if (status.status === 'failed') {
      waitingForInstallPerm = false;
      set({
        isDownloading: false,
        downloadReady: false,
        error: 'تعذر إكمال تنزيل التحديث في الخلفية؛ يمكنك إعادة المحاولة أو التنزيل عبر المتصفح.',
      });
    }
  },

  checkUpdate: async (silent = true) => {
    if (Platform.OS !== 'android') {
      if (!silent) {
        useUi.getState().flash(Platform.OS === 'web' ? 'نسخة الويب تتحدّث تلقائياً' : 'التحديثات متاحة عبر المتجر');
      }
      return false;
    }
    ensureAppStateListener();
    cleanupDownloadedApk();
    set({ isChecking: true, error: null });
    try {
      const data = await checkRemoteUpdate();
      if (data) {
        set({
          isChecking: false,
          updateAvailable: true,
          updateData: data,
          modalVisible: true,
        });
        await get().syncNativeDownload(true);
        return true;
      } else {
        set({
          isChecking: false,
          updateAvailable: false,
          updateData: null,
          isDownloading: false,
          downloadReady: false,
        });
        if (!silent) {
          useUi.getState().flash('أنت تستخدم أحدث إصدار من بصيرة ✓');
        }
        return false;
      }
    } catch (err) {
      set({ isChecking: false, error: String(err) });
      await get().syncNativeDownload(false);
      if (!silent) {
        useUi.getState().flash('تعذر التحقق من وجود تحديثات في الوقت الحالي.');
      }
      return false;
    }
  },

  openModal: () => set({ modalVisible: true }),
  dismissModal: () => {
    const { updateData } = get();
    // Do not allow dismiss if update is mandatory
    if (updateData?.isMandatory) return;
    set({ modalVisible: false });
  },

  minimizeDuringDownload: () => {
    set({ modalVisible: false });
    useUi.getState().flash('يستمر تنزيل التحديث في الخلفية عبر شريط الإشعارات 📥');
  },

  installReadyUpdate: async () => {
    const res = await installNativeDownloadedApk();
    if (res.needsPermission) {
      set({ needsInstallPermission: true, modalVisible: true });
      return;
    }
    if (res.missingFile) {
      set({ downloadReady: false, error: 'ملف التحديث غير موجود؛ أعد التنزيل مجدداً.' });
    }
  },

  openInstallSettings: async () => {
    waitingForInstallPerm = true;
    await openInstallPermissionSettings();
  },

  cancelDownload: async () => {
    stopPollTimer();
    waitingForInstallPerm = false;
    await cancelNativeApkDownload();
    set({
      isDownloading: false,
      downloadReady: false,
      downloadProgress: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      error: null,
    });
    useUi.getState().flash('أُلغي تنزيل التحديث');
  },

  startDownloadAndInstall: async () => {
    const { updateData, isDownloading, downloadReady } = get();
    if (!updateData || isDownloading) return;

    if (downloadReady) {
      await get().installReadyUpdate();
      return;
    }

    ensureAppStateListener();

    set({
      isDownloading: true,
      downloadReady: false,
      needsInstallPermission: false,
      downloadProgress: 0,
      downloadedBytes: 0,
      totalBytes: updateData.fileSizeBytes ?? 0,
      error: null,
    });

    try {
      if (hasNativeBackgroundUpdater()) {
        await startNativeApkDownload(updateData.apkUrl, updateData.latestVersion);
        ensurePollTimer();
        await get().syncNativeDownload(false);
        return;
      }

      const res = await downloadAndInstallApk(
        updateData.apkUrl,
        (progress, written, total) => {
          set({
            downloadProgress: progress,
            downloadedBytes: written,
            totalBytes: total,
          });
        },
      );

      if (!res.success) {
        set({
          isDownloading: false,
          error: res.error ?? 'حدث خطأ أثناء تنزيل التحديث.',
        });
        useUi.getState().flash(res.error ?? 'تعذر تنزيل التحديث، يمكنك فتحه في المتصفح.');
      } else {
        set({ isDownloading: false });
      }
    } catch (err) {
      stopPollTimer();
      set({
        isDownloading: false,
        error: String(err),
      });
      useUi.getState().flash('حدث خطأ أثناء تنزيل التحديث.');
    }
  },
}));
