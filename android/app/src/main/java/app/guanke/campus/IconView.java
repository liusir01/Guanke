package app.guanke.campus;

import android.content.Context;
import android.graphics.*;
import android.view.View;

/** Small, density independent campus symbols drawn from simple paths. */
final class IconView extends View {
    final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    final String key;
    final Path path=new Path();
    IconView(Context c,String name,int ink){
        super(c);key=name;p.setColor(ink);p.setStrokeWidth(1.9f);p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);p.setStrokeJoin(Paint.Join.ROUND);setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }
    void ink(int color){if(color!=p.getColor()){p.setColor(color);invalidate();}}
    void strokes(Canvas c,float... pts){
        path.rewind();path.moveTo(pts[0],pts[1]);
        for(int i=2;i<pts.length-1;i+=2)path.lineTo(pts[i],pts[i+1]);c.drawPath(path,p);
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);float factor=Math.min(getWidth(),getHeight())/(key.startsWith("tab:")?24f:38f);
        c.translate(getWidth()/2f-12*factor,getHeight()/2f-12*factor);c.scale(factor,factor);
        switch(key){
            case "tab:table":case "terms":case "study:cal":case "weeks":
                c.drawRoundRect(2.9f,4.9f,21.1f,21,4,4,p);c.drawLine(3,10,21,10,p);
                c.drawLine(8,3,8,7,p);c.drawLine(16,3,16,7,p);c.drawLine(8,14,11,14,p);
                c.drawLine(15,14,16,14,p);c.drawLine(8,17.5f,11,17.5f,p);break;
            case "tab:agenda":
                strokes(c,3,10,12,3,21,10,21,20,15,20,15,14,9,14,9,20,3,20,3,10);break;
            case "study:attendance":case "study:result":
                c.drawRoundRect(4,3,20,21,4,4,p);c.drawLine(8,8,15,8,p);
                strokes(c,8,14,11,16.7f,16,11.5f);break;
            case "tab:school":
                strokes(c,2,9,12,3.5f,22,9,12,14.5f,2,9);c.drawLine(21.7f,9.5f,21.7f,16,p);
                path.rewind();path.moveTo(5,11.2f);path.lineTo(5,17);path.quadTo(12,22.5f,19,17);path.lineTo(19,11.2f);c.drawPath(path,p);break;
            case "tab:me":
                c.drawCircle(12,7.4f,4.1f,p);path.rewind();path.moveTo(3.6f,20.4f);path.cubicTo(4,12.3f,20,12.3f,20.4f,20.4f);c.drawPath(path,p);break;
            case "study:grade":case "summaryPanel":
                strokes(c,3,4,3,20.5f,21,20.5f);c.drawLine(8,15.5f,8,11,p);c.drawLine(13,15.5f,13,6,p);c.drawLine(18,15.5f,18,9,p);break;
            case "study:inclass":case "study:exam":case "addExam":
                c.drawRoundRect(4,3,20,21,3,3,p);c.drawLine(8,8,16,8,p);
                c.drawLine(8,12,13,12,p);c.drawLine(8,16,15,16,p);break;
            case "study:completion":
                c.drawCircle(12,12,9,p);strokes(c,12,3,12,12,19,17);c.drawLine(12,12,18,5.4f,p);break;
            case "study:classroom":
                strokes(c,3,21,21,21);strokes(c,5,21,5,4,19,4,19,21);strokes(c,10,21,10,15,14,15,14,21);
                c.drawLine(9,8,10,8,p);c.drawLine(14,8,15,8,p);c.drawLine(9,11,10,11,p);c.drawLine(14,11,15,11,p);break;
            case "study:plan":
                strokes(c,12,6,4,4,4,18,12,20,20,18,20,4,12,6,12,20);
                c.drawLine(7,8,9,9,p);c.drawLine(7,12,9,13,p);break;
            case "study:level":
                c.drawCircle(12,9,6.5f,p);strokes(c,8,14,6,21,12,18,18,21,16,14);
                strokes(c,9.5f,9,11.5f,11,15,7);break;
            case "study:teach":
                c.drawRoundRect(3,4,21,16,3,3,p);strokes(c,9,21,12,16,15,21);
                c.drawLine(7,8,15,8,p);c.drawLine(7,12,11,12,p);break;
            case "changes":
                strokes(c,3,8,20,8,16,4);strokes(c,21,16,4,16,8,20);break;
            case "roomPin":
                path.rewind();path.moveTo(12,22);path.cubicTo(6.5f,16,4.5f,13.3f,4.5f,9.5f);
                path.cubicTo(4.5f,-.2f,19.5f,-.2f,19.5f,9.5f);
                path.cubicTo(19.5f,13.3f,17.5f,16,12,22);c.drawPath(path,p);c.drawCircle(12,9.5f,2.65f,p);break;
            case "find":case "study:list":
                c.drawCircle(10,10,6.7f,p);c.drawLine(15,15,21,21,p);break;
            default:
                c.drawCircle(12,12,9,p);strokes(c,12,7,12,12,16,14);
        }
    }
}
