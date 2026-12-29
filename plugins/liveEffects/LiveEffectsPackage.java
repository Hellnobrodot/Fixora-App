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
            for (String mode : new String[]{"original","glasses","shades","neon","sparkle","color_negative","darker","increase_contrast","linear_contrast","medium_contrast","cross_process","vintage","strong_contrast","lighter","negative","bright", "smooth", "repair", "store", "cover1", "cover2"}) {
                ProcessorProvider.addProcessor("fixora.camera." + mode, () -> new LiveProcessor("camera." + mode, assets));
                ProcessorProvider.addProcessor("fixora." + mode, () -> new LiveProcessor(mode, assets));
            }
        }

        @com.facebook.react.bridge.ReactMethod
        public void capture(String mode, com.facebook.react.bridge.Promise promise) {
            new Capture(getReactApplicationContext().getCacheDir(),mode,promise).request();
        }

        @Override public String getName() { return "FixoraLiveEffects"; }
        @Override public Map<String, Object> getConstants() {
            return Collections.singletonMap("version", 3);
        }
    }
}
