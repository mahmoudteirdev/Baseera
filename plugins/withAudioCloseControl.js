/**
 * Config plugin: Patches expo-audio's Android AudioControlsService & AudioMediaSessionCallback
 * during `expo prebuild` (CNG) so the media notification can ALWAYS be closed or cleared:
 *  1. Detaches Foreground Service priority (`STOP_FOREGROUND_DETACH`) and clears `ongoing` when
 *     paused (`!isPlaying && !playWhenReady`), enabling Android/Samsung's Clear & swipe-to-dismiss.
 *  2. Adds an explicit Stop/Close button (`ACTION_STOP_CLOSE` / `CommandButton.ICON_STOP`) to
 *     both Media3 `SLOT_OVERFLOW` (API 33+) and NotificationCompat actions (API <= 32).
 *  3. Attaches `setDeleteIntent` (via an in-process BroadcastReceiver) and `onTaskRemoved` so
 *     clearing/swiping the notification or removing the paused task cleanly stops playback and
 *     removes the notification.
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const MARKER = '// baseerah: audio-close-control-v1';

function replaceExact(src, target, replacement, label) {
  if (!src.includes(target)) {
    throw new Error(`[withAudioCloseControl] Expected anchor not found for ${label}`);
  }
  return src.replace(target, replacement);
}

function patchAudioControlsService(filePath) {
  if (!fs.existsSync(filePath)) return false;
  let src = fs.readFileSync(filePath, 'utf8');
  if (src.includes(MARKER)) return false;

  src = `${MARKER}\n${src}`;

  // 1. Add broadcast receiver fields for in-process deleteIntent / close button
  src = replaceExact(
    src,
    '  var playbackListener: Player.Listener? = null',
    `  var playbackListener: Player.Listener? = null
  private var closeReceiverRegistered = false
  private val closeBroadcastReceiver = object : android.content.BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      if (intent?.action == ACTION_STOP_CLOSE) {
        stopAndClose()
      }
    }
  }`,
    'closeBroadcastReceiver fields',
  );

  // 2. Handle ACTION_STOP_CLOSE upfront in onStartCommand & in action dispatch
  src = replaceExact(
    src,
    `  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    ensureForegroundNotification()`,
    `  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP_CLOSE) {
      stopAndClose()
      return START_NOT_STICKY
    }
    ensureForegroundNotification()`,
    'onStartCommand early close check',
  );

  src = replaceExact(
    src,
    `        ACTION_NEXT_TRACK -> nextTrack()
        ACTION_PREVIOUS_TRACK -> previousTrack()`,
    `        ACTION_NEXT_TRACK -> nextTrack()
        ACTION_PREVIOUS_TRACK -> previousTrack()
        ACTION_STOP_CLOSE -> stopAndClose()`,
    'onStartCommand switch close',
  );

  // 3. Register receiver in onCreate
  src = replaceExact(
    src,
    `  override fun onCreate() {
    super.onCreate()
    audioManager = getSystemService(AUDIO_SERVICE) as AudioManager
    createNotificationChannelIfNeeded()
  }`,
    `  override fun onCreate() {
    super.onCreate()
    audioManager = getSystemService(AUDIO_SERVICE) as AudioManager
    createNotificationChannelIfNeeded()
    try {
      androidx.core.content.ContextCompat.registerReceiver(
        this,
        closeBroadcastReceiver,
        android.content.IntentFilter(ACTION_STOP_CLOSE),
        androidx.core.content.ContextCompat.RECEIVER_NOT_EXPORTED
      )
      closeReceiverRegistered = true
    } catch (_: Exception) {}
  }`,
    'onCreate receiver register',
  );

  // 4. Add broadcast PendingIntent builder for close/delete intents
  src = replaceExact(
    src,
    `  private fun buildActionPendingIntent(action: String): PendingIntent {`,
    `  private fun buildBroadcastPendingIntent(action: String): PendingIntent {
    val intent = Intent(action).setPackage(packageName)
    return PendingIntent.getBroadcast(
      this,
      action.hashCode(),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  private fun buildActionPendingIntent(action: String): PendingIntent {`,
    'buildBroadcastPendingIntent',
  );

  // 5. Make notification dismissible when paused + attach setDeleteIntent + API<=32 Close action
  src = replaceExact(
    src,
    `      .setContentIntent(buildContentIntent())
      .setAutoCancel(false)
      .setCategory(NotificationCompat.CATEGORY_TRANSPORT)`,
    `      .setContentIntent(buildContentIntent())
      .setDeleteIntent(buildBroadcastPendingIntent(ACTION_STOP_CLOSE))
      .setOngoing(session.player.isPlaying || session.player.playWhenReady)
      .setAutoCancel(false)
      .setCategory(NotificationCompat.CATEGORY_TRANSPORT)`,
    'buildNotification ongoing & deleteIntent',
  );

  src = replaceExact(
    src,
    `      style.setShowActionsInCompactView(*compactViewIndices.toIntArray())
    }`,
    `      builder.addAction(
        NotificationCompat.Action(
          android.R.drawable.ic_menu_close_clear_cancel,
          "إغلاق",
          buildBroadcastPendingIntent(ACTION_STOP_CLOSE)
        )
      )

      style.setShowActionsInCompactView(*compactViewIndices.toIntArray())
    }`,
    'buildNotification legacy close action',
  );

  // 6. Add Stop/Close CommandButton to Media3 custom layout (API 33+ / Samsung media card)
  src = replaceExact(
    src,
    `    session.setCustomLayout(mediaButtons)
    session.setMediaButtonPreferences(mediaButtons)`,
    `    mediaButtons.add(
      CommandButton.Builder(CommandButton.ICON_STOP)
        .setDisplayName("إغلاق")
        .setEnabled(true)
        .setSessionCommand(SessionCommand(ACTION_STOP_CLOSE, Bundle.EMPTY))
        .setSlots(CommandButton.SLOT_OVERFLOW)
        .build()
    )

    session.setCustomLayout(mediaButtons)
    session.setMediaButtonPreferences(mediaButtons)`,
    'updateSessionCustomLayout close button',
  );

  // 7. Detach foreground priority when paused so Android Clear & swipe work immediately
  src = replaceExact(
    src,
    `    } else {
      notificationManager.notify(notificationId, notification)
    }`,
    `    } else {
      val activePlayer = currentPlayable?.player
      if (activePlayer == null || (!activePlayer.isPlaying && !activePlayer.playWhenReady)) {
        try {
          stopForeground(STOP_FOREGROUND_DETACH)
        } catch (_: Exception) {}
      }
      notificationManager.notify(notificationId, notification)
    }`,
    'postOrStartForegroundNotificationNow detach on pause',
  );

  // 8. Capture active notificationId before clearing currentPlayable + add stopAndClose()
  src = replaceExact(
    src,
    `  private fun clearSessionInternal() {
    val playable = currentPlayable
    playable?.isActiveForLockScreen = false
    removePlayerListener()
    currentMetadata = null
    mediaSession?.release()
    mediaSession = null
    sessionMetadataPlayer = null
    clearArtwork()
    playable?.assignBasicMediaSession()
    currentPlayable = null
    stopForeground(STOP_FOREGROUND_REMOVE)
  }`,
    `  fun stopAndClose() {
    val closeBlock = {
      val playable = currentPlayable
      val activeId = notificationId
      try {
        playable?.player?.pause()
        playable?.player?.stop()
        playable?.player?.clearMediaItems()
      } catch (_: Exception) {}
      clearSessionInternal()
      try {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.cancel(activeId)
        nm.cancel(CHANNEL_ID.hashCode())
      } catch (_: Exception) {}
      stopSelf()
    }
    appContext?.mainQueue?.launch { closeBlock() } ?: closeBlock()
  }

  private fun clearSessionInternal() {
    val activeId = notificationId
    val playable = currentPlayable
    playable?.isActiveForLockScreen = false
    removePlayerListener()
    currentMetadata = null
    mediaSession?.release()
    mediaSession = null
    sessionMetadataPlayer = null
    clearArtwork()
    playable?.assignBasicMediaSession()
    currentPlayable = null
    stopForeground(STOP_FOREGROUND_REMOVE)
    try {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.cancel(activeId)
      nm.cancel(CHANNEL_ID.hashCode())
    } catch (_: Exception) {}
  }`,
    'clearSessionInternal and stopAndClose',
  );

  // 9. Unregister closeBroadcastReceiver & add onTaskRemoved
  src = replaceExact(
    src,
    `  override fun onDestroy() {
    super.onDestroy()`,
    `  override fun onTaskRemoved(rootIntent: Intent?) {
    val player = currentPlayable?.player
    if (player == null || (!player.isPlaying && !player.playWhenReady)) {
      stopAndClose()
    }
    super.onTaskRemoved(rootIntent)
  }

  override fun onDestroy() {
    if (closeReceiverRegistered) {
      try {
        unregisterReceiver(closeBroadcastReceiver)
      } catch (_: Exception) {}
      closeReceiverRegistered = false
    }
    super.onDestroy()`,
    'onTaskRemoved and onDestroy unregister',
  );

  // 10. Promote back to foreground when playing starts/resumes; detach when paused
  src = replaceExact(
    src,
    `      override fun onIsPlayingChanged(isPlaying: Boolean) {
        updateSessionCustomLayout(isPlaying)
        postOrStartForegroundNotification(startInForeground = false)
      }`,
    `      override fun onIsPlayingChanged(isPlaying: Boolean) {
        updateSessionCustomLayout(isPlaying)
        val shouldForeground = isPlaying || currentPlayable?.player?.playWhenReady == true
        postOrStartForegroundNotification(startInForeground = shouldForeground)
      }`,
    'onIsPlayingChanged foreground promotion/detach',
  );

  // 11. Define ACTION_STOP_CLOSE constant
  src = replaceExact(
    src,
    `    const val ACTION_PREVIOUS_TRACK = "expo.modules.audio.action.PREVIOUS_TRACK"`,
    `    const val ACTION_PREVIOUS_TRACK = "expo.modules.audio.action.PREVIOUS_TRACK"
    const val ACTION_STOP_CLOSE = "expo.modules.audio.action.STOP_CLOSE"`,
    'ACTION_STOP_CLOSE constant',
  );

  fs.writeFileSync(filePath, src, 'utf8');
  return true;
}

function patchAudioMediaSessionCallback(filePath) {
  if (!fs.existsSync(filePath)) return false;
  let src = fs.readFileSync(filePath, 'utf8');
  if (src.includes(MARKER)) return false;

  src = `${MARKER}\n${src}`;

  src = replaceExact(
    src,
    `        .add(SessionCommand(AudioControlsService.ACTION_SEEK_FORWARD, Bundle.EMPTY))`,
    `        .add(SessionCommand(AudioControlsService.ACTION_SEEK_FORWARD, Bundle.EMPTY))
        .add(SessionCommand(AudioControlsService.ACTION_STOP_CLOSE, Bundle.EMPTY))`,
    'AudioMediaSessionCallback onConnect ACTION_STOP_CLOSE',
  );

  src = replaceExact(
    src,
    `      AudioControlsService.ACTION_PREVIOUS_TRACK -> {
        service.previousTrack()
        Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
      }`,
    `      AudioControlsService.ACTION_PREVIOUS_TRACK -> {
        service.previousTrack()
        Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
      }
      AudioControlsService.ACTION_STOP_CLOSE -> {
        service.stopAndClose()
        Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
      }`,
    'AudioMediaSessionCallback onCustomCommand ACTION_STOP_CLOSE',
  );

  fs.writeFileSync(filePath, src, 'utf8');
  return true;
}

function withAudioCloseControl(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const root = cfg.modRequest.projectRoot;
      const serviceDir = path.join(
        root,
        'node_modules',
        'expo-audio',
        'android',
        'src',
        'main',
        'java',
        'expo',
        'modules',
        'audio',
        'service',
      );
      patchAudioControlsService(path.join(serviceDir, 'AudioControlsService.kt'));
      patchAudioMediaSessionCallback(path.join(serviceDir, 'AudioMediaSessionCallback.kt'));
      return cfg;
    },
  ]);
}

withAudioCloseControl.patchAudioControlsService = patchAudioControlsService;
withAudioCloseControl.patchAudioMediaSessionCallback = patchAudioMediaSessionCallback;

module.exports = withAudioCloseControl;
