/*
   Copyright 2025 Kyant

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
 */

package app.guanke.campus;

import android.graphics.*;
import android.os.Build;

/**
 * Backdrop 2.0.0 (bebb11a9) Shaders.kt and HighlightStyle.kt, adapted
 * for Canvas. The 45 degree key light follows the lens' tilt. Draw only
 * the two illuminated corners, with a softer opposing reflection.
 */
final class KyantHighlight {
    private final boolean ambient;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF edge = new RectF();
    private Field field;
    private boolean simple;
    private Shader fallback;
    private final Matrix placement=new Matrix();

    KyantHighlight(boolean ambient){
        this.ambient=ambient;
        paint.setStyle(Paint.Style.STROKE);
    }

    void draw(Canvas canvas,RectF bounds,float density,float opacity){
        draw(canvas,bounds,Math.min(bounds.width(),bounds.height())*.5f,density,opacity);
    }

    void draw(Canvas canvas,RectF bounds,float radius,float density,float opacity){
        draw(canvas,bounds,radius,density,opacity,0);
    }

    void draw(Canvas canvas,RectF bounds,float radius,float density,float opacity,float lean){
        if(bounds.isEmpty()||opacity<=.004f)return;
        float w=bounds.width(),h=bounds.height();
        float width=Math.max(1f,density*(ambient?.75f:.66f));
        float half=Math.min(w,h)*.5f;
        if(half<=width)return;
        radius=Math.min(half,Math.max(0,radius));
        if(radius<=width)return;
        float slope=Math.max(-1,Math.min(1,lean))*.16f;
        Shader shader=null;
        if(!simple&&Build.VERSION.SDK_INT>=33&&canvas.isHardwareAccelerated()){
            try{
                if(field==null)field=new PlatformField(ambient);
                shader=field.set(w,h,radius,slope);
            }catch(RuntimeException|LinkageError unsupported){
                simple=true;field=null;
                android.util.Log.w("GuankeGlass","Using gradient highlight on this renderer");
            }
        }
        if(shader==null&&fallback==null)
            fallback=new LinearGradient(-.35f,.35f,.35f,-.35f,
                    new int[]{0x00ffffff,0xf2ffffff,0x00ffffff},null,Shader.TileMode.CLAMP);
        paint.setStrokeWidth(width);
        float arc=radius-.5f*width;
        int strength=Math.round((ambient?.76f:.86f)*Math.min(1,opacity)*255);
        int saved=canvas.save();
        canvas.translate(bounds.left,bounds.top);
        corner(canvas,shader,radius,radius,arc,180,strength,slope);
        corner(canvas,shader,w-radius,h-radius,arc,0,Math.round(.57f*strength),-slope);
        canvas.restoreToCount(saved);
        paint.setShader(null);
    }
    private void corner(Canvas c,Shader shader,float cx,float cy,float r,int start,int alpha,float slope){
        if(shader==null){
            placement.setScale(r,r);
            placement.postTranslate(cx-slope*r*.65f,cy+slope*r*.65f);
            fallback.setLocalMatrix(placement);
            shader=fallback;
        }
        edge.set(cx-r,cy-r,cx+r,cy+r);
        paint.setShader(shader);paint.setAlpha(alpha);
        c.drawArc(edge,start,90,false,paint);
    }
    private interface Field { Shader set(float w,float h,float radius,float slope); }

    @android.annotation.TargetApi(33)
    private static final class PlatformField implements Field {
        private static final String PROGRAM =
            "uniform float2 size;\n" +
            "uniform float4 cornerRadii;\n" +
            "\n" +
            "uniform float ambient;\n" +
            "uniform float slope;\n" +
            "\n" +
            "float radiusAt(float2 coord, float4 radii) {\n" +
            "    if (coord.x >= 0.0) {\n" +
            "        if (coord.y <= 0.0) return radii.y;\n" +
            "        else return radii.z;\n" +
            "    } else {\n" +
            "        if (coord.y <= 0.0) return radii.x;\n" +
            "        else return radii.w;\n" +
            "    }\n" +
            "}\n" +
            "float sdRoundedRect(float2 coord, float2 halfSize, float radius) {\n" +
            "    float2 cornerCoord = abs(coord) - (halfSize - float2(radius));\n" +
            "    float outside = length(max(cornerCoord, 0.0)) - radius;\n" +
            "    float inside = min(max(cornerCoord.x, cornerCoord.y), 0.0);\n" +
            "    return outside + inside;\n" +
            "}\n" +
            "float2 gradSdRoundedRect(float2 coord, float2 halfSize, float radius) {\n" +
            "    float2 cornerCoord = abs(coord) - (halfSize - float2(radius));\n" +
            "    if (cornerCoord.x >= 0.0 || cornerCoord.y >= 0.0) {\n" +
            "        return sign(coord) * normalize(max(cornerCoord, 0.00001));\n" +
            "    } else {\n" +
            "        float gradX = step(cornerCoord.y, cornerCoord.x);\n" +
            "        return sign(coord) * float2(gradX, 1.0 - gradX);\n" +
            "    }\n" +
            "}\n" +
            "half4 main(float2 coord) {\n" +
            "    float2 halfSize = size * 0.5;\n" +
            "    float2 centeredCoord = coord - halfSize;\n" +
            "    float radius = radiusAt(centeredCoord, cornerRadii);\n" +
            "    float2 grad = gradSdRoundedRect(centeredCoord, halfSize, radius);\n" +
            "    float2 normal = normalize(float2(1.0 + slope, 1.0 - slope));\n" +
            "    float d = dot(grad, normal);\n" +
            "    float intensity = smoothstep(0.82, 0.995, abs(d));\n" +
            "    float tint = mix(0.89, 0.98, ambient);\n" +
            "    return half4(tint, 0.975, 1.0, 1.0) * intensity;\n" +
            "}\n";
        private final RuntimeShader shader=new RuntimeShader(PROGRAM);
        private float width,height,corner=-1,tilt=Float.NaN;
        PlatformField(boolean ambient){shader.setFloatUniform("ambient",ambient?1f:0f);}
        public Shader set(float w,float h,float radius,float slope){
            if(tilt!=slope){
                tilt=slope;
                shader.setFloatUniform("slope",slope);
            }
            if(width!=w||height!=h){
                width=w;height=h;
                shader.setFloatUniform("size",w,h);
            }
            if(corner!=radius){
                corner=radius;
                shader.setFloatUniform("cornerRadii",radius,radius,radius,radius);
            }
            return shader;
        }
    }
}
