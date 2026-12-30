// i莞大 · universal iPhone and iPad container. Web content is split across two unrelated
// WKWebView configurations. Only the local app is a script-message sender.
#import <UIKit/UIKit.h>
#import <math.h>
#import <WebKit/WebKit.h>
#import <QuartzCore/QuartzCore.h>
#import <CommonCrypto/CommonDigest.h>
#import <TargetConditionals.h>
#import "Guanke-Swift.h"
#import <zlib.h>
#import "GKRuntimeData.h"

static NSString *const Home = @"https://jwx.dgut.edu.cn/framework/xsMainV.htmlx";
static NSString *const Course = @"https://jwx.dgut.edu.cn/xskb/xskb_list.do";
static NSString *const School = @"jwx.dgut.edu.cn";

static NSString *str(id v){return [v isKindOfClass:[NSString class]]?v:@"";}
static NSString *json(id v){
    if(![NSJSONSerialization isValidJSONObject:v])return @"null";
    NSData *d=[NSJSONSerialization dataWithJSONObject:v options:0 error:0];
    NSString *s=[[NSString alloc] initWithData:d encoding:NSUTF8StringEncoding];
    return [[s stringByReplacingOccurrencesOfString:@"\u2028" withString:@"\\u2028"] stringByReplacingOccurrencesOfString:@"\u2029" withString:@"\\u2029"];
}
static NSDictionary *object(NSString *s){
    if(!s.length||s.length>1500)return nil;
    id v=[NSJSONSerialization JSONObjectWithData:[s dataUsingEncoding:NSUTF8StringEncoding] options:0 error:0];
    return [v isKindOfClass:[NSDictionary class]]?v:nil;
}
static NSString *asset(NSString *file){
    return [[NSBundle mainBundle].resourcePath stringByAppendingPathComponent:file];
}
static NSDictionary *GKEmbeddedModel(void){
    static NSDictionary *model;
    static dispatch_once_t once;
    dispatch_once(&once,^{
        uLongf count=GKRawLength;
        if(!count||count>6000000)return;
        NSMutableData *plain=[NSMutableData dataWithLength:count];
        if(uncompress(plain.mutableBytes,&count,GKCompressed,sizeof(GKCompressed))!=Z_OK||count!=GKRawLength)return;
        id object=[NSJSONSerialization JSONObjectWithData:plain options:0 error:0];
        if([object isKindOfClass:[NSDictionary class]])model=object;
    });
    return model;
}
static NSString *resource(NSString *file){
    NSString *embedded=str(GKEmbeddedModel()[file]);
    return embedded.length?embedded:([NSString stringWithContentsOfFile:asset(file) encoding:NSUTF8StringEncoding error:0]?:@"");
}
#import "OutlineReader.h"
#import "Planner.h"
static BOOL allowedHost(NSString *host){
    NSString *h=host.lowercaseString;
    return [h isEqualToString:@"dgut.edu.cn"]||[h hasSuffix:@".dgut.edu.cn"];
}
static BOOL campus(NSURL *u){
    return [u.scheme.lowercaseString isEqualToString:@"https"]&&!u.user&&!u.password&&(!u.port||u.port.integerValue==443)&&allowedHost(u.host);
}
static BOOL isSchool(NSURL *u){return campus(u)&&[u.host.lowercaseString isEqualToString:School];}
// This SSO deployment can send a main-frame GET back to the HTTP student
// home. Cancel it before transport and issue a clean, bounded HTTPS request.
static NSString *protectedReturn(NSURLRequest *request){
    if(![request.HTTPMethod isEqualToString:@"GET"])return nil;
    NSString *url=request.URL.absoluteString;
    NSString *portal=@"http://jwx.dgut.edu.cn/framework/xsMainV.htmlx";
    NSString *table=@"http://jwx.dgut.edu.cn/xskb/xskb_list.do";
    if([url isEqualToString:portal]||[url isEqualToString:table]||
       [url hasPrefix:[portal stringByAppendingString:@"#"]]||[url hasPrefix:[table stringByAppendingString:@"#"]]||
       [url hasPrefix:[portal stringByAppendingString:@"?"]]||[url hasPrefix:[table stringByAppendingString:@"?"]])
        return [@"https" stringByAppendingString:[url substringFromIndex:4]];
    return nil;
}
static BOOL loginRoute(NSURL *u){
    if(!campus(u))return NO;
    NSString *path=u.path.lowercaseString,*host=u.host.lowercaseString;
    return [path containsString:@"login"]||[path containsString:@"authserver"]||
        [path containsString:@"oauth"]||[path containsString:@"logout"]||[path containsString:@"sso/"]||
        [host hasPrefix:@"auth."]||[host hasPrefix:@"sso."]||[host hasPrefix:@"cas."];
}
static BOOL loginPage(NSURL *u){return campus(u)&&(!isSchool(u)||loginRoute(u));}
static BOOL localPage(NSURL *u){return u.isFileURL&&[[u URLByResolvingSymlinksInPath].path isEqualToString:[[NSURL fileURLWithPath:asset(@"web/native-shell.html")] URLByResolvingSymlinksInPath].path];}

static UIButton *button(id target,SEL action,NSString *title){
    UIButton *b=[UIButton buttonWithType:UIButtonTypeSystem];
    UIButtonConfiguration *configuration=nil;
#if __IPHONE_OS_VERSION_MAX_ALLOWED >= 260000
    if (@available(iOS 26.0, *)) {
        configuration=[UIButtonConfiguration glassButtonConfiguration];
    }
#endif
    if (!configuration) configuration=[UIButtonConfiguration tintedButtonConfiguration];
    configuration.title=title;
    b.configuration=configuration;
    [b addTarget:target action:action forControlEvents:UIControlEventTouchUpInside];
    return b;
}

// The embedded app requests a version or an asset id. Endpoints, filenames
// and redirect rules are native constants, independent of the school WebView.
static NSString *const GKMirrorRoot=@"https://gitee.com/Liu1Jiahua2/guanke-updates-test/";
static NSString *const GKMirrorList=@"/Liu1Jiahua2/guanke-updates-test/raw/master/latest.json";
static BOOL GKReleaseVersion(NSString *v){
    if(v.length<5||v.length>14)return NO;
    NSArray *parts=[v componentsSeparatedByString:@"."];
    if(parts.count!=3)return NO;
    for(NSUInteger i=0;i<parts.count;i++){
        NSString *p=parts[i];
        if(!p.length||p.length>4||(p.length>1&&[p characterAtIndex:0]=='0'))return NO;
        for(NSUInteger j=0;j<p.length;j++){
            unsigned short c=[p characterAtIndex:j];
            if(c<'0'||c>'9')return NO;
        }
    }
    return YES;
}
static NSInteger GKReleaseNumber(id n){
    if(![n isKindOfClass:[NSNumber class]]||[n isKindOfClass:[@YES class]])return 0;
    double value=[n doubleValue];
    return value>0&&value<=9007199254740991.0&&value==(double)[n integerValue]?[n integerValue]:0;
}
static BOOL GKReleaseHash(NSString *hash){
    if(hash.length!=64)return NO;
    for(NSUInteger i=0;i<64;i++){
        unsigned short c=[hash characterAtIndex:i];
        if((c<'0'||c>'9')&&(c<'a'||c>'f'))return NO;
    }
    return YES;
}
static NSString *GKReleaseFile(NSString *v){
    return [NSString stringWithFormat:@"Guanke-%@-ios-unsigned.ipa",v];
}
static NSString *GKReleaseURL(NSString *v){
    return [NSString stringWithFormat:@"https://github.com/spark-official701/Guanke/releases/download/v%@/%@",v,GKReleaseFile(v)];
}
static BOOL GKReleaseSize(NSInteger n){return n>=10000&&n<=33554432;}

// A partial release is valid while an installer is still being published.
// A present but malformed iOS installer instead warrants trying another source.
static NSDictionary *GKReleaseMetadata(NSData *body){
    id obj=[NSJSONSerialization JSONObjectWithData:body options:0 error:0];
    if(![obj isKindOfClass:[NSDictionary class]])return nil;
    NSDictionary *item=obj;
    NSString *tag=str(item[@"tag_name"]);
    if(![tag hasPrefix:@"v"]||![item[@"draft"] isKindOfClass:[@NO class]]||[item[@"draft"] boolValue]||
       ![item[@"prerelease"] isKindOfClass:[@NO class]]||[item[@"prerelease"] boolValue])return nil;
    NSString *v=[tag substringFromIndex:1];
    NSArray *assets=item[@"assets"];
    if(!GKReleaseVersion(v)||![assets isKindOfClass:[NSArray class]])return nil;
    NSString *file=GKReleaseFile(v);
    NSMutableArray *verifiedAssets=[NSMutableArray array];
    for(NSUInteger i=0;i<assets.count;i++){
        NSDictionary *entry=assets[i];
        if(![entry isKindOfClass:[NSDictionary class]])return nil;
        if(![str(entry[@"name"]) isEqualToString:file]||![str(entry[@"state"]) isEqualToString:@"uploaded"])continue;
        NSString *digest=str(entry[@"digest"]);
        if(verifiedAssets.count||![str(entry[@"browser_download_url"]) isEqualToString:GKReleaseURL(v)]||
           !GKReleaseSize(GKReleaseNumber(entry[@"size"]))||![digest hasPrefix:@"sha256:"]||
           !GKReleaseHash([digest substringFromIndex:7]))return nil;
        NSMutableDictionary *asset=[@{@"name":file,@"state":@"uploaded",@"size":entry[@"size"],
            @"digest":digest,@"browser_download_url":GKReleaseURL(v)} mutableCopy];
        if(GKReleaseNumber(entry[@"id"]))asset[@"id"]=entry[@"id"];
        [verifiedAssets addObject:asset];
    }
    NSMutableDictionary *clean=[@{@"tag_name":tag,@"draft":@NO,@"prerelease":@NO,@"assets":verifiedAssets} mutableCopy];
    if(GKReleaseNumber(item[@"id"]))clean[@"id"]=item[@"id"];
    NSString *published=str(item[@"published_at"]);
    if(published.length&&published.length<=40)clean[@"published_at"]=published;
    id notes=item[@"body"];
    if([notes isKindOfClass:[NSString class]]&&[notes length]<=12000)clean[@"body"]=notes;
    return clean;
}

typedef void (^GKReleaseReply)(NSDictionary *,NSData *);

// Metadata sources can overlap if the primary stalls. Each has an independent
// buffer and result. Package downloads are sequential, even after redirects.
@interface GKReleaseAttempt : NSObject
@property(nonatomic,strong) NSMutableData *body;
@property(nonatomic,copy) NSString *reason;
@property(nonatomic) NSUInteger index,redirects;
@property(nonatomic) BOOL accepted;
@end
@implementation GKReleaseAttempt
@end

// A newer partial release is a useful publication notice only when no
// installable upgrade has been found. Source indices are in priority order.
static BOOL GKPreferMetadata(BOOL upgrade,BOOL currentUpgrade,NSComparisonResult order,
                             BOOL ready,BOOL currentReady,NSUInteger source,NSUInteger currentSource){
    if(upgrade!=currentUpgrade)return upgrade;
    if(order!=NSOrderedSame)return order==NSOrderedDescending;
    if(ready!=currentReady)return ready;
    return source<currentSource;
}

@interface GKReleaseTransfer : NSObject <NSURLSessionDataDelegate>
@property(nonatomic,strong) NSURLSession *session;
@property(nonatomic,strong) NSMutableDictionary *active;
@property(nonatomic,copy) NSArray<NSString *> *sources;
@property(nonatomic,copy) NSString *digest,*failure;
@property(nonatomic,copy) GKReleaseReply reply;
@property(nonatomic,copy) NSDictionary *bestMetadata;
@property(nonatomic) NSUInteger expected,nextIndex,bestSource;
@property(nonatomic,strong) NSDate *downloadDeadline;
@property(nonatomic) BOOL bestUpgrade,comparing;
- (void)begin:(NSArray<NSString *> *)sources size:(NSUInteger)size digest:(NSString *)digest reply:(GKReleaseReply)reply;
@end

@implementation GKReleaseTransfer
- (void)finish:(NSDictionary *)result verified:(NSData *)data{
    GKReleaseReply reply=self.reply;
    if(!reply)return;
    if(!self.expected&&self.bestMetadata)result=self.bestMetadata;
    self.reply=nil;
    self.active=nil;
    [self.session invalidateAndCancel];
    self.session=nil;
    reply(result,data);
}
// Every state transition, including timeouts, runs on the serial delegate
// queue. Late timers and cancelled callbacks cannot complete a second time.
- (void)after:(NSTimeInterval)seconds perform:(void (^)(GKReleaseTransfer *))action{
    __weak GKReleaseTransfer *weakSelf=self;
    __weak NSOperationQueue *queue=self.session.delegateQueue;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,(int64_t)(seconds*NSEC_PER_SEC)),dispatch_get_global_queue(QOS_CLASS_UTILITY,0),^{
        [queue addOperationWithBlock:^{
            GKReleaseTransfer *current=weakSelf;
            if(current.reply)action(current);
        }];
    });
}
- (NSMutableURLRequest *)requestForURL:(NSURL *)url{
    NSMutableURLRequest *request=[NSMutableURLRequest requestWithURL:url];
    request.cachePolicy=NSURLRequestReloadIgnoringLocalCacheData;
    request.HTTPShouldHandleCookies=NO;
    // The request timeout is an inactivity limit. The resource timeout caps
    // a transfer that keeps trickling, and the operation has a final deadline.
    request.timeoutInterval=self.expected?30:9;
    [request setValue:@"Guanke-Release-Check" forHTTPHeaderField:@"User-Agent"];
    [request setValue:@"no-cache" forHTTPHeaderField:@"Cache-Control"];
    NSString *accept=[url.host.lowercaseString isEqualToString:@"api.github.com"]?@"application/vnd.github+json":@"application/json, text/plain";
    [request setValue:self.expected?@"application/octet-stream":accept forHTTPHeaderField:@"Accept"];
    if(self.expected)[request setValue:@"identity" forHTTPHeaderField:@"Accept-Encoding"];
    return request;
}
- (void)nextSource{
    if(!self.reply)return;
    if(self.nextIndex>=self.sources.count){
        if(!self.active.count)[self finish:@{@"type":self.failure?:@"error"} verified:nil];
        return;
    }
    GKReleaseAttempt *attempt=[GKReleaseAttempt new];
    attempt.index=self.nextIndex++;
    attempt.body=[NSMutableData data];
    NSURL *url=[NSURL URLWithString:self.sources[attempt.index]];
    NSURLSessionDataTask *task=[self.session dataTaskWithRequest:[self requestForURL:url]];
    self.active[@(task.taskIdentifier)]=attempt;
    [task resume];
    // Reserve time for the remaining mirrors if a connection trickles
    // indefinitely. A fast failure gives its unused share to later routes.
    // Only didCompleteWithError may start another package download.
    if(self.expected&&self.nextIndex<self.sources.count){
        NSUInteger routes=self.sources.count-attempt.index;
        NSTimeInterval left=MIN(170.0,MAX(0.0,self.downloadDeadline.timeIntervalSinceNow));
        __weak NSURLSessionDataTask *pending=task;
        [self after:left/routes perform:^(GKReleaseTransfer *operation){
            NSURLSessionDataTask *running=pending;
            if(!running)return;
            GKReleaseAttempt *live=operation.active[@(running.taskIdentifier)];
            if(!live||live.reason||live.body.length==operation.expected)return;
            live.reason=@"timeout";
            live.accepted=NO;
            [running cancel];
        }];
    }
    if(!self.expected&&self.nextIndex<self.sources.count){
        NSUInteger standby=self.nextIndex;
        [self after:(self.comparing?0.35:(standby==1?1.8:1.15)) perform:^(GKReleaseTransfer *operation){
            if(operation.nextIndex==standby)[operation nextSource];
        }];
    }
}
- (void)begin:(NSArray<NSString *> *)sources size:(NSUInteger)size digest:(NSString *)digest reply:(GKReleaseReply)reply{
    self.sources=sources;
    self.expected=size;
    if(size)self.downloadDeadline=[NSDate dateWithTimeIntervalSinceNow:170];
    self.digest=digest;
    self.reply=reply;
    self.active=[NSMutableDictionary dictionary];
    NSURLSessionConfiguration *config=[NSURLSessionConfiguration ephemeralSessionConfiguration];
    config.HTTPShouldSetCookies=NO;
    config.HTTPCookieStorage=nil;
    config.URLCredentialStorage=nil;
    config.URLCache=nil;
    config.waitsForConnectivity=NO;
    config.timeoutIntervalForRequest=size?30:9;
    config.timeoutIntervalForResource=size?120:9;
    self.session=[NSURLSession sessionWithConfiguration:config delegate:self delegateQueue:nil];
    [self after:size?175:15 perform:^(GKReleaseTransfer *operation){
        NSString *reason=[operation.failure isEqualToString:@"verify"]?@"verify":@"timeout";
        [operation finish:@{@"type":reason} verified:nil];
    }];
    [self.session.delegateQueue addOperationWithBlock:^{[self nextSource];}];
}
- (BOOL)allowsURL:(NSURL *)url attempt:(GKReleaseAttempt *)attempt{
    NSString *host=url.host.lowercaseString;
    if(![url.scheme.lowercaseString isEqualToString:@"https"]||!host.length||url.user||url.password||url.fragment||
       (url.port&&url.port.integerValue!=443))return NO;
    NSString *source=self.sources[attempt.index];
    if([url.absoluteString isEqualToString:source])return YES;
    if([source hasPrefix:GKMirrorRoot]){
        if(!self.expected)return [host isEqualToString:@"raw.giteeusercontent.com"]&&[url.path isEqualToString:GKMirrorList];
        if([host isEqualToString:@"gitee.com"]){
            NSString *name=[NSURL URLWithString:source].lastPathComponent;
            NSString *prefix=@"/Liu1Jiahua2/guanke-updates-test/attach_files/";
            NSString *suffix=[@"/download/" stringByAppendingString:name];
            NSString *path=url.path;
            if(![path hasPrefix:prefix]||![path hasSuffix:suffix]||path.length<=prefix.length+suffix.length)return NO;
            NSString *identifier=[path substringWithRange:NSMakeRange(prefix.length,path.length-prefix.length-suffix.length)];
            if(identifier.length>20)return NO;
            for(NSUInteger i=0;i<identifier.length;i++){
                unichar c=[identifier characterAtIndex:i];if(c<'0'||c>'9')return NO;
            }
            return YES;
        }
        return [host isEqualToString:@"foruda.gitee.com"]&&[url.path hasPrefix:@"/attach_file/"]&&![url.path containsString:@".."];
    }
    if(!self.expected||[source hasPrefix:@"https://spark-official701.github.io/"])return NO;
    return [@[@"objects.githubusercontent.com",@"release-assets.githubusercontent.com",
              @"github-releases.githubusercontent.com"] containsObject:host]&&[url.path hasPrefix:@"/github-production-release-asset"];
}
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task willPerformHTTPRedirection:(NSHTTPURLResponse *)response newRequest:(NSURLRequest *)request completionHandler:(void (^)(NSURLRequest *))completion{
    GKReleaseAttempt *attempt=self.active[@(task.taskIdentifier)];
    BOOL allow=attempt&&attempt.redirects<4&&[request.HTTPMethod isEqualToString:@"GET"]&&[self allowsURL:request.URL attempt:attempt];
    if(allow)attempt.redirects++;
    completion(allow?[self requestForURL:request.URL]:nil);
}
- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task didReceiveResponse:(NSURLResponse *)response completionHandler:(void (^)(NSURLSessionResponseDisposition))completion{
    GKReleaseAttempt *attempt=self.active[@(task.taskIdentifier)];
    if(!attempt){completion(NSURLSessionResponseCancel);return;}
    NSInteger status=[response isKindOfClass:[NSHTTPURLResponse class]]?[(NSHTTPURLResponse *)response statusCode]:0;
    long long count=response.expectedContentLength;
    BOOL download=self.expected>0;
    if(![self allowsURL:response.URL attempt:attempt])attempt.reason=@"error";
    else if(status!=200)attempt.reason=status==429||status==403?@"limited":status==404&&!download?@"missing":@"error";
    else if([response.MIMEType.lowercaseString containsString:@"html"])attempt.reason=@"error";
    else if(download&&count>=0&&count!=(long long)self.expected)attempt.reason=@"verify";
    else if(!download&&(count==0||count>262144))attempt.reason=@"error";
    attempt.accepted=!attempt.reason;
    completion(attempt.accepted?NSURLSessionResponseAllow:NSURLSessionResponseCancel);
}
- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task didReceiveData:(NSData *)chunk{
    GKReleaseAttempt *attempt=self.active[@(task.taskIdentifier)];
    if(!attempt.accepted)return;
    NSUInteger limit=self.expected?:262144;
    if(chunk.length<=limit-attempt.body.length){
        [attempt.body appendData:chunk];
        if(!self.expected||attempt.body.length<4)return;
        const unsigned char *p=attempt.body.bytes;
        if(p[0]=='P'&&p[1]=='K'&&p[2]==3&&p[3]==4)return;
    }
    attempt.reason=self.expected?@"verify":@"error";
    attempt.accepted=NO;
    [task cancel];
}
- (BOOL)matchesDigest:(GKReleaseAttempt *)attempt{
    if(attempt.body.length!=self.expected)return NO;
    unsigned char bytes[32];char hex[65];const char *digits="0123456789abcdef";
    CC_SHA256(attempt.body.bytes,(unsigned int)attempt.body.length,bytes);
    for(int i=0;i<32;i++){hex[i*2]=digits[bytes[i]>>4];hex[i*2+1]=digits[bytes[i]&15];}
    hex[64]=0;
    return [[NSString stringWithUTF8String:hex] isEqualToString:self.digest];
}
// GKReleaseMetadata has already filtered assets to at most one verified IPA.
// Compare all nonterminal replies on the delegate queue, under one deadline.
- (void)considerMetadata:(NSDictionary *)item source:(NSUInteger)source installed:(NSString *)installed{
    if(!self.reply||self.expected)return;
    NSString *tag=str(item[@"tag_name"]);
    NSComparisonResult relation=[[tag substringFromIndex:1] compare:installed options:NSNumericSearch];
    BOOL ready=[item[@"assets"] count]>0;
    BOOL upgrade=ready&&relation==NSOrderedDescending;
    NSDictionary *previous=self.bestMetadata[@"release"];
    BOOL prefer=previous==nil;
    if(previous){
        NSComparisonResult order=[tag compare:str(previous[@"tag_name"]) options:NSNumericSearch];
        BOOL previousReady=[previous[@"assets"] count]>0;
        prefer=GKPreferMetadata(upgrade,self.bestUpgrade,order,ready,previousReady,source,self.bestSource);
    }
    // An old API response alone is not confirmation of the installed build.
    // Stale mirrors have a dedicated "metadata updating" state in the UI.
    if(prefer&&!(source==1&&relation==NSOrderedAscending)){
        NSString *origin=source==0?@"gitee":source==1?@"github":@"snapshot";
        self.bestMetadata=@{@"type":@"metadata",@"origin":origin,@"release":item};
        self.bestSource=source;
        self.bestUpgrade=upgrade;
    }
    if(upgrade&&(source==0||(!previous&&(source==1||!self.active.count)))){
        [self finish:self.bestMetadata verified:nil];return;
    }
    if(!self.comparing&&relation!=NSOrderedAscending){
        self.comparing=YES;
        [self after:3.3 perform:^(GKReleaseTransfer *op){
            [op finish:op.bestMetadata verified:nil];
        }];
    }
    [self nextSource];
}
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task didCompleteWithError:(NSError *)error{
    NSNumber *key=@(task.taskIdentifier);
    GKReleaseAttempt *attempt=self.active[key];
    if(!attempt)return;
    [self.active removeObjectForKey:key];
#if TARGET_OS_SIMULATOR
    if(self.expected&&[NSProcessInfo.processInfo.environment[@"GUANKE_SMOKE"] isEqualToString:@"1"]){
        // Fixed numeric diagnostics only, no response, file, account or URL.
        NSInteger status=[task.response isKindOfClass:NSHTTPURLResponse.class]?[(NSHTTPURLResponse *)task.response statusCode]:0;
        NSURL *dir=[[NSFileManager defaultManager] URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
        NSURL *file=[dir URLByAppendingPathComponent:@"gk-progress.txt"];
        NSString *line=[NSString stringWithFormat:@"IPA source %lu http %ld redirects %lu accepted %d received %lu expected %lu code %ld digest %d\n",
            (unsigned long)attempt.index,(long)status,(unsigned long)attempt.redirects,attempt.accepted,
            (unsigned long)attempt.body.length,(unsigned long)self.expected,(long)error.code,[self matchesDigest:attempt]];
        NSString *prior=[NSString stringWithContentsOfURL:file encoding:NSUTF8StringEncoding error:0];
        [(prior.length<1300&&prior?[prior stringByAppendingString:line]:line) writeToURL:file atomically:YES encoding:NSUTF8StringEncoding error:0];
    }
#endif
    if(!error&&attempt.accepted){
        if(self.expected){
            if([self matchesDigest:attempt]){
                [self finish:@{@"type":@"ready"} verified:attempt.body];
                return;
            }
            attempt.reason=@"verify";
        }else{
            NSDictionary *item=GKReleaseMetadata(attempt.body);
            if(item){
                NSString *installed=str([[NSBundle mainBundle] objectForInfoDictionaryKey:@"CFBundleShortVersionString"]);
                [self considerMetadata:item source:attempt.index installed:installed];
                return;
            }
        }
    }
    NSString *reason=attempt.reason?:(error.code==NSURLErrorTimedOut?@"timeout":@"error");
    // Preserve primary API errors and a failed integrity check even if a
    // later backup is missing or offline.
    if(!self.failure||!attempt.index||[reason isEqualToString:@"verify"])self.failure=reason;
    [self nextSource];
}
@end

// Public notices never share a session, credentials or WebView with the portal.
// Match the complete original string before NSURL can normalize any component.
static NSURL *GKNoticeURL(NSString *raw){
    if(!raw.length||raw.length>90)return nil;
    if([raw isEqualToString:@"https://www.dgut.edu.cn/index/tzgg.htm"]||
       [raw isEqualToString:@"https://jwb.dgut.edu.cn/tzgg/jwtz.htm"])return [NSURL URLWithString:raw];
    NSString *pattern=@"\\Ahttps://(?:www|jwb)\\.dgut\\.edu\\.cn/info/[0-9]{1,8}/[0-9]{1,12}\\.htm\\z";
    if([raw rangeOfString:pattern options:NSRegularExpressionSearch].length!=raw.length)return nil;
    return [NSURL URLWithString:raw];
}

static const NSUInteger GKNoticeLimit=350*1024;
@interface GKNoticeDownload : NSObject <NSURLSessionDataDelegate>
@property(nonatomic,strong) NSURLSession *session;
@property(nonatomic,strong) NSMutableData *body;
@property(nonatomic,copy) void (^reply)(NSString *);
@end
@implementation GKNoticeDownload
- (void)start:(NSURL *)url reply:(void (^)(NSString *))reply{
    self.reply=reply;
    NSURLSessionConfiguration *config=[NSURLSessionConfiguration ephemeralSessionConfiguration];
    config.HTTPShouldSetCookies=NO;
    config.HTTPCookieStorage=nil;
    config.URLCredentialStorage=nil;
    config.URLCache=nil;
    config.waitsForConnectivity=NO;
    config.timeoutIntervalForRequest=6;
    config.timeoutIntervalForResource=9;
    NSMutableURLRequest *request=[NSMutableURLRequest requestWithURL:url];
    request.HTTPMethod=@"GET";
    request.HTTPShouldHandleCookies=NO;
    [request setValue:@"text/html" forHTTPHeaderField:@"Accept"];
    [request setValue:@"Mozilla/5.0" forHTTPHeaderField:@"User-Agent"];
    self.session=[NSURLSession sessionWithConfiguration:config delegate:self delegateQueue:nil];
    [[self.session dataTaskWithRequest:request] resume];
}
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task willPerformHTTPRedirection:(NSHTTPURLResponse *)response newRequest:(NSURLRequest *)request completionHandler:(void (^)(NSURLRequest *))completion{
    completion(nil);
}
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task didReceiveChallenge:(NSURLAuthenticationChallenge *)challenge completionHandler:(void (^)(NSURLSessionAuthChallengeDisposition,NSURLCredential *))completion{
    BOOL tls=[challenge.protectionSpace.authenticationMethod isEqualToString:NSURLAuthenticationMethodServerTrust];
    completion(tls?NSURLSessionAuthChallengePerformDefaultHandling:NSURLSessionAuthChallengeCancelAuthenticationChallenge,nil);
}
- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task didReceiveResponse:(NSURLResponse *)response completionHandler:(void (^)(NSURLSessionResponseDisposition))completion{
    BOOL ok=[response isKindOfClass:NSHTTPURLResponse.class]&&[(NSHTTPURLResponse *)response statusCode]==200&&
        [response.URL.absoluteString isEqualToString:task.originalRequest.URL.absoluteString]&&
        [response.MIMEType.lowercaseString isEqualToString:@"text/html"]&&response.expectedContentLength<=(long long)GKNoticeLimit;
    self.body=ok?[NSMutableData data]:nil;
    completion(ok?NSURLSessionResponseAllow:NSURLSessionResponseCancel);
}
- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task didReceiveData:(NSData *)data{
    // Enforce the decoded size too, including compressed and chunked responses.
    if(!self.body||data.length>GKNoticeLimit-self.body.length){
        self.body=nil;[task cancel];return;
    }
    [self.body appendData:data];
}
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task didCompleteWithError:(NSError *)error{
    [session finishTasksAndInvalidate];
    NSString *html=(!error&&self.body.length)?[[NSString alloc] initWithData:self.body encoding:NSUTF8StringEncoding]:nil;
    self.body=nil;
    dispatch_async(dispatch_get_main_queue(),^{self.reply(html);});
}
@end

@class GKHome;
@interface GKChannel : NSObject <WKScriptMessageHandler>
@property(nonatomic,weak) GKHome *owner;
@end

@interface GKHome : UIViewController <WKNavigationDelegate,WKUIDelegate,WKDownloadDelegate,UIGestureRecognizerDelegate>
@property(nonatomic,strong) WKWebView *local,*site;
@property(nonatomic,strong) WKContentWorld *readerWorld;
@property(nonatomic,strong) dispatch_queue_t reportQueue;
@property BOOL readPending,readerInstalled;
@property CFTimeInterval comparisonReadStart;
@property(nonatomic,strong) GKNative *nativeUI;
@property(nonatomic,strong) GKOutlineReader *outlines;
@property(nonatomic,strong) GKPlannerService *planner;
@property(nonatomic,strong) NSMutableDictionary<NSNumber *,GKNoticeDownload *> *noticeJobs;
@property(nonatomic,strong) WKUserContentController *content;
@property(nonatomic,strong) UIView *panel;
@property(nonatomic,strong) UINavigationController *schoolNavigation;
@property(nonatomic,strong) UIBarButtonItem *action;
@property(nonatomic,strong) UILabel *domain,*bootLabel;
@property(nonatomic,strong) UIButton *retryLocal;
@property BOOL useSystemAppearance,bootScheduled,compatibility,glassDisabled,releaseBusy,retriedNetwork;
#if TARGET_OS_SIMULATOR
@property(nonatomic,copy) NSString *gkPublicTransfer;
@property(nonatomic) NSUInteger gkPublicSize;
#endif
@property NSInteger returnsToHTTPS,terminations;
@property(nonatomic,copy) NSString *ticket,*phase,*inspector,*menu,*group,*sub;
@property(nonatomic,strong) NSURL *file;
@property NSInteger epoch,bootGeneration;
@property BOOL inMemory,engineLaunched;
@property(nonatomic,strong) WKNavigation *localNavigation;
@property BOOL inSync,interactive,siteReady,revealed,started;
@property BOOL loginTouched,clearingSession;
@property(nonatomic,copy) NSString *deferredSchoolURL;
- (void)handle:(WKScriptMessage *)m;
- (void)openLocal;
- (void)recoverLocal:(NSString *)part;
- (void)resume;
- (void)pause;
@end
@implementation GKChannel
- (void)userContentController:(WKUserContentController *)c didReceiveScriptMessage:(WKScriptMessage *)m{
    [self.owner handle:m];
}
@end

@implementation GKHome
#if TARGET_OS_SIMULATOR
#include "SimulatorSmoke.h"
#endif
- (void)dealloc{
    [_content removeScriptMessageHandlerForName:@"notices"];
    for(GKNoticeDownload *job in _noticeJobs.allValues)[job.session invalidateAndCancel];
}
- (void)viewDidLoad{
    [super viewDidLoad];
    self.view.backgroundColor=[UIColor systemBackgroundColor];
    self.bootLabel=[[UILabel alloc]initWithFrame:self.view.bounds];
    self.bootLabel.textAlignment=NSTextAlignmentCenter;self.bootLabel.numberOfLines=3;
    self.bootLabel.text=@"i莞大\n正在打开本机课表";
    self.bootLabel.font=[UIFont systemFontOfSize:17];
    self.bootLabel.textColor=[UIColor secondaryLabelColor];
    [self.view addSubview:self.bootLabel];
    self.retryLocal=button(self,@selector(retryBoot),@"重新加载");
    self.retryLocal.hidden=YES;[self.view addSubview:self.retryLocal];
}
- (void)viewDidAppear:(BOOL)animated{
    [super viewDidAppear:animated];
    if(self.bootScheduled)return;
    self.bootScheduled=YES;
    NSUserDefaults *settings=[NSUserDefaults standardUserDefaults];
    self.compatibility=[settings boolForKey:@"GKIncompleteLaunchV8"];
    self.glassDisabled=self.compatibility;
    [settings setBool:YES forKey:@"GKIncompleteLaunchV8"];
    [self performSelector:@selector(startLocal) withObject:nil afterDelay:0.01];
#if TARGET_OS_SIMULATOR
    if([[[NSProcessInfo processInfo] environment][@"GUANKE_SMOKE"] isEqualToString:@"1"]){
        [self performSelector:@selector(gkSmokeCheck) withObject:nil afterDelay:2.0];
    }
#endif
}
- (void)bootProblem:(NSString *)text{
    self.bootLabel.text=text;self.bootLabel.hidden=NO;self.retryLocal.hidden=NO;
    self.nativeUI.controller.view.hidden=YES;
    [self.view bringSubviewToFront:self.bootLabel];
    [self.view bringSubviewToFront:self.retryLocal];
}
- (void)retryBoot{
    self.glassDisabled=YES;self.compatibility=YES;
    self.retryLocal.hidden=YES;self.bootLabel.text=@"正在重新加载本机课表";
    [self.content removeScriptMessageHandlerForName:@"notices"];
    [self removeSite];
    self.local.navigationDelegate=nil;self.local.UIDelegate=nil;
    [self.local stopLoading];[self.local removeFromSuperview];
    [self.nativeUI.controller willMoveToParentViewController:nil];
    [self.nativeUI.controller.view removeFromSuperview];
    [self.nativeUI.controller removeFromParentViewController];
    self.nativeUI=nil;
    self.local=nil;self.content=nil;self.localNavigation=nil;self.started=NO;self.inMemory=YES;self.terminations=0;
    [self startLocal];
}
- (void)startLocal{
    if(self.local)return;
    @try {
    WKWebViewConfiguration *config=[WKWebViewConfiguration new];
    GKChannel *channel=[GKChannel new];channel.owner=self;
    self.content=config.userContentController;
    NSArray *names=@[@"school",@"sync",@"save",@"license",@"cache",@"release",@"layout",@"outline",@"planner",@"widget",@"notices"];
    for(NSUInteger i=0;i<names.count;i++)[config.userContentController addScriptMessageHandler:channel name:names[i]];
    self.local=[[WKWebView alloc]initWithFrame:self.view.bounds configuration:config];
    self.local.scrollView.contentInsetAdjustmentBehavior=UIScrollViewContentInsetAdjustmentNever;
    self.local.navigationDelegate=self;self.local.UIDelegate=self;
    [self.view insertSubview:self.local belowSubview:self.bootLabel];
    self.local.userInteractionEnabled=NO;
    self.local.accessibilityElementsHidden=YES;
    self.local.frame=CGRectMake(0,0,1,1);
    __weak GKHome *weakSelf=self;
    self.nativeUI=[[GKNative alloc] initWithHandler:^(NSString *command){
        [weakSelf send:@"gkNativeEvent" args:@[command]];
    }];
    UIViewController *home=self.nativeUI.controller;
    [self addChildViewController:home];
    home.view.frame=self.view.bounds;
    [self.view insertSubview:home.view belowSubview:self.bootLabel];
    [home didMoveToParentViewController:self];
    [self openLocal];
    } @catch(id exception){[self bootProblem:@"课表组件启动失败（A1）\n请点下方按钮重试"];}
}
- (BOOL)ourDocument:(NSURL *)url{
    return self.inMemory?[url.absoluteString isEqualToString:@"about:blank"]:localPage(url);
}
- (void)recoverLocal:(NSString *)part{
    if(self.started||!self.retryLocal.hidden)return;
    if(!self.inMemory){
        self.inMemory=YES;
        [self openLocal];
        return;
    }
    [self bootProblem:[NSString stringWithFormat:@"本机课表暂时无法打开（%@）\n请重试，已保存的数据会保留。",part]];
}
- (void)finishBoot{
    if(!self.nativeUI.ready)return;
    self.started=YES;self.nativeUI.controller.view.hidden=NO;self.bootLabel.hidden=YES;self.retryLocal.hidden=YES;
    [[NSUserDefaults standardUserDefaults] setBool:NO forKey:@"GKIncompleteLaunchV8"];
}
- (NSURL *)dataFile{
    NSFileManager *fm=[NSFileManager defaultManager];
    NSURL *root=[fm URLsForDirectory:NSApplicationSupportDirectory inDomains:NSUserDomainMask].firstObject;
    if(!root||![fm createDirectoryAtURL:root withIntermediateDirectories:YES attributes:nil error:0])return nil;
    return [root URLByAppendingPathComponent:@"course-data-v2"];
}
- (void)openLocal{
    // Boot from an empty, local-only DOM. All rules ship in the executable.
    // No personal information or script is injected into the school WebView.
    NSInteger generation=++self.bootGeneration;
    for(GKNoticeDownload *job in self.noticeJobs.allValues)[job.session invalidateAndCancel];
    self.noticeJobs=[NSMutableDictionary dictionary];
    self.engineLaunched=NO;
    self.localNavigation=nil;
    self.retryLocal.hidden=YES;
    [self.content removeAllUserScripts];
    NSString *shell=str(GKEmbeddedModel()[@"shell"]);
    if(!shell.length||!str(GKEmbeddedModel()[@"engine"]).length){[self bootProblem:@"应用资源不完整（L01）\n请重新下载完整安装包。"];return;}
    NSString *path=asset(@"web/native-shell.html");
    if(![shell isEqualToString:resource(@"web/native-shell.html")])self.inMemory=YES;
#if TARGET_OS_SIMULATOR
    if([[[NSProcessInfo processInfo] environment][@"GUANKE_MEMORY_BOOT"] isEqualToString:@"1"])self.inMemory=YES;
#endif
    if(self.inMemory)self.localNavigation=[self.local loadHTMLString:shell baseURL:nil];
    else self.localNavigation=[self.local loadFileURL:[NSURL fileURLWithPath:path] allowingReadAccessToURL:[NSURL fileURLWithPath:asset(@"web")]];
    __weak GKHome *weak=self;
    int64_t bootTimeout=12*NSEC_PER_SEC;
#if TARGET_OS_SIMULATOR
    // CI can spend tens of seconds launching the first WebKit process.
    if([NSProcessInfo.processInfo.environment[@"GUANKE_SMOKE"] isEqualToString:@"1"])bootTimeout=60*NSEC_PER_SEC;
#endif
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,bootTimeout),dispatch_get_main_queue(),^{
        GKHome *owner=weak;
        if(!owner||owner.bootGeneration!=generation||owner.started)return;
#if TARGET_OS_SIMULATOR
        NSLog(@"Guanke boot timeout engine=%d memory=%d",owner.engineLaunched,owner.inMemory);
#endif
        [owner recoverLocal:owner.engineLaunched?@"L04":@"L02"];
    });
}
- (void)startEngine:(WKNavigation *)nav{
    if(nav!=self.localNavigation||self.engineLaunched||![self ourDocument:self.local.URL])return;
    self.engineLaunched=YES;
    NSInteger generation=self.bootGeneration;
    NSURL *u=[self dataFile];
    NSString *snapshot=u?[NSString stringWithContentsOfFile:u.path encoding:NSUTF8StringEncoding error:0]:nil;
    if(snapshot.length>5000000)snapshot=nil;
    NSString *engine=str(GKEmbeddedModel()[@"engine"]);
#if TARGET_OS_SIMULATOR
    if(([NSProcessInfo.processInfo.environment[@"GUANKE_SMOKE"] isEqualToString:@"1"]&&
        (!snapshot.length||[self gkSmokeReuseStyle:snapshot]))||
       [NSProcessInfo.processInfo.environment[@"GUANKE_ROTATION"] isEqualToString:@"1"])
        engine=[self gkSmokeEngine:engine];
#endif
    // Pass the snapshot as data. It must never become executable code.
    NSString *code=[NSString stringWithFormat:@"window.gkBootSnapshot=%@[0];\n%@",json(@[snapshot?:@""]),engine];
    [self.local evaluateJavaScript:code completionHandler:^(id ok,NSError *e){
        if(generation!=self.bootGeneration||nav!=self.localNavigation)return;
        if(!e&&[ok boolValue]){
            [self systemAppearance];
            if(self.nativeUI.ready)[self finishBoot];
            return;
        }
        // Only a small stage number is shown. Never log user data or JS errors.
        [self.local evaluateJavaScript:@"Number(window.gkBootPart||0)" completionHandler:^(id stage,NSError *unused){
            if(generation!=self.bootGeneration||self.started)return;
            NSInteger n=[stage isKindOfClass:[NSNumber class]]?[stage integerValue]:0;
            [self recoverLocal:[NSString stringWithFormat:@"L3-%ld",(long)MAX(0,MIN(n,99))]];
        }];
    }];
}
- (void)viewDidLayoutSubviews{
    [super viewDidLayoutSubviews];
    CGRect bounds=self.view.bounds;
    if(CGRectIsEmpty(bounds))return;
    self.bootLabel.frame=bounds;
    self.retryLocal.frame=CGRectMake(CGRectGetMidX(bounds)-92,CGRectGetMidY(bounds)+48,184,48);
    self.nativeUI.controller.view.frame=bounds;
    self.local.frame=CGRectMake(0,0,1,1);
    self.panel.frame=bounds;
#if TARGET_OS_SIMULATOR
    if(bounds.size.width>bounds.size.height&&[[NSProcessInfo.processInfo environment][@"GUANKE_ROTATION"] isEqualToString:@"1"]){
        [NSObject cancelPreviousPerformRequestsWithTarget:self selector:@selector(gkCaptureWideScene) object:nil];
        [self performSelector:@selector(gkCaptureWideScene) withObject:nil afterDelay:0.65];
    }
#endif
}
- (void)send:(NSString *)method args:(NSArray *)args{
    if(![self ourDocument:self.local.URL])return;
    NSString *code=[NSString stringWithFormat:@"window.%@&&window.%@.apply(window,%@)",method,method,json(args)];
    [self.local evaluateJavaScript:code completionHandler:nil];
}
- (void)notice:(NSString *)s{[self send:@"gkMessage" args:@[s]];}
- (void)systemAppearance{
    if(!self.isViewLoaded||![self ourDocument:self.local.URL])return;
    UIUserInterfaceStyle style=self.view.window.windowScene.traitCollection.userInterfaceStyle;
    if(style==UIUserInterfaceStyleUnspecified)style=self.traitCollection.userInterfaceStyle;
    [self send:@"gkSystemNight" args:@[@(style==UIUserInterfaceStyleDark)]];
}
- (void)traitCollectionDidChange:(UITraitCollection *)previous{
    [super traitCollectionDidChange:previous];
    if([self.traitCollection hasDifferentColorAppearanceComparedToTraitCollection:previous])[self systemAppearance];
}
- (void)resume{[self systemAppearance];[self send:@"gkSyncResume" args:[NSArray array]];[self send:@"gkPlannerWake" args:@[]];}
- (void)pause{[self send:@"gkSyncPause" args:[NSArray array]];}
- (void)noticeReply:(NSNumber *)identifier html:(NSString *)html generation:(NSInteger)generation{
    if(generation!=self.bootGeneration||!self.engineLaunched||![self ourDocument:self.local.URL])return;
    NSDictionary *packet=html?@{@"id":identifier,@"html":html}:@{@"id":identifier,@"error":@YES};
    // HTML is an argument only. Never concatenate remote text into JS source.
    [self.local callAsyncJavaScript:@"if (typeof window.gkNotices === 'function') window.gkNotices(packet)"
                          arguments:@{@"packet":packet} inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:nil];
}
- (void)noticeCommand:(NSDictionary *)request{
    NSNumber *identifier=request[@"id"];
    if(![identifier isKindOfClass:NSNumber.class]||[identifier isKindOfClass:[@YES class]])return;
    double value=identifier.doubleValue;
    if(!(value>0&&value<=9007199254740991.0&&value==floor(value)))return;
    NSInteger generation=self.bootGeneration;
    NSURL *url=GKNoticeURL(str(request[@"url"]));
    id open=request[@"open"];
    if(!url||(open&&![open isKindOfClass:[@YES class]])||self.noticeJobs[identifier]){
        [self noticeReply:identifier html:nil generation:generation];return;
    }
    __weak GKHome *weakOwner=self;
    if([open boolValue]){
        UIWindowScene *scene=self.view.window.windowScene;
        if(![self.nativeUI consumeNoticeOpen]||!scene||scene.activationState!=UISceneActivationStateForegroundActive){
            [self noticeReply:identifier html:nil generation:generation];return;
        }
        [UIApplication.sharedApplication openURL:url options:@{} completionHandler:^(BOOL opened){
            [weakOwner noticeReply:identifier html:opened?@"":nil generation:generation];
        }];
        return;
    }
    if(self.noticeJobs.count>=2){[self noticeReply:identifier html:nil generation:generation];return;}
    GKNoticeDownload *job=[GKNoticeDownload new];
    self.noticeJobs[identifier]=job;
    [job start:url reply:^(NSString *html){
        GKHome *owner=weakOwner;
        if(!owner||generation!=owner.bootGeneration)return;
        [owner.noticeJobs removeObjectForKey:identifier];
        [owner noticeReply:identifier html:html generation:generation];
    }];
}
- (void)handle:(WKScriptMessage *)m{
    if(m.webView!=self.local||!m.frameInfo.isMainFrame||![self ourDocument:self.local.URL])return;
    NSString *name=m.name;id body=m.body;
    if([name isEqualToString:@"notices"]){
        if(self.engineLaunched)[self noticeCommand:object(str(body))];
        return;
    }
    if([name isEqualToString:@"widget"]){
        [GKWidgetSink publish:str(body)];
        return;
    }
    if([name isEqualToString:@"layout"]){
        [self.nativeUI apply:str(body)];
#if TARGET_OS_SIMULATOR
        if([[NSProcessInfo.processInfo environment][@"GUANKE_ROTATION"] isEqualToString:@"1"]){
            [self performSelector:@selector(gkCaptureWideScene) withObject:nil afterDelay:0.62];
        }
#endif
        self.useSystemAppearance=self.nativeUI.followsSystem;
        self.overrideUserInterfaceStyle=self.useSystemAppearance?UIUserInterfaceStyleUnspecified:(self.nativeUI.prefersNight?UIUserInterfaceStyleDark:UIUserInterfaceStyleLight);
        if(!self.started){ self.nativeUI.controller.view.hidden=NO; [self finishBoot]; }
        return;
    }
    if([name isEqualToString:@"planner"]){
        if(!self.planner){
            self.planner=[GKPlannerService new];
            __weak GKHome *weakOwner=self;
            self.planner.reply=^(NSDictionary *packet){
                dispatch_async(dispatch_get_main_queue(),^{[weakOwner send:@"gkPlanner" args:@[packet]];});
            };
        }
        [self.planner command:str(body)];return;
    }
    if([name isEqualToString:@"outline"]){
        if(![body isKindOfClass:[NSDictionary class]])return;
        if(self.outlines.progress||self.outlines.file)return;
        self.outlines=[GKOutlineReader new];
        __weak GKHome *weakSelf=self;
        [self.outlines open:body owner:self notice:^(NSString *s){[weakSelf notice:s];}];
        return;
    }
    if([name isEqualToString:@"release"]){[self releaseCommand:object(str(body))];return;}
    if([name isEqualToString:@"cache"]){
        // A dictionary requests an acknowledgement for the only available
        // copy. Keep the existing path, file contents and atomic replacement.
        NSDictionary *request=[body isKindOfClass:NSDictionary.class]?body:nil;
        NSNumber *revision=request[@"revision"];
        if(request&&![revision isKindOfClass:NSNumber.class])return;
        NSString *s=str(request?request[@"raw"]:body);
        NSURL *u=[self dataFile];
        BOOL written=u&&s.length&&s.length<=5000000&&[[s dataUsingEncoding:NSUTF8StringEncoding]
            writeToURL:u options:(NSDataWritingAtomic|NSDataWritingFileProtectionCompleteUntilFirstUserAuthentication) error:0];
        if(request){
            [self send:@"gkCacheResult" args:@[revision,@(written)]];
        }else if(!written){
            [self notice:@"未能保存额外的本机副本，请检查剩余空间。"];
        }
        return;
    }
    if([name isEqualToString:@"sync"]){[self command:object(str(body))];return;}
    if([name isEqualToString:@"school"]){
        if(self.inSync){[self emit:@"cancel"];[self removeSite];}
        NSDictionary *info=[body isKindOfClass:[NSDictionary class]]?body:nil;
        NSString *page=str(info[@"page"]);
        if(page.length&&(![str(info[@"id"]) isEqualToString:@"home"]||page.length>512||!campus([NSURL URLWithString:page])))return;
        if([str(info[@"id"]) isEqualToString:@"home"])info=nil;
        self.menu=str(info[@"title"]);self.group=str(info[@"section"]);self.sub=str(info[@"sub"]);
        if(self.menu.length>45)self.menu=@"";
        [self showSite:NO];
        [self navigate:page.length?page:Home];return;
    }
    if([name isEqualToString:@"license"]&&[@[@"SheetJS",@"Lucide"] containsObject:body]){
        [self send:@"gkLicense" args:@[body,resource([NSString stringWithFormat:@"web/%@-LICENSE.txt",body])]];return;
    }
    if([name isEqualToString:@"save"]&&[body isKindOfClass:[NSDictionary class]]){
        [self exportFile:str(body[@"name"]) data:str(body[@"data"])];
    }
}
// The observer always declines the touch. It cannot cancel school gestures
// and never reads the tapped control, coordinates, credentials or cookies.
- (void)noteSchoolLogin{
    if(!self.revealed||self.loginTouched)return;
    if(self.inSync){
        if(!self.interactive||[self.phase isEqualToString:@"changes"])return;
        self.loginTouched=YES;
        [self emit:@"authInteraction"];
    }else if(loginRoute(self.site.URL)){
        self.loginTouched=YES;
        [self send:@"gkSchoolSession" args:@[@"interactive"]];
    }
}
- (BOOL)gestureRecognizer:(UIGestureRecognizer *)gesture shouldReceiveTouch:(UITouch *)touch{
    if(gesture.view==self.site)[self noteSchoolLogin];
    return NO;
}
- (void)showSite:(BOOL)forSync{
    [self removeSite];
    self.returnsToHTTPS=0;self.retriedNetwork=NO;
    self.inSync=forSync;
    if(forSync){
        self.readerWorld=[WKContentWorld worldWithName:@"app.guanke.campus.readonly"];
        if(!self.reportQueue)self.reportQueue=dispatch_queue_create("app.guanke.campus.reports",DISPATCH_QUEUE_SERIAL);
    }
    self.panel=[[UIView alloc]initWithFrame:self.view.bounds];
    self.panel.backgroundColor=[UIColor systemBackgroundColor];
    [self.view insertSubview:self.panel belowSubview:self.local];
    WKWebViewConfiguration *configuration=[WKWebViewConfiguration new];
    configuration.websiteDataStore=[WKWebsiteDataStore defaultDataStore];
    if(!forSync){
        configuration.defaultWebpagePreferences.preferredContentMode=WKContentModeDesktop;
        configuration.ignoresViewportScaleLimits=YES;
        NSString *layout=resource(@"bridge/desktop.js");
        if(layout.length){
            WKUserScript *script=[[WKUserScript alloc] initWithSource:layout injectionTime:WKUserScriptInjectionTimeAtDocumentEnd forMainFrameOnly:YES inContentWorld:WKContentWorld.defaultClientWorld];
            [configuration.userContentController addUserScript:script];
        }
    }
    self.site=[[WKWebView alloc]initWithFrame:CGRectZero configuration:configuration];
    self.site.navigationDelegate=self;self.site.UIDelegate=self;
    self.loginTouched=NO;
    UITapGestureRecognizer *interaction=[[UITapGestureRecognizer alloc]initWithTarget:self action:@selector(noteSchoolLogin)];
    interaction.delegate=self;interaction.cancelsTouchesInView=NO;
    [self.site addGestureRecognizer:interaction];
    self.site.allowsBackForwardNavigationGestures=!forSync;
    self.site.scrollView.contentInsetAdjustmentBehavior=UIScrollViewContentInsetAdjustmentAutomatic;
    UIViewController *page=[UIViewController new];page.view=self.site;
    self.domain=[[UILabel alloc] initWithFrame:CGRectMake(0,0,178,44)];
    self.domain.numberOfLines=2;self.domain.textAlignment=NSTextAlignmentCenter;
    self.domain.font=[UIFont preferredFontForTextStyle:UIFontTextStyleCaption1];
    self.domain.adjustsFontForContentSizeCategory=YES;
    self.domain.adjustsFontSizeToFitWidth=YES;
    self.domain.text=@"东莞理工学院\n正在连接";
    page.navigationItem.titleView=self.domain;
    UIBarButtonItem *close=[[UIBarButtonItem alloc] initWithImage:[UIImage systemImageNamed:@"xmark"] style:UIBarButtonItemStylePlain target:self action:@selector(closeSite)];
    close.accessibilityLabel=forSync?@"取消查询":@"完成";
    UIBarButtonItem *back=[[UIBarButtonItem alloc] initWithImage:[UIImage systemImageNamed:@"chevron.backward"] style:UIBarButtonItemStylePlain target:self action:@selector(goBack)];
    back.accessibilityLabel=@"返回上一页";
    page.navigationItem.leftBarButtonItems=@[close,back];
    self.action=[[UIBarButtonItem alloc] initWithImage:[UIImage systemImageNamed:(!forSync&&self.menu.length)?@"scope":@"arrow.clockwise"] style:UIBarButtonItemStylePlain target:self action:@selector(siteAction)];
    self.action.accessibilityLabel=forSync?@"重试":(self.menu.length?@"定位":@"刷新");
    page.navigationItem.rightBarButtonItem=self.action;
    UINavigationController *nav=[[UINavigationController alloc]initWithRootViewController:page];
    self.schoolNavigation=nav;
    [self addChildViewController:nav];
    nav.view.frame=self.panel.bounds;
    nav.view.autoresizingMask=UIViewAutoresizingFlexibleHeight|UIViewAutoresizingFlexibleWidth;
    [self.panel addSubview:nav.view];[nav didMoveToParentViewController:self];
    [self reveal:!forSync];[self.view setNeedsLayout];
}
- (void)reveal:(BOOL)b{
    if(!self.panel)return;
    self.revealed=b;self.panel.accessibilityElementsHidden=!b;
    self.panel.userInteractionEnabled=b;
    self.nativeUI.controller.view.accessibilityElementsHidden=b;
    if(b)[self.nativeUI.controller.view endEditing:YES];
    if(b)[self.view bringSubviewToFront:self.panel];
    else{[self.panel endEditing:YES];[self.view sendSubviewToBack:self.panel];}
    self.nativeUI.showingSchool=b;
    [self send:@"gkUpdateSchool" args:@[@(b)]];
}
- (void)removeSite{
    self.epoch++;self.siteReady=NO;self.deferredSchoolURL=nil;
    self.readPending=NO;self.readerInstalled=NO;self.readerWorld=nil;
    if(self.site){
        self.site.navigationDelegate=nil;self.site.UIDelegate=nil;
        [self.site stopLoading];[self reveal:NO];[self.panel removeFromSuperview];
        [self.schoolNavigation willMoveToParentViewController:nil];
        [self.schoolNavigation.view removeFromSuperview];[self.schoolNavigation removeFromParentViewController];
        self.panel=nil;self.site=nil;self.schoolNavigation=nil;
        self.action=nil;self.domain=nil;
    }
    self.revealed=NO;self.inSync=NO;self.ticket=nil;self.phase=nil;
}
- (void)closeSite{
    if(self.inSync)[self emit:@"cancel"];
    [self removeSite];
    [self resume];
}
- (void)goBack{if(self.site.canGoBack)[self.site goBack];else [self closeSite];}
- (void)siteAction{
    if(self.inSync){[self navigate:Home];return;}
    if(self.menu.length&&isSchool(self.site.URL)&&[self.site.URL.path isEqualToString:@"/framework/xsMainV.htmlx"]){
        NSString *code=[NSString stringWithFormat:@"%@.apply(null,%@)",resource(@"bridge/locate.js"),json(@[self.group?:@"",self.sub?:@"",self.menu])];
        [self.site evaluateJavaScript:code completionHandler:nil];
    }else if(self.menu.length)[self navigate:Home];
    else [self.site reload];
}
- (void)beginSchoolNavigation{
    // Release an interrupted poll before pageReady. A canceled evaluation
    // may never call its completion block, leaving the watchdog to wait 5 s.
    BOOL interrupted=self.readPending&&self.inSync;
    self.epoch++;self.siteReady=NO;self.readPending=NO;self.readerInstalled=NO;
    if(interrupted)[self emit:@"wait"];
}
- (void)navigate:(NSString *)url{
    [self beginSchoolNavigation];
    if(self.clearingSession){self.deferredSchoolURL=url;return;}
    [self.site loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:url] cachePolicy:NSURLRequestReloadIgnoringLocalCacheData timeoutInterval:45]];
}
- (void)emit:(NSString *)type{
    if(!self.inSync||!self.ticket||!self.phase)return;
    [self send:@"gkSyncReport" args:@[self.ticket,@{@"type":type,@"phase":self.phase}]];
}
- (BOOL)readingSite:(WKWebView *)target epoch:(NSInteger)epoch ticket:(NSString *)ticket phase:(NSString *)phase{
    return self.readPending&&self.siteReady&&self.inSync&&!self.clearingSession&&target&&target==self.site&&
        epoch==self.epoch&&[ticket isEqualToString:self.ticket]&&[phase isEqualToString:self.phase]&&
        isSchool(target.URL)&&!loginRoute(target.URL);
}
- (void)command:(NSDictionary *)c{
    NSString *cmd=str(c[@"cmd"]),*token=str(c[@"ticket"]);
    if(token.length<3||token.length>64)return;
    if([cmd isEqualToString:@"logout"]){
        [self removeSite];
        if(self.clearingSession)return;
        self.clearingSession=YES;
        // A quick second login must not navigate with the outgoing cookies.
        void (^done)(void)=^{
            self.clearingSession=NO;
            NSString *next=self.deferredSchoolURL;
            self.deferredSchoolURL=nil;
            if(self.site&&next.length)[self navigate:next];
        };
        WKWebsiteDataStore *store=[WKWebsiteDataStore defaultDataStore];
        NSSet *types=[WKWebsiteDataStore allWebsiteDataTypes];
        [store fetchDataRecordsOfTypes:types completionHandler:^(NSArray<WKWebsiteDataRecord *> *records){
            NSMutableArray<WKWebsiteDataRecord *> *school=[NSMutableArray array];
            for(WKWebsiteDataRecord *record in records)if(allowedHost(record.displayName))[school addObject:record];
            if(school.count)[store removeDataOfTypes:types forDataRecords:school completionHandler:done];
            else done();
        }];return;
    }
    if([cmd isEqualToString:@"start"]){
        if(self.site&&!self.inSync){[self send:@"gkSyncReport" args:@[token,@{@"type":@"cancel"}]];return;}
        NSString *next=str(c[@"phase"]);
        if(![@[@"course",@"grade",@"exam",@"attendance",@"completion",@"classroom",@"plan",@"result",@"inclass",@"level",@"teach",@"cal",@"list",@"record",@"verify",@"status",@"comparison",@"graduation",@"conclusion",@"progress"] containsObject:next])return;
        [self showSite:YES];self.ticket=token;self.phase=next;
        self.interactive=[c[@"interactive"] boolValue];[self navigate:Home];return;
    }
    if(!self.inSync||![token isEqualToString:self.ticket])return;
    if([cmd isEqualToString:@"recover"]){[self navigate:Home];return;}
    if([cmd isEqualToString:@"finish"]){[self removeSite];return;}
    if([cmd isEqualToString:@"reveal"]&&self.interactive&&![self.phase isEqualToString:@"changes"]){[self reveal:YES];return;}
    if([cmd isEqualToString:@"hide"]){[self reveal:NO];return;}
    if([cmd isEqualToString:@"course"]&&[self.phase isEqualToString:@"course"]){[self navigate:Course];return;}
    if([cmd isEqualToString:@"home"]&&[self.phase isEqualToString:@"course"]){
        self.phase=@"changes";[self reveal:NO];self.epoch++;self.readPending=NO;
        if(!isSchool(self.site.URL)||![self.site.URL.path isEqualToString:@"/framework/xsMainV.htmlx"])[self navigate:Home];
        return;
    }
    if(![cmd isEqualToString:@"poll"]||![self.phase isEqualToString:str(c[@"phase"])])return;
    if(!self.siteReady){[self emit:@"wait"];return;}
    // Match the coordinator's 5 s watchdog. A missing completion could
    // already have submitted the query. Invalidate that read, never replay it.
    if(self.readPending&&[self.phase isEqualToString:@"comparison"]&&
       CACurrentMediaTime()-self.comparisonReadStart>=5.0&&
       [self readingSite:self.site epoch:self.epoch ticket:token phase:self.phase]){
        self.epoch++;self.readPending=NO;[self emit:@"incomplete"];return;
    }
    if(self.readPending)return;
    if(loginPage(self.site.URL)){[self emit:@"login"];return;}
    if(!isSchool(self.site.URL)){[self emit:@"blocked"];return;}
    if(!self.inspector)self.inspector=resource(@"bridge/school-sync.js");
    if(!self.inspector.length){[self emit:@"invalid"];return;}
    NSDictionary *config=@{@"ticket":self.ticket,@"phase":self.phase,@"bound":@([self.phase isEqualToString:@"changes"]&&[c[@"bound"] boolValue]),@"confirmEmpty":@([c[@"confirmEmpty"] boolValue]),@"page":@([c[@"page"] integerValue]),@"seen":@([c[@"seen"] integerValue]),@"week":@([c[@"week"] integerValue]),@"part":@([c[@"part"] integerValue]),@"keyword":([self.phase isEqualToString:@"list"]&&str(c[@"keyword"]).length<=48?str(c[@"keyword"]):@"")};
    if([self.phase isEqualToString:@"record"]&&[c[@"includeStudentNumber"] isEqual:@YES]){
        NSMutableDictionary *record=[config mutableCopy];
        record[@"includeStudentNumber"]=@YES;
        config=record;
    }
    if([self.phase isEqualToString:@"comparison"]){
        NSArray *choices=[c[@"choices"] isKindOfClass:NSArray.class]?c[@"choices"]:nil;
        if(!choices||choices.count>3){[self emit:@"invalid"];return;}
        for(id label in choices){
            if(![label isKindOfClass:NSString.class]||!str(label).length||str(label).length>90){[self emit:@"invalid"];return;}
        }
        NSMutableDictionary *selection=[config mutableCopy];
        selection[@"choices"]=choices;
        config=selection;
    }
    // Install the bundled reader only after the native URL and login checks.
    // Its globals (including the course/change binding) live in a private
    // WebKit world. The page cannot supply or replace this function.
    NSString *query=json(config);
    NSString *script=self.readerInstalled?
        [NSString stringWithFormat:@"typeof globalThis.gkRead==='function'?globalThis.gkRead(%@):null",query]:
        [NSString stringWithFormat:@"(globalThis.gkRead=%@)(%@)",self.inspector,query];
    NSInteger generation=self.epoch;
    NSString *stage=self.phase;
    __weak WKWebView *target=self.site;
    __weak GKHome *owner=self;
    if([stage isEqualToString:@"comparison"])self.comparisonReadStart=CACurrentMediaTime();
    self.readPending=YES;
    [self.site evaluateJavaScript:script inFrame:nil inContentWorld:self.readerWorld completionHandler:^(id result,NSError *error){
        GKHome *home=owner;
        if(![home readingSite:target epoch:generation ticket:token phase:stage])return;
        if(error||![result isKindOfClass:[NSDictionary class]]){
            home.readerInstalled=NO;home.readPending=NO;
            [home emit:([stage isEqualToString:@"comparison"]?@"incomplete":@"wait")];return;
        }
        home.readerInstalled=YES;
        // Encode only once. All WebKit work and both document checks stay
        // on the main thread, including the final check after a logout.
        dispatch_async(home.reportQueue,^{
            @autoreleasepool {
                NSMutableDictionary *reply=[result mutableCopy];
                reply[@"phase"]=stage;
                NSString *packet=json(@[token,reply]);
                NSString *code=packet.length&&packet.length<=550000&&![packet isEqualToString:@"null"]?
                    [NSString stringWithFormat:@"window.gkSyncReport&&window.gkSyncReport.apply(window,%@)",packet]:nil;
                dispatch_async(dispatch_get_main_queue(),^{
                    GKHome *receiver=owner;
                    if(![receiver readingSite:target epoch:generation ticket:token phase:stage])return;
                    receiver.readPending=NO;
                    if(!code){[receiver emit:([stage isEqualToString:@"comparison"]?@"incomplete":@"wait")];return;}
                    if([receiver ourDocument:receiver.local.URL])[receiver.local evaluateJavaScript:code completionHandler:nil];
                });
            }
        });
    }];
}
- (void)delayedReject{
    NSInteger generation=self.epoch;
    NSString *token=self.ticket;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.5*NSEC_PER_SEC)),dispatch_get_main_queue(),^{
        if(self.inSync&&self.epoch==generation&&[token isEqualToString:self.ticket])[self emit:@"blocked"];
    });
}
- (void)webView:(WKWebView *)web decidePolicyForNavigationAction:(WKNavigationAction *)a preferences:(WKWebpagePreferences *)preferences decisionHandler:(void (^)(WKNavigationActionPolicy,WKWebpagePreferences *))finish{
    NSURL *target=a.request.URL;
    if(web==self.site&&!self.inSync&&a.targetFrame.isMainFrame&&campus(target)){
        preferences.preferredContentMode=loginPage(target)?WKContentModeRecommended:WKContentModeDesktop;
    }
    void (^decide)(WKNavigationActionPolicy)=^(WKNavigationActionPolicy policy){finish(policy,preferences);};
    NSURL *url=a.request.URL;
    if(web==self.local){
        if([self ourDocument:url]&&a.targetFrame.isMainFrame&&!self.engineLaunched&&a.navigationType==WKNavigationTypeOther){decide(WKNavigationActionPolicyAllow);return;}
        decide(WKNavigationActionPolicyCancel);
        if(campus(url)){
            if(self.inSync)[self emit:@"cancel"];
            self.menu=@"";[self showSite:NO];[self navigate:url.absoluteString];
        }
        return;
    }
    if(web!=self.site){decide(WKNavigationActionPolicyCancel);return;}
    if(!campus(url)){
        NSString *secure=a.targetFrame.isMainFrame?protectedReturn(a.request):nil;
        if(secure&&self.returnsToHTTPS<3){
            self.returnsToHTTPS++;decide(WKNavigationActionPolicyCancel);
            [self navigate:secure];return;
        }
        if(a.targetFrame&&!a.targetFrame.isMainFrame&&[url.scheme isEqualToString:@"about"]){decide(WKNavigationActionPolicyAllow);return;}
        decide(WKNavigationActionPolicyCancel);
        if(a.targetFrame.isMainFrame&&self.inSync&&![url.absoluteString isEqualToString:@"about:blank"])[self delayedReject];
        return;
    }
    if(!a.targetFrame){decide(WKNavigationActionPolicyCancel);[self.site loadRequest:a.request];return;}
    if(a.targetFrame.isMainFrame){
        [self beginSchoolNavigation];
        BOOL auth=loginPage(url);
        self.domain.text=[NSString stringWithFormat:@"%@\n%@",auth?@"学校统一身份认证":(self.inSync?@"教务系统":@"教务系统 · 电脑版"),url.host];
        if(self.inSync&&self.interactive&&auth)[self emit:@"login"];
        if(!self.inSync&&!self.loginTouched&&[url.path.lowercaseString containsString:@"logout"]){
            self.loginTouched=YES;
            [self send:@"gkSchoolSession" args:@[@"interactive"]];
        }
    }
    decide(WKNavigationActionPolicyAllow);
}
- (void)webView:(WKWebView *)web decidePolicyForNavigationResponse:(WKNavigationResponse *)reply decisionHandler:(void (^)(WKNavigationResponsePolicy))decide{
    if(web==self.site&&reply.isForMainFrame){
        NSURLResponse *response=reply.response;
        if(!campus(response.URL)){decide(WKNavigationResponsePolicyCancel);[self delayedReject];return;}
        if([response isKindOfClass:[NSHTTPURLResponse class]]&&[(NSHTTPURLResponse *)response statusCode]>=400&&self.inSync){
            decide(WKNavigationResponsePolicyCancel);[self emit:@"network"];return;
        }
        if(!reply.canShowMIMEType&&!self.inSync){
            decide(self.file?WKNavigationResponsePolicyCancel:WKNavigationResponsePolicyDownload);return;
        }
    }
    decide(WKNavigationResponsePolicyAllow);
}
- (void)webView:(WKWebView *)web didFinishNavigation:(WKNavigation *)nav{
    if(web==self.local){
        [self startEngine:nav];
        return;
    }
    if(web!=self.site||!campus(web.URL))return;
    BOOL auth=loginPage(web.URL);
    self.domain.text=[NSString stringWithFormat:@"%@\n%@",auth?@"学校统一身份认证":(self.inSync?@"教务系统":@"教务系统 · 电脑版"),web.URL.host];
    self.siteReady=YES;
    if(!self.inSync&&!auth&&self.menu.length&&[web.URL.path isEqualToString:@"/framework/xsMainV.htmlx"])[self siteAction];
    if(self.inSync){
        if(auth)[self emit:@"login"];
        else if(isSchool(web.URL)&&([web.URL.path isEqualToString:@"/xskb/xskb_list.do"]||[web.URL.path isEqualToString:@"/framework/xsMainV.htmlx"]))
            [self emit:self.revealed&&![self.phase isEqualToString:@"changes"]?@"trusted":@"pageReady"];
    }
}
- (void)failure:(NSError *)e page:(WKWebView *)web{
    if(web==self.local&&e.code!=NSURLErrorCancelled){[self recoverLocal:@"L02"];return;}
    if(web!=self.site||e.code==NSURLErrorCancelled||([e.domain isEqualToString:@"WebKitErrorDomain"]&&e.code==102))return;
    if(self.inSync&&!self.retriedNetwork&&!self.revealed&&
       (e.code==-1001||e.code==-1003||e.code==-1004||e.code==-1005)){
        self.retriedNetwork=YES;[self navigate:Home];return;
    }
    if(self.inSync){[self emit:(e.code<=-1200&&e.code>=-1206)?@"tls":@"network"];return;}
    self.domain.text=@"连接失败\n请检查网络后重试";
    self.menu=@"";self.action.image=[UIImage systemImageNamed:@"arrow.clockwise"];self.action.accessibilityLabel=@"刷新";
}
- (void)webView:(WKWebView *)w didFailNavigation:(WKNavigation *)n withError:(NSError *)e{
    if(w==self.local && n!=self.localNavigation)return;
    [self failure:e page:w];
}
- (void)webView:(WKWebView *)w didFailProvisionalNavigation:(WKNavigation *)n withError:(NSError *)e{
    if(w==self.local && n!=self.localNavigation)return;
    [self failure:e page:w];
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)w{
    if(w==self.local){
        [self removeSite];self.started=NO;
        if(++self.terminations>2){[self bootProblem:@"课表组件已暂停（A5）\n请重新加载"];return;}
        [self openLocal];
    }
    else if(w==self.site){if(self.inSync)[self emit:@"network"];else [w reload];}
}
- (void)webView:(WKWebView *)w runJavaScriptAlertPanelWithMessage:(NSString *)message initiatedByFrame:(WKFrameInfo *)f completionHandler:(void (^)(void))completion{
    if(w!=self.site||!self.revealed||self.presentedViewController){completion();return;}
    UIAlertController *alert=[UIAlertController alertControllerWithTitle:w.URL.host message:message preferredStyle:UIAlertControllerStyleAlert];
    [alert addAction:[UIAlertAction actionWithTitle:@"知道了" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a){completion();}]];
    [self presentViewController:alert animated:YES completion:nil];
}
- (void)webView:(WKWebView *)w runJavaScriptConfirmPanelWithMessage:(NSString *)message initiatedByFrame:(WKFrameInfo *)f completionHandler:(void (^)(BOOL))completion{
    if(w!=self.site||!self.revealed||self.inSync||self.presentedViewController){completion(NO);return;}
    UIAlertController *alert=[UIAlertController alertControllerWithTitle:w.URL.host message:message preferredStyle:UIAlertControllerStyleAlert];
    [alert addAction:[UIAlertAction actionWithTitle:@"取消" style:UIAlertActionStyleCancel handler:^(UIAlertAction *a){completion(NO);}]];
    [alert addAction:[UIAlertAction actionWithTitle:@"确认" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a){completion(YES);}]];
    [self presentViewController:alert animated:YES completion:nil];
}
- (NSURL *)temp:(NSString *)name{
    if(!name.length||name.length>140||[name hasPrefix:@"."]||![name.lastPathComponent isEqualToString:name]||[name containsString:@"\\"])return nil;
    NSString *folder=[NSTemporaryDirectory() stringByAppendingPathComponent:[NSUUID UUID].UUIDString];
    NSURL *root=[NSURL fileURLWithPath:folder];
    if(![[NSFileManager defaultManager] createDirectoryAtURL:root withIntermediateDirectories:YES attributes:nil error:0])return nil;
    return [root URLByAppendingPathComponent:name];
}
- (void)share:(NSURL *)u retries:(NSInteger)retries completion:(void (^)(BOOL))completion{
    if(!u){if(completion)completion(NO);return;}
    UIViewController *owner=self;
    while(owner.presentedViewController)owner=owner.presentedViewController;
    // A sheet may still be presenting or dismissing when the file arrives.
    if(!owner.viewIfLoaded.window||owner.isBeingDismissed||owner.isBeingPresented||
       [owner isKindOfClass:UIActivityViewController.class]||
       owner.viewIfLoaded.window.windowScene.activationState!=UISceneActivationStateForegroundActive){
        if(retries>0){
            dispatch_after(dispatch_time(DISPATCH_TIME_NOW,NSEC_PER_SEC/4),dispatch_get_main_queue(),^{
                [self share:u retries:retries-1 completion:completion];
            });
        }else{
            [[NSFileManager defaultManager] removeItemAtURL:u error:0];
            if(completion)completion(NO);
        }
        return;
    }
    UIActivityViewController *vc=[[UIActivityViewController alloc]initWithActivityItems:@[u] applicationActivities:nil];
    vc.popoverPresentationController.sourceView=owner.view;
    vc.popoverPresentationController.sourceRect=CGRectMake(CGRectGetMidX(owner.view.bounds),CGRectGetMidY(owner.view.bounds),1,1);
    vc.completionWithItemsHandler=^(NSString *activity,BOOL done,NSArray *returned,NSError *err){
        [[NSFileManager defaultManager] removeItemAtURL:u error:0];
    };
    if(!completion){[owner presentViewController:vc animated:YES completion:nil];return;}
    // Wait for UIKit, not just for a successful write to the temporary file.
    __block BOOL reported=NO;
    void (^finish)(BOOL)=^(BOOL presented){
        if(reported)return;
        reported=YES;
        if(!presented)[[NSFileManager defaultManager] removeItemAtURL:u error:0];
        completion(presented);
    };
    [owner presentViewController:vc animated:YES completion:^{
        finish(vc.presentingViewController!=nil&&vc.viewIfLoaded.window!=nil);
    }];
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,8*NSEC_PER_SEC),dispatch_get_main_queue(),^{
        if(!reported)finish(vc.presentingViewController!=nil&&vc.viewIfLoaded.window!=nil);
    });
}
- (void)share:(NSURL *)u{
    [self share:u retries:8 completion:nil];
}
// Never accept an arbitrary URL, destination or filename from web content.
- (void)releaseCommand:(NSDictionary *)cfg{
    NSString *op=str(cfg[@"cmd"]);
    NSDictionary *destinations=@{
        @"releases":@"https://spark-official701.github.io/Guanke/#install",
        @"aboutSite":@"https://spark-official701.github.io/Guanke/",
        @"aboutGitHub":@"https://github.com/spark-official701/Guanke",
        @"aboutGitee":@"https://gitee.com/Liu1Jiahua2/guanke-updates-test/releases",
        @"aboutFeedback":@"https://github.com/spark-official701/Guanke/issues",
        @"aboutLog":@"https://spark-official701.github.io/Guanke/#log"
    };
    NSString *destination=destinations[op];
    if(destination){
        [[UIApplication sharedApplication] openURL:[NSURL URLWithString:destination] options:@{} completionHandler:nil];
        return;
    }
    BOOL download=[op isEqualToString:@"download"];
    if(!download&&![op isEqualToString:@"check"])return;
    NSNumber *requestID=@(GKReleaseNumber(cfg[@"id"]));
    if(self.releaseBusy){[self send:@"gkRelease" args:@[@{@"type":@"busy",@"id":requestID}]];return;}
    NSArray *sources=@[[GKMirrorRoot stringByAppendingString:@"raw/master/latest.json"],
                       @"https://api.github.com/repos/spark-official701/Guanke/releases/latest",
                       @"https://spark-official701.github.io/Guanke/latest.json",
                       @"https://raw.githubusercontent.com/spark-official701/Guanke/main/docs/latest.json"];
    NSString *file=nil,*digest=nil;
    NSInteger size=0;
    if(download){
        NSString *v=str(cfg[@"v"]);
        digest=str(cfg[@"hash"]);
        size=GKReleaseNumber(cfg[@"size"]);
        if(!GKReleaseVersion(v)||!GKReleaseHash(digest)||!GKReleaseSize(size)){
            [self send:@"gkRelease" args:@[@{@"type":@"verify",@"id":requestID}]];
            return;
        }
        file=GKReleaseFile(v);
        NSString *direct=GKReleaseURL(v);
        NSString *mirror=[NSString stringWithFormat:@"%@releases/download/v%@/%@",GKMirrorRoot,v,file];
        NSString *pages=[@"https://spark-official701.github.io/Guanke/files/" stringByAppendingString:file];
        NSInteger assetID=GKReleaseNumber(cfg[@"assetId"]);
        if(assetID){
            NSString *api=[NSString stringWithFormat:@"https://api.github.com/repos/spark-official701/Guanke/releases/assets/%ld",(long)assetID];
            sources=@[mirror,direct,pages,api];
        }else sources=@[mirror,direct,pages]; // Existing installations may have an older cached descriptor.
    }
    self.releaseBusy=YES;
    GKReleaseTransfer *transfer=[GKReleaseTransfer new];
    [transfer begin:sources size:(NSUInteger)size digest:digest reply:^(NSDictionary *result,NSData *verified){
        NSMutableDictionary *reply=[result mutableCopy];
        reply[@"id"]=requestID;
        NSURL *out=nil;
        if(verified){
            NSURL *dest=[self temp:file];
            if(dest&&[verified writeToURL:dest atomically:YES])out=dest;
            else reply[@"type"]=@"error";
        }
        [[NSOperationQueue mainQueue] addOperationWithBlock:^{
            void (^complete)(BOOL)=^(BOOL presented){
                if(out&&!presented)reply[@"type"]=@"installer";
#if TARGET_OS_SIMULATOR
                if(download&&requestID.integerValue==917364){
                    self.gkPublicTransfer=str(reply[@"type"]);
                    self.gkPublicSize=out?verified.length:0;
                }
#endif
                self.releaseBusy=NO;
                [self send:@"gkRelease" args:@[reply]];
            };
            if(out)[self share:out retries:12 completion:complete];
            else complete(NO);
        }];
    }];
}
- (void)exportFile:(NSString *)name data:(NSString *)text{
    if(text.length>6000000||!text.length||![@[@"ics",@"png",@"json"] containsObject:name.pathExtension.lowercaseString])return;
    NSURL *u=[self temp:name];
    NSData *d=[name hasSuffix:@".png"]?[[NSData alloc]initWithBase64EncodedString:text options:0]:[text dataUsingEncoding:NSUTF8StringEncoding];
    if(!u||![d writeToURL:u atomically:YES]){[self notice:@"文件无法生成，请检查本机空间。"];return;}
    [self share:u];
}
- (void)webView:(WKWebView *)w navigationResponse:(WKNavigationResponse *)response didBecomeDownload:(WKDownload *)download{
    if(w==self.site&&!self.inSync)download.delegate=self;
}
- (void)download:(WKDownload *)download decideDestinationUsingResponse:(NSURLResponse *)response suggestedFilename:(NSString *)name completionHandler:(void (^)(NSURL *))callback{
    if(self.file||!campus(response.URL)||!self.revealed||self.inSync){callback(nil);return;}
    self.file=[self temp:name];callback(self.file);
}
- (void)downloadDidFinish:(WKDownload *)download{
    NSURL *u=self.file;self.file=nil;[self share:u];
}
- (void)download:(WKDownload *)download didFailWithError:(NSError *)error resumeData:(NSData *)resumeData{
    self.file=nil;self.domain.text=@"文件下载失败";
}
@end

@interface GKScene:UIResponder <UIWindowSceneDelegate>
@property(nonatomic,strong) UIWindow *window;
@property(nonatomic,strong) GKHome *home;
@property(nonatomic,strong) UIView *snapshotCover;
@end
@implementation GKScene
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options{
    if(![scene isKindOfClass:[UIWindowScene class]])return;
    self.window=[[UIWindow alloc]initWithWindowScene:(UIWindowScene *)scene];
    self.home=[GKHome new];self.window.rootViewController=self.home;
    [self.window makeKeyAndVisible];
}
// Cover the whole scene, including presented grade and profile sheets, only
// on entry to the background. System prompts can make a scene inactive too.
- (void)sceneDidEnterBackground:(UIScene *)scene{
    UIWindow *window=self.window;
    if(!window||window.windowScene!=scene)return;
    UIView *cover=self.snapshotCover;
    if(!cover){
        cover=[[UIView alloc]initWithFrame:window.bounds];
        cover.backgroundColor=UIColor.systemBackgroundColor;
        cover.opaque=YES;
        cover.autoresizingMask=UIViewAutoresizingFlexibleWidth|UIViewAutoresizingFlexibleHeight;
        cover.userInteractionEnabled=NO;
        cover.accessibilityElementsHidden=YES;
        self.snapshotCover=cover;
    }
    cover.frame=window.bounds;
    [window addSubview:cover];
}
- (void)removeSnapshotCover{
    [self.snapshotCover removeFromSuperview];
    self.snapshotCover=nil;
}
- (void)sceneWillEnterForeground:(UIScene *)scene{[self removeSnapshotCover];}
- (void)sceneDidBecomeActive:(UIScene *)scene{[self removeSnapshotCover];[self.home resume];}
- (void)sceneWillResignActive:(UIScene *)scene{[self.home pause];}
@end
@interface GKApp:UIResponder <UIApplicationDelegate,UNUserNotificationCenterDelegate>
@end
@implementation GKApp
- (UISceneConfiguration *)application:(UIApplication *)application configurationForConnectingSceneSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options{
    UISceneConfiguration *main=[[UISceneConfiguration alloc]initWithName:@"Main" sessionRole:session.role];
    main.sceneClass=[UIWindowScene class];main.delegateClass=[GKScene class];return main;
}
- (BOOL)application:(UIApplication *)application didFinishLaunchingWithOptions:(NSDictionary *)options{
    UNUserNotificationCenter.currentNotificationCenter.delegate=self;return YES;
}
- (void)userNotificationCenter:(UNUserNotificationCenter *)center willPresentNotification:(UNNotification *)notification withCompletionHandler:(void (^)(UNNotificationPresentationOptions))completion {
    completion(UNNotificationPresentationOptionBanner|UNNotificationPresentationOptionList|UNNotificationPresentationOptionSound);
#if TARGET_OS_SIMULATOR
    // XCUITest explicitly enables notifications on its disposable simulator.
    // The preview tests the actual bridge, followed by an independent timed delivery.
    if(![[NSProcessInfo.processInfo environment][@"GUANKE_ALERT_QA"] isEqualToString:@"1"])return;
    NSString *identifier=notification.request.identifier;
    if([identifier isEqualToString:@"guanke.preview"]){
        NSTimeInterval now=NSDate.date.timeIntervalSince1970;
        NSDictionary *sample=@{@"at":@((long long)((now+5)*1000)),@"title":@"测试课程",@"body":@"本机定时通知测试"};
        UNNotificationRequest *alarm=[GKPlannerService lesson:sample now:now];
        if(alarm)[center addNotificationRequest:alarm withCompletionHandler:^(NSError *error){
            if(error)NSLog(@"Simulator could not queue reminder (%ld)",(long)error.code);
        }];
    }else if([identifier hasPrefix:@"guanke.class."]&&[notification.request.content.title isEqualToString:@"测试课程"]){
        NSURL *dir=[[NSFileManager defaultManager] URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
        [@"received" writeToURL:[dir URLByAppendingPathComponent:@"gk-delivery.txt"] atomically:YES encoding:NSUTF8StringEncoding error:nil];
    }
#endif
}
@end
int main(int argc,char **argv){
    @autoreleasepool{return UIApplicationMain(argc,argv,nil,@"GKApp");}
}
