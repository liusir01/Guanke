'use strict'
// Self-contained generated fixtures. No school data, browser or Android SDK is needed.
const a=require('node:assert/strict')
const {test}=require('node:test')
const {spawnSync}=require('node:child_process')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const root=path.resolve(__dirname,'..')
const src=path.join(root,'android/app/src/main/java/app/guanke/campus')
const tool=n=>process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',n+(process.platform==='win32'?'.exe':'')):n
const javac=tool('javac'),java=tool('java')
test('原页留在应用里，独立浏览页没有脚本和接口，原件只作为主动选项',()=>{
 const read=p=>fs.readFileSync(p,'utf8')
 const ios=read(path.join(root,'ios/OutlineReader.h'))
 const browser=read(path.join(src,'OutlinePage.java'))
 a.match(ios,/QLPreviewController canPreviewItem:/)
 a.match(ios,/WKWebsiteDataStore nonPersistentDataStore/)
 a.match(ios,/allowsContentJavaScript=NO/)
 a.doesNotMatch(ios,/openURL:|addScriptMessageHandler|evaluateJavaScript/)
 a.match(browser,/setJavaScriptEnabled\(false\)/)
 a.match(browser,/setAllowFileAccess\(false\)/)
 a.match(browser,/domain\.equalsIgnoreCase\(url\.getHost\(\)\)/)
 a.doesNotMatch(browser,/addJavascriptInterface|evaluateJavascript|startActivity\(/)
 const reader=read(path.join(src,'OutlineReader.java'))
 const kt=name=>read(path.join(root,'android/app/src/main/kotlin/app/guanke/campus',name+'.kt'))
 const frame=kt('OutlineSheet'),pdf=kt('OutlinePdf'),text=kt('OutlineText')
 a.match(reader,/OutlineSheet\.text\(host,word,title,ext,\(\)->external\(out\)/)
 a.match(reader,/OutlineSheet\.pdf\(host,out,title,queue,\(\)->external\(out\)/)
 a.match(frame,/OutlinePage\(host, source, link,[\s\S]+AndroidView\(factory = \{ browser \}[\s\S]*onRelease = \{ engine\.release\(\)/)
 a.match(frame,/BackHandler\(enabled = back\).*browser\.goBack\(\)/)
 a.match(pdf,/PdfRenderer\(fd\)\.use[\s\S]*RENDER_MODE_FOR_DISPLAY/)
 a.match(text,/BackHandler\(enabled = gallery \|\| search\)[\s\S]*OutlinePdf\([\s\S]*LazyColumn\(/)
 a.doesNotMatch(text+pdf,/AndroidView|android\.widget\./)
 a.doesNotMatch(reader,/else external\(/)
})
test('Android Word 兼容 DOC、DOCX、表格、分段、域结果、伪后缀与拒绝不安全数据',t=>{
 const available=spawnSync(javac,['-version'],{encoding:'utf8'})
 if(available.error?.code==='ENOENT'){t.skip('需安装 JDK 17 或设置 JAVA_HOME');return}
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guanke-reader-'))
 try{
  fs.writeFileSync(path.join(dir,'ReaderCheck.java'),SOURCE)
  const compile=spawnSync(javac,['--release','8','-encoding','UTF-8','-d',dir,
   ...['OutlineDocument','OutlineWord','OutlineCompound','OutlineBinary'].map(f=>path.join(src,f+'.java')),path.join(dir,'ReaderCheck.java')],{encoding:'utf8',timeout:30000})
  a.equal(compile.status,0,compile.stderr)
  const check=spawnSync(java,['-Xmx96m','-cp',dir,'app.guanke.campus.ReaderCheck'],{cwd:dir,encoding:'utf8',timeout:20000})
  a.equal(check.status,0,check.stderr)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
const SOURCE=String.raw`package app.guanke.campus;
import java.io.*;
import java.nio.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.zip.*;

public class ReaderCheck {
    static void check(boolean ok){if(!ok)throw new AssertionError();}
    static byte[] zip(String xml)throws Exception{
        ByteArrayOutputStream result=new ByteArrayOutputStream();
        try(ZipOutputStream zip=new ZipOutputStream(result)){
            zip.putNextEntry(new ZipEntry("word/document.xml"));
            zip.write(xml.getBytes(StandardCharsets.UTF_8));zip.closeEntry();
            zip.putNextEntry(new ZipEntry("word/_rels/document.xml.rels"));
            String rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image";
            zip.write(("<Relationships>"+
                "<Relationship Id='rId1' Type='"+rel+"' Target='media/image1.png'/>"+
                "<Relationship Id='rId2' Type='"+rel+"' TargetMode='External' Target='media/image2.png'/>"+
                "<Relationship Id='rId3' Type='"+rel+"' Target='media/image3.png'/>"+
                "<Relationship Id='rId4' Type='"+rel+"' Target='../media/image4.png'/>"+
                "</Relationships>").getBytes(StandardCharsets.UTF_8));zip.closeEntry();
            for(int i=1;i<=4;i++){
                zip.putNextEntry(new ZipEntry("word/media/image"+i+".png"));
                zip.write(new byte[]{(byte)137,80,78,71,13,10,26,10});zip.closeEntry();
            }
            zip.putNextEntry(new ZipEntry("word/comments.xml"));
            zip.write("不可见批注".getBytes(StandardCharsets.UTF_8));zip.closeEntry();
        }
        return result.toByteArray();
    }
    static void entry(ByteBuffer f,int index,String title,int type,int first,int length){
        int p=1024+index*128;
        byte[] name=(title+"\0").getBytes(StandardCharsets.UTF_16LE);
        f.position(p);f.put(name);
        f.putShort(p+64,(short)name.length);f.put(p+66,(byte)type);
        f.putInt(p+68,-1);f.putInt(p+72,-1);f.putInt(p+76,-1);
        f.putInt(p+116,first);f.putInt(p+120,length);
    }
    static byte[] binary(){
        ByteBuffer b=ByteBuffer.allocate(19*512).order(ByteOrder.LITTLE_ENDIAN);
        b.putLong(0,0xe11ab1a1e011cfd0L);b.putShort(26,(short)3);
        b.putShort(28,(short)65534);b.putShort(30,(short)9);b.putShort(32,(short)6);
        b.putInt(44,1);b.putInt(48,1);b.putInt(56,4096);b.putInt(60,-2);b.putInt(68,-2);b.putInt(76,0);
        for(int i=80;i<1024;i+=4)b.putInt(i,-1);
        b.putInt(512,-3);b.putInt(516,-2);
        for(int i=2;i<=17;i++)b.putInt(512+i*4,i==9||i==17?-2:i+1);
        entry(b,0,"Root Entry",5,-2,0);entry(b,1,"WordDocument",2,2,4096);entry(b,2,"0Table",2,10,4096);
        b.putInt(1024+76,1);b.putInt(1024+128+72,2);
        int word=1536,table=5632;
        b.putShort(word,(short)0xa5ec);b.putShort(word+2,(short)0xc1);
        String story="测试标题\r\u0013隐藏指令\u0014可见结果\u0015\r甲\u0007乙\u0007\u0007";
        int n=story.length();
        b.putInt(word+76,n);b.putInt(word+418,64);b.putInt(word+422,21);
        b.put(table+64,(byte)2);b.putInt(table+65,16);b.putInt(table+73,n+3);b.putInt(table+79,1024);
        b.position(word+1024);b.put((story+"页脚\r").getBytes(StandardCharsets.UTF_16LE));
        // One final table row marker in a synthetic PapxFkp.
        b.putInt(word+258,100);b.putInt(word+262,12);
        int rowMark=1024+2*(n-1),fkp=word+2048;
        b.putInt(table+100,rowMark);b.putInt(table+104,rowMark+2);b.putInt(table+108,4);
        b.putInt(fkp,rowMark);b.putInt(fkp+4,rowMark+2);b.put(fkp+8,(byte)24);b.put(fkp+511,(byte)1);
        b.put(fkp+48,(byte)3);b.putShort(fkp+51,(short)0x2417);b.put(fkp+53,(byte)1);
        return b.array();
    }
    static OutlineWord parse(byte[] data,String mime)throws Exception{
        Path file=Paths.get("sample."+mime);Files.write(file,data);return OutlineWord.read(file.toFile(),mime);
    }
    static void reject(byte[] data,String ext){
        try{parse(data,ext);}catch(Exception no){return;}
        throw new AssertionError("Unaccepted format read");
    }
    public static void main(String[] args)throws Exception{
        String head="<w:document xmlns:w='http://schemas.openxmlformats.org/wordprocessingml/2006/main'><w:body>";
        String tail="</w:body></w:document>";
        String para="<w:p><w:r><w:t>文档正文</w:t><w:tab/><w:t>&amp;分段</w:t></w:r>"+
            "<w:del><w:r><w:t>删除文本</w:t></w:r></w:del><w:r><w:rPr><w:vanish/></w:rPr><w:t>私密</w:t></w:r></w:p>";
        String cells="<w:tbl><w:tr><w:tc><w:tcPr><w:gridSpan w:val='2'/></w:tcPr>"+para+"</w:tc><w:tc>"+para+para+"</w:tc></w:tr></w:tbl>";
        String pictures="<w:drawing xmlns:a='http://schemas.openxmlformats.org/drawingml/2006/main' "+
            "xmlns:r='http://schemas.openxmlformats.org/officeDocument/2006/relationships'>"+
            "<a:blip r:embed='rId1'/><a:blip r:embed='rId2'/><a:blip r:link='rId3'/>"+
            "<a:blip r:embed='rId4'/></w:drawing>";
        byte[] z=zip(head+para+cells+pictures+tail);
        check(OutlineDocument.actual(z,"doc").equals("docx"));
        OutlineWord xml=parse(z,"docx");
        check(xml.blocks.size()==2&&xml.blocks.get(0).text[0].equals("文档正文    &分段"));
        check(xml.images.size()==1&&xml.images.get(0).equals("word/media/image1.png"));
        check(xml.image(new File("sample.docx"),0).length==8);
        OutlineWord.Block block=xml.blocks.get(1);
        check(block.table==1&&block.spans[0]==2&&block.text.length==2&&block.text[1].contains("\n"));
        reject(zip("<!DOCTYPE p [<!ENTITY variable SYSTEM 'urn:no'>]>"+head+para+tail),"docx");
        reject(zip(head+cells.replace("val='2'","val='999'")+tail),"docx");
        reject(zip("<other>"+para+"</other>"),"docx");
        byte[] doc=binary();
        check(OutlineDocument.actual(doc,"docx").equals("doc"));
        OutlineWord word=parse(doc,"doc");
        check(word.blocks.size()==3&&word.blocks.get(1).text[0].equals("可见结果"));
        check(word.blocks.get(2).table==1&&word.blocks.get(2).text.length==2);
        check(word.blocks.get(2).text[1].equals("乙"));
        doc[1536+11]=1;reject(doc,"doc");
        doc=binary();ByteBuffer.wrap(doc).order(ByteOrder.LITTLE_ENDIAN).putInt(520,2);reject(doc,"doc");
        doc=binary();ByteBuffer.wrap(doc).order(ByteOrder.LITTLE_ENDIAN).putInt(1536+422,Integer.MAX_VALUE);reject(doc,"doc");
    }
}
`
