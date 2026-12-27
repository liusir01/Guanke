package app.guanke.campus;

import java.io.IOException;
import java.util.*;
import static app.guanke.campus.OutlineCompound.*;
import static app.guanke.campus.OutlineWord.check;

/**
 * Word 97–2003 text reflow. MS-DOC §2.8.35 PlcPcd, §2.9.175 PapxInFkp.
 * Read only PLC pieces belonging to the main story (ccpText), not raw sector
 * strings, footnotes, revision streams, macros, metadata or embedded objects.
 */
final class OutlineBinary {
    private static final int CELL=1,ROW=2,HIDDEN=4;
    private static final int[] OPERAND={1,1,2,4,2,2,-1,3};
    private static final String SYMBOLS="\u20AC\u0081\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u008D\u017D\u008F"+
        "\u0090\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u009D\u017E\u0178";
    private final OutlineCompound storage;
    private final byte[] text,table;
    private byte[] data;
    private final NavigableMap<Integer,Integer> para=new TreeMap<>();
    private final BitSet hidden=new BitSet();
    private int propertyBytes;

    private OutlineBinary(byte[] bytes)throws IOException{
        storage=new OutlineCompound(bytes);
        text=storage.read("WordDocument");
        check(text.length>=426&&u16(text,0)==0xa5ec&&u16(text,2)>=0x00c1);
        int flags=u16(text,10);
        check((flags&0x8100)==0); // Never attempt to read protected files.
        table=storage.read((flags&0x0200)!=0?"1Table":"0Table");
        check(table.length>0);
    }
    private static void bounds(byte[] source,int pos,int length)throws IOException{
        check(pos>=0&&length>=0&&pos<=source.length-length);
    }
    private int properties(byte[] b,int p,int end,boolean huge)throws IOException{
        check(p>=0&&p<=end&&end<=b.length);
        propertyBytes+=end-p;
        check(propertyBytes<=8*1024*1024);
        int result=0;
        while(p+2<=end){
            int sprm=u16(b,p);p+=2;
            int n=OPERAND[sprm>>>13];
            if(n<0){
                if(p>=end)break;
                if(sprm==0xd608||sprm==0xd606){
                    if(p+2>end)break;
                    n=u16(b,p)-1;p+=2;
                }else n=b[p++]&255;
            }
            if(n<=0||n>end-p)break;
            if(sprm==0x2416&&b[p]!=0)result|=CELL;
            if(sprm==0x2417&&b[p]!=0)result|=ROW|CELL;
            if((sprm==0x0800||sprm==0x083c||sprm==0x0811)&&b[p]==1)result|=HIDDEN;
            if((sprm==0x6646||sprm==0x6645)&&huge){
                int offset=i32(b,p);
                if(data==null)data=storage.read("Data");
                int length=u16(data,offset);
                bounds(data,offset+2,length);
                result|=properties(data,offset+2,offset+2+length,false);
            }
            p+=n;
        }
        return result;
    }
    private void formatting(boolean paragraph)throws IOException{
        int pos=paragraph?258:250;
        int a=i32(text,pos),length=i32(text,pos+4);
        if(length==0)return;
        bounds(table,a,length);
        check(length>=4&&length%8==4);
        int count=(length-4)/8;
        check(count<=text.length/512);
        for(int i=0;i<count;i++){
            int pn=i32(table,a+4*(count+1+i))&0x3fffff,base=pn*512;
            bounds(text,base,512);
            int runs=text[base+511]&255;
            check(runs<=(paragraph?29:101));
            for(int j=0;j<runs;j++){
                int from=i32(text,base+j*4),to=i32(text,base+j*4+4);
                check(from>=0&&to>=from&&to<=text.length);
                int off=(text[base+4*(runs+1)+(paragraph?13:1)*j]&255)*2;
                int flags=0;
                if(off!=0){
                    int p=base+off;
                    int size=text[p++]&255;
                    if(paragraph){
                        if(size==0)size=2*(text[p++]&255);else size=2*size-1;
                    }
                    check(p+size<=base+511);
                    if(size>=(paragraph?2:0))flags=properties(text,p+(paragraph?2:0),p+size,paragraph);
                }
                if(paragraph){
                    check(para.size()<50000);
                    para.put(from,flags);
                }else if((flags&HIDDEN)!=0)hidden.set(from,to);
            }
        }
    }
    static void read(byte[] bytes,OutlineWord output)throws IOException{
        new OutlineBinary(bytes).body(output);
    }
    private int style(int at){
        Map.Entry<Integer,Integer> entry=para.floorEntry(at);
        return entry==null?0:entry.getValue();
    }
    private void body(OutlineWord out)throws IOException{
        // FibRgLw97.ccpText and FibRgFcLcb97.fcClx/lcbClx
        int limit=i32(text,76),p=i32(text,418),length=i32(text,422);
        check(limit>0&&limit<=OutlineWord.MAX_TEXT&&length>=9);
        bounds(table,p,length);
        int end=p+length;
        while(p+3<=end&&table[p]==1)p+=3+u16(table,p+1);
        check(p+5<=end&&table[p]==2);
        int lengthOfPlc=i32(table,p+1);p+=5;
        check(lengthOfPlc>=16&&lengthOfPlc<=end-p&&lengthOfPlc%12==4);
        int n=(lengthOfPlc-4)/12;
        check(n<=50000&&i32(table,p)==0);
        formatting(true);formatting(false);
        StringBuilder line=new StringBuilder();
        int consumed=0;
        boolean inTable=false;
        int fieldDepth=0,instructions=0;
        boolean[] beforeResult=new boolean[64];
        for(int i=0;i<n&&consumed<limit;i++){
            int start=i32(table,p+4*i),finish=Math.min(limit,i32(table,p+4*i+4));
            int raw=i32(table,p+(n+1)*4+8*i+2);
            check(start==consumed&&finish>start&&raw>=0);
            boolean compressed=(raw&0x40000000)!=0;
            int offset=compressed?(raw&0x3fffffff)/2:raw;
            int step=compressed?1:2;
            bounds(text,offset,(finish-start)*step);
            for(int k=start;k<finish;k++,offset+=step){
                int ch=compressed?text[offset]&255:u16(text,offset);
                if(compressed&&ch>=128&&ch<160)ch=SYMBOLS.charAt(ch-128);
                if(ch==19){
                    check(fieldDepth<beforeResult.length);
                    beforeResult[fieldDepth++]=true;instructions++;continue;
                }
                if(ch==20||ch==21){
                    if(fieldDepth>0){
                        if(beforeResult[fieldDepth-1])instructions--;
                        beforeResult[fieldDepth-1]=false;
                        if(ch==21)fieldDepth--;
                    }
                    continue;
                }
                if(instructions>0||hidden.get(offset))continue;
                if(ch==7||ch==13){
                    int style=style(offset);
                    boolean tableCell=ch==7||(style&CELL)!=0;
                    if(tableCell&&!inTable){out.newTable();inTable=true;}
                    if(!tableCell&&inTable){out.endRow();inTable=false;}
                    if(ch==7){
                        if((style&ROW)!=0){
                            if(line.length()!=0)out.cell(line.toString(),1);
                            out.endRow();
                        }else out.cell(line.toString(),1);
                    }else if(tableCell){line.append('\n');continue;}
                    else out.paragraph(line.toString(),false);
                    line.setLength(0);
                }else if(ch==11||ch==12||ch==14)line.append('\n');
                else if(ch==9)line.append("    ");
                else if(ch==30)line.append('-');
                else if(ch>=32&&ch!=0xfffc)line.append((char)ch);
                check(line.length()<=40000);
            }
            consumed=finish;
        }
        check(consumed==limit);out.endRow();
        if(line.length()>0)out.paragraph(line.toString(),false);
    }
}
