import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
test("Android prebuild owns presentation and adds three native controls exactly once",async()=>{
  const files=new Map();
  const fake={
    readFileSync(path){
      if(files.has(path))return files.get(path);
      if(path.endsWith("build.gradle"))return "androidx.core:core:1.6.0";
      if(path.endsWith("FirebaseMessagingDelegate.kt"))return "val notification = createNotification(remoteMessage)";
      return "notificationContent.categoryId?.let { addActionsToBuilder(builder, it) }\nreturn builder.build()";
    },
    writeFileSync:(path,value)=>files.set(path,value)
  };
  const manifest={manifest:{application:[{$:{"android:name":".MainApplication"}}]}};
  const app={};
  const plugins={...require("@expo/config-plugins"),
    withAndroidManifest:(config,apply)=>{apply({modResults:manifest});return config},
    withDangerousMod:(_,[,apply])=>apply({modRequest:{projectRoot:"/fixture"}})};
  new Function("module","require",fs.readFileSync("plugins/withPush.js","utf8"))(app,
    id=>id==="fs"?fake:id==="@expo/config-plugins"?plugins:require(id));
  await app.exports({});
  await app.exports({});
  const src=[...files.values()].find(s=>s.includes("CallStyle"));
  for(const id of ["Reply","Read","Mute"])assert.equal(src.split('prefix+"'+id+'"').length,2);
  assert.match(src,/TextInputNotificationAction/);
  assert.match(src,/category == "brelapView".*?"viewNotice","View"/s);
  assert.match(src,/DEFAULT_RINGTONE_URI/);
  assert.match(src,/FLAG_INSISTENT/);
  const delegate=[...files.values()].find(s=>s.includes("nativeIncomingCall"));
  assert.match(delegate,/left <= 0/);
  assert.match(delegate,/NotificationRequest\(call,content,FirebaseNotificationTrigger/);
  assert.match(delegate,/manager.cancel/);
  assert.equal(delegate.split('optBoolean("nativeIncomingCall")').length,2);
  const metadata=manifest.manifest.application[0]["meta-data"];
  assert.equal(metadata.filter(x=>x.$["android:name"]==="firebase_messaging_notification_delegation_enabled"&&x.$["android:value"]==="false").length,1);
});
