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

// Public college pages have their own ephemeral browsing context. They never
// receive a message handler, scripts, the app's files, or the login web view.
@interface GKOutlinePage : UIViewController <WKNavigationDelegate>
@property(nonatomic,strong) NSURL *source;
@property(nonatomic,strong) WKWebView *page;
@property(nonatomic,strong) UIBarButtonItem *back;
@property(nonatomic,strong) UIActivityIndicatorView *spinner;
@property(nonatomic,copy) void (^openItem)(NSUInteger,UIViewController *);
@end

@implementation GKOutlinePage
- (BOOL)allows:(NSURL *)url{
    return [url.scheme.lowercaseString isEqualToString:@"https"]&&
        [url.host.lowercaseString isEqualToString:self.source.host.lowercaseString]&&
        !url.user&&!url.password&&(!url.port||url.port.integerValue==443);
}
- (void)done{[self.navigationController dismissViewControllerAnimated:YES completion:nil];}
- (void)previous{if(self.page.canGoBack)[self.page goBack];}
- (void)reload{
    if(self.page.URL)[self.page reload];
    else [self.page loadRequest:[NSURLRequest requestWithURL:self.source]];
}
- (void)explain:(NSString *)message{
    if(!self.view.window||self.presentedViewController)return;
    UIAlertController *tip=[UIAlertController alertControllerWithTitle:@"学院资料" message:message preferredStyle:UIAlertControllerStyleAlert];
    [tip addAction:[UIAlertAction actionWithTitle:@"知道了" style:UIAlertActionStyleCancel handler:nil]];
    [self presentViewController:tip animated:YES completion:nil];
}
- (void)viewDidLoad{
    [super viewDidLoad];
    self.view.backgroundColor=UIColor.systemBackgroundColor;
    self.title=self.source.host;
    self.navigationItem.largeTitleDisplayMode=UINavigationItemLargeTitleDisplayModeNever;
    self.navigationItem.leftBarButtonItem=[[UIBarButtonItem alloc] initWithBarButtonSystemItem:UIBarButtonSystemItemDone target:self action:@selector(done)];
    self.back=[[UIBarButtonItem alloc] initWithImage:[UIImage systemImageNamed:@"chevron.backward"] style:UIBarButtonItemStylePlain target:self action:@selector(previous)];
    self.back.enabled=NO;self.back.accessibilityLabel=@"上一页";
    self.spinner=[[UIActivityIndicatorView alloc] initWithActivityIndicatorStyle:UIActivityIndicatorViewStyleMedium];
    self.spinner.hidesWhenStopped=YES;
    self.navigationItem.rightBarButtonItems=@[
        [[UIBarButtonItem alloc] initWithBarButtonSystemItem:UIBarButtonSystemItemRefresh target:self action:@selector(reload)],
        self.back,[[UIBarButtonItem alloc] initWithCustomView:self.spinner]
    ];
    WKWebViewConfiguration *cfg=[WKWebViewConfiguration new];
    cfg.websiteDataStore=[WKWebsiteDataStore nonPersistentDataStore];
    cfg.defaultWebpagePreferences.allowsContentJavaScript=NO;
    cfg.defaultWebpagePreferences.preferredContentMode=WKContentModeDesktop;
    cfg.preferences.javaScriptCanOpenWindowsAutomatically=NO;
    self.page=[[WKWebView alloc] initWithFrame:CGRectZero configuration:cfg];
    self.page.navigationDelegate=self;self.page.allowsBackForwardNavigationGestures=YES;
    self.page.allowsLinkPreview=NO;
    self.page.translatesAutoresizingMaskIntoConstraints=NO;
    [self.view addSubview:self.page];
    [NSLayoutConstraint activateConstraints:@[
        [self.page.topAnchor constraintEqualToAnchor:self.view.safeAreaLayoutGuide.topAnchor],
        [self.page.bottomAnchor constraintEqualToAnchor:self.view.safeAreaLayoutGuide.bottomAnchor],
        [self.page.leadingAnchor constraintEqualToAnchor:self.view.leadingAnchor],
        [self.page.trailingAnchor constraintEqualToAnchor:self.view.trailingAnchor]
    ]];
    [self reload];
}
- (void)attachment:(NSURL *)url{
    NSURLComponents *parts=[NSURLComponents componentsWithURL:url resolvingAgainstBaseURL:NO];
    NSString *owner=nil,*fileID=nil;
    for(NSURLQueryItem *q in parts.queryItems){
        if([q.name isEqualToString:@"owner"])owner=q.value;
        if([q.name isEqualToString:@"wbfileid"])fileID=q.value.uppercaseString;
    }
    NSDictionary *data=GKOutlineCatalog();
    NSUInteger fi=0;
    for(NSArray *file in data[@"files"]){
        if(file.count==4&&[str(file[2]) isEqualToString:fileID]&&[[file[1] stringValue] isEqualToString:owner]){
            NSArray *page=GKRow(data[@"pages"],[file[0] unsignedIntegerValue]);
            NSArray *dept=page.count?GKRow(data[@"departments"],[page[0] unsignedIntegerValue]):nil;
            if(!dept.count||![[str(dept[0]) stringByAppendingString:@".dgut.edu.cn"] isEqualToString:url.host.lowercaseString])break;
            if([str(file[3]) isEqualToString:@"zip"]){
                [self explain:@"这是整包资料。请回到教学大纲搜索课名，再点「查看文件」单独阅读。"];return;
            }
            NSUInteger i=0;
            for(NSArray *item in data[@"items"]){
                if(item.count==4&&[item[1] unsignedIntegerValue]==fi&&self.openItem){
                    self.openItem(i,self);return;
                }
                i++;
            }
            break;
        }
        fi++;
    }
    [self explain:@"暂未收录这份附件，请返回教学大纲搜索课名。"];
}
- (void)webView:(WKWebView *)webView decidePolicyForNavigationAction:(WKNavigationAction *)action decisionHandler:(void (^)(WKNavigationActionPolicy))decision{
    NSURL *url=action.request.URL;
    if(![self allows:url]||![action.request.HTTPMethod isEqualToString:@"GET"]){
        decision(WKNavigationActionPolicyCancel);
        if(action.navigationType==WKNavigationTypeLinkActivated)[self explain:@"这里只打开当前学院的 HTTPS 页面。"];
        return;
    }
    if([url.path isEqualToString:@"/system/_content/download.jsp"]){
        decision(WKNavigationActionPolicyCancel);
        if(action.navigationType==WKNavigationTypeLinkActivated)[self attachment:url];
        return;
    }
    if(![@[@"html",@"htm",@""] containsObject:url.pathExtension.lowercaseString]){
        decision(WKNavigationActionPolicyCancel);
        if(action.navigationType==WKNavigationTypeLinkActivated)[self explain:@"请在课程详情选择「查看文件」。"];
        return;
    }
    if(!action.targetFrame){
        decision(WKNavigationActionPolicyCancel);
        if(action.navigationType==WKNavigationTypeLinkActivated)[webView loadRequest:action.request];
        return;
    }
    decision(WKNavigationActionPolicyAllow);
}
- (void)webView:(WKWebView *)webView decidePolicyForNavigationResponse:(WKNavigationResponse *)response decisionHandler:(void (^)(WKNavigationResponsePolicy))decision{
    BOOL ok=[self allows:response.response.URL]&&response.canShowMIMEType&&
        [@[@"text/html",@"application/xhtml+xml"] containsObject:response.response.MIMEType.lowercaseString?:@""];
    if(!ok){[self.spinner stopAnimating];[self explain:@"无法展示该页，请返回课程详情查看资料。"];}
    decision(ok?WKNavigationResponsePolicyAllow:WKNavigationResponsePolicyCancel);
}
- (void)webView:(WKWebView *)webView didStartProvisionalNavigation:(WKNavigation *)n{[self.spinner startAnimating];}
- (void)webView:(WKWebView *)webView didFinishNavigation:(WKNavigation *)n{
    [self.spinner stopAnimating];self.back.enabled=webView.canGoBack;
    self.title=webView.title.length?webView.title:self.source.host;
}
- (void)webView:(WKWebView *)webView didFailProvisionalNavigation:(WKNavigation *)n withError:(NSError *)error{
    [self.spinner stopAnimating];
    if(error.code!=NSURLErrorCancelled&&error.code!=102)[self explain:@"学院页面暂时无法访问，请检查网络后刷新。"];
}
- (void)webView:(WKWebView *)webView didFailNavigation:(WKNavigation *)n withError:(NSError *)error{
    [self webView:webView didFailProvisionalNavigation:n withError:error];
}
- (void)dealloc{self.page.navigationDelegate=nil;[self.page stopLoading];}
@end

@interface GKOutlineItem : NSObject <QLPreviewItem>
@property(nonatomic,strong) NSURL *previewItemURL;
@property(nonatomic,strong) NSString *previewItemTitle;
@end
@implementation GKOutlineItem
@end

@interface GKOutlineReader : NSObject <NSURLSessionDataDelegate,QLPreviewControllerDataSource,QLPreviewControllerDelegate,UIAdaptivePresentationControllerDelegate>
@property(nonatomic,weak) UIViewController *presenter;
@property(nonatomic,strong) UIAlertController *progress;
@property(nonatomic,copy) void (^notice)(NSString *);
@property(nonatomic,strong) NSURLSession *session;
@property(nonatomic,strong) NSMutableData *buffer;
@property(nonatomic,strong) NSArray *entry;
@property(nonatomic,copy) NSString *ext;
@property(nonatomic,strong) NSURL *file;
@property(nonatomic,strong) NSURL *sourcePage;
@property(nonatomic,strong) GKOutlineItem *preview;
@property(nonatomic,strong) GKOutlineReader *child;
@property(nonatomic,copy) NSDictionary *pending;
@property(nonatomic,assign) NSUInteger bound;
@property(nonatomic,assign) BOOL accepted;
@property(atomic,assign) BOOL cancelled;
- (void)open:(NSDictionary *)info owner:(UIViewController *)owner notice:(void (^)(NSString *))notice;
@end

@implementation GKOutlineReader
- (void)showPage:(NSURL *)url{
    UIViewController *owner=self.presenter;
    if(self.cancelled||!url||!owner.view.window||owner.isBeingDismissed||owner.presentedViewController)return;
    GKOutlinePage *page=[GKOutlinePage new];page.source=url;
    __weak GKOutlineReader *weakSelf=self;
    page.openItem=^(NSUInteger number,UIViewController *viewer){
        GKOutlineReader *parent=weakSelf;
        if(!parent||parent.child.file||parent.child.progress)return;
        parent.child=[GKOutlineReader new];
        [parent.child open:@{@"cmd":@"read",@"id":@(number)} owner:viewer notice:parent.notice];
    };
    UINavigationController *navigation=[[UINavigationController alloc] initWithRootViewController:page];
    navigation.modalPresentationStyle=UIModalPresentationFullScreen;
    [owner presentViewController:navigation animated:YES completion:nil];
}
- (void)clearDocument{
    NSURL *current=self.file;
    self.file=nil;self.preview=nil;
    if(current)[[NSFileManager defaultManager] removeItemAtURL:current.URLByDeletingLastPathComponent error:0];
}
- (void)readFailure{
    UIViewController *owner=self.presenter;
    if(!owner.view.window||owner.isBeingDismissed||owner.presentedViewController)return;
    NSString *message=@"请检查网络后重试。如果学院更换了附件，可以到学院网站查看最新文件。";
    UIAlertController *alert=[UIAlertController alertControllerWithTitle:@"暂时无法预览" message:message preferredStyle:UIAlertControllerStyleAlert];
    __weak GKOutlineReader *weakSelf=self;
    [alert addAction:[UIAlertAction actionWithTitle:@"重新读取" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a){
        GKOutlineReader *reader=weakSelf;
        [reader open:reader.pending owner:reader.presenter notice:reader.notice];
    }]];
    if(self.sourcePage&&![owner isKindOfClass:[GKOutlinePage class]]){
        [alert addAction:[UIAlertAction actionWithTitle:@"查看学院网站" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a){
            [weakSelf showPage:weakSelf.sourcePage];
        }]];
    }
    [alert addAction:[UIAlertAction actionWithTitle:@"关闭" style:UIAlertActionStyleCancel handler:nil]];
    [owner presentViewController:alert animated:YES completion:nil];
}
- (void)open:(NSDictionary *)info owner:(UIViewController *)owner notice:(void (^)(NSString *))notice{
    NSString *cmd=str(info[@"cmd"]);
    if(![@[@"read",@"page",@"department"] containsObject:cmd]||![info[@"id"] isKindOfClass:[NSNumber class]])return;
    NSUInteger index=[info[@"id"] unsignedIntegerValue];
    while(owner.presentedViewController)owner=owner.presentedViewController;
    if(owner.isBeingDismissed||!owner.view.window||[owner isKindOfClass:[UIAlertController class]])return;
    self.presenter=owner;self.notice=notice;self.pending=[info copy];self.cancelled=NO;self.accepted=NO;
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
        self.file=file;
        if(self.cancelled){[self clearDocument];return;}
        void (^present)(void)=^{
            UIViewController *owner=self.presenter;
            if(self.cancelled||!owner.view.window||owner.isBeingDismissed||owner.presentedViewController){[self clearDocument];return;}
            GKOutlineItem *item=[GKOutlineItem new];item.previewItemURL=file;
            item.previewItemTitle=self.entry.count?str(self.entry[0]):@"课程资料";
            if(!file||![QLPreviewController canPreviewItem:item]){
                [self clearDocument];[self readFailure];return;
            }
            self.preview=item;
            QLPreviewController *view=[QLPreviewController new];view.dataSource=self;view.delegate=self;
            view.modalPresentationStyle=UIModalPresentationFullScreen;
            [owner presentViewController:view animated:YES completion:nil];
            view.presentationController.delegate=self;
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
    self.sourcePage=[NSURL URLWithString:source];
    if(!read){
        dispatch_async(dispatch_get_main_queue(),^{[self showPage:self.sourcePage];});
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
    if([self.ext isEqualToString:@"doc"]&&GKDocumentBytes(d,@"docx"))self.ext=@"docx";
    else if([self.ext isEqualToString:@"docx"]&&GKDocumentBytes(d,@"doc"))self.ext=@"doc";
    if(!GKDocumentBytes(d,self.ext)){[self finish:nil];return;}
    // Some college WPS exports omit padding at the end of the last CFB sector.
    // Pad only a local rendering copy, after archive CRC verification.
    if([self.ext isEqualToString:@"doc"]&&d.length>=512){
        unsigned sector=GKWord(d.bytes,30);
        if(sector==9||sector==12){
            NSUInteger unit=1u<<sector;
            NSUInteger padding=(unit-d.length%unit)%unit;
            if(padding&&d.length+padding<=GKOutlineLimit){
                NSMutableData *copy=[d mutableCopy];[copy increaseLengthBy:padding];d=copy;
            }
        }
    }
    NSURL *root=[NSURL fileURLWithPath:[NSTemporaryDirectory() stringByAppendingPathComponent:NSUUID.UUID.UUIDString] isDirectory:YES];
    NSURL *url=[root URLByAppendingPathComponent:[@"课程资料." stringByAppendingString:self.ext]];
    if(![[NSFileManager defaultManager] createDirectoryAtURL:root withIntermediateDirectories:YES attributes:nil error:0])url=nil;
    else if(![d writeToURL:url options:NSDataWritingAtomic|NSDataWritingFileProtectionCompleteUntilFirstUserAuthentication error:0]){
        [[NSFileManager defaultManager] removeItemAtURL:root error:0];url=nil;
    }
    [self finish:url];
}
- (NSInteger)numberOfPreviewItemsInPreviewController:(QLPreviewController *)controller{return self.file?1:0;}
- (id<QLPreviewItem>)previewController:(QLPreviewController *)controller previewItemAtIndex:(NSInteger)index{return self.preview;}
- (BOOL)previewController:(QLPreviewController *)controller shouldOpenURL:(NSURL *)url forPreviewItem:(id<QLPreviewItem>)item{return NO;}
- (void)previewControllerDidDismiss:(QLPreviewController *)controller{[self clearDocument];}
- (void)presentationControllerDidDismiss:(UIPresentationController *)presentationController{[self clearDocument];}
@end
