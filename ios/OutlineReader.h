// Compiled once with Guanke.m. This session never receives the WKWebView's cookies.
#import <QuickLook/QuickLook.h>
#import <zlib.h>

static const NSUInteger GKOutlineLimit=16*1024*1024;
static unsigned GKWord(const uint8_t *bytes,NSUInteger offset){
    return bytes[offset]|(bytes[offset+1]<<8);
}
// Decode only the indexed entry. ZIP filenames are never used as local paths.
static NSData *GKExcerpt(NSData *input,NSArray *entry){
    if(entry.count!=10||input.length<30)return nil;
    const uint8_t *b=input.bytes;
    NSUInteger size=[entry[7] unsignedIntegerValue],packed=[entry[6] unsignedIntegerValue];
    NSUInteger method=[entry[9] unsignedIntegerValue];
    if(!size||size>GKOutlineLimit||!packed||packed>GKOutlineLimit)return nil;
    if(GKWord(b,0)!=0x4b50||GKWord(b,2)!=0x0403||(GKWord(b,6)&1)||GKWord(b,8)!=method)return nil;
    NSUInteger start=30+GKWord(b,26)+GKWord(b,28);
    if(start>4096||input.length<start+packed)return nil;
    NSData *decoded=nil;
    if(method==0&&size==packed)decoded=[input subdataWithRange:NSMakeRange(start,size)];
    else if(method==8){
        NSMutableData *result=[NSMutableData dataWithLength:size];
        z_stream stream={0};
        stream.next_in=(Bytef *)(b+start);stream.avail_in=(uInt)packed;
        stream.next_out=result.mutableBytes;stream.avail_out=(uInt)size;
        if(inflateInit2(&stream,-MAX_WBITS)!=Z_OK)return nil;
        int status=inflate(&stream,Z_FINISH);
        BOOL valid=status==Z_STREAM_END&&stream.total_out==size&&stream.total_in==packed;
        inflateEnd(&stream);
        if(valid)decoded=result;
    }
    if(!decoded||crc32(0,decoded.bytes,(uInt)size)!=[entry[8] unsignedIntValue])return nil;
    return decoded;
}
static BOOL GKDocumentBytes(NSData *d,NSString *ext){
    if(d.length<8||d.length>GKOutlineLimit)return NO;
    if([ext isEqualToString:@"pdf"])return !memcmp(d.bytes,"%PDF-",5);
    if([ext isEqualToString:@"docx"])return !memcmp(d.bytes,"PK\003\004",4);
    if([ext isEqualToString:@"doc"])return !memcmp(d.bytes,"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1",8);
    return NO;
}
static NSDictionary *GKOutlineCatalog(void){
    static NSDictionary *data;
    static dispatch_once_t once;
    dispatch_once(&once,^{
        NSString *js=resource(@"web/outline-data.js");
        NSRange first=[js rangeOfString:@"{"],last=[js rangeOfString:@"}" options:NSBackwardsSearch];
        if(first.location==NSNotFound||last.location==NSNotFound||first.location>=last.location)return;
        NSRange range=NSMakeRange(first.location,NSMaxRange(last)-first.location);
        NSData *raw=[[js substringWithRange:range] dataUsingEncoding:NSUTF8StringEncoding];
        id obj=[NSJSONSerialization JSONObjectWithData:raw options:0 error:0];
        if([obj isKindOfClass:[NSDictionary class]]&&[obj[@"schema"] integerValue]==1)data=obj;
    });
    return data;
}
static NSArray *GKRow(NSArray *list,NSUInteger index){
    return index<list.count&&[list[index] isKindOfClass:[NSArray class]]?list[index]:nil;
}

@interface GKOutlineReader : NSObject <NSURLSessionDataDelegate,QLPreviewControllerDataSource,QLPreviewControllerDelegate>
@property(nonatomic,weak) UIViewController *presenter;
@property(nonatomic,strong) UIAlertController *progress;
@property(nonatomic,copy) void (^notice)(NSString *);
@property(nonatomic,strong) NSURLSession *session;
@property(nonatomic,strong) NSMutableData *buffer;
@property(nonatomic,strong) NSArray *entry;
@property(nonatomic,copy) NSString *ext;
@property(nonatomic,strong) NSURL *file;
@property(nonatomic,assign) NSUInteger bound;
@property(nonatomic,assign) BOOL accepted;
@property(atomic,assign) BOOL cancelled;
- (void)open:(NSDictionary *)info owner:(UIViewController *)owner notice:(void (^)(NSString *))notice;
@end

@implementation GKOutlineReader
- (void)open:(NSDictionary *)info owner:(UIViewController *)owner notice:(void (^)(NSString *))notice{
    NSString *cmd=str(info[@"cmd"]);
    if(![@[@"read",@"page",@"department"] containsObject:cmd]||![info[@"id"] isKindOfClass:[NSNumber class]])return;
    NSUInteger index=[info[@"id"] unsignedIntegerValue];
    while(owner.presentedViewController)owner=owner.presentedViewController;
    if(owner.isBeingDismissed||!owner.view.window||[owner isKindOfClass:[UIAlertController class]])return;
    self.presenter=owner;self.notice=notice;
    if([cmd isEqualToString:@"read"]){
        self.progress=[UIAlertController alertControllerWithTitle:@"正在读取学院资料" message:nil preferredStyle:UIAlertControllerStyleAlert];
        __weak GKOutlineReader *weakSelf=self;
        [self.progress addAction:[UIAlertAction actionWithTitle:@"取消" style:UIAlertActionStyleCancel handler:^(UIAlertAction *a){
            GKOutlineReader *reader=weakSelf;reader.cancelled=YES;
            [reader.session invalidateAndCancel];reader.progress=nil;
        }]];
        [owner presentViewController:self.progress animated:YES completion:^{
            dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0),^{[self fetch:cmd index:index];});
        }];
    }else dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0),^{[self fetch:cmd index:index];});
}
- (void)finish:(NSURL *)file{
    dispatch_async(dispatch_get_main_queue(),^{
        if(self.cancelled)return;
        self.file=file;
        void (^present)(void)=^{
            UIViewController *owner=self.presenter;
            if(self.cancelled||!owner.view.window||owner.isBeingDismissed||owner.presentedViewController)return;
            if(!file||![QLPreviewController canPreviewItem:file]){
                self.notice(@"资料暂时无法读取，请检查网络或打开学院原页。");return;
            }
            QLPreviewController *view=[QLPreviewController new];view.dataSource=self;view.delegate=self;
            [owner presentViewController:view animated:YES completion:nil];
        };
        if(self.progress.presentingViewController)[self.progress dismissViewControllerAnimated:YES completion:present];
        else present();
        self.progress=nil;
    });
}
- (void)fetch:(NSString *)cmd index:(NSUInteger)index{
    NSDictionary *data=GKOutlineCatalog();
    BOOL read=[cmd isEqualToString:@"read"],department=[cmd isEqualToString:@"department"];
    NSArray *entry=read?GKRow(data[@"items"],index):nil;
    if(read&&entry.count!=4&&entry.count!=10){[self finish:nil];return;}
    NSArray *file=read?GKRow(data[@"files"],[entry[1] unsignedIntegerValue]):nil;
    if(read&&file.count!=4){[self finish:nil];return;}
    NSArray *page=department?nil:GKRow(data[@"pages"],read?[file[0] unsignedIntegerValue]:index);
    if(!department&&page.count<2){[self finish:nil];return;}
    NSArray *school=GKRow(data[@"departments"],department?index:[page[0] unsignedIntegerValue]);
    if(school.count!=3){[self finish:nil];return;}
    NSString *slug=str(school[0]),*path=str(department?school[2]:page[1]);
    if(![slug length]||[slug rangeOfString:@"^[a-z0-9-]+$" options:NSRegularExpressionSearch].location==NSNotFound||
       [path rangeOfString:@"^/[a-zA-Z0-9_/]+\\.htm$" options:NSRegularExpressionSearch].location==NSNotFound){[self finish:nil];return;}
    NSString *origin=[NSString stringWithFormat:@"https://%@.dgut.edu.cn",slug];
    NSString *source=[origin stringByAppendingString:path];
    if(!read){
        dispatch_async(dispatch_get_main_queue(),^{
            if(!self.cancelled&&self.presenter.view.window)
                [[UIApplication sharedApplication] openURL:[NSURL URLWithString:source] options:@{} completionHandler:^(BOOL ok){
                    if(!ok)self.notice(@"无法打开学院网站");
                }];
        });
        return;
    }
    NSString *wb=str(file[2]);
    if([file[1] integerValue]<=0||[wb rangeOfString:@"^[0-9A-F]{32}$" options:NSRegularExpressionSearch].location==NSNotFound){
        [self finish:nil];return;
    }
    BOOL archive=[file[3] isEqualToString:@"zip"];
    if(archive!=(entry.count==10)){[self finish:nil];return;}
    self.ext=str(archive?entry[4]:file[3]);
    self.entry=entry;self.buffer=[NSMutableData data];
    NSString *url=[NSString stringWithFormat:@"%@/system/_content/download.jsp?urltype=news.DownloadAttachUrl&owner=%ld&wbfileid=%@",origin,(long)[file[1] integerValue],wb];
    NSMutableURLRequest *request=[NSMutableURLRequest requestWithURL:[NSURL URLWithString:url]];
    request.HTTPShouldHandleCookies=NO;
    [request setValue:source forHTTPHeaderField:@"Referer"];
    [request setValue:@"identity" forHTTPHeaderField:@"Accept-Encoding"];
    self.bound=GKOutlineLimit;
    if(archive){
        NSUInteger offset=[entry[5] unsignedIntegerValue],packed=[entry[6] unsignedIntegerValue];
        if(!packed||packed>GKOutlineLimit||offset>UINT32_MAX){[self finish:nil];return;}
        self.bound=packed+4096;
        [request setValue:[NSString stringWithFormat:@"bytes=%lu-%lu",(unsigned long)offset,(unsigned long)(offset+self.bound-1)] forHTTPHeaderField:@"Range"];
    }
    NSURLSessionConfiguration *cfg=NSURLSessionConfiguration.ephemeralSessionConfiguration;
    cfg.HTTPShouldSetCookies=NO;cfg.HTTPCookieStorage=nil;cfg.URLCredentialStorage=nil;cfg.URLCache=nil;
    cfg.timeoutIntervalForRequest=18;cfg.timeoutIntervalForResource=36;
    self.session=[NSURLSession sessionWithConfiguration:cfg delegate:self delegateQueue:nil];
    if(self.cancelled){[self.session invalidateAndCancel];return;}
    [[self.session dataTaskWithRequest:request] resume];
}
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task willPerformHTTPRedirection:(NSHTTPURLResponse *)response newRequest:(NSURLRequest *)request completionHandler:(void (^)(NSURLRequest *))completion{
    completion(nil);
}
- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task didReceiveResponse:(NSURLResponse *)response completionHandler:(void (^)(NSURLSessionResponseDisposition))completion{
    BOOL archive=self.entry.count==10;
    NSHTTPURLResponse *http=[response isKindOfClass:[NSHTTPURLResponse class]]?(NSHTTPURLResponse *)response:nil;
    BOOL ok=http.statusCode==(archive?206:200)&&response.expectedContentLength<=(int64_t)self.bound;
    if(archive)ok=ok&&[[http valueForHTTPHeaderField:@"Content-Range"] hasPrefix:[NSString stringWithFormat:@"bytes %@-",self.entry[5]]];
    self.accepted=ok;completion(ok?NSURLSessionResponseAllow:NSURLSessionResponseCancel);
}
- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task didReceiveData:(NSData *)bytes{
    if(bytes.length>self.bound-self.buffer.length){self.accepted=NO;[task cancel];return;}
    [self.buffer appendData:bytes];
}
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task didCompleteWithError:(NSError *)error{
    [session finishTasksAndInvalidate];self.session=nil;
    if(self.cancelled)return;
    NSData *d=self.accepted&&!error?self.buffer:nil;self.buffer=nil;
    if(self.entry.count==10)d=GKExcerpt(d,self.entry);
    if(!GKDocumentBytes(d,self.ext)){[self finish:nil];return;}
    NSURL *root=[NSURL fileURLWithPath:[NSTemporaryDirectory() stringByAppendingPathComponent:NSUUID.UUID.UUIDString] isDirectory:YES];
    NSURL *url=[root URLByAppendingPathComponent:[@"课程资料." stringByAppendingString:self.ext]];
    if(![[NSFileManager defaultManager] createDirectoryAtURL:root withIntermediateDirectories:YES attributes:nil error:0]||
       ![d writeToURL:url options:NSDataWritingAtomic|NSDataWritingFileProtectionCompleteUntilFirstUserAuthentication error:0])url=nil;
    [self finish:url];
}
- (NSInteger)numberOfPreviewItemsInPreviewController:(QLPreviewController *)controller{return self.file?1:0;}
- (id<QLPreviewItem>)previewController:(QLPreviewController *)controller previewItemAtIndex:(NSInteger)index{return self.file;}
- (void)previewControllerDidDismiss:(QLPreviewController *)controller{
    if(self.file)[[NSFileManager defaultManager] removeItemAtURL:self.file error:0];
    self.file=nil;
}
@end
