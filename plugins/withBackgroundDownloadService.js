/**
 * Config plugin: Native Android Foreground Service (dataSync) for Quran & Library downloads.
 * Prevents Android OS from throttling network sockets or suspending JS workers when the user
 * minimizes the app or turns off the screen during Surah, Juz, audio, or book downloads.
 */
const fs = require('fs');
const path = require('path');
const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
} = require('expo/config-plugins');

const PKG_MARKER = '// baseerah: BackgroundDownloadPackage';
const PROGUARD_MARKER = '# baseerah: BackgroundDownloadService keep rules';

function buildServiceKt(pkg) {
  return `package ${pkg}.download

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

class BackgroundDownloadService : Service() {
  private var wakeLock: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    instance = this
    ensureChannels()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_CANCEL -> {
        onCancelRequested?.invoke()
        stopServiceAndRelease()
        return START_NOT_STICKY
      }
      ACTION_FINISH -> {
        val title = intent.getStringExtra(EXTRA_TITLE) ?: "اكتمل التنزيل"
        val body = intent.getStringExtra(EXTRA_BODY)
        val succeeded = intent.getBooleanExtra(EXTRA_SUCCEEDED, true)
        stopServiceAndRelease()
        if (succeeded && !body.isNullOrBlank()) {
          postCompletionNotification(title, body)
        }
        return START_NOT_STICKY
      }
      else -> {
        val title = intent?.getStringExtra(EXTRA_TITLE) ?: "تنزيل المحتوى"
        val body = intent?.getStringExtra(EXTRA_BODY) ?: "جارٍ التنزيل في الخلفية..."
        val done = intent?.getIntExtra(EXTRA_DONE, 0) ?: 0
        val total = intent?.getIntExtra(EXTRA_TOTAL, 0) ?: 0
        promoteOrUpdate(title, body, done, total)
        return START_NOT_STICKY
      }
    }
  }

  fun updateProgressInPlace(title: String, body: String, done: Int, total: Int) {
    if (!isRunning) return
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    nm.notify(PROGRESS_NOTIFICATION_ID, buildProgressNotification(title, body, done, total))
  }

  fun finishInPlace(title: String, body: String?, succeeded: Boolean) {
    stopServiceAndRelease()
    if (succeeded && !body.isNullOrBlank()) {
      postCompletionNotification(title, body)
    }
  }

  private fun promoteOrUpdate(title: String, body: String, done: Int, total: Int) {
    ensureChannels()
    acquireWakeLock()
    val notification = buildProgressNotification(title, body, done, total)
    if (!isRunning) {
      isRunning = true
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          ServiceCompat.startForeground(
            this,
            PROGRESS_NOTIFICATION_ID,
            notification,
            ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC,
          )
        } else {
          startForeground(PROGRESS_NOTIFICATION_ID, notification)
        }
      } catch (_: Throwable) {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        try {
          nm.notify(PROGRESS_NOTIFICATION_ID, notification)
        } catch (_: Throwable) {}
      }
    } else {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.notify(PROGRESS_NOTIFICATION_ID, notification)
    }
  }

  private fun buildProgressNotification(
    title: String,
    body: String,
    done: Int,
    total: Int,
  ): Notification {
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    }
    val openPi = launchIntent?.let {
      PendingIntent.getActivity(
        this,
        44101,
        it,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    }

    val cancelIntent = Intent(this, BackgroundDownloadService::class.java).apply {
      action = ACTION_CANCEL
    }
    val cancelPi = PendingIntent.getService(
      this,
      44102,
      cancelIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    val smallIcon = resources
      .getIdentifier("notification_icon", "drawable", packageName)
      .takeIf { it != 0 } ?: applicationInfo.icon

    val indeterminate = total <= 0
    return NotificationCompat.Builder(this, CHANNEL_PROGRESS_ID)
      .setSmallIcon(smallIcon)
      .setContentTitle(title)
      .setContentText(body)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setOngoing(true)
      .setAutoCancel(false)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setCategory(NotificationCompat.CATEGORY_PROGRESS)
      .setProgress(total.coerceAtLeast(0), done.coerceAtLeast(0), indeterminate)
      .apply { if (openPi != null) setContentIntent(openPi) }
      .addAction(android.R.drawable.ic_menu_close_clear_cancel, "إلغاء التنزيل", cancelPi)
      .build()
  }

  private fun postCompletionNotification(title: String, body: String) {
    ensureChannels()
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    }
    val openPi = launchIntent?.let {
      PendingIntent.getActivity(
        this,
        44103,
        it,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    }
    val smallIcon = resources
      .getIdentifier("notification_icon", "drawable", packageName)
      .takeIf { it != 0 } ?: applicationInfo.icon

    val notification = NotificationCompat.Builder(this, CHANNEL_DONE_ID)
      .setSmallIcon(smallIcon)
      .setContentTitle(title)
      .setContentText(body)
      .setAutoCancel(true)
      .setPriority(NotificationCompat.PRIORITY_DEFAULT)
      .apply { if (openPi != null) setContentIntent(openPi) }
      .build()

    try {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.notify(DONE_NOTIFICATION_ID, notification)
    } catch (_: Throwable) {}
  }

  private fun ensureChannels() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (nm.getNotificationChannel(CHANNEL_PROGRESS_ID) == null) {
      nm.createNotificationChannel(
        NotificationChannel(
          CHANNEL_PROGRESS_ID,
          "التنزيلات في الخلفية",
          NotificationManager.IMPORTANCE_LOW,
        ).apply {
          description = "تقدم تنزيل التلاوات والكتب الصوتية"
          setSound(null, null)
          enableVibration(false)
        },
      )
    }
    if (nm.getNotificationChannel(CHANNEL_DONE_ID) == null) {
      nm.createNotificationChannel(
        NotificationChannel(
          CHANNEL_DONE_ID,
          "اكتمال التنزيلات",
          NotificationManager.IMPORTANCE_DEFAULT,
        ).apply {
          description = "إشعار عند انتهاء تنزيل التلاوات والكتب"
        },
      )
    }
  }

  private fun acquireWakeLock() {
    try {
      if (wakeLock?.isHeld == true) return
      val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
      wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "baseerah:BackgroundDownloadLock").apply {
        setReferenceCounted(false)
        acquire(4 * 60 * 60 * 1000L)
      }
    } catch (_: Throwable) {}
  }

  private fun releaseWakeLock() {
    try {
      if (wakeLock?.isHeld == true) {
        wakeLock?.release()
      }
    } catch (_: Throwable) {}
    wakeLock = null
  }

  private fun stopServiceAndRelease() {
    isRunning = false
    releaseWakeLock()
    try {
      stopForeground(STOP_FOREGROUND_REMOVE)
    } catch (_: Throwable) {}
    try {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.cancel(PROGRESS_NOTIFICATION_ID)
    } catch (_: Throwable) {}
    stopSelf()
  }

  override fun onTimeout(startId: Int, fgsType: Int) {
    onCancelRequested?.invoke()
    stopServiceAndRelease()
  }

  override fun onDestroy() {
    isRunning = false
    instance = null
    releaseWakeLock()
    super.onDestroy()
  }

  companion object {
    const val CHANNEL_PROGRESS_ID = "baseerah_downloads_progress"
    const val CHANNEL_DONE_ID = "baseerah_downloads_done"
    const val PROGRESS_NOTIFICATION_ID = 44020
    const val DONE_NOTIFICATION_ID = 44021

    const val ACTION_START_OR_UPDATE = "app.baseerah.download.START_OR_UPDATE"
    const val ACTION_CANCEL = "app.baseerah.download.CANCEL"
    const val ACTION_FINISH = "app.baseerah.download.FINISH"

    const val EXTRA_TITLE = "title"
    const val EXTRA_BODY = "body"
    const val EXTRA_DONE = "done"
    const val EXTRA_TOTAL = "total"
    const val EXTRA_SUCCEEDED = "succeeded"

    @Volatile
    var isRunning: Boolean = false

    @Volatile
    var instance: BackgroundDownloadService? = null

    @Volatile
    var onCancelRequested: (() -> Unit)? = null
  }
}
`;
}

function buildModuleKt(pkg) {
  return `package ${pkg}.download

import android.content.Intent
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule

class BackgroundDownloadModule(
  private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

  init {
    BackgroundDownloadService.onCancelRequested = {
      try {
        if (reactContext.hasActiveReactInstance()) {
          reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(EVENT_CANCEL, null)
        }
      } catch (_: Throwable) {}
    }
  }

  override fun getName(): String = "BackgroundDownload"

  @ReactMethod
  fun startOrUpdate(title: String, body: String, done: Int, total: Int, promise: Promise) {
    try {
      val runningInstance = BackgroundDownloadService.instance
      if (BackgroundDownloadService.isRunning && runningInstance != null) {
        runningInstance.updateProgressInPlace(title, body, done, total)
        promise.resolve(true)
        return
      }

      val intent = Intent(reactContext, BackgroundDownloadService::class.java).apply {
        action = BackgroundDownloadService.ACTION_START_OR_UPDATE
        putExtra(BackgroundDownloadService.EXTRA_TITLE, title)
        putExtra(BackgroundDownloadService.EXTRA_BODY, body)
        putExtra(BackgroundDownloadService.EXTRA_DONE, done)
        putExtra(BackgroundDownloadService.EXTRA_TOTAL, total)
      }
      ContextCompat.startForegroundService(reactContext, intent)
      promise.resolve(true)
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun finish(title: String, body: String, succeeded: Boolean, promise: Promise) {
    try {
      val runningInstance = BackgroundDownloadService.instance
      if (runningInstance != null) {
        runningInstance.finishInPlace(title, body.ifBlank { null }, succeeded)
        promise.resolve(true)
        return
      }
      if (BackgroundDownloadService.isRunning) {
        val intent = Intent(reactContext, BackgroundDownloadService::class.java).apply {
          action = BackgroundDownloadService.ACTION_FINISH
          putExtra(BackgroundDownloadService.EXTRA_TITLE, title)
          putExtra(BackgroundDownloadService.EXTRA_BODY, body)
          putExtra(BackgroundDownloadService.EXTRA_SUCCEEDED, succeeded)
        }
        reactContext.startService(intent)
      }
      promise.resolve(true)
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun addListener(eventName: String) = Unit

  @ReactMethod
  fun removeListeners(count: Int) = Unit

  companion object {
    const val EVENT_CANCEL = "BaseerahBackgroundDownloadCancel"
  }
}
`;
}

function buildPackageKt(pkg) {
  return `package ${pkg}.download

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class BackgroundDownloadPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(BackgroundDownloadModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;
}

module.exports = function withBackgroundDownloadService(config) {
  config = withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults;
    AndroidConfig.Permissions.ensurePermissions(manifest, [
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
      'android.permission.WAKE_LOCK',
    ]);

    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
    app.service = app.service ?? [];
    if (!app.service.some((s) => s.$?.['android:name'] === '.download.BackgroundDownloadService')) {
      app.service.push({
        $: {
          'android:name': '.download.BackgroundDownloadService',
          'android:exported': 'false',
          'android:foregroundServiceType': 'dataSync',
        },
      });
    }
    return cfg;
  });

  config = withMainApplication(config, (cfg) => {
    const pkg = cfg.android?.package || 'app.baseerah';
    let contents = cfg.modResults.contents;
    if (!contents.includes(`${pkg}.download.BackgroundDownloadPackage`)) {
      contents = contents.replace(
        /^(package\s+[^\n]+\n)/,
        `$1import ${pkg}.download.BackgroundDownloadPackage\n`,
      );
    }
    if (!contents.includes(PKG_MARKER)) {
      contents = contents.replace(
        /PackageList\(this\)\.packages\.apply\s*\{/,
        `PackageList(this).packages.apply {\n          ${PKG_MARKER}\n          add(BackgroundDownloadPackage())`,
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
        'download',
      );
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(path.join(targetDir, 'BackgroundDownloadService.kt'), buildServiceKt(pkg));
      fs.writeFileSync(path.join(targetDir, 'BackgroundDownloadModule.kt'), buildModuleKt(pkg));
      fs.writeFileSync(path.join(targetDir, 'BackgroundDownloadPackage.kt'), buildPackageKt(pkg));

      const proguardFile = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      const pgText = fs.existsSync(proguardFile) ? fs.readFileSync(proguardFile, 'utf8') : '';
      if (!pgText.includes(PROGUARD_MARKER)) {
        fs.writeFileSync(
          proguardFile,
          `${pgText.trimEnd()}\n\n${PROGUARD_MARKER}\n-keep class ${pkg}.download.** { *; }\n`,
        );
      }

      return cfg;
    },
  ]);

  return config;
};
