package com.fixora.effects;

import android.graphics.*;
import android.os.SystemClock;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.face.*;
import java.util.concurrent.atomic.AtomicBoolean;

/** Detection runs off the capture thread. Keep only a recent eye pair, never a frame queue. */
final class FaceLens {
    private static final class Model {
        static final FaceDetector detector = FaceDetection.getClient(new FaceDetectorOptions.Builder()
            .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_FAST)
            .setLandmarkMode(FaceDetectorOptions.LANDMARK_MODE_ALL).build());
    }
    private final AtomicBoolean pending=new AtomicBoolean();
    private volatile float[] eyes;
    private volatile long seen;
    private long last;
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private Bitmap overlay;
    private int[] pixels;

    private void locate(byte[] y,int w,int h,int rotation,long now){
        if(now-last<65 || !pending.compareAndSet(false,true))return;
        last=now;
        int scale=Math.max(1,Math.max(w,h)/480),dw=w/scale&~1,dh=h/scale&~1;
        byte[] nv=new byte[dw*dh*3/2];
        for(int j=0;j<dh;j++)for(int i=0;i<dw;i++)nv[j*dw+i]=y[j*scale*w+i*scale];
        java.util.Arrays.fill(nv,dw*dh,nv.length,(byte)128);
        InputImage image=InputImage.fromByteArray(nv,dw,dh,rotation,InputImage.IMAGE_FORMAT_NV21);
        Model.detector.process(image).addOnCompleteListener(task->{
            try{
                if(!task.isSuccessful())return;
                float best=0; float[] next=null;
                for(Face face:task.getResult()){
                    FaceLandmark l=face.getLandmark(FaceLandmark.LEFT_EYE),r=face.getLandmark(FaceLandmark.RIGHT_EYE);
                    if(l==null||r==null)continue;
                    PointF a=l.getPosition(),b=r.getPosition();
                    if(b.x<a.x){PointF swap=a;a=b;b=swap;}
                    float span=(float)Math.hypot(a.x-b.x,a.y-b.y)*scale;
                    if(span<=best||span<15)continue;
                    best=span;
                    next=new float[]{(a.x+b.x)*scale/2,(a.y+b.y)*scale/2,span,(float)Math.toDegrees(Math.atan2(b.y-a.y,b.x-a.x))};
                }
                if(next!=null){
                    float[] prev=eyes;
                    if(prev!=null && now-seen<230 && Math.abs(next[0]-prev[0])<best*.55f)
                        for(int i=0;i<4;i++)next[i]=next[i]*.76f+prev[i]*.24f;
                    eyes=next;seen=now;
                }
            }finally{pending.set(false);}
        });
    }

    void draw(String mode,byte[] y,byte[] u,byte[] v,int w,int h,int rot){
        long now=SystemClock.elapsedRealtime();
        locate(y,w,h,rot,now);
        float[] e=eyes;
        if(e==null||now-seen>330)return;
        int side=(int)Math.ceil(e[2]*3.2f);
        if(overlay==null||overlay.getWidth()<side){
            int n=((side+127)/128)*128;
            overlay=Bitmap.createBitmap(n,n,Bitmap.Config.ARGB_8888);
            pixels=new int[n*n];
        }
        overlay.eraseColor(0);
        Canvas c=new Canvas(overlay);
        c.translate(side/2f,side/2f);c.rotate(e[3]-rot);c.scale(e[2]/100,e[2]/100);
        paint.setStrokeWidth(6);paint.setStrokeCap(Paint.Cap.ROUND);
        if(mode.equals("sparkle")){
            paint.setStyle(Paint.Style.FILL);
            for(int i=0;i<10;i++){
                double t=i*2.4+now*.00065;
                float x=(float)Math.cos(t)*105,yy=(float)Math.sin(t)*89-20;
                float a=7+(float)Math.sin(t*4)*4;
                paint.setColor(i%2==0?0xffffce39:0xffffffff);
                c.drawOval(x-a,yy-2,x+a,yy+2,paint);c.drawOval(x-2,yy-a,x+2,yy+a,paint);
            }
        }else{
            boolean dark=mode.equals("shades"),neon=mode.equals("neon");
            int color=neon?0xff19eaff:0xff16131f;
            paint.setColor(color);c.drawLine(-10,0,10,0,paint);
            for(int sign:new int[]{-1,1}){
                float x=50*sign;
                paint.setColor(color);c.drawLine(90*sign,-7,113*sign,-13,paint);
                paint.setStyle(Paint.Style.FILL);paint.setColor(dark?0xff251935:0x253fbeff);
                float radius=dark?14:42;
                c.drawRoundRect(x-41,-34,x+41,34,radius,radius,paint);
                paint.setStyle(Paint.Style.STROKE);paint.setColor(color);
                c.drawRoundRect(x-41,-34,x+41,34,radius,radius,paint);
                paint.setColor(0xafffffff);c.drawLine(x-21,-9,x-11,-19,paint);
            }
        }
        overlay.getPixels(pixels,0,side,0,0,side,side);
        int cx=(int)(rot==90?e[1]:rot==180?w-e[0]:rot==270?w-e[1]:e[0]);
        int cy=(int)(rot==90?h-e[0]:rot==180?h-e[1]:rot==270?e[0]:e[1]);
        for(int j=0;j<side;j++)for(int i=0;i<side;i++){
            int p=pixels[j*side+i],a=p>>>24;if(a==0)continue;
            int x=cx+i-side/2,k=cy+j-side/2;
            if(x<0||k<0||x>=w||k>=h)continue;
            int r=Color.red(p),g=Color.green(p),b=Color.blue(p),q=k*w+x;
            y[q]=mix(y[q],16+((66*r+129*g+25*b+128)>>8),a);
            if(((x|k)&1)==0){
                q=(k/2)*((w+1)/2)+x/2;
                u[q]=mix(u[q],128+((-38*r-74*g+112*b+128)>>8),a);
                v[q]=mix(v[q],128+((112*r-94*g-18*b+128)>>8),a);
            }
        }
    }
    private static byte mix(byte old,int value,int alpha){return (byte)(((old&255)*(255-alpha)+value*alpha)/255);}
}
