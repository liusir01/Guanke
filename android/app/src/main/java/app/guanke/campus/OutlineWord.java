package app.guanke.campus;

import java.io.*;
import java.nio.ByteBuffer;
import java.nio.charset.*;
import java.util.*;
import java.util.regex.Pattern;
import java.util.zip.*;
import javax.xml.parsers.SAXParserFactory;
import org.xml.sax.*;
import org.xml.sax.helpers.DefaultHandler;

/**
 * Read only the main body of a public Word attachment. The mobile reader never
 * follows external relationships, evaluates fields, loads fonts or executes code.
 * A block is a paragraph or one row of a table. Text stays in document order.
 */
final class OutlineWord {
    static final int MAX_TEXT=500000;
    private static final int MAX_XML=8*1024*1024;
    private static final int MAX_ROWS=5000,MAX_CELLS=16000,MAX_COLUMNS=64;
    private static final Pattern SECTION=Pattern.compile(
        "^(?:[一二三四五六七八九十百]+[、．.]|第[一二三四五六七八九十百0-9]+[章篇节]|[（(][一二三四五六七八九十]+[）)]).*");
    static final class Block {
        final int table;
        final boolean heading;
        final String[] text;
        final int[] spans;
        Block(String value,boolean title){
            table=0;heading=title;text=new String[]{value};spans=new int[]{1};
        }
        Block(int group,List<String> cells,int[] widths,boolean caption){
            table=group;heading=caption;text=cells.toArray(new String[0]);spans=Arrays.copyOf(widths,text.length);
        }
    }
    final ArrayList<Block> blocks=new ArrayList<>();
    private final ArrayList<String> row=new ArrayList<>();
    private final int[] spans=new int[MAX_COLUMNS];
    private int table,columns,total,cells;
    private boolean firstRow;
    static void check(boolean b) throws IOException {
        if(!b||Thread.currentThread().isInterrupted())throw new IOException("Unreadable Word document");
    }
    private void count(String s)throws IOException{
        total+=s.length();
        check(total<=MAX_TEXT&&s.length()<=40000&&blocks.size()<MAX_ROWS);
    }
    void paragraph(String s,boolean heading)throws IOException{
        s=clean(s);
        if(s.isEmpty())return;
        count(s);
        blocks.add(new Block(s,s.length()<80&&(heading||SECTION.matcher(s).matches()||blocks.isEmpty()&&s.length()<42)));
    }
    void newTable()throws IOException{
        endRow();
        table++;firstRow=true;
    }
    void cell(String s,int span)throws IOException{
        check(span>0&&span<=MAX_COLUMNS-columns&&++cells<=MAX_CELLS);
        s=clean(s);count(s);
        spans[row.size()]=span;columns+=span;row.add(s);
    }
    void endRow()throws IOException {
        if(row.isEmpty())return;
        check(table>0&&blocks.size()<MAX_ROWS);
        boolean nonempty=false;
        for(String s:row)if(!s.isEmpty()){nonempty=true;break;}
        if(nonempty){
            blocks.add(new Block(table,row,spans,firstRow));
            firstRow=false;
        }
        row.clear();columns=0;
    }
    private static String clean(String s){
        return s.replace('\u00a0',' ').replace('\u000b','\n').replace('\r','\n')
            .replaceAll("[\\x00-\\x08\\x0c\\x0e-\\x1f\\u202a-\\u202e\\u2066-\\u2069]","").trim();
    }
    static OutlineWord read(File file,String ext)throws Exception{
        check(file.isFile()&&file.length()>0&&file.length()<=OutlineDocument.LIMIT);
        OutlineWord doc=new OutlineWord();
        if(ext.equals("docx"))doc.xml(file);
        else if(ext.equals("doc")){
            try(InputStream in=new FileInputStream(file)){
                OutlineBinary.read(OutlineDocument.load(in,OutlineDocument.LIMIT),doc);
            }
        }else throw new IOException("Wrong file type");
        doc.endRow();
        check(!doc.blocks.isEmpty()&&doc.total>0);
        return doc;
    }
    private static byte[] zipped(ZipFile zip,String path,int max)throws Exception{
        ZipEntry entry=zip.getEntry(path);
        check(entry!=null&&!entry.isDirectory()&&entry.getSize()>0&&entry.getSize()<=max);
        byte[] bytes;
        try(InputStream in=zip.getInputStream(entry)){bytes=OutlineDocument.load(in,(int)entry.getSize());}
        CRC32 crc=new CRC32();crc.update(bytes);
        check(entry.getSize()==bytes.length&&entry.getCrc()==crc.getValue());
        return bytes;
    }
    // A drawing may refer to a web image or another part of the package.
    // Accept only embedded PNG/JPEG resources referenced by the visible body.
    private static final String REL="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    private static final String STRICT_REL="http://purl.oclc.org/ooxml/officeDocument/relationships";
    private final Set<String> drawings=new LinkedHashSet<>();
    final List<String> images=new ArrayList<>();
    private void findImages(ZipFile zip){
        if(drawings.isEmpty())return;
        try{
            Map<String,String> paths=new HashMap<>();
            parse(zipped(zip,"word/_rels/document.xml.rels",524288),new DefaultHandler(){
                @Override public void startElement(String ns,String name,String q,Attributes a){
                    if(!"Relationship".equals(name))return;
                    String id=a.getValue("Id"),type=a.getValue("Type"),path=a.getValue("Target"),mode=a.getValue("TargetMode");
                    if(!drawings.contains(id)||mode!=null&&!"Internal".equals(mode)||path==null||
                        !(REL.concat("/image").equals(type)||STRICT_REL.concat("/image").equals(type))||
                        !path.matches("(?i)^media/[a-z0-9_-]{1,100}\\.(png|jpe?g)$"))return;
                    paths.put(id,"word/"+path);
                }
            });
            for(String id:drawings){
                String path=paths.get(id);
                if(path==null||images.contains(path))continue;
                ZipEntry e=zip.getEntry(path);
                if(e!=null&&e.getSize()>0&&e.getSize()<=12*1024*1024)images.add(path);
            }
        }catch(Exception ignored){images.clear();} // A bad illustration never hides the text.
    }
    byte[] image(File file,int i)throws Exception{
        check(i>=0&&i<images.size());
        try(ZipFile zip=new ZipFile(file)){
            byte[] b=zipped(zip,images.get(i),12*1024*1024);
            check(b.length>=8&&((b[0]&255)==255&&(b[1]&255)==216&&(b[2]&255)==255||
                (b[0]&255)==137&&b[1]=='P'&&b[2]=='N'&&b[3]=='G'&&b[4]==13&&b[5]==10&&b[6]==26&&b[7]==10));
            return b;
        }
    }
    private void xml(File file)throws Exception{
        try(ZipFile zip=new ZipFile(file)){
            check(zip.size()<=4096);
            parse(zipped(zip,"word/document.xml",MAX_XML),new Body());
            findImages(zip);
        }
    }
    private static void parse(byte[] bytes,DefaultHandler body)throws Exception{
        Charset charset=StandardCharsets.UTF_8;
        if(bytes.length>2){
            int start=((bytes[0]&255)<<8)|(bytes[1]&255);
            if(start==0xfffe||start==0xfeff)charset=StandardCharsets.UTF_16;
            if(start==0x3c00)charset=StandardCharsets.UTF_16LE;
            if(start==0x003c)charset=StandardCharsets.UTF_16BE;
        }
        // Use exactly the decoded text we checked. An XML encoding declaration
        // cannot make the parser see a different, unchecked declaration.
        String source=charset.newDecoder().decode(ByteBuffer.wrap(bytes)).toString();
        if(source.startsWith("\ufeff"))source=source.substring(1);
        check(!source.contains("<!DOCTYPE")&&!source.contains("<!ENTITY"));
        SAXParserFactory factory=SAXParserFactory.newInstance();
        factory.setNamespaceAware(true);factory.setValidating(false);
        XMLReader parser=factory.newSAXParser().getXMLReader();
        parser.setEntityResolver((publicId,systemId)->{throw new SAXException("External reference");});
        parser.setContentHandler(body);parser.setErrorHandler(body);
        parser.parse(new InputSource(new StringReader(source)));
    }
    private static boolean word(String namespace){
        return "http://schemas.openxmlformats.org/wordprocessingml/2006/main".equals(namespace)||
            "http://purl.oclc.org/ooxml/wordprocessingml/main".equals(namespace);
    }
    private final class Body extends DefaultHandler {
        final StringBuilder line=new StringBuilder();
        int depth,body,skip,run,writing,tables,span=1,insideCell,events;
        boolean bold,hidden;
        private void valid(boolean b)throws SAXException{
            if(!b||Thread.currentThread().isInterrupted())throw new SAXException("Word structure");
        }
        private void append(String s)throws SAXException{
            valid(s.length()<=40000-line.length());line.append(s);
        }
        private void newline()throws SAXException{
            if(line.length()>0&&line.charAt(line.length()-1)!='\n')append("\n");
        }
        private String take(){
            String s=line.toString();line.setLength(0);
            return s;
        }
        @Override public void startElement(String ns,String name,String q,Attributes attrs)throws SAXException{
            valid(++depth<=128&&++events<=350000&&attrs.getLength()<=256);
            if(skip>0)return;
            if("http://schemas.openxmlformats.org/markup-compatibility/2006".equals(ns)&&"Fallback".equals(name)){
                skip=depth;return;
            }
            if(!word(ns)){
                if(body>0&&!hidden&&drawings.size()<64&&("blip".equals(name)||"imagedata".equals(name))){
                    String attr="blip".equals(name)?"embed":"id";
                    String id=attrs.getValue(REL,attr);
                    if(id==null)id=attrs.getValue(STRICT_REL,attr);
                    if(id!=null&&id.length()<=100)drawings.add(id);
                }
                if(body>0&&!hidden&&"t".equals(name)&&"http://schemas.openxmlformats.org/officeDocument/2006/math".equals(ns))writing=depth;
                return;
            }
            if("body".equals(name)){valid(body==0);body=depth;return;}
            if(body==0)return;
            String attr=attrs.getValue(ns,"val");
            try{
                switch(name){
                    case "del":case "moveFrom":case "delText":case "instrText":case "pPrChange":case "rPrChange":
                    case "tcPrChange":case "tblPrChange":case "trPrChange":skip=depth;break;
                    case "tbl":
                        if(++tables==1){paragraph(take(),false);newTable();}
                        else newline();
                        break;
                    case "tc":
                        if(tables==1){insideCell=depth;span=1;}
                        break;
                    case "gridSpan":
                        if(tables==1&&insideCell!=0&&attr!=null){
                            valid(attr.length()<=3&&attr.matches("[0-9]+"));span=Integer.parseInt(attr);
                        }
                        break;
                    case "p":bold=false;break;
                    case "pStyle":
                        if(attr!=null&&attr.matches("(?i)heading[1-9]?|title|标题[1-9]?"))bold=true;
                        break;
                    case "r":run=depth;hidden=false;break;
                    case "vanish":case "webHidden":
                        if(run!=0&&!"0".equals(attr)&&!"false".equals(attr))hidden=true;
                        break;
                    case "b":
                        if(run!=0&&line.length()==0&&!"0".equals(attr)&&!"false".equals(attr))bold=true;
                        break;
                    case "t":if(run!=0&&!hidden)writing=depth;break;
                    case "tab":if(run!=0&&!hidden)append("    ");break;
                    case "br":case "cr":if(run!=0&&!hidden)newline();break;
                    case "noBreakHyphen":if(!hidden)append("-");break;
                }
            }catch(IOException e){throw new SAXException(e);}
        }
        @Override public void characters(char[] ch,int start,int len)throws SAXException{
            if(skip==0&&writing!=0&&!hidden){valid(len<=40000-line.length());line.append(ch,start,len);}
        }
        @Override public void endElement(String ns,String name,String q)throws SAXException{
            if(writing==depth)writing=0;
            if(skip>0){if(skip==depth)skip=0;depth--;return;}
            if(body>0&&word(ns))try{
                switch(name){
                    case "r":if(run==depth){run=0;hidden=false;}break;
                    case "p":if(tables==0)paragraph(take(),bold);else newline();break;
                    case "tc":
                        if(insideCell==depth){cell(take(),span);insideCell=0;}
                        else if(tables>1)append("  ");
                        break;
                    case "tr":if(tables==1)endRow();else newline();break;
                    case "tbl":
                        valid(tables>0);if(--tables==0)endRow();
                        break;
                    case "body":valid(body==depth&&tables==0);body=0;break;
                }
            }catch(IOException e){throw new SAXException(e);}
            depth--;
        }
    }
}
