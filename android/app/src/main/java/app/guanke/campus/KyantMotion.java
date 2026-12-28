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

/**
 * Closed-form unit step responses for Kyant Backdrop 2.0.0's
 * DampedDragAnimation. Android Views drive them with ValueAnimator so
 * the system animation scale and reduced-motion setting remain effective.
 */
final class KyantMotion {
    private KyantMotion() {}
    static float press(float seconds){
        if(seconds<=0)return 0f;
        double t=seconds*Math.sqrt(1000.0);
        return (float)(1-(1+t)*Math.exp(-t));
    }
    static float scaleX(float seconds){return spring(seconds,.6,250);}
    static float scaleY(float seconds){return spring(seconds,.7,250);}
    static float velocity(float seconds){return spring(seconds,.5,300);}
    private static float spring(float seconds,double ratio,double stiffness){
        if(seconds<=0)return 0f;
        double a=Math.sqrt(stiffness)*seconds,omega=Math.sqrt(1-ratio*ratio);
        return (float)(1.0-Math.exp(-ratio*a)*(Math.cos(omega*a)+ratio/omega*Math.sin(omega*a)));
    }
    static float clamp(float x){return Math.min(.2f,Math.max(-.2f,x));}
}
