package com.fixora.effects;

import android.graphics.Bitmap;
import android.graphics.Matrix;
import com.facebook.react.bridge.Promise;
import java.io.File;
import java.io.FileOutputStream;
import java.util.concurrent.atomic.AtomicReference;

final class Capture {
    private static final AtomicReference<Capture> pending = new AtomicReference<>();
    final Promise promise;
    final File dir;
    final String mode;

    Capture(File dir, String mode, Promise promise) {
        this.dir=dir;
        this.promise=promise;
        this.mode=mode;
    }

    void request() {
        if (!pending.compareAndSet(null,this)) {
            promise.reject("busy","Camera is busy");
            return;
        }
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(()->{
            if (pending.compareAndSet(this,null)) promise.reject("timeout","Camera warming up. Try again.");
        },3500);
    }

    static Capture take(String mode) {
        Capture c=pending.get();
        return c!=null && mode.equals(c.mode) && pending.compareAndSet(c,null) ? c : null;
    }

    void write(int[] pixels,int w,int h,int rotation) {
        new Thread(()->{
            try {
                Bitmap raw=Bitmap.createBitmap(pixels,w,h,Bitmap.Config.ARGB_8888);
                Matrix m=new Matrix();
                m.postRotate(rotation);
                Bitmap photo=Bitmap.createBitmap(raw,0,0,w,h,m,true);
                File file=File.createTempFile("post-", ".jpg",dir);
                try(FileOutputStream stream=new FileOutputStream(file)){
                    if(!photo.compress(Bitmap.CompressFormat.JPEG,94,stream))throw new java.io.IOException();
                }
                photo.recycle();
                if(raw!=photo)raw.recycle();
                promise.resolve(android.net.Uri.fromFile(file).toString());
            } catch(Exception e){promise.reject("capture",e);}
        },"FixoraPhoto").start();
    }
}
