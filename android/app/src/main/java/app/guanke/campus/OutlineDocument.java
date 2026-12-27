package app.guanke.campus;

import java.io.*;
import java.util.Arrays;
import java.util.zip.CRC32;
import java.util.zip.Inflater;

/** Decode a single, indexed public attachment. Never unpack file names or paths. */
final class OutlineDocument {
    static final int LIMIT=16*1024*1024;
    private static int u16(byte[] b,int p){return (b[p]&255)|((b[p+1]&255)<<8);}
    private static void require(boolean ok) throws IOException {if(!ok)throw new IOException("Attachment changed");}
    static byte[] load(InputStream input,int bound) throws IOException {
        require(bound>0 && bound<=LIMIT+4096);
        ByteArrayOutputStream output=new ByteArrayOutputStream();
        byte[] buf=new byte[16384];
        for(int n;(n=input.read(buf))!=-1;){
            require(!Thread.currentThread().isInterrupted() && n<=bound-output.size());
            output.write(buf,0,n);
        }
        return output.toByteArray();
    }
    static byte[] extract(byte[] b,int packed,int size,long crc,int method) throws IOException {
        require(b.length>=30 && u16(b,0)==0x4b50 && u16(b,2)==0x0403);
        require((u16(b,6)&1)==0 && u16(b,8)==method && (method==8 || method==0));
        int start=30+u16(b,26)+u16(b,28);
        require(start<=4096 && packed>0 && packed<=LIMIT && packed<=b.length-start && size>0 && size<=LIMIT);
        byte[] content;
        if(method==0){
            require(size==packed);content=Arrays.copyOfRange(b,start,start+packed);
        }else{
            Inflater inflater=new Inflater(true);
            try {
                inflater.setInput(b,start,packed);
                content=new byte[size];
                int count=0;
                while(count<size && !inflater.finished()){
                    int n=inflater.inflate(content,count,size-count);require(n>0);count+=n;
                }
                require(count==size && inflater.finished() && inflater.getBytesRead()==packed);
            }catch(java.util.zip.DataFormatException e){throw new IOException(e);}
            finally{inflater.end();}
        }
        CRC32 checksum=new CRC32();checksum.update(content);require(checksum.getValue()==crc);
        return content;
    }
    static String actual(byte[] b,String requested) throws IOException {
        require(b.length>=8&&b.length<=LIMIT);
        String ext=requested;
        if(requested.equals("doc")||requested.equals("docx"))ext=u16(b,0)==0x4b50?"docx":"doc";
        validate(b,ext);
        return ext;
    }
    static void validate(byte[] b,String ext) throws IOException {
        require(b.length>=8 && b.length<=LIMIT);
        switch(ext){
            case "pdf":require(b[0]=='%' && b[1]=='P' && b[2]=='D' && b[3]=='F' && b[4]=='-');break;
            case "docx":require(u16(b,0)==0x4b50 && u16(b,2)==0x0403);break;
            case "doc":require(u16(b,0)==0xcfd0 && u16(b,2)==0xe011 && u16(b,4)==0xb1a1 && u16(b,6)==0xe11a);break;
            default:throw new IOException("Unsupported type");
        }
    }
}
