package com.fixora.effects;

import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.uimanager.ViewManager;
import com.oney.WebRTCModule.videoEffects.ProcessorProvider;
import java.util.Collections;
import java.util.List;
import java.util.Map;

public final class LiveEffectsPackage implements ReactPackage {
    @Override public List<NativeModule> createNativeModules(ReactApplicationContext context) {
        return Collections.singletonList(new Capability(context));
    }

    @Override public List<ViewManager> createViewManagers(ReactApplicationContext context) {
        return Collections.emptyList();
    }

    public static final class Capability extends ReactContextBaseJavaModule {
        Capability(ReactApplicationContext context) {
            super(context);
            android.content.res.AssetManager assets = context.getAssets();
            for (String mode : new String[]{"original","mono","noir","glasses","shades","neon","sparkle","color_negative","darker","increase_contrast","linear_contrast","medium_contrast","cross_process","vintage","strong_contrast","lighter","negative","bright", "smooth", "repair", "store", "cover1", "cover2"}) {
                ProcessorProvider.addProcessor("fixora.camera." + mode, () -> new LiveProcessor("camera." + mode, assets));
                ProcessorProvider.addProcessor("fixora." + mode, () -> new LiveProcessor(mode, assets));
            }
        }

        @com.facebook.react.bridge.ReactMethod
        public void capture(String mode, com.facebook.react.bridge.Promise promise) {
            new Capture(getReactApplicationContext().getCacheDir(),mode,promise).request();
        }

        @com.facebook.react.bridge.ReactMethod
        public void thumbnail(String mode, com.facebook.react.bridge.Promise promise) {
            try(java.io.InputStream stream=getReactApplicationContext().getAssets().open("fixora/portrait.jpg")){
                android.graphics.Bitmap image=android.graphics.Bitmap.createScaledBitmap(android.graphics.BitmapFactory.decodeStream(stream),144,144,true).copy(android.graphics.Bitmap.Config.ARGB_8888,true);
                int[] pixels=new int[144*144];
                image.getPixels(pixels,0,144,0,0,144,144);
                int[][] lut=FilmCurves.get(mode);
                for(int i=0;i<pixels.length;i++){
                    int p=pixels[i],r=(p>>16)&255,g=(p>>8)&255,b=p&255;
                    if(lut!=null){r=lut[0][r];g=lut[1][g];b=lut[2][b];}
                    else if(mode.equals("mono")||mode.equals("noir")){
                        int y=(77*r+150*g+29*b)/256;
                        if(mode.equals("noir"))y=Math.min(255,Math.max(0,128+(y-128)*13/10));
                        r=g=b=y;
                    }
                    pixels[i]=android.graphics.Color.rgb(r,g,b);
                }
                image.setPixels(pixels,0,144,0,0,144,144);
                java.io.ByteArrayOutputStream bytes=new java.io.ByteArrayOutputStream();
                image.compress(android.graphics.Bitmap.CompressFormat.JPEG,88,bytes);
                image.recycle();
                promise.resolve("data:image/jpeg;base64,"+android.util.Base64.encodeToString(bytes.toByteArray(),android.util.Base64.NO_WRAP));
            }catch(Exception e){promise.reject("PREVIEW",e);}
        }

        @Override public String getName() { return "FixoraLiveEffects"; }
        @Override public Map<String, Object> getConstants() {
            // OTA metadata can change independently of the installed Google services resources.
            ReactApplicationContext app = getReactApplicationContext();
            Map<String, Object> values = new java.util.HashMap<>();
            values.put("version", 4);
            values.put("pushStyle", 2);
            values.put("nativeActions", true);
            values.put("nativeIncomingCall", true);
            values.put("firebaseMessaging", app.getResources().getIdentifier(
                "gcm_defaultSenderId", "string", app.getPackageName()) != 0);
            return values;
        }
    }
}
