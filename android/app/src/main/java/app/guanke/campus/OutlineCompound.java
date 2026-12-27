package app.guanke.campus;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import static app.guanke.campus.OutlineWord.check;

/**
 * Bounded MS-CFB reader for Word binary documents. Only three named streams
 * in the root directory are accessible. Directory names never become paths.
 */
final class OutlineCompound {
    private static final int END=-2;
    private final byte[] bytes,dir;
    private final int unit,sectors;
    private final int[] fat;
    private int[] miniFat;
    private byte[] miniStream;
    private int collected;
    private final Map<String,Integer> entries=new HashMap<>();

    static int u16(byte[] b,int p)throws IOException{
        check(p>=0&&p<=b.length-2);
        return (b[p]&255)|((b[p+1]&255)<<8);
    }
    static int i32(byte[] b,int p)throws IOException{
        return u16(b,p)|(u16(b,p+2)<<16);
    }
    private int address(int sid)throws IOException{
        check(sid>=0&&sid<sectors);
        return (sid+1)*unit;
    }
    OutlineCompound(byte[] bytes)throws IOException{
        this.bytes=bytes;
        OutlineDocument.validate(bytes,"doc");
        int version=u16(bytes,26),shift=u16(bytes,30);
        check(((version==3&&shift==9)||(version==4&&shift==12))&&u16(bytes,28)==65534&&
            u16(bytes,32)==6&&i32(bytes,56)==4096);
        // Several WPS exports omit padding after the last stream's final byte.
        // Count that partial sector but still require every requested byte in copy().
        unit=1<<shift;sectors=(bytes.length-1)/unit;
        check(sectors>0);
        int count=i32(bytes,44),per=unit/4,max=(sectors+per-1)/per;
        check(count>=max&&count<=max+1);
        fat=new int[sectors];
        int difat=i32(bytes,68),remaining=i32(bytes,72);
        check(remaining>=0&&remaining<=(count+per-2)/(per-1));
        int pointer=76,len=109;
        BitSet used=new BitSet(sectors);
        for(int i=0;i<count;i++){
            if(len==0){
                check(remaining-->0);
                pointer=address(difat);len=per-1;difat=i32(bytes,pointer+unit-4);
            }
            int id=i32(bytes,pointer),base=address(id);
            check(!used.get(id));used.set(id);
            for(int j=0;j<per&&i*per+j<sectors;j++)fat[i*per+j]=i32(bytes,base+j*4);
            pointer+=4;len--;
        }
        int first=i32(bytes,48),n=0;
        for(int sid=first;sid!=END;sid=fat[sid]){
            address(sid);
            check(!used.get(sid)&&++n<=1048576/unit);used.set(sid);
        }
        dir=copy(first,n*unit,false);
        check(dir.length>=128&&dir[66]==5);
        // Follow only the sibling tree of the root entry, never nested storages.
        BitSet seen=new BitSet(dir.length/128);
        ArrayDeque<Integer> stack=new ArrayDeque<>();stack.push(i32(dir,76));
        while(!stack.isEmpty()){
            int index=stack.pop();
            if(index==-1)continue;
            check(index>0&&index<dir.length/128&&!seen.get(index));seen.set(index);
            int p=index*128;
            stack.push(i32(dir,p+68));stack.push(i32(dir,p+72));
            if(dir[p+66]!=2)continue;
            int size=u16(dir,p+64);
            check(size>=2&&size<=64&&size%2==0&&u16(dir,p+size-2)==0);
            String name=new String(dir,p,size-2,StandardCharsets.UTF_16LE);
            if(name.equals("WordDocument")||name.equals("0Table")||name.equals("1Table")||name.equals("Data"))
                check(entries.put(name,p)==null);
        }
    }
    private byte[] copy(int start,int size,boolean mini)throws IOException{
        byte[] src=mini?miniStream:bytes;
        int[] map=mini?miniFat:fat;
        int chunk=mini?64:unit;
        check(size>0&&size<=src.length&&size<=OutlineDocument.LIMIT-collected);
        collected+=size;
        int sid=start;
        byte[] dst=new byte[size];
        BitSet seen=new BitSet(map.length);
        for(int p=0;p<size;p+=chunk){
            check(sid>=0&&sid<map.length&&!seen.get(sid));seen.set(sid);
            int at=mini?sid*chunk:address(sid);
            int take=Math.min(size-p,chunk);
            check(at>=0&&at<=src.length-take);
            System.arraycopy(src,at,dst,p,take);
            sid=map[sid];
        }
        check(sid==END);
        return dst;
    }
    private int length(int offset)throws IOException{
        if(unit==4096)check(i32(dir,offset+124)==0);
        int size=i32(dir,offset+120);
        check(size>=0&&size<=bytes.length);
        return size;
    }
    private void miniFat()throws IOException{
        if(miniFat!=null)return;
        int count=i32(bytes,64);
        check(count>0&&count<=sectors);
        int size=length(0);
        check(size>0&&count<=1+(size+64*(unit/4)-1)/(64*(unit/4)));
        byte[] chain=copy(i32(bytes,60),count*unit,false);
        miniStream=copy(i32(dir,116),size,false);
        miniFat=new int[chain.length/4];
        for(int i=0;i<miniFat.length;i++)miniFat[i]=i32(chain,i*4);
    }
    byte[] read(String name)throws IOException{
        Integer p=entries.get(name);
        if(p==null)return new byte[0];
        int size=length(p);
        if(size==0)return new byte[0];
        boolean mini=size<4096;
        if(mini)miniFat();
        return copy(i32(dir,p+116),size,mini);
    }
}
