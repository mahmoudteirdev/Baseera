/**
 * Config plugin: Native Android ForegroundService + AlarmManager Adhan engine.
 * Keeps prayer-time Adhan playing smoothly even when pulling down the notification shade
 * or locking the screen, with a persistent «إيقاف الأذان» action button and boot survival.
 */
const fs = require('fs');
const path = require('path');
const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
} = require('expo/config-plugins');

const PKG_MARKER = '// baseerah: AdhanAlarmPackage';
const PROGUARD_MARKER = '# baseerah: AdhanAlarmService keep rules';

function buildServiceKt(pkg) {
  return `package ${pkg}.adhan

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import ${pkg}.R

class AdhanAlarmService : Service() {
  private var mediaPlayer: MediaPlayer? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private var audioManager: AudioManager? = null
  private var focusRequest: AudioFocusRequest? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      stopPlayback()
      return START_NOT_STICKY
    }

    val soundName = intent?.getStringExtra(EXTRA_SOUND) ?: "adhan_makkah"
    val title = intent?.getStringExtra(EXTRA_TITLE) ?: "حان وقت الصلاة 🕌"
    val body = intent?.getStringExtra(EXTRA_BODY) ?: "الله أكبر، الله أكبر"

    ensureSilentChannel()
    val notification = buildNotification(title, body)

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ServiceCompat.startForeground(
        this,
        NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK,
      )
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }

    startMedia(soundName)
    return START_NOT_STICKY
  }

  private fun ensureSilentChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (nm.getNotificationChannel(CHANNEL_ID) != null) return
    val channel = NotificationChannel(
      CHANNEL_ID,
      "تشغيل الأذان المستمر",
      NotificationManager.IMPORTANCE_HIGH,
    ).apply {
      description = "إشعار مستمر لصدوح الأذان مع زر الإيقاف"
      setSound(null, null)
      enableVibration(false)
      lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
    }
    nm.createNotificationChannel(channel)
  }

  private fun buildNotification(title: String, body: String): android.app.Notification {
    val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse("baseerah://prayer")).apply {
      setPackage(packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    }
    val openPi = PendingIntent.getActivity(
      this,
      1,
      openIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    val stopIntent = Intent(this, AdhanAlarmService::class.java).apply {
      action = ACTION_STOP
    }
    val stopPi = PendingIntent.getService(
      this,
      2,
      stopIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    val smallIcon = resources
      .getIdentifier("notification_icon", "drawable", packageName)
      .takeIf { it != 0 } ?: applicationInfo.icon

    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(smallIcon)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setAutoCancel(false)
      .setSilent(true)
      .setContentIntent(openPi)
      .addAction(android.R.drawable.ic_media_pause, "إيقاف الأذان", stopPi)
      .build()
  }

  private fun startMedia(soundName: String) {
    releaseMediaOnly()
    acquireWakeLock()
    requestAlarmFocus()

    val resId = AdhanResources.resolveIdOrDefault(this, soundName)

    if (resId == 0) {
      stopPlayback()
      return
    }

    try {
      val attrs = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
        .build()

      val player = MediaPlayer().apply {
        setAudioAttributes(attrs)
        val afd = resources.openRawResourceFd(resId)
        setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
        afd.close()
        setOnCompletionListener { stopPlayback() }
        setOnErrorListener { _, _, _ ->
          stopPlayback()
          true
        }
        prepare()
        start()
      }
      mediaPlayer = player
      isPlaying = true
    } catch (_: Throwable) {
      stopPlayback()
    }
  }

  private fun acquireWakeLock() {
    try {
      if (wakeLock?.isHeld == true) return
      val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
      wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "${pkg}:AdhanWakeLock").apply {
        setReferenceCounted(false)
        acquire(6 * 60 * 1000L)
      }
    } catch (_: Throwable) {}
  }

  private fun requestAlarmFocus() {
    try {
      val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
      audioManager = am
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val attrs = AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_ALARM)
          .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
          .build()
        val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
          .setAudioAttributes(attrs)
          .setAcceptsDelayedFocusGain(false)
          .build()
        focusRequest = req
        am.requestAudioFocus(req)
      } else {
        @Suppress("DEPRECATION")
        am.requestAudioFocus(null, AudioManager.STREAM_ALARM, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
      }
    } catch (_: Throwable) {}
  }

  private fun releaseMediaOnly() {
    isPlaying = false
    try {
      mediaPlayer?.apply {
        if (isPlaying) stop()
        reset()
        release()
      }
    } catch (_: Throwable) {}
    mediaPlayer = null
  }

  private fun stopPlayback() {
    releaseMediaOnly()
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        focusRequest?.let { audioManager?.abandonAudioFocusRequest(it) }
      } else {
        @Suppress("DEPRECATION")
        audioManager?.abandonAudioFocus(null)
      }
    } catch (_: Throwable) {}
    focusRequest = null

    try {
      if (wakeLock?.isHeld == true) wakeLock?.release()
    } catch (_: Throwable) {}
    wakeLock = null

    try {
      ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    } catch (_: Throwable) {}
    stopSelf()
  }

  override fun onDestroy() {
    releaseMediaOnly()
    try {
      if (wakeLock?.isHeld == true) wakeLock?.release()
    } catch (_: Throwable) {}
    wakeLock = null
    super.onDestroy()
  }

  companion object {
    const val ACTION_START = "${pkg}.adhan.START"
    const val ACTION_STOP = "${pkg}.adhan.STOP"
    const val EXTRA_SOUND = "soundName"
    const val EXTRA_TITLE = "title"
    const val EXTRA_BODY = "body"
    private const val CHANNEL_ID = "adhan_playback_foreground"
    private const val NOTIFICATION_ID = 44091

    @Volatile
    var isPlaying: Boolean = false
  }
}
`;
}

function buildSchedulerKt(pkg) {
  return `package ${pkg}.adhan

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject

object AdhanAlarmScheduler {
  private const val PREFS = "baseerah_adhan_alarms"
  private const val KEY_LIST = "alarms_json"
  private const val BASE_REQ_CODE = 44100
  private const val MAX_SLOTS = 64

  fun scheduleFromJson(context: Context, jsonStr: String) {
    cancelAllAlarmsOnly(context)
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    prefs.edit().putString(KEY_LIST, jsonStr).apply()
    scheduleStored(context)
  }

  fun scheduleStored(context: Context) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val raw = prefs.getString(KEY_LIST, null) ?: return
    val arr = try { JSONArray(raw) } catch (_: Throwable) { return }
    val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val now = System.currentTimeMillis()
    val kept = JSONArray()

    for (i in 0 until arr.length()) {
      val obj = arr.optJSONObject(i) ?: continue
      val at = obj.optLong("triggerAtMs", 0L)
      if (at <= now) continue
      kept.put(obj)
      val reqCode = BASE_REQ_CODE + (kept.length() - 1)
      if (reqCode >= BASE_REQ_CODE + MAX_SLOTS) break

      val intent = Intent(context, AdhanAlarmReceiver::class.java).apply {
        action = AdhanAlarmReceiver.ACTION_FIRE
        putExtra(AdhanAlarmService.EXTRA_SOUND, obj.optString("soundName", "adhan_makkah"))
        putExtra(AdhanAlarmService.EXTRA_TITLE, obj.optString("title", "حان وقت الصلاة 🕌"))
        putExtra(AdhanAlarmService.EXTRA_BODY, obj.optString("body", "الله أكبر، الله أكبر"))
      }
      val pi = PendingIntent.getBroadcast(
        context,
        reqCode,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )

      val canExact = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        am.canScheduleExactAlarms()
      } else {
        true
      }

      try {
        if (canExact) {
          val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse("baseerah://prayer")).apply {
            setPackage(context.packageName)
          }
          val showPi = PendingIntent.getActivity(
            context,
            reqCode,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
          )
          am.setAlarmClock(AlarmManager.AlarmClockInfo(at, showPi), pi)
        } else {
          am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
        }
      } catch (_: SecurityException) {
        try {
          am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
        } catch (_: Throwable) {}
      }
    }

    prefs.edit().putString(KEY_LIST, kept.toString()).apply()
  }

  fun cancelAll(context: Context) {
    cancelAllAlarmsOnly(context)
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(KEY_LIST).apply()
  }

  private fun cancelAllAlarmsOnly(context: Context) {
    val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    for (offset in 0 until MAX_SLOTS) {
      val intent = Intent(context, AdhanAlarmReceiver::class.java).apply {
        action = AdhanAlarmReceiver.ACTION_FIRE
      }
      val pi = PendingIntent.getBroadcast(
        context,
        BASE_REQ_CODE + offset,
        intent,
        PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE,
      )
      if (pi != null) {
        am.cancel(pi)
        pi.cancel()
      }
    }
  }
}
`;
}

function buildReceiverKt(pkg) {
  return `package ${pkg}.adhan

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat

class AdhanAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      Intent.ACTION_BOOT_COMPLETED,
      Intent.ACTION_TIME_CHANGED,
      Intent.ACTION_TIMEZONE_CHANGED,
      "android.intent.action.MY_PACKAGE_REPLACED" -> {
        AdhanAlarmScheduler.scheduleStored(context)
      }
      ACTION_FIRE -> {
        val svc = Intent(context, AdhanAlarmService::class.java).apply {
          action = AdhanAlarmService.ACTION_START
          putExtra(AdhanAlarmService.EXTRA_SOUND, intent.getStringExtra(AdhanAlarmService.EXTRA_SOUND))
          putExtra(AdhanAlarmService.EXTRA_TITLE, intent.getStringExtra(AdhanAlarmService.EXTRA_TITLE))
          putExtra(AdhanAlarmService.EXTRA_BODY, intent.getStringExtra(AdhanAlarmService.EXTRA_BODY))
        }
        ContextCompat.startForegroundService(context, svc)
      }
    }
  }

  companion object {
    const val ACTION_FIRE = "${pkg}.adhan.ALARM"
  }
}
`;
}

function buildModuleKt(pkg) {
  return `package ${pkg}.adhan

import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class AdhanAlarmModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "AdhanAlarm"

  @ReactMethod
  fun scheduleAlarms(alarmsJson: String, promise: Promise) {
    try {
      AdhanAlarmScheduler.scheduleFromJson(reactContext, alarmsJson)
      promise.resolve(true)
    } catch (t: Throwable) {
      promise.reject("SCHEDULE_ERROR", t)
    }
  }

  @ReactMethod
  fun cancelAllAlarms(promise: Promise) {
    try {
      AdhanAlarmScheduler.cancelAll(reactContext)
      promise.resolve(true)
    } catch (t: Throwable) {
      promise.reject("CANCEL_ERROR", t)
    }
  }

  @ReactMethod
  fun stopAdhan(promise: Promise) {
    try {
      val intent = Intent(reactContext, AdhanAlarmService::class.java).apply {
        action = AdhanAlarmService.ACTION_STOP
      }
      reactContext.startService(intent)
      promise.resolve(true)
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun testAdhan(soundName: String, title: String, body: String, promise: Promise) {
    try {
      val intent = Intent(reactContext, AdhanAlarmService::class.java).apply {
        action = AdhanAlarmService.ACTION_START
        putExtra(AdhanAlarmService.EXTRA_SOUND, soundName)
        putExtra(AdhanAlarmService.EXTRA_TITLE, title)
        putExtra(AdhanAlarmService.EXTRA_BODY, body)
      }
      ContextCompat.startForegroundService(reactContext, intent)
      promise.resolve(true)
    } catch (t: Throwable) {
      promise.reject("TEST_ERROR", t)
    }
  }

  @ReactMethod
  fun isAdhanPlaying(promise: Promise) {
    promise.resolve(AdhanAlarmService.isPlaying)
  }

  override fun getConstants(): Map<String, Any> =
    mapOf("resUris" to AdhanResources.allUris(reactApplicationContext))

  @ReactMethod
  fun getAdhanResUri(soundName: String, promise: Promise) {
    promise.resolve(AdhanResources.resolveUri(reactApplicationContext, soundName))
  }

  @ReactMethod
  fun canScheduleExactAlarms(promise: Promise) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val am = reactContext.getSystemService(Context.ALARM_SERVICE) as AlarmManager
      promise.resolve(am.canScheduleExactAlarms())
    } else {
      promise.resolve(true)
    }
  }
}
`;
}

function buildPackageKt(pkg) {
  return `package ${pkg}.adhan

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class AdhanAlarmPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(AdhanAlarmModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;
}

module.exports = function withAdhanAlarmService(config) {
  // 1. Register Service & Receiver + permissions in AndroidManifest.xml
  config = withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults;
    AndroidConfig.Permissions.ensurePermissions(manifest, [
      'android.permission.RECEIVE_BOOT_COMPLETED',
      'android.permission.WAKE_LOCK',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
      'android.permission.SCHEDULE_EXACT_ALARM',
    ]);

    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);

    app.service = app.service ?? [];
    if (!app.service.some((s) => s.$?.['android:name'] === '.adhan.AdhanAlarmService')) {
      app.service.push({
        $: {
          'android:name': '.adhan.AdhanAlarmService',
          'android:exported': 'false',
          'android:foregroundServiceType': 'mediaPlayback',
        },
      });
    }

    app.receiver = app.receiver ?? [];
    if (!app.receiver.some((r) => r.$?.['android:name'] === '.adhan.AdhanAlarmReceiver')) {
      app.receiver.push({
        $: {
          'android:name': '.adhan.AdhanAlarmReceiver',
          'android:exported': 'false',
        },
        'intent-filter': [
          {
            action: [
              { $: { 'android:name': 'android.intent.action.BOOT_COMPLETED' } },
              { $: { 'android:name': 'android.intent.action.TIME_SET' } },
              { $: { 'android:name': 'android.intent.action.TIMEZONE_CHANGED' } },
              { $: { 'android:name': 'android.intent.action.MY_PACKAGE_REPLACED' } },
            ],
          },
        ],
      });
    }
    return cfg;
  });

  // 2. Register AdhanAlarmPackage in MainApplication.kt
  config = withMainApplication(config, (cfg) => {
    const pkg = cfg.android?.package || 'app.baseerah';
    let contents = cfg.modResults.contents;
    if (!contents.includes(`${pkg}.adhan.AdhanAlarmPackage`)) {
      contents = contents.replace(
        /^(package\s+[^\n]+\n)/,
        `$1import ${pkg}.adhan.AdhanAlarmPackage\n`,
      );
    }
    if (!contents.includes(PKG_MARKER)) {
      contents = contents.replace(
        /PackageList\(this\)\.packages\.apply\s*\{/,
        `PackageList(this).packages.apply {\n          ${PKG_MARKER}\n          add(AdhanAlarmPackage())`,
      );
    }
    cfg.modResults.contents = contents;
    return cfg;
  });

// Helper Kotlin file keeping explicit R.raw.* references so R8 shrinkResources never strips Adhan MP3s.
function buildResourcesKt(pkg) {
  return `package ${pkg}.adhan

import android.content.Context
import ${pkg}.R

internal object AdhanResources {
  private val KNOWN_IDS: Map<String, Int> = mapOf(
    "adhan_makkah" to R.raw.adhan_makkah,
    "adhan_abdulbasit" to R.raw.adhan_abdulbasit,
    "adhan_alafasy" to R.raw.adhan_alafasy,
    "adhan_qatami" to R.raw.adhan_qatami,
    "adhan_fajr" to R.raw.adhan_fajr,
    "adhan_zahrani" to R.raw.adhan_zahrani,
  )

  fun lookupExactId(context: Context, soundName: String): Int {
    val cleanName = soundName.removeSuffix(".mp3")
    return KNOWN_IDS[cleanName]
      ?: context.resources.getIdentifier(cleanName, "raw", context.packageName)
  }

  fun resolveIdOrDefault(context: Context, soundName: String): Int =
    lookupExactId(context, soundName).takeIf { it != 0 } ?: R.raw.adhan_makkah

  fun resolveUri(context: Context, soundName: String): String {
    val resId = lookupExactId(context, soundName)
    if (resId == 0) return ""
    return "android.resource://" + context.packageName + "/" + resId
  }

  fun allUris(context: Context): Map<String, String> =
    KNOWN_IDS.mapValues { (_, resId) ->
      "android.resource://" + context.packageName + "/" + resId
    }
}
`;
}

// 3. Emit Kotlin native sources + ProGuard/R8 resource keep rules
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
        'adhan',
      );
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(path.join(targetDir, 'AdhanResources.kt'), buildResourcesKt(pkg));
      fs.writeFileSync(path.join(targetDir, 'AdhanAlarmService.kt'), buildServiceKt(pkg));
      fs.writeFileSync(path.join(targetDir, 'AdhanAlarmScheduler.kt'), buildSchedulerKt(pkg));
      fs.writeFileSync(path.join(targetDir, 'AdhanAlarmReceiver.kt'), buildReceiverKt(pkg));
      fs.writeFileSync(path.join(targetDir, 'AdhanAlarmModule.kt'), buildModuleKt(pkg));
      fs.writeFileSync(path.join(targetDir, 'AdhanAlarmPackage.kt'), buildPackageKt(pkg));

      // Guard @raw/adhan_* against R8 resource shrinking during clean CI builds (including notification channels).
      const rawDir = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'raw');
      fs.mkdirSync(rawDir, { recursive: true });
      fs.writeFileSync(
        path.join(rawDir, 'keep.xml'),
        '<resources xmlns:tools="http://schemas.android.com/tools"\n  tools:keep="@raw/adhan_*"\n  tools:shrinkMode="safe" />\n',
      );

      const proguardFile = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      const pgText = fs.existsSync(proguardFile) ? fs.readFileSync(proguardFile, 'utf8') : '';
      if (!pgText.includes(PROGUARD_MARKER)) {
        fs.writeFileSync(
          proguardFile,
          `${pgText.trimEnd()}\n\n${PROGUARD_MARKER}\n-keep class ${pkg}.adhan.** { *; }\n`,
        );
      }
      return cfg;
    },
  ]);

  return config;
};
