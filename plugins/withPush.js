// Expo SDK 54. Extend its notification builder while retaining Expo's response intents.
const {withDangerousMod}=require('@expo/config-plugins');
const fs=require('fs'), path=require('path');
module.exports=config=>withDangerousMod(config,['android',async mod=>{

  const gradle=path.join(mod.modRequest.projectRoot,"node_modules/expo-notifications/android/build.gradle");
  fs.writeFileSync(gradle,fs.readFileSync(gradle,"utf8").replace("androidx.core:core:1.6.0","androidx.core:core:1.15.0"));
  const base=path.join(mod.modRequest.projectRoot,'node_modules/expo-notifications/android/src/main/java/expo/modules/notifications');
  function patch(file,anchor,code){
    const dest=path.join(base,file+'.kt');
    const src=fs.readFileSync(dest,'utf8');
    if(src.includes('// Fixora notifications')) return;
    if(!src.includes(anchor)) throw Error('Review Expo notification changes in '+file);
    fs.writeFileSync(dest,src.replace(anchor,'// Fixora notifications\n'+code));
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
      val caller = androidx.core.app.Person.Builder().setName(content.title ?: "Fixora caller").setImportant(true)
      face?.let { caller.setIcon(androidx.core.graphics.drawable.IconCompat.createWithBitmap(it)) }
      fun intentFor(id:String,label:String) = createNotificationResponseIntent(context, notification, NotificationAction(id,label,true))
      builder.setStyle(NotificationCompat.CallStyle.forIncomingCall(caller.build(),intentFor("fxDecline","Decline"),intentFor("fxAnswer","Answer")).setIsVideo(fx?.optBoolean("video") == true))
      builder.setCategory(NotificationCompat.CATEGORY_CALL).setPriority(NotificationCompat.PRIORITY_MAX)
      builder.setTimeoutAfter(((fx?.optLong("expiresAt") ?: 0L)-System.currentTimeMillis()).coerceIn(1000L,40000L))
      builder.extras.putString("fixoraCallId",callId)
    } else {
      (content.categoryId ?: fx?.optString("actions")?.takeIf { it.isNotBlank() })?.let { addActionsToBuilder(builder,it) }
    }`);
  const builder=path.join(base,'notifications/presentation/builders/ExpoNotificationBuilder.kt');
  const source=fs.readFileSync(builder,'utf8');
  if(!source.includes('FLAG_INSISTENT')){
    if(!source.includes('return builder.build()'))throw Error('Check SDK builder return');
    fs.writeFileSync(builder,source.replace('return builder.build()',`face?.let { builder.setLargeIcon(it) }
    return builder.build().apply {
      if(callId.isNotEmpty()) flags = flags or Notification.FLAG_INSISTENT
    }`));
  }
  patch('service/delegates/FirebaseMessagingDelegate','val notification = createNotification(remoteMessage)',`
    val fx = runCatching { org.json.JSONObject(remoteMessage.data["body"] ?: "{}") }.getOrNull()
    val end = fx?.optString("endCall").orEmpty()
    if (end.isNotEmpty()) {
      val manager = context.getSystemService(android.app.NotificationManager::class.java)
      manager.activeNotifications.filter { it.notification.extras.getString("fixoraCallId") == end }.forEach { manager.cancel(it.tag,it.id) }
      return
    }
    if (fx?.optBoolean("localPreview")==true) {
      runTaskManagerTasks(context.applicationContext, RemoteMessageSerializer.toBundle(remoteMessage))
      return
    }
    val notification = createNotification(remoteMessage)`);
  return mod;
}]);
