package app.guanke.campus;

/**
 * The dock keeps a padded, low resolution strip of the local view hierarchy.
 * Blur on capture, never while the lens is moving. Small screens and older
 * releases share the exact same colour and contrast limits.
 */
final class GlassField {
    private GlassField() {}

    static void soften(int[] pixels,int[] scratch,int width,int height,int radius,boolean night){
        // A horizontal pass writes its transpose, making the vertical pass
        // contiguous too. Repeat with a narrower kernel for a soft falloff.
        int span=Math.min(Math.min(width,height)-1,Math.max(1,radius));
        blur(pixels,scratch,width,height,span);
        blur(scratch,pixels,height,width,span);
        if(span>1){
            blur(pixels,scratch,width,height,span-1);
            blur(scratch,pixels,height,width,span-1);
        }
        // Saturate relative to each pixel's own luminance. The material above
        // the image supplies contrast, so text and cards retain their hue.
        final int gain=night?11:12;
        for(int i=0;i<width*height;i++){
            int pixel=pixels[i],r=(pixel>>16)&255,g=(pixel>>8)&255,b=pixel&255;
            int y=(54*r+183*g+19*b+128)>>8;
            r=Math.max(0,Math.min(255,y+(((r-y)*gain+4)>>3)));
            g=Math.max(0,Math.min(255,y+(((g-y)*gain+4)>>3)));
            b=Math.max(0,Math.min(255,y+(((b-y)*gain+4)>>3)));
            pixels[i]=0xff000000|(r<<16)|(g<<8)|b;
        }
    }
    private static void blur(int[] src,int[] dst,int w,int h,int radius){
        final int size=2*radius+1;
        for(int y=0;y<h;y++){
            int offset=y*w;
            int r=0,g=0,b=0;
            for(int k=-radius;k<=radius;k++){
                int c=src[offset+Math.max(0,k)];
                r+=(c>>16)&255;g+=(c>>8)&255;b+=c&255;
            }
            for(int x=0;x<w;x++){
                dst[x*h+y]=0xff000000|(((r+radius)/size)<<16)|(((g+radius)/size)<<8)|((b+radius)/size);
                int a=src[offset+Math.max(0,x-radius)],z=src[offset+Math.min(w-1,x+radius+1)];
                r+=((z>>16)&255)-((a>>16)&255);
                g+=((z>>8)&255)-((a>>8)&255);
                b+=(z&255)-(a&255);
            }
        }
    }

    // Inverse projection for the bitmap path. Positive radial slope throughout
    // the visible surface avoids a fold in icon strokes on API 26-32.
    static final int COLS=48,ROWS=16;
    static void warp(float[] mesh,float cx,float cy,float halfX,float halfY,
                     float w,float h,float pad,float amount,float magnify){
        final float radius=Math.max(1,Math.min(halfX,halfY));
        final float flat=halfX-radius;
        int n=0;
        for(int row=0;row<=ROWS;row++){
            float sy=row*(h+2*pad)/ROWS-pad,dy=(sy-cy)*magnify;
            for(int col=0;col<=COLS;col++){
                float sx=col*(w+2*pad)/COLS-pad,dx=(sx-cx)*magnify;
                float q=dx-Math.min(flat,Math.max(-flat,dx));
                float t=Math.min(1.0f,(q*q+dy*dy)/(radius*radius));
                float bend=amount*t*t;
                mesh[n++]=cx+dx+bend*q;
                mesh[n++]=cy+dy+bend*dy;
            }
        }
    }
}
