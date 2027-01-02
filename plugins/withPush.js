// Expo SDK 54. Extend its notification builder while retaining Expo's response intents.
const {withDangerousMod,withAndroidManifest,AndroidConfig}=require('@expo/config-plugins');
const fs=require('fs'), path=require('path');
const nativeActions = `      val category = fx?.optString("actions")?.takeIf { it.isNotBlank() } ?: content.categoryId
      if (category == "fixoraChat" || category == "brelapComment") {
        builder.setOnlyAlertOnce(true)
        val prefix = if (category == "fixoraChat") "fx" else "comment"
        builder.setCategory(if (prefix == "fx") NotificationCompat.CATEGORY_MESSAGE else NotificationCompat.CATEGORY_SOCIAL)
        builder.addAction(buildTextInputAction(TextInputNotificationAction(prefix+"Reply","Reply",true,"Reply")))
        builder.addAction(buildButtonAction(NotificationAction(prefix+"Read","Mark as read",true)))
        builder.addAction(buildButtonAction(NotificationAction(prefix+"Mute","Mute 1h",true)))
      } else if (category == "brelapView") {
        builder.addAction(buildButtonAction(NotificationAction("viewNotice","View",true)))
      } else {
        category?.let { addActionsToBuilder(builder,it) }
      }`;
function ownPresentation(config) {
  return withAndroidManifest(config, mod=>{
    const app=AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(
      app,"firebase_messaging_notification_delegation_enabled","false"
    );
    return mod;
  });
}
module.exports=config=>withDangerousMod(ownPresentation(config),['android',async mod=>{

  const gradle=path.join(mod.modRequest.projectRoot,"node_modules/expo-notifications/android/build.gradle");
  fs.writeFileSync(gradle,fs.readFileSync(gradle,"utf8").replace("androidx.core:core:1.6.0","androidx.core:core:1.15.0"));
  const base=path.join(mod.modRequest.projectRoot,'node_modules/expo-notifications/android/src/main/java/expo/modules/notifications');
  function patch(file,anchor,code){
    const dest=path.join(base,file+'.kt');
    const src=fs.readFileSync(dest,'utf8');
    if(src.includes('// Brelap notifications')) {
      if(file.endsWith('/ExpoNotificationBuilder') && !src.includes('category == "brelapView"')){
        if(src.includes('prefix+"Mute"')){
          const start=src.indexOf('      val category = fx?.optString("actions")');
          const end=src.indexOf('\n    }',start);
          if(start<0||end<0)throw Error('Unexpected Android action block');
          fs.writeFileSync(dest,src.slice(0,start)+nativeActions+src.slice(end));
          return;
        }
        const prior='      (content.categoryId ?: fx?.optString("actions")?.takeIf { it.isNotBlank() })?.let { addActionsToBuilder(builder,it) }';
        if(!src.includes(prior)) throw Error("Unexpected previous Brelap notification patch");
        fs.writeFileSync(dest,src.replace(prior,nativeActions));
      }
      return;
    }
    if(!src.includes(anchor)) throw Error('Review Expo notification changes in '+file);
    fs.writeFileSync(dest,src.replace(anchor,'// Brelap notifications\n'+code));
  }
  patch('notifications/presentation/builders/ExpoNotificationBuilder','notificationContent.categoryId?.let { addActionsToBuilder(builder, it) }',`
    val fx = content.body
    val callId = fx?.optString("callId").orEmpty()
    val photo = fx?.optString("avatar").orEmpty()
    val face = if (photo.startsWith("https://epnlgpakpkydkcfhjohl.supabase.co/storage/v1/object/public/avatars/")) {
      downloadImage(android.net.Uri.parse(photo), 800, 800)?.let { bitmap ->
        val square = android.media.ThumbnailUtils.extractThumbnail(bitmap, 128, 128)
        val circle = Bitmap.createBitmap(128,128,Bitmap.Config.ARGB_8888)
        val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
        paint.shader = android.graphics.BitmapShader(square,android.graphics.Shader.TileMode.CLAMP,android.graphics.Shader.TileMode.CLAMP)
        android.graphics.Canvas(circle).drawCircle(64f,64f,64f,paint)
        circle
      }
    } else null
    builder.setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
    if (callId.isNotEmpty()) {
      // Existing notification channels cannot change their sound after installation.
      if (Build.VERSION.SDK_INT >= 26) {
        val manager = context.getSystemService(android.app.NotificationManager::class.java)
        val old = manager.getNotificationChannel("incoming-calls")
        builder.setChannelId("incoming-calls")
        if (old == null || (old.importance >= 4 && old.sound == Settings.System.DEFAULT_NOTIFICATION_URI)) {
          val channel = android.app.NotificationChannel("brelap-voice-v2","Brelap calls",android.app.NotificationManager.IMPORTANCE_HIGH)
          val attrs = android.media.AudioAttributes.Builder()
            .setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
            .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
          channel.setSound(Settings.System.DEFAULT_RINGTONE_URI,attrs)
          channel.vibrationPattern = longArrayOf(0,550,320,550,1580)
          channel.enableVibration(old?.shouldVibrate() ?: true)
          manager.createNotificationChannel(channel)
          builder.setChannelId(channel.id)
        }
      }
      builder.setOngoing(true).setAutoCancel(true)
      val caller = androidx.core.app.Person.Builder().setName(content.title ?: "Brelap caller").setImportant(true)
      face?.let { caller.setIcon(androidx.core.graphics.drawable.IconCompat.createWithBitmap(it)) }
      fun intentFor(id:String,label:String) = createNotificationResponseIntent(context, notification, NotificationAction(id,label,true))
      builder.setStyle(NotificationCompat.CallStyle.forIncomingCall(caller.build(),intentFor("fxDecline","Reject"),intentFor("fxAnswer","Answer")).setIsVideo(fx?.optBoolean("video") == true))
      builder.setCategory(NotificationCompat.CATEGORY_CALL).setPriority(NotificationCompat.PRIORITY_MAX)
      builder.setTimeoutAfter(((fx?.optLong("expiresAt") ?: 0L)-System.currentTimeMillis()).coerceIn(1000L,40000L))
      builder.extras.putString("fixoraCallId",callId)
    } else {
${nativeActions}
    }`);
  const builder=path.join(base,'notifications/presentation/builders/ExpoNotificationBuilder.kt');
  const source=fs.readFileSync(builder,'utf8');
  if(!source.includes('FLAG_INSISTENT')){
    if(!source.includes('return builder.build()'))throw Error('Check SDK builder return');
    fs.writeFileSync(builder,source.replace('return builder.build()',`face?.let { builder.setLargeIcon(it) }
    val isSilentCall = !shouldPlaySound()
    return builder.build().apply {
      if(callId.isNotEmpty()) {
        flags = flags or Notification.FLAG_INSISTENT
        if(Build.VERSION.SDK_INT < 26 && !isSilentCall) {
          defaults = defaults and Notification.DEFAULT_SOUND.inv()
          sound = Settings.System.DEFAULT_RINGTONE_URI
          audioAttributes = android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build()
        }
      }
    }`));
  }
  patch('service/delegates/FirebaseMessagingDelegate','val notification = createNotification(remoteMessage)',`
    val fx = runCatching { org.json.JSONObject(remoteMessage.data["body"] ?: "{}") }.getOrNull()
    val end = fx?.optString("endCall").orEmpty()
    val history = context.getSharedPreferences("brelap.call.stop", Context.MODE_PRIVATE)
    if (end.isNotEmpty()) {
      history.edit().putString("last",end).apply()
      val manager = context.getSystemService(android.app.NotificationManager::class.java)
      manager.activeNotifications.filter { it.notification.extras.getString("fixoraCallId") == end }.forEach { manager.cancel(it.tag,it.id) }
      return
    }
    // The server sends a data-only FCM payload to this receiver. A top-level
    // notification would be rendered by Play Services without our CallStyle.
    if (fx != null && fx.optBoolean("nativeIncomingCall")) {
      val call = fx.optString("callId")
      val left = fx.optLong("expiresAt") - System.currentTimeMillis()
      if (call.isBlank() || left <= 0 || history.getString("last",null) == call) return
      val content = expo.modules.notifications.notifications.model.NotificationContent.Builder()
        .setTitle(fx.optString("sender").ifBlank { "Brelap" })
        .setText(if(fx.optBoolean("video")) "Incoming video call" else "Incoming voice call")
        .setCategoryId("fixoraCall").setSticky(true).setAutoDismiss(true)
        .setBody(fx).useDefaultSound().build()
      val request = NotificationRequest(call,content,FirebaseNotificationTrigger(remoteMessage))
      NotificationsService.receive(context, Notification(request,Date(remoteMessage.sentTime)))
      if (android.os.Build.VERSION.SDK_INT < 26) {
        android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
          val manager = context.getSystemService(android.app.NotificationManager::class.java)
          manager.activeNotifications.filter { it.tag == call }.forEach { manager.cancel(it.tag,it.id) }
        },left.coerceAtMost(42000L))
      }
      return
    }
    if (fx?.optBoolean("localPreview")==true) {
      // Post a private placeholder even when Android cannot start the JS task.
      // The decrypted preview replaces the same tag and only alerts once.
      val id = fx.optString("notificationId")
      if (id.isNotEmpty() && !fx.has("commentPreview") && !fx.has("callId") && !fx.has("ringAudioId")) {
        val content = expo.modules.notifications.notifications.model.NotificationContent.Builder()
          .setTitle(fx.optString("sender","Brelap"))
          .setText("Sent you a message")
          .setCategoryId("fixoraChat")
          .setBody(org.json.JSONObject().put("notificationId",id).put("actions","fixoraChat"))
          .useDefaultSound().build()
        NotificationsService.receive(context, Notification(NotificationRequest(id,content,FirebaseNotificationTrigger(remoteMessage)), Date(remoteMessage.sentTime)))
      }
      runTaskManagerTasks(context.applicationContext, RemoteMessageSerializer.toBundle(remoteMessage))
      return
    }
    val notification = createNotification(remoteMessage)`);
  return mod;
}]);
