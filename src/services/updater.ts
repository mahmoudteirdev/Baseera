/**
 * In-App APK Auto-Updater for Baseerah — powered directly by GitHub Releases.
 * Checks https://github.com/mahmoudteirdev/Baseera/releases/latest with strict semver comparison,
 * rate-limit redirect fallback, APK progress download, and native PackageInstaller handoff.
 */
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import { getContentUriAsync } from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Linking from 'expo-linking';
import { NativeModules, Platform } from 'react-native';

export interface AppUpdateData {
  latestVersion: string; // e.g. "1.4.4"
  latestVersionCode: number; // e.g. 10404
  apkUrl: string; // Direct APK download URL on GitHub Releases
  releaseNotes: string; // Description of release changes
  isMandatory: boolean; // Must update to proceed
  releasedAt?: string; // ISO date
  fileSizeBytes?: number; // APK asset size in bytes
}

export interface NativeDownloadStatus {
  downloadId: number;
  status: 'pending' | 'running' | 'paused' | 'successful' | 'failed' | 'unknown';
  reason: number;
  bytesWritten: number;
  totalBytes: number;
  version: string;
  apkUrl: string;
  fileExists: boolean;
  autoOpened: boolean;
  canInstall: boolean;
}

interface BackgroundApkUpdaterNative {
  startApkDownload(url: string, version: string, title: string, description: string): Promise<number>;
  getDownloadStatus(): Promise<NativeDownloadStatus | null>;
  installDownloadedApk(): Promise<{ started: boolean; needsPermission?: boolean; missingFile?: boolean }>;
  canRequestPackageInstalls(): Promise<boolean>;
  openInstallPermissionSettings(): Promise<boolean>;
  cancelDownload(): Promise<boolean>;
  cleanupOldUpdates(currentVersion: string): Promise<boolean>;
}

function getNativeUpdater(): BackgroundApkUpdaterNative | null {
  if (Platform.OS !== 'android') return null;
  return (NativeModules.BackgroundApkUpdater as BackgroundApkUpdaterNative | undefined) ?? null;
}

export function hasNativeBackgroundUpdater(): boolean {
  return getNativeUpdater() !== null;
}

export async function startNativeApkDownload(apkUrl: string, version: string): Promise<boolean> {
  const mod = getNativeUpdater();
  if (!mod) return false;
  const cleanVer = version.replace(/^v/i, '');
  await mod.startApkDownload(
    apkUrl,
    cleanVer,
    `تحديث بصيرة v${cleanVer}`,
    'جارٍ تنزيل الإصدار الجديد في الخلفية…',
  );
  return true;
}

export async function getNativeApkDownloadStatus(): Promise<NativeDownloadStatus | null> {
  const mod = getNativeUpdater();
  if (!mod) return null;
  try {
    return await mod.getDownloadStatus();
  } catch {
    return null;
  }
}

export async function installNativeDownloadedApk(): Promise<{
  started: boolean;
  needsPermission?: boolean;
  missingFile?: boolean;
}> {
  const mod = getNativeUpdater();
  if (!mod) return { started: false };
  return await mod.installDownloadedApk();
}

export async function canRequestApkInstalls(): Promise<boolean> {
  const mod = getNativeUpdater();
  if (!mod) return true;
  try {
    return await mod.canRequestPackageInstalls();
  } catch {
    return true;
  }
}

export async function openInstallPermissionSettings(): Promise<boolean> {
  const mod = getNativeUpdater();
  if (!mod) return false;
  try {
    return await mod.openInstallPermissionSettings();
  } catch {
    return false;
  }
}

export async function cancelNativeApkDownload(): Promise<boolean> {
  const mod = getNativeUpdater();
  if (!mod) return false;
  try {
    return await mod.cancelDownload();
  } catch {
    return false;
  }
}

export const CURRENT_APP_VERSION = Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '1.2.7';
export const CURRENT_VERSION_CODE = Number(Application.nativeBuildVersion ?? 1);
export const GITHUB_REPO = 'mahmoudteirdev/Baseera';
export const GITHUB_RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const GITHUB_RELEASES_LATEST_WEB = `https://github.com/${GITHUB_REPO}/releases/latest`;
export const GITHUB_RELEASES_PAGE = `https://github.com/${GITHUB_REPO}/releases`;
export const GITHUB_ACTIONS_PAGE = `https://github.com/${GITHUB_REPO}/actions`;

interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
  size?: number;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  body?: string;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string;
  assets?: GitHubReleaseAsset[];
}

export function cleanSemverTag(tag: string): string {
  return tag.replace(/^v/i, '').split('-')[0].trim();
}

export function versionCodeFromSemver(ver: string): number {
  const parts = cleanSemverTag(ver).split('.').map((n) => Number(n) || 0);
  const code = (parts[0] ?? 0) * 10000 + (parts[1] ?? 0) * 100 + (parts[2] ?? 0);
  return Math.max(10, code);
}

/**
 * Compare two semver strings (e.g. "1.4.4" vs "1.4.3").
 * Returns true ONLY if remote version is strictly greater than local.
 */
export function isNewerVersion(remoteVer: string, localVer: string): boolean {
  const rParts = cleanSemverTag(remoteVer).split('.').map((n) => Number(n) || 0);
  const lParts = cleanSemverTag(localVer).split('.').map((n) => Number(n) || 0);

  const len = Math.max(rParts.length, lParts.length);
  for (let i = 0; i < len; i++) {
    const r = rParts[i] ?? 0;
    const l = lParts[i] ?? 0;
    if (r > l) return true;
    if (r < l) return false;
  }
  return false;
}

export function formatReleaseNotes(raw?: string, version?: string): string {
  const cleaned = (raw ?? '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\*\*Full Changelog\*\*:.*$/gim, '')
    .replace(/##\s*What's Changed/gi, '')
    .trim();
  if (cleaned) return cleaned;
  return version ? `إصدار بصيرة v${version} متاح للتنزيل والتثبيت المباشر.` : 'تحسينات عامة في الأداء وإصلاحات.';
}

async function fetchLatestViaWebRedirect(signal: AbortSignal): Promise<AppUpdateData | null> {
  const res = await fetch(GITHUB_RELEASES_LATEST_WEB, { method: 'HEAD', redirect: 'follow', signal });
  if (!res.ok || !res.url) return null;
  const match = /\/releases\/tag\/(v?[^/?#]+)/i.exec(res.url);
  if (!match?.[1]) return null;
  const rawTag = match[1];
  const cleanVer = cleanSemverTag(rawTag);
  if (!cleanVer || !/^\d+(\.\d+)+$/.test(cleanVer)) return null;
  return {
    latestVersion: cleanVer,
    latestVersionCode: versionCodeFromSemver(cleanVer),
    apkUrl: `https://github.com/${GITHUB_REPO}/releases/download/${rawTag}/baseera-release.apk`,
    releaseNotes: formatReleaseNotes(undefined, cleanVer),
    isMandatory: false,
  };
}

/** Fetch the latest published non-draft release from GitHub Releases (with rate-limit fallback). */
export async function fetchLatestGitHubRelease(): Promise<AppUpdateData | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(GITHUB_RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    if (res.status === 403 || res.status === 429) {
      return await fetchLatestViaWebRedirect(controller.signal);
    }
    if (!res.ok) return null;

    const gh = (await res.json()) as GitHubReleaseResponse;
    if (gh.draft || gh.prerelease || !gh.tag_name) return null;

    const cleanVer = cleanSemverTag(gh.tag_name);
    if (!cleanVer) return null;

    const apkAsset = (gh.assets ?? []).find(
      (a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk') && typeof a.browser_download_url === 'string',
    );
    if (!apkAsset?.browser_download_url) return null;

    const rawBody = gh.body?.trim() ?? '';
    return {
      latestVersion: cleanVer,
      latestVersionCode: versionCodeFromSemver(cleanVer),
      apkUrl: apkAsset.browser_download_url,
      releaseNotes: formatReleaseNotes(rawBody, cleanVer),
      isMandatory: /\[mandatory\]|تحديث إجباري/i.test(rawBody),
      releasedAt: gh.published_at,
      fileSizeBytes: apkAsset.size,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Check latest GitHub Release and return it ONLY if its semver is strictly newer than CURRENT_APP_VERSION. */
export async function checkGitHubReleaseUpdate(): Promise<AppUpdateData | null> {
  const latest = await fetchLatestGitHubRelease();
  if (!latest) return null;
  return isNewerVersion(latest.latestVersion, CURRENT_APP_VERSION) ? latest : null;
}

/** Check if a newer release is available on GitHub Releases (strictly semver-checked; disabled on web). */
export async function checkRemoteUpdate(): Promise<AppUpdateData | null> {
  if (Platform.OS === 'web') return null;
  return checkGitHubReleaseUpdate();
}

/**
 * Automatically cleans up any leftover downloaded update APK file in cache.
 */
export function cleanupDownloadedApk(): void {
  try {
    if (Platform.OS === 'android') {
      const destination = new File(Paths.cache, 'baseerah-update.apk');
      if (destination.exists) {
        destination.delete();
      }
      getNativeUpdater()?.cleanupOldUpdates(CURRENT_APP_VERSION).catch(() => {});
    }
  } catch {
    // Ignore cleanup error
  }
}

/**
 * Downloads the APK with progress callback and triggers installation on Android.
 */
export async function downloadAndInstallApk(
  apkUrl: string,
  onProgress?: (progress: number, written: number, total: number) => void,
): Promise<{ success: boolean; error?: string }> {
  try {
    if (Platform.OS !== 'android') {
      await Linking.openURL(apkUrl);
      return { success: true };
    }

    const destination = new File(Paths.cache, 'baseerah-update.apk');
    if (destination.exists) {
      destination.delete();
    }

    const task = File.createDownloadTask(apkUrl, destination, {
      onProgress: ({ bytesWritten, totalBytes }) => {
        const progress = totalBytes > 0 ? bytesWritten / totalBytes : 0;
        onProgress?.(progress, bytesWritten, totalBytes);
      },
    });

    const downloadedFile = await task.downloadAsync();
    if (!downloadedFile || !downloadedFile.uri) {
      return { success: false, error: 'فشل تنزيل ملف التحديث.' };
    }

    let contentUri: string;
    try {
      contentUri = await getContentUriAsync(downloadedFile.uri);
    } catch (uriErr) {
      console.warn('[Updater] getContentUriAsync failed, using raw uri:', uriErr);
      contentUri = downloadedFile.uri;
    }

    // Primary: Start Android Package Installer intent directly
    // FLAG_GRANT_READ_URI_PERMISSION (1) | FLAG_ACTIVITY_NEW_TASK (0x10000000) = 268435457
    try {
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        flags: 268435457,
        type: 'application/vnd.android.package-archive',
      });
      return { success: true };
    } catch (intentErr) {
      console.warn('[Updater] IntentLauncher failed:', intentErr);
    }

    try {
      const canPreview = await File.canPreview(destination);
      if (canPreview) {
        await File.preview(destination, {
          mimeType: 'application/vnd.android.package-archive',
        });
        return { success: true };
      }
    } catch (previewErr) {
      console.warn('[Updater] File.preview failed:', previewErr);
    }

    await Linking.openURL(apkUrl);
    return { success: true };
  } catch (err) {
    return { success: false, error: String(err) };
  }
}
