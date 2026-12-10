/**
 * Config plugin: Native Android DownloadManager APK updater + FileProvider installer.
 * Keeps APK update downloads running cleanly in the background via Android's DownloadManager,
 * survives app exit/minimize, shows system progress notification, and opens the package installer
 * automatically (or via notification tap) once the download completes.
 */
const fs = require('fs');
const path = require('path');
const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
} = require('expo/config-plugins');

const PKG_MARKER = '// baseerah: BackgroundApkUpdaterPackage';
const PROGUARD_MARKER = '# baseerah: BackgroundApkUpdater keep rules';

function buildFileProviderKt(pkg) {
  return `package ${pkg}.updater

import androidx.core.content.FileProvider

class ApkUpdateFileProvider : FileProvider()
`;
}

function buildInstallerHelperKt(pkg) {
  return `package ${pkg}.updater

import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import androidx.core.content.FileProvider
import java.io.File

internal object ApkUpdaterPrefs {
  private const val PREFS_NAME = "baseerah_apk_updater"
  const val KEY_DOWNLOAD_ID = "active_download_id"
  const val KEY_TARGET_VERSION = "target_version"
  const val KEY_FILE_NAME = "target_file_name"
  const val KEY_APK_URL = "target_apk_url"
  const val KEY_COMPLETED_AUTO_OPENED = "completed_auto_opened"

  fun saveActiveDownload(
    context: Context,
    downloadId: Long,
    version: String,
    fileName: String,
    apkUrl: String,
  ) {
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
      .putLong(KEY_DOWNLOAD_ID, downloadId)
      .putString(KEY_TARGET_VERSION, version)
      .putString(KEY_FILE_NAME, fileName)
      .putString(KEY_APK_URL, apkUrl)
      .putBoolean(KEY_COMPLETED_AUTO_OPENED, false)
      .apply()
  }

  fun getDownloadId(context: Context): Long =
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .getLong(KEY_DOWNLOAD_ID, -1L)

  fun getTargetVersion(context: Context): String? =
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .getString(KEY_TARGET_VERSION, null)

  fun getFileName(context: Context): String? =
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .getString(KEY_FILE_NAME, null)

  fun getApkUrl(context: Context): String? =
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .getString(KEY_APK_URL, null)

  fun wasAutoOpened(context: Context): Boolean =
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .getBoolean(KEY_COMPLETED_AUTO_OPENED, false)

  fun markAutoOpened(context: Context, opened: Boolean = true) {
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
      .putBoolean(KEY_COMPLETED_AUTO_OPENED, opened)
      .apply()
  }

  fun clear(context: Context) {
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().clear().apply()
  }

  fun resolveApkFile(context: Context, fileName: String?): File? {
    if (fileName.isNullOrBlank()) return null
    val dir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: return null
    return File(dir, fileName)
  }

  fun cleanupOldApks(context: Context, keepFileName: String? = null) {
    val dir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: return
    dir.listFiles()?.forEach { file ->
      if (file.isFile && file.name.startsWith("baseerah-update") && file.name.endsWith(".apk")) {
        if (keepFileName == null || file.name != keepFileName) {
          try {
            file.delete()
          } catch (_: Throwable) {}
        }
      }
    }
  }

  fun canRequestPackageInstalls(context: Context): Boolean {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      context.packageManager.canRequestPackageInstalls()
    } else {
      true
    }
  }

  fun buildInstallIntent(context: Context, downloadId: Long, fileName: String?): Intent? {
    val file = resolveApkFile(context, fileName)
    var contentUri: Uri? = null

    if (file != null && file.exists() && file.length() > 0L) {
      contentUri = FileProvider.getUriForFile(
        context,
        "\${context.packageName}.apkupdate.fileprovider",
        file,
      )
    } else if (downloadId > 0L) {
      val dm = context.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager
      contentUri = dm?.getUriForDownloadedFile(downloadId)
    }

    if (contentUri == null) return null

    return Intent(Intent.ACTION_VIEW).apply {
      setDataAndType(contentUri, "application/vnd.android.package-archive")
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
  }
}
`;
}

function buildReceiverKt(pkg) {
  return `package ${pkg}.updater

import android.app.DownloadManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat

class DownloadCompleteReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action ?: return
    val activeId = ApkUpdaterPrefs.getDownloadId(context)
    if (activeId <= 0L) return

    if (action == DownloadManager.ACTION_NOTIFICATION_CLICKED) {
      val ids = intent.getLongArrayExtra(DownloadManager.EXTRA_NOTIFICATION_CLICK_DOWNLOAD_IDS)
      if (ids != null && !ids.contains(activeId)) return
      val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      }
      if (launchIntent != null) {
        try {
          context.startActivity(launchIntent)
        } catch (_: Throwable) {}
      }
      return
    }

    if (action != DownloadManager.ACTION_DOWNLOAD_COMPLETE) return
    val completedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
    if (completedId != activeId) return

    val dm = context.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager ?: return
    val query = DownloadManager.Query().setFilterById(activeId)
    var succeeded = false
    dm.query(query)?.use { cursor ->
      if (cursor.moveToFirst()) {
        val status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
        succeeded = status == DownloadManager.STATUS_SUCCESSFUL
      }
    }

    if (!succeeded) return

    val fileName = ApkUpdaterPrefs.getFileName(context)
    val installIntent = ApkUpdaterPrefs.buildInstallIntent(context, activeId, fileName) ?: return

    if (ApkUpdaterPrefs.canRequestPackageInstalls(context)) {
      try {
        context.startActivity(installIntent)
        ApkUpdaterPrefs.markAutoOpened(context, true)
      } catch (_: Throwable) {
        // Android 10+ background activity launch restriction: post actionable notification below.
      }
    }

    postReadyNotification(context, installIntent)
  }

  private fun postReadyNotification(context: Context, installIntent: Intent) {
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      if (nm.getNotificationChannel(CHANNEL_ID) == null) {
        nm.createNotificationChannel(
          NotificationChannel(
            CHANNEL_ID,
            "تحديثات التطبيق",
            NotificationManager.IMPORTANCE_HIGH,
          ).apply {
            description = "إشعار اكتمال تنزيل تحديث تطبيق بصيرة"
          }
        )
      }
    }

    val tapPi = PendingIntent.getActivity(
      context,
      9001,
      installIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    val smallIcon = context.resources
      .getIdentifier("notification_icon", "drawable", context.packageName)
      .takeIf { it != 0 } ?: context.applicationInfo.icon

    val version = ApkUpdaterPrefs.getTargetVersion(context)
    val title = if (!version.isNullOrBlank()) {
      "اكتمل تنزيل تحديث بصيرة v$version"
    } else {
      "اكتمل تنزيل تحديث بصيرة"
    }

    val notification = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(smallIcon)
      .setContentTitle(title)
      .setContentText("اضغط هنا لتثبيت الإصدار الجديد")
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_STATUS)
      .setAutoCancel(true)
      .setContentIntent(tapPi)
      .build()

    try {
      nm.notify(READY_NOTIFICATION_ID, notification)
    } catch (_: Throwable) {}
  }

  companion object {
    private const val CHANNEL_ID = "baseerah_app_updates"
    private const val READY_NOTIFICATION_ID = 44019
  }
}
`;
}

function buildModuleKt(pkg) {
  return `package ${pkg}.updater

import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class BackgroundApkUpdaterModule(
  private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "BackgroundApkUpdater"

  @ReactMethod
  fun startApkDownload(
    url: String,
    version: String,
    title: String,
    description: String,
    promise: Promise,
  ) {
    try {
      val dm = reactContext.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager
      if (dm == null) {
        promise.reject("NO_DOWNLOAD_MANAGER", "DownloadManager unavailable")
        return
      }

      // Cancel previous active update download if any
      val prevId = ApkUpdaterPrefs.getDownloadId(reactContext)
      if (prevId > 0L) {
        try {
          dm.remove(prevId)
        } catch (_: Throwable) {}
      }

      val safeVersion = version.replace(Regex("[^a-zA-Z0-9._-]"), "_")
      val fileName = "baseerah-update-v$safeVersion.apk"
      ApkUpdaterPrefs.cleanupOldApks(reactContext)

      val request = DownloadManager.Request(Uri.parse(url)).apply {
        setTitle(title)
        setDescription(description)
        setMimeType("application/vnd.android.package-archive")
        setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
        setAllowedOverMetered(true)
        setAllowedOverRoaming(true)
        setDestinationInExternalFilesDir(reactContext, Environment.DIRECTORY_DOWNLOADS, fileName)
      }

      val downloadId = dm.enqueue(request)
      ApkUpdaterPrefs.saveActiveDownload(reactContext, downloadId, version, fileName, url)
      promise.resolve(downloadId.toDouble())
    } catch (t: Throwable) {
      promise.reject("ENQUEUE_FAILED", t.message ?: "Failed to start background APK download", t)
    }
  }

  @ReactMethod
  fun getDownloadStatus(promise: Promise) {
    try {
      val downloadId = ApkUpdaterPrefs.getDownloadId(reactContext)
      val fileName = ApkUpdaterPrefs.getFileName(reactContext)
      val version = ApkUpdaterPrefs.getTargetVersion(reactContext)
      val apkUrl = ApkUpdaterPrefs.getApkUrl(reactContext)

      if (downloadId <= 0L) {
        promise.resolve(null)
        return
      }

      val dm = reactContext.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager
      if (dm == null) {
        promise.resolve(null)
        return
      }

      val query = DownloadManager.Query().setFilterById(downloadId)
      dm.query(query)?.use { cursor ->
        if (!cursor.moveToFirst()) {
          promise.resolve(null)
          return
        }

        val statusCode = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
        val reason = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON))
        val downloaded = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR))
        val total = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES))

        val statusLabel = when (statusCode) {
          DownloadManager.STATUS_PENDING -> "pending"
          DownloadManager.STATUS_RUNNING -> "running"
          DownloadManager.STATUS_PAUSED -> "paused"
          DownloadManager.STATUS_SUCCESSFUL -> "successful"
          DownloadManager.STATUS_FAILED -> "failed"
          else -> "unknown"
        }

        val file = ApkUpdaterPrefs.resolveApkFile(reactContext, fileName)
        val fileExists = file != null && file.exists() && file.length() > 0L

        val map = Arguments.createMap().apply {
          putDouble("downloadId", downloadId.toDouble())
          putString("status", statusLabel)
          putInt("reason", reason)
          putDouble("bytesWritten", downloaded.coerceAtLeast(0L).toDouble())
          putDouble("totalBytes", total.coerceAtLeast(0L).toDouble())
          putString("version", version ?: "")
          putString("apkUrl", apkUrl ?: "")
          putBoolean("fileExists", fileExists)
          putBoolean("autoOpened", ApkUpdaterPrefs.wasAutoOpened(reactContext))
          putBoolean("canInstall", ApkUpdaterPrefs.canRequestPackageInstalls(reactContext))
        }
        promise.resolve(map)
        return
      }

      promise.resolve(null)
    } catch (t: Throwable) {
      promise.reject("STATUS_ERROR", t.message ?: "Failed to query DownloadManager", t)
    }
  }

  @ReactMethod
  fun installDownloadedApk(promise: Promise) {
    try {
      val downloadId = ApkUpdaterPrefs.getDownloadId(reactContext)
      val fileName = ApkUpdaterPrefs.getFileName(reactContext)
      if (!ApkUpdaterPrefs.canRequestPackageInstalls(reactContext)) {
        val result = Arguments.createMap().apply {
          putBoolean("started", false)
          putBoolean("needsPermission", true)
        }
        promise.resolve(result)
        return
      }

      val installIntent = ApkUpdaterPrefs.buildInstallIntent(reactContext, downloadId, fileName)
      if (installIntent == null) {
        val result = Arguments.createMap().apply {
          putBoolean("started", false)
          putBoolean("missingFile", true)
        }
        promise.resolve(result)
        return
      }

      reactContext.startActivity(installIntent)
      ApkUpdaterPrefs.markAutoOpened(reactContext, true)
      val result = Arguments.createMap().apply {
        putBoolean("started", true)
        putBoolean("needsPermission", false)
      }
      promise.resolve(result)
    } catch (t: Throwable) {
      promise.reject("INSTALL_ERROR", t.message ?: "Failed to launch installer", t)
    }
  }

  @ReactMethod
  fun canRequestPackageInstalls(promise: Promise) {
    promise.resolve(ApkUpdaterPrefs.canRequestPackageInstalls(reactContext))
  }

  @ReactMethod
  fun openInstallPermissionSettings(promise: Promise) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val intent = Intent(
          Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
          Uri.parse("package:" + reactContext.packageName),
        ).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactContext.startActivity(intent)
      }
      promise.resolve(true)
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun cancelDownload(promise: Promise) {
    try {
      val downloadId = ApkUpdaterPrefs.getDownloadId(reactContext)
      if (downloadId > 0L) {
        val dm = reactContext.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager
        dm?.remove(downloadId)
      }
      ApkUpdaterPrefs.clear(reactContext)
      ApkUpdaterPrefs.cleanupOldApks(reactContext)
      promise.resolve(true)
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun cleanupOldUpdates(currentVersion: String, promise: Promise) {
    try {
      val targetVersion = ApkUpdaterPrefs.getTargetVersion(reactContext)
      if (!targetVersion.isNullOrBlank() && targetVersion == currentVersion) {
        val downloadId = ApkUpdaterPrefs.getDownloadId(reactContext)
        if (downloadId > 0L) {
          val dm = reactContext.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager
          try {
            dm?.remove(downloadId)
          } catch (_: Throwable) {}
        }
        ApkUpdaterPrefs.clear(reactContext)
        ApkUpdaterPrefs.cleanupOldApks(reactContext)
      } else {
        val keep = ApkUpdaterPrefs.getFileName(reactContext)
        ApkUpdaterPrefs.cleanupOldApks(reactContext, keep)
      }
      promise.resolve(true)
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }
}
`;
}

function buildPackageKt(pkg) {
  return `package ${pkg}.updater

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class BackgroundApkUpdaterPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(BackgroundApkUpdaterModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;
}

module.exports = function withBackgroundApkUpdater(config) {
  config = withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults;
    AndroidConfig.Permissions.ensurePermissions(manifest, [
      'android.permission.REQUEST_INSTALL_PACKAGES',
    ]);

    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);

    app.provider = app.provider ?? [];
    if (!app.provider.some((p) => p.$?.['android:name'] === '.updater.ApkUpdateFileProvider')) {
      app.provider.push({
        $: {
          'android:name': '.updater.ApkUpdateFileProvider',
          'android:authorities': '${applicationId}.apkupdate.fileprovider',
          'android:exported': 'false',
          'android:grantUriPermissions': 'true',
        },
        'meta-data': [
          {
            $: {
              'android:name': 'android.support.FILE_PROVIDER_PATHS',
              'android:resource': '@xml/apk_update_file_paths',
            },
          },
        ],
      });
    }

    app.receiver = app.receiver ?? [];
    if (!app.receiver.some((r) => r.$?.['android:name'] === '.updater.DownloadCompleteReceiver')) {
      app.receiver.push({
        $: {
          'android:name': '.updater.DownloadCompleteReceiver',
          'android:exported': 'true',
        },
        'intent-filter': [
          {
            action: [
              { $: { 'android:name': 'android.intent.action.DOWNLOAD_COMPLETE' } },
              { $: { 'android:name': 'android.intent.action.DOWNLOAD_NOTIFICATION_CLICKED' } },
            ],
          },
        ],
      });
    }

    return cfg;
  });

  config = withMainApplication(config, (cfg) => {
    const pkg = cfg.android?.package || 'app.baseerah';
    let contents = cfg.modResults.contents;
    if (!contents.includes(`${pkg}.updater.BackgroundApkUpdaterPackage`)) {
      contents = contents.replace(
        /^(package\s+[^\n]+\n)/,
        `$1import ${pkg}.updater.BackgroundApkUpdaterPackage\n`,
      );
    }
    if (!contents.includes(PKG_MARKER)) {
      contents = contents.replace(
        /PackageList\(this\)\.packages\.apply\s*\{/,
        `PackageList(this).packages.apply {\n          ${PKG_MARKER}\n          add(BackgroundApkUpdaterPackage())`,
      );
    }
    cfg.modResults.contents = contents;
    return cfg;
  });

  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const pkg = cfg.android?.package || 'app.baseerah';
      const pkgSegments = pkg.split('.');
      const targetDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        ...pkgSegments,
        'updater',
      );
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(path.join(targetDir, 'ApkUpdateFileProvider.kt'), buildFileProviderKt(pkg));
      fs.writeFileSync(path.join(targetDir, 'ApkUpdaterPrefs.kt'), buildInstallerHelperKt(pkg));
      fs.writeFileSync(path.join(targetDir, 'DownloadCompleteReceiver.kt'), buildReceiverKt(pkg));
      fs.writeFileSync(path.join(targetDir, 'BackgroundApkUpdaterModule.kt'), buildModuleKt(pkg));
      fs.writeFileSync(path.join(targetDir, 'BackgroundApkUpdaterPackage.kt'), buildPackageKt(pkg));

      const xmlDir = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
      fs.mkdirSync(xmlDir, { recursive: true });
      fs.writeFileSync(
        path.join(xmlDir, 'apk_update_file_paths.xml'),
        '<?xml version="1.0" encoding="utf-8"?>\n<paths xmlns:android="http://schemas.android.com/apk/res/android">\n  <external-files-path name="apk_updates" path="." />\n  <cache-path name="apk_cache" path="." />\n</paths>\n',
      );

      const proguardFile = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      const pgText = fs.existsSync(proguardFile) ? fs.readFileSync(proguardFile, 'utf8') : '';
      if (!pgText.includes(PROGUARD_MARKER)) {
        fs.writeFileSync(
          proguardFile,
          `${pgText.trimEnd()}\n\n${PROGUARD_MARKER}\n-keep class ${pkg}.updater.** { *; }\n`,
        );
      }

      return cfg;
    },
  ]);

  return config;
};
