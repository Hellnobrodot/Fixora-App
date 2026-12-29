package com.fixora.effects;

import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.util.Log;
import com.oney.WebRTCModule.videoEffects.VideoFrameProcessor;
import java.io.InputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import org.webrtc.JavaI420Buffer;
import org.webrtc.SurfaceTextureHelper;
import org.webrtc.VideoFrame;

/** One instance per local camera track, on WebRTC's capture thread. */
final class LiveProcessor implements VideoFrameProcessor {
    private final String mode;
    private final AssetManager assets;
    private int width, height, rotation;
    private byte[] y, u, v, filtered, by, bu, bv;
    private boolean failed;
    private FaceLens lens;
    private final boolean camera;
    private final int[][] curves;

    LiveProcessor(String mode, AssetManager assets) {
        camera = mode.startsWith("camera.");
        this.mode = camera ? mode.substring(7) : mode;
        curves = FilmCurves.get(this.mode);
        this.assets = assets;
    }

    @Override public VideoFrame process(VideoFrame frame, SurfaceTextureHelper helper) {
        if (failed) return null;
        VideoFrame.I420Buffer input = null;
        JavaI420Buffer output = null;
        try {
            input = frame.getBuffer().toI420();
            if (input == null) return null;
            int w = input.getWidth(), h = input.getHeight();
            int cw = (w+1)/2, ch = (h+1)/2;
            if (width != w || height != h || rotation != frame.getRotation()) {
                lens=null;
                width = w;
                height = h;
                rotation = frame.getRotation();
                y = new byte[w*h];
                u = new byte[cw*ch];
                v = new byte[cw*ch];
                filtered = new byte[w*h];
                if (mode.equals("repair") || mode.equals("store") || mode.startsWith("cover")) prepareBackdrop();
            }
            read(input.getDataY(), input.getStrideY(), y, w, h);
            read(input.getDataU(), input.getStrideU(), u, cw, ch);
            read(input.getDataV(), input.getStrideV(), v, cw, ch);
            if (mode.equals("mono") || mode.equals("noir")) {
                java.util.Arrays.fill(u,(byte)128);
                java.util.Arrays.fill(v,(byte)128);
                if (mode.equals("noir")) for (int i=0; i<y.length; i++)
                    y[i]=(byte)Math.max(16,Math.min(235,126+((y[i]&255)-126)*13/10));
            } else if (by != null) replaceGreen();
            else if (mode.equals("smooth")) smooth();
            else if (mode.equals("bright")) for (int i=0; i<y.length; i++) {
                int l = y[i]&255;
                y[i] = (byte)(l + Math.max(0, 235-l)/6);
            }
            if(mode.equals("glasses")||mode.equals("shades")||mode.equals("neon")||mode.equals("sparkle")){
                if(lens==null)lens=new FaceLens();
                if(mode.equals("sparkle"))smooth();
                lens.draw(mode,y,u,v,w,h,rotation);
            }
            Capture shot=camera?Capture.take(mode):null;
            if(curves!=null || shot!=null) grade(w,h,cw,shot);
            output = JavaI420Buffer.allocate(w,h);
            write(output.getDataY(), output.getStrideY(), y, w, h);
            write(output.getDataU(), output.getStrideU(), u, cw, ch);
            write(output.getDataV(), output.getStrideV(), v, cw, ch);
            VideoFrame result = new VideoFrame(output, rotation, frame.getTimestampNs());
            output = null; // ownership moves to VideoEffectProcessor through result
            return result;
        } catch (IOException | RuntimeException e) {
            failed = true;
            Log.e("FixoraLive", "Camera effect unavailable", e);
            return null; // WebRTC forwards the original; never release the borrowed frame
        } finally {
            if (input != null) input.release();
            if (output != null) output.release();
        }
    }

    private static void read(ByteBuffer src, int stride, byte[] dst, int w, int h) {
        if (stride==w) { src.get(dst); return; }
        for (int row=0; row<h; row++) {
            src.position(row*stride);
            src.get(dst,row*w,w);
        }
    }

    private static void write(ByteBuffer dst, int stride, byte[] src, int w, int h) {
        if (stride==w) { dst.put(src); return; }
        for (int row=0; row<h; row++) {
            dst.position(row*stride);
            dst.put(src,row*w,w);
        }
    }

    // Chroma-selected bilateral approximation. Reject high-contrast neighbours
    // to soften fine texture without blurring eyes or edges of devices.
    private void smooth() {
        int w=width, cw=(w+1)/2;
        System.arraycopy(y,0,filtered,0,y.length);
        for (int r=1; r<height-1; r++) for (int x=1; x<w-1; x++) {
            int i=r*w+x, k=(r/2)*cw+x/2;
            int cb=u[k]&255, cr=v[k]&255;
            if (cb<73 || cb>128 || cr<133 || cr>178) continue;
            int center=y[i]&255, sum=2*center, weight=2;
            for (int row=-1; row<=1; row++) for(int dx=-1; dx<=1; dx++) {
                int sample=y[i+row*w+dx]&255;
                if (Math.abs(sample-center)<21) { sum+=sample; weight++; }
            }
            filtered[i]=(byte)((sum+weight/2)/weight);
        }
        byte[] swap=y; y=filtered; filtered=swap;
    }

    private static byte blend(byte src, byte bg, int amount) {
        return (byte)(((src&255)*(256-amount)+(bg&255)*amount+128)>>8);
    }

    private void replaceGreen() {
        int cw=(width+1)/2;
        for (int r=0; r<height; r+=2) for(int x=0; x<width; x+=2) {
            int k=(r/2)*cw+x/2;
            int cb=(u[k]&255)-128, cr=(v[k]&255)-128;
            // BT.601 G minus max(R,B), feathered over a 32-level transition.
            int excess=Math.min(-100*cb-617*cr,-616*cb-208*cr)>>8;
            if (excess<=30) continue;
            int a=Math.min(256,(excess-30)*8);
            u[k]=blend(u[k],bu[k],a);
            v[k]=blend(v[k],bv[k],a);
            for(int j=r; j<Math.min(height,r+2); j++) {
                int i=j*width+x;
                y[i]=blend(y[i],by[i],a);
                if(x+1<width) y[i+1]=blend(y[i+1],by[i+1],a);
            }
        }
    }

    // Bake the centre crop and inverse sensor rotation once per camera geometry.
    private void prepareBackdrop() throws IOException {
        String file=mode.startsWith("cover")?"fixora/"+mode+".jpg":mode.equals("repair")?"fixora/repair.png":"fixora/store.webp";
        Bitmap source;
        try (InputStream in=assets.open(file)) { source=BitmapFactory.decodeStream(in); }
        if (source==null) throw new IOException(file);
        int w=width,h=height,cw=(w+1)/2;
        Bitmap target=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
        int[] pixels=new int[w*h];
        try {
            Canvas canvas=new Canvas(target);
            canvas.drawColor(0xffe6efff);
            canvas.translate(w/2f,h/2f);
            canvas.rotate(-rotation);
            boolean sideways=rotation%180!=0;
            float scale=Math.max((float)(sideways?h:w)/source.getWidth(),
                                 (float)(sideways?w:h)/source.getHeight());
            canvas.scale(scale,scale);
            canvas.drawBitmap(source,-source.getWidth()/2f,-source.getHeight()/2f,
                              new Paint(Paint.FILTER_BITMAP_FLAG));
            target.getPixels(pixels,0,w,0,0,w,h);
        } finally { target.recycle(); source.recycle(); }
        by=new byte[y.length]; bu=new byte[u.length]; bv=new byte[v.length];
        for(int i=0;i<pixels.length;i++) {
            int p=pixels[i], red=(p>>16)&255, green=(p>>8)&255, blue=p&255;
            by[i]=(byte)(16+((66*red+129*green+25*blue+128)>>8));
            int row=i/w,x=i%w;
            if(((row|x)&1)==0) {
                int k=(row/2)*cw+x/2;
                bu[k]=(byte)(128+((-38*red-74*green+112*blue+128)>>8));
                bv[k]=(byte)(128+((112*red-94*green-18*blue+128)>>8));
            }
        }
    }

    private static int clamp(int n) {return n<0?0:Math.min(255,n);}
    private void grade(int w,int h,int cw,Capture shot){
        int[] pixels=shot!=null?new int[w*h]:null;
        for(int row=0;row<h;row+=2) for(int x=0;x<w;x+=2){
            int k=(row/2)*cw+x/2,cb=(u[k]&255)-128,cr=(v[k]&255)-128;
            int sumU=0,sumV=0,count=0;
            for(int j=row;j<row+2 && j<h;j++) for(int a=x;a<x+2 && a<w;a++){
                int i=j*w+a,l=298*((y[i]&255)-16)+128;
                int r=clamp((l+409*cr)>>8),g=clamp((l-100*cb-208*cr)>>8),b=clamp((l+516*cb)>>8);
                if(curves!=null){
                    r=curves[0][r];g=curves[1][g];b=curves[2][b];
                    y[i]=(byte)(16+((66*r+129*g+25*b+128)>>8));
                    sumU+=-38*r-74*g+112*b;
                    sumV+=112*r-94*g-18*b;
                    count++;
                }
                if(pixels!=null)pixels[i]=0xff000000|(r<<16)|(g<<8)|b;
            }
            if(count>0){
                u[k]=(byte)(128+((sumU/count+128)>>8));
                v[k]=(byte)(128+((sumV/count+128)>>8));
            }
        }
        if(shot!=null)shot.write(pixels,w,h,rotation);
    }
}
