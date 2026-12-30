// Standalone simulator-only application. Built solely by wk-comparison.sh.
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#import <TargetConditionals.h>
#if !TARGET_OS_SIMULATOR
#error This fixture must never be built for a physical device
#endif

@interface ProbeApplication : UIResponder <UIApplicationDelegate>
@end
@implementation ProbeApplication
@end

@interface ComparisonProbe : UIResponder <UIWindowSceneDelegate, WKNavigationDelegate>
@property(nonatomic,strong) UIWindow *window;
@property(nonatomic,strong) WKWebView *site;
@property(nonatomic,strong) WKContentWorld *readerWorld;
@property(nonatomic,copy) NSString *reader, *origin;
@property(nonatomic,copy) NSArray<NSString *> *paths, *picks;
@property(nonatomic) NSUInteger step, polls;
@property(nonatomic) BOOL finished;
@end

@implementation ComparisonProbe
- (void)finish:(NSString *)message {
    if(self.finished)return;
    self.finished=YES;
    NSURL *dir=[NSFileManager.defaultManager URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
    [message writeToURL:[dir URLByAppendingPathComponent:@"probe.txt"] atomically:YES encoding:NSUTF8StringEncoding error:nil];
}
- (void)fail:(NSString *)reason {
    [self finish:[NSString stringWithFormat:@"FAIL step %lu, %@",(unsigned long)self.step,reason]];
}
- (void)loadPortal {
    self.polls=0;
    NSURL *url=[NSURL URLWithString:[self.origin stringByAppendingString:self.paths[0]]];
    [self.site loadRequest:[NSURLRequest requestWithURL:url cachePolicy:NSURLRequestReloadIgnoringLocalCacheData timeoutInterval:15]];
}
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options {
    NSBundle *bundle=NSBundle.mainBundle;
    self.origin=[bundle objectForInfoDictionaryKey:@"ProbeOrigin"];
    self.paths=[bundle objectForInfoDictionaryKey:@"ProbePaths"];
    self.picks=@[@"文学与传媒学院",@"2025",@"[2025]广播电视学"];
    self.reader=[NSString stringWithContentsOfURL:[bundle URLForResource:@"reader" withExtension:@"js"] encoding:NSUTF8StringEncoding error:nil];
    if(![self.origin hasPrefix:@"http://127.0.0.1:"]||self.paths.count!=3||![self.reader containsString:self.origin]){
        [self fail:@"fixture setup"];return;
    }
    self.window=[[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
    UIViewController *screen=[UIViewController new];
    self.window.rootViewController=screen;
    WKWebViewConfiguration *config=[WKWebViewConfiguration new];
    config.websiteDataStore=[WKWebsiteDataStore nonPersistentDataStore];
    self.readerWorld=[WKContentWorld worldWithName:@"app.guanke.campus.readonly"];
    self.site=[[WKWebView alloc] initWithFrame:screen.view.bounds configuration:config];
    self.site.autoresizingMask=UIViewAutoresizingFlexibleWidth|UIViewAutoresizingFlexibleHeight;
    self.site.navigationDelegate=self;
    [screen.view addSubview:self.site];
    [self.window makeKeyAndVisible];
    [self loadPortal];
}
- (void)webView:(WKWebView *)web decidePolicyForNavigationAction:(WKNavigationAction *)action decisionHandler:(void (^)(WKNavigationActionPolicy))decide {
    NSString *url=action.request.URL.absoluteString;
    BOOL allowed=NO;
    if(action.targetFrame&&[action.request.HTTPMethod isEqualToString:@"GET"]){
        if(!action.targetFrame.isMainFrame&&[url isEqualToString:@"about:blank"])allowed=YES;
        for(NSString *path in self.paths){
            if([url isEqualToString:[self.origin stringByAppendingString:path]]&&
               action.targetFrame.isMainFrame==[path isEqualToString:self.paths[0]])allowed=YES;
        }
    }
    decide(allowed?WKNavigationActionPolicyAllow:WKNavigationActionPolicyCancel);
    if(!allowed)[self fail:@"unexpected navigation"];
}
- (void)webView:(WKWebView *)web didFailProvisionalNavigation:(WKNavigation *)nav withError:(NSError *)err {
    [self fail:[NSString stringWithFormat:@"navigation %ld",(long)err.code]];
}
- (void)webView:(WKWebView *)web didFailNavigation:(WKNavigation *)nav withError:(NSError *)err {
    [self fail:[NSString stringWithFormat:@"loading %ld",(long)err.code]];
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)web {
    [self fail:@"web process ended"];
}
- (BOOL)validate:(NSDictionary *)data choices:(NSArray *)choices {
    if(![data isKindOfClass:NSDictionary.class]||![data[@"choices"] isEqual:choices]||
       ![data[@"step"] isEqual:@(self.step)]||![data[@"more"] isEqual:@NO])return NO;
    NSArray *rows=data[@"rows"];
    if(![rows isKindOfClass:NSArray.class])return NO;
    if(self.step<3){
        NSUInteger counts[]={2,26,2};
        return rows.count==counts[self.step]&&[rows.lastObject isEqual:@{@"name":self.picks[self.step]}];
    }
    if(![data[@"plan"] isEqual:@"广播电视学人才培养方案"]||rows.count!=7)return NO;
    NSArray *names=@[@"通识",@"通识",@"专业基础",@"合计",@"通识 · 课程明细",@"选修 · 课程明细",@"计划外 · 课程明细"];
    NSArray *codes=@[@"",@"",@"DEMO1",@"",@"DEMO0",@"",@"DEMO3"];
    for(NSUInteger i=0;i<rows.count;i++){
        NSDictionary *row=rows[i];
        if(![row isKindOfClass:NSDictionary.class]||![row[@"name"] isEqual:names[i]])return NO;
        NSArray *courses=row[@"courses"];
        if(![courses isKindOfClass:NSArray.class]||courses.count!=([codes[i] length]?1:0))return NO;
        if(courses.count&&![courses[0][@"code"] isEqual:codes[i]])return NO;
    }
    NSDictionary *total=rows[3];
    return [total[@"need"] isEqual:@"8"]&&[total[@"got"] isEqual:@"4"]&&
           [total[@"taking"] isEqual:@"2"]&&[total[@"left"] isEqual:@"2"]&&
           [rows[5][@"status"] isEqual:@"暂无课程明细"];
}
- (void)poll {
    if(self.finished)return;
    if(++self.polls>120){[self fail:@"reader timeout"];return;}
    NSArray *choices=[self.picks subarrayWithRange:NSMakeRange(0,self.step)];
    NSDictionary *args=@{@"phase":@"comparison",@"ticket":[NSString stringWithFormat:@"probe-%lu",(unsigned long)self.step],@"choices":choices};
    NSString *json=[[NSString alloc] initWithData:[NSJSONSerialization dataWithJSONObject:args options:0 error:nil] encoding:NSUTF8StringEncoding];
    NSString *code=self.polls==1?[NSString stringWithFormat:@"(globalThis.gkRead=%@)(%@)",self.reader,json]:
                                  [NSString stringWithFormat:@"globalThis.gkRead(%@)",json];
    [self.site evaluateJavaScript:code inFrame:nil inContentWorld:self.readerWorld completionHandler:^(id result,NSError *error){
        if(error||![result isKindOfClass:NSDictionary.class]){[self fail:@"private reader evaluation"];return;}
        NSDictionary *reply=result;
        if([reply[@"type"] isEqual:@"wait"]){
            dispatch_after(dispatch_time(DISPATCH_TIME_NOW,200*NSEC_PER_MSEC),dispatch_get_main_queue(),^{[self poll];});
            return;
        }
        NSString *text=[[NSString alloc] initWithData:[NSJSONSerialization dataWithJSONObject:reply options:0 error:nil] encoding:NSUTF8StringEncoding];
        if(![reply[@"type"] isEqual:@"study"]||[text containsString:@"school-only-"]||[text containsString:@"PRIVATE"]||
           ![self validate:reply[@"data"] choices:choices]){[self fail:@"unexpected selection or report"];return;}
        NSMutableArray *expected=[NSMutableArray arrayWithObject:@"open"];
        [expected addObjectsFromArray:choices];
        if(self.step==3)[expected addObject:@"query"];
        [self.site evaluateJavaScript:@"typeof globalThis.gkRead==='undefined' && window.actions" completionHandler:^(id actions,NSError *problem){
            if(problem||![expected isEqual:actions]){[self fail:@"click order or isolated world"];return;}
            if(self.step==3){[self finish:@"PASS iPhone simulator, 4 stages, 1 query, 4 totals, 3 courses, 1 empty group"];return;}
            self.step++;
            [self loadPortal];
        }];
    }];
}
- (void)webView:(WKWebView *)web didFinishNavigation:(WKNavigation *)nav {
    [self poll];
}
@end

int main(int argc,char **argv){
    @autoreleasepool {
        return UIApplicationMain(argc,argv,nil,NSStringFromClass(ProbeApplication.class));
    }
}
