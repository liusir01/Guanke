// 莞课 · universal iPhone and iPad container. Web content is split across two unrelated
// WKWebView configurations. Only the local app is a script-message sender.
#if GK_PORTABLE
#import "AppleABI.h"
#else
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#import <QuartzCore/QuartzCore.h>
#import <CommonCrypto/CommonDigest.h>
#import <TargetConditionals.h>
#import "Guanke-Swift.h"
#endif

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
static NSString *resource(NSString *file){
    return [NSString stringWithContentsOfFile:asset(file) encoding:NSUTF8StringEncoding error:0]?:@"";
}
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
static BOOL loginPage(NSURL *u){
    if(!campus(u))return NO;
    NSString *path=u.path.lowercaseString;
    return !isSchool(u)||[path containsString:@"login"]||[path containsString:@"authserver"]||
        [path containsString:@"oauth"]||[path containsString:@"logout"]||[path containsString:@"sso/"];
}
static BOOL localPage(NSURL *u){return u.isFileURL&&[[u URLByResolvingSymlinksInPath].path isEqualToString:[[NSURL fileURLWithPath:asset(@"web/index.html")] URLByResolvingSymlinksInPath].path];}

// Dynamic dispatch keeps UIKit's Liquid Glass optional on iOS 16–18.
// UIKit creates and animates both materials. No rasterized glass is shipped.
@protocol GKGlassFactory
+ (id)effectWithStyle:(NSInteger)style;
- (void)setInteractive:(BOOL)flag;
@end
static UIVisualEffectView *material(BOOL interactive){
    UIVisualEffect *effect=nil;
    @try {
#if !GK_PORTABLE && defined(__IPHONE_26_0) && __IPHONE_OS_VERSION_MAX_ALLOWED >= 260000
    if(@available(iOS 26.0,*)){
        UIGlassEffect *glass=[UIGlassEffect effectWithStyle:UIGlassEffectStyleRegular];
        glass.interactive=interactive;effect=glass;
    }
#else
    Class<GKGlassFactory> cls=(Class<GKGlassFactory>)NSClassFromString(@"UIGlassEffect");
    if(cls&&[(id)cls respondsToSelector:@selector(effectWithStyle:)]){
        id<GKGlassFactory> glass=[cls effectWithStyle:0];
        if([(id)glass respondsToSelector:@selector(setInteractive:)])[glass setInteractive:interactive];
        effect=(UIVisualEffect *)glass;
    }
#endif
    } @catch(id exception){ effect=nil; }
    if(!effect)effect=[UIBlurEffect effectWithStyle:UIBlurEffectStyleSystemMaterial];
    UIVisualEffectView *v=[[UIVisualEffectView alloc]initWithEffect:effect];
    v.clipsToBounds=YES;
    return v;
}
static UIButton *button(id target,SEL action,NSString *title){
    UIButton *b=[UIButton buttonWithType:UIButtonTypeSystem];
    [b setTitle:title forState:UIControlStateNormal];
    b.titleLabel.font=[UIFont systemFontOfSize:15];
    [b addTarget:target action:action forControlEvents:UIControlEventTouchUpInside];
    return b;
}

@class GKHome;
@interface GKChannel : NSObject <WKScriptMessageHandler>
@property(nonatomic,weak) GKHome *owner;
@end

@interface GKHome : UIViewController <WKNavigationDelegate,WKUIDelegate,WKDownloadDelegate>
@property(nonatomic,strong) WKWebView *local,*site;
#if !GK_PORTABLE
@property(nonatomic,strong) GKNative *nativeUI;
#endif
@property(nonatomic,strong) WKUserContentController *content;
@property(nonatomic,strong) UIView *panel,*selection;
@property(nonatomic,strong) UIVisualEffectView *dock,*bar;
@property(nonatomic,strong) UIButton *backButton,*closeButton,*action;
@property(nonatomic,strong) UILabel *domain,*bootLabel;
@property(nonatomic,strong) UIButton *retryLocal;
@property BOOL useSystemAppearance,bootScheduled,compatibility,glassDisabled,releaseBusy,retriedNetwork;
@property NSInteger returnsToHTTPS,terminations;
@property(nonatomic,strong) NSArray<UIButton *> *buttons;
@property(nonatomic,strong) NSArray<NSString *> *tabs;
@property(nonatomic,copy) NSString *ticket,*phase,*inspector,*menu,*group,*sub;
@property(nonatomic,strong) NSURL *file;
@property NSInteger choice,epoch;
@property BOOL inSync,interactive,siteReady,revealed,hideDock,usingDark,started;
- (void)handle:(WKScriptMessage *)m;
- (void)resume;
- (void)pause;
@end
@implementation GKChannel
- (void)userContentController:(WKUserContentController *)c didReceiveScriptMessage:(WKScriptMessage *)m{
    [self.owner handle:m];
}
@end

@implementation GKHome
#if !GK_PORTABLE && TARGET_OS_SIMULATOR
#include "SimulatorSmoke.h"
#endif
- (void)viewDidLoad{
    [super viewDidLoad];
    self.view.backgroundColor=[UIColor systemBackgroundColor];
    self.bootLabel=[[UILabel alloc]initWithFrame:self.view.bounds];
    self.bootLabel.textAlignment=NSTextAlignmentCenter;self.bootLabel.numberOfLines=3;
    self.bootLabel.text=@"莞课\n正在打开本机课表";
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
#if !GK_PORTABLE && TARGET_OS_SIMULATOR
    if([[[NSProcessInfo processInfo] environment][@"GUANKE_SMOKE"] isEqualToString:@"1"]){
        [self performSelector:@selector(gkSmokeOrientation) withObject:nil afterDelay:0.12];
        [self performSelector:@selector(gkSmokeCheck) withObject:nil afterDelay:2.0];
    }
#endif
}
- (void)bootProblem:(NSString *)text{
    self.bootLabel.text=text;self.bootLabel.hidden=NO;self.retryLocal.hidden=NO;
    self.dock.hidden=YES;
    [self.view bringSubviewToFront:self.bootLabel];
    [self.view bringSubviewToFront:self.retryLocal];
}
- (void)retryBoot{
    self.glassDisabled=YES;self.compatibility=YES;
    self.retryLocal.hidden=YES;self.bootLabel.text=@"正在重新加载本机课表";
    [self removeSite];
    self.local.navigationDelegate=nil;self.local.UIDelegate=nil;
    [self.local stopLoading];[self.local removeFromSuperview];
#if !GK_PORTABLE
    [self.nativeUI.controller willMoveToParentViewController:nil];
    [self.nativeUI.controller.view removeFromSuperview];
    [self.nativeUI.controller removeFromParentViewController];
    self.nativeUI=nil;
#endif
    self.local=nil;self.content=nil;self.started=NO;self.terminations=0;
    [self.dock removeFromSuperview];self.dock=nil;self.buttons=nil;
    [self startLocal];
}
- (void)startLocal{
    if(self.local)return;
    @try {
    WKWebViewConfiguration *config=[WKWebViewConfiguration new];
    GKChannel *channel=[GKChannel new];channel.owner=self;
    self.content=config.userContentController;
#if GK_PORTABLE
    NSArray *names=@[@"school",@"sync",@"save",@"license",@"dock",@"cache",@"release"];
#else
    NSArray *names=@[@"school",@"sync",@"save",@"license",@"dock",@"cache",@"release",@"layout"];
#endif
    for(NSUInteger i=0;i<names.count;i++)[config.userContentController addScriptMessageHandler:channel name:names[i]];
    self.local=[[WKWebView alloc]initWithFrame:self.view.bounds configuration:config];
    self.local.scrollView.contentInsetAdjustmentBehavior=UIScrollViewContentInsetAdjustmentNever;
    self.local.navigationDelegate=self;self.local.UIDelegate=self;
    [self.view insertSubview:self.local belowSubview:self.bootLabel];
#if !GK_PORTABLE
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
#endif
    [self openLocal];
    [self performSelector:@selector(checkBoot) withObject:nil afterDelay:10.0];
    } @catch(id exception){[self bootProblem:@"课表组件启动失败（A1）\n请点下方按钮重试"];}
}
- (void)checkBoot{
    if(!self.started&&!self.retryLocal.hidden)return;
    if(!self.started)[self bootProblem:@"课表资源未能加载（A2）\n请重试或检查安装包"];
}
- (void)finishBoot{
#if !GK_PORTABLE
    if(!self.nativeUI.ready||!self.dock)return;
#endif
    self.started=YES;self.bootLabel.hidden=YES;self.retryLocal.hidden=YES;
    [[NSUserDefaults standardUserDefaults] setBool:NO forKey:@"GKIncompleteLaunchV8"];
}
- (NSURL *)dataFile{
    NSFileManager *fm=[NSFileManager defaultManager];
    NSURL *root=[fm URLsForDirectory:NSApplicationSupportDirectory inDomains:NSUserDomainMask].firstObject;
    if(!root||![fm createDirectoryAtURL:root withIntermediateDirectories:YES attributes:nil error:0])return nil;
    return [root URLByAppendingPathComponent:@"course-data-v2"];
}
- (void)openLocal{
    [self.content removeAllUserScripts];

#if GK_PORTABLE
    if(self.glassDisabled){
        [self.content addUserScript:[[WKUserScript alloc]initWithSource:@"window.gkCompatDock=true" injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
    }
#endif
    NSURL *u=[self dataFile];
    NSString *previous=u?[NSString stringWithContentsOfFile:u.path encoding:NSUTF8StringEncoding error:0]:nil;
    if(previous.length&&previous.length<=5000000){
        NSString *js=[NSString stringWithFormat:@"if(location.protocol==='file:'&&location.pathname.endsWith('/web/index.html'))window.gkBootSnapshot=%@[0]",json(@[previous])];
        [self.content addUserScript:[[WKUserScript alloc]initWithSource:js injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
    }
    [self.local loadFileURL:[NSURL fileURLWithPath:asset(@"web/index.html")] allowingReadAccessToURL:[NSURL fileURLWithPath:asset(@"web")]];
}
- (void)createDock{
    self.tabs=@[@"table",@"agenda",@"school",@"me"];
    self.dock=self.glassDisabled?[[UIVisualEffectView alloc]initWithEffect:[UIBlurEffect effectWithStyle:UIBlurEffectStyleSystemMaterial]]:material(YES);self.dock.clipsToBounds=YES;self.dock.layer.cornerRadius=33;
    self.dock.hidden=YES;[self.view addSubview:self.dock];
    self.selection=[[UIView alloc]initWithFrame:CGRectZero];self.selection.layer.cornerRadius=27;
    self.selection.backgroundColor=[[UIColor systemBlueColor] colorWithAlphaComponent:.135];
    self.selection.userInteractionEnabled=NO;
    [self.dock.contentView addSubview:self.selection];
    NSArray *titles=@[@"课表",@"日程",@"教务",@"我的"];
    NSArray *icons=@[@"calendar",@"list.bullet.rectangle",@"graduationcap",@"person.crop.circle"];
    UIButton *list[4];
    for(NSInteger i=0;i<4;i++){
        UIButton *b=[UIButton buttonWithType:UIButtonTypeSystem];
        b.accessibilityLabel=titles[i];b.tag=i;
        UIImageSymbolConfiguration *symbol=[UIImageSymbolConfiguration configurationWithPointSize:19 weight:5];
        [b setImage:[UIImage systemImageNamed:icons[i] withConfiguration:symbol] forState:UIControlStateNormal];
        UILabel *title=[[UILabel alloc]initWithFrame:CGRectZero];title.tag=701;title.text=titles[i];
        title.font=[UIFont boldSystemFontOfSize:11];title.textAlignment=NSTextAlignmentCenter;
        title.userInteractionEnabled=NO;
        [b addSubview:title];
        [b addTarget:self action:@selector(tapTab:) forControlEvents:UIControlEventTouchUpInside];
        [self.dock.contentView addSubview:b];list[i]=b;
    }
    self.buttons=@[list[0],list[1],list[2],list[3]];
#if !GK_PORTABLE
    UIPanGestureRecognizer *pan=[[UIPanGestureRecognizer alloc] initWithTarget:self action:@selector(scrub:)];
    [self.dock.contentView addGestureRecognizer:pan];
#endif
}
#if !GK_PORTABLE
- (void)scrub:(UIPanGestureRecognizer *)pan{
    if(self.revealed||self.hideDock||self.buttons.count!=4)return;
    CGFloat unit=(self.dock.bounds.size.width-12)/4;
    if(unit<1)return;
    CGFloat x=[pan locationInView:self.dock.contentView].x;
    CGFloat position=MIN(3,MAX(0,(x-6)/unit-.5));
    if(pan.state==UIGestureRecognizerStateBegan||pan.state==UIGestureRecognizerStateChanged){
        CGFloat h=self.dock.bounds.size.height-12;
        self.selection.frame=CGRectMake(5+unit*position,4,unit+2,h+4);
        self.selection.layer.cornerRadius=(h+4)/2;
    }else if(pan.state==UIGestureRecognizerStateEnded){
        [self tapTab:self.buttons[(NSInteger)(position+.5)]];
    }else{
        [UIView animateWithDuration:.25 animations:^{[self layoutDock];}];
    }
}
#endif
- (void)layoutDock{
    if(!self.dock)return;
    CGRect frame=self.dock.bounds;
    if(frame.size.width<60||frame.size.height<28||self.buttons.count!=4)return;
    BOOL compact=frame.size.height<60;
    CGFloat unit=(frame.size.width-12)/4;
    CGFloat h=frame.size.height-12;
    for(NSInteger i=0;i<4;i++){
        UIButton *b=self.buttons[i];
        b.frame=CGRectMake(6+unit*i,6,unit,h);
        b.imageEdgeInsets=compact?(UIEdgeInsets){0,0,0,0}:(UIEdgeInsets){-14,0,0,0};
        b.tintColor=i==self.choice?[UIColor systemBlueColor]:[UIColor labelColor];
        NSArray *views=b.subviews;
        for(NSUInteger j=0;j<views.count;j++){
            UIView *v=views[j];if(v.tag!=701)continue;
            UILabel *l=(UILabel *)v;l.hidden=compact;l.textColor=b.tintColor;
            l.frame=CGRectMake(0,h-20,unit,16);
        }
    }
    self.selection.frame=CGRectMake(6+unit*self.choice,6,unit,h);
    self.selection.layer.cornerRadius=h/2;
}
- (void)tapTab:(UIButton *)b{
    if(self.revealed||self.hideDock)return;
    self.choice=b.tag;
    [UIView animateWithDuration:.39 delay:0 usingSpringWithDamping:.76 initialSpringVelocity:.5 options:4 animations:^{[self layoutDock];} completion:nil];
    [self send:@"gkNativeTab" args:@[self.tabs[self.choice]]];
}
- (void)receiveDock:(NSString *)msg{
    if(!self.dock){
        @try{[self createDock];[self.view setNeedsLayout];}
        @catch(id ex){
            [self.dock removeFromSuperview];self.dock=nil;self.glassDisabled=YES;
#if GK_PORTABLE
            [self.local evaluateJavaScript:@"window.gkUseSystemDockFallback&&window.gkUseSystemDockFallback()" completionHandler:nil];
#else
            @try{[self createDock];[self.view setNeedsLayout];}
            @catch(id fallbackError){[self bootProblem:@"导航暂时不可用，点按重试"];return;}
#endif
        }
    }
    [self finishBoot];
    NSArray<NSString *> *parts=[msg componentsSeparatedByString:@"|"];
    if(parts.count!=3||![self.tabs containsObject:parts[0]])return;
    BOOL prior=self.hideDock;
    self.hideDock=parts[1].boolValue;self.usingDark=parts[2].boolValue;
#if !GK_PORTABLE
    self.view.overrideUserInterfaceStyle=self.useSystemAppearance?UIUserInterfaceStyleUnspecified:(self.usingDark?UIUserInterfaceStyleDark:UIUserInterfaceStyleLight);
#else
    self.view.overrideUserInterfaceStyle=self.usingDark?UIUserInterfaceStyleDark:UIUserInterfaceStyleLight;
#endif
#if !GK_PORTABLE
    if(prior!=self.hideDock&&!self.revealed&&!UIAccessibilityIsReduceMotionEnabled()){
        self.dock.hidden=NO;self.dock.userInteractionEnabled=!self.hideDock;
        [UIView animateWithDuration:.28 delay:0 usingSpringWithDamping:.84 initialSpringVelocity:.45 options:UIViewAnimationOptionBeginFromCurrentState|UIViewAnimationOptionAllowUserInteraction animations:^{
            self.dock.alpha=self.hideDock?0:1;
            self.dock.transform=self.hideDock?CGAffineTransformMakeTranslation(0,26):CGAffineTransformIdentity;
        } completion:^(BOOL done){if(done)self.dock.hidden=self.revealed||self.hideDock;}];
    }else if(prior==self.hideDock&&!self.revealed&&self.hideDock) {
        self.dock.hidden=YES;
    }else{
        self.dock.userInteractionEnabled=!self.hideDock;self.dock.alpha=self.hideDock?0:1;
        self.dock.transform=CGAffineTransformIdentity;
        self.dock.hidden=self.revealed||self.hideDock;
    }
#else
    self.dock.hidden=self.revealed||self.hideDock;
#endif
    NSInteger next=[self.tabs indexOfObject:parts[0]];
    if(next!=self.choice){self.choice=next;[UIView animateWithDuration:.25 animations:^{[self layoutDock];}];}
    else [self layoutDock];
}
- (void)viewDidLayoutSubviews{
    [super viewDidLayoutSubviews];
    CGRect bounds=self.view.bounds;
    UIEdgeInsets insets=self.view.safeAreaInsets;
    CGFloat w=bounds.size.width,h=bounds.size.height;
    if(!(w>0&&h>0))return;
    self.bootLabel.frame=bounds;
    self.retryLocal.frame=CGRectMake(w/2-86,h/2+48,172,48);
#if !GK_PORTABLE
    self.nativeUI.controller.view.frame=bounds;
    self.local.frame=CGRectMake(0,0,1,1);
#else
    self.local.frame=bounds;
#endif
    self.panel.frame=bounds;
    if(w-insets.left-insets.right<185||h-insets.top-insets.bottom<75)return;
    CGFloat width=w-insets.left-insets.right-32;if(width>475)width=475;
    CGFloat height=h<490?54:66;
    CGFloat margin=insets.bottom>12?insets.bottom:12;
    CGFloat contentWidth=w-insets.left-insets.right,contentHeight=h-insets.top-insets.bottom;
    BOOL tabletTop=contentWidth>=975 && contentHeight>=515 && contentWidth>contentHeight && self.traitCollection.horizontalSizeClass==UIUserInterfaceSizeClassRegular;
#if GK_PORTABLE
    tabletTop=NO;
#endif
    if(tabletTop)width=MIN(400,contentWidth*.36);
    self.dock.frame=CGRectMake(insets.left+(contentWidth-width)/2,tabletTop?insets.top+9:h-margin-height,width,height);
    self.dock.layer.cornerRadius=height/2;[self layoutDock];
    CGFloat safeWidth=w-insets.left-insets.right;
    self.bar.frame=CGRectMake(insets.left+9,insets.top+4,safeWidth-18,55);
    CGFloat barWidth=safeWidth-18;
    self.closeButton.frame=CGRectMake(3,4,52,47);
    self.backButton.frame=CGRectMake(52,4,39,47);
    self.domain.frame=CGRectMake(91,1,barWidth-164,53);
    self.action.frame=CGRectMake(barWidth-72,4,69,47);
    CGFloat y=insets.top+64;
    self.site.frame=CGRectMake(insets.left,y,safeWidth,h-y-insets.bottom);
}
- (void)send:(NSString *)method args:(NSArray *)args{
    if(!localPage(self.local.URL))return;
    NSString *code=[NSString stringWithFormat:@"window.%@&&window.%@.apply(window,%@)",method,method,json(args)];
    [self.local evaluateJavaScript:code completionHandler:nil];
}
- (void)notice:(NSString *)s{[self send:@"gkMessage" args:@[s]];}
- (void)systemAppearance{
#if !GK_PORTABLE
    if(!self.isViewLoaded||!localPage(self.local.URL))return;
    UIUserInterfaceStyle style=self.view.window.windowScene.traitCollection.userInterfaceStyle;
    if(style==UIUserInterfaceStyleUnspecified)style=self.traitCollection.userInterfaceStyle;
    [self send:@"gkSystemNight" args:@[@(style==UIUserInterfaceStyleDark)]];
#endif
}
#if !GK_PORTABLE
- (void)traitCollectionDidChange:(UITraitCollection *)previous{
    [super traitCollectionDidChange:previous];
    if([self.traitCollection hasDifferentColorAppearanceComparedToTraitCollection:previous])[self systemAppearance];
}
#endif
- (void)resume{[self systemAppearance];[self send:@"gkSyncResume" args:[NSArray array]];}
- (void)pause{[self send:@"gkSyncPause" args:[NSArray array]];}
- (void)handle:(WKScriptMessage *)m{
    if(m.webView!=self.local||!m.frameInfo.isMainFrame||!localPage(self.local.URL))return;
    NSString *name=m.name;id body=m.body;
#if !GK_PORTABLE
    if([name isEqualToString:@"layout"]){
        [self.nativeUI apply:str(body)];
        self.useSystemAppearance=self.nativeUI.followsSystem;
        self.view.overrideUserInterfaceStyle=self.useSystemAppearance?UIUserInterfaceStyleUnspecified:(self.nativeUI.prefersNight?UIUserInterfaceStyleDark:UIUserInterfaceStyleLight);
        if(!self.started)[self finishBoot];
        return;
    }
#endif
    if([name isEqualToString:@"release"]){[self releaseCommand:object(str(body))];return;}
    if([name isEqualToString:@"cache"]){
        NSString *s=str(body);
        NSURL *u=[self dataFile];
        if(!u||!s.length||s.length>5000000||![[s dataUsingEncoding:NSUTF8StringEncoding] writeToURL:u options:(NSDataWritingAtomic|NSDataWritingFileProtectionCompleteUntilFirstUserAuthentication) error:0]){
            [self notice:@"未能保存额外的本机副本，请检查剩余空间。"];
        }
        return;
    }
    if([name isEqualToString:@"dock"]){[self receiveDock:str(body)];return;}
    if([name isEqualToString:@"sync"]){[self command:object(str(body))];return;}
    if([name isEqualToString:@"school"]){
        if(self.inSync){[self emit:@"cancel"];[self removeSite];}
        NSDictionary *info=[body isKindOfClass:[NSDictionary class]]?body:nil;
        if([str(info[@"id"]) isEqualToString:@"home"])info=nil;
        self.menu=str(info[@"title"]);self.group=str(info[@"section"]);self.sub=str(info[@"sub"]);
        if(self.menu.length>45)self.menu=@"";
        [self showSite:NO];
        [self navigate:Home];return;
    }
    if([name isEqualToString:@"license"]&&[@[@"SheetJS",@"Lucide"] containsObject:body]){
        [self send:@"gkLicense" args:@[body,resource([NSString stringWithFormat:@"web/%@-LICENSE.txt",body])]];return;
    }
    if([name isEqualToString:@"save"]&&[body isKindOfClass:[NSDictionary class]]){
        [self exportFile:str(body[@"name"]) data:str(body[@"data"])];
    }
}
- (void)showSite:(BOOL)forSync{
    [self removeSite];
    self.returnsToHTTPS=0;self.retriedNetwork=NO;
    self.inSync=forSync;
    self.panel=[[UIView alloc]initWithFrame:self.view.bounds];
    self.panel.backgroundColor=[UIColor systemBackgroundColor];
    [self.view insertSubview:self.panel belowSubview:self.local];
    WKWebViewConfiguration *configuration=[WKWebViewConfiguration new];
    configuration.websiteDataStore=[WKWebsiteDataStore defaultDataStore];
    self.site=[[WKWebView alloc]initWithFrame:CGRectZero configuration:configuration];
    self.site.navigationDelegate=self;self.site.UIDelegate=self;
    self.site.allowsBackForwardNavigationGestures=!forSync;
    self.site.scrollView.contentInsetAdjustmentBehavior=UIScrollViewContentInsetAdjustmentNever;
    [self.panel addSubview:self.site];
    self.bar=self.glassDisabled?[[UIVisualEffectView alloc]initWithEffect:[UIBlurEffect effectWithStyle:UIBlurEffectStyleSystemMaterial]]:material(YES);self.bar.layer.cornerRadius=27.5;
    self.domain=[[UILabel alloc]initWithFrame:CGRectZero];self.domain.numberOfLines=2;
    self.domain.textAlignment=NSTextAlignmentCenter;self.domain.font=[UIFont systemFontOfSize:12];
    self.domain.text=@"东莞理工学院\n正在连接";
    self.closeButton=button(self,@selector(closeSite),forSync?@"取消":@"完成");
    self.backButton=button(self,@selector(goBack),@"");
    [self.backButton setImage:[UIImage systemImageNamed:@"chevron.backward"] forState:UIControlStateNormal];
    self.backButton.accessibilityLabel=@"返回上一页";
    self.action=button(self,@selector(siteAction),forSync?@"重试":(self.menu.length?@"定位":@"刷新"));
    [self.bar.contentView addSubview:self.closeButton];[self.bar.contentView addSubview:self.backButton];
    [self.bar.contentView addSubview:self.domain];[self.bar.contentView addSubview:self.action];
    [self.panel addSubview:self.bar];[self reveal:!forSync];[self.view setNeedsLayout];
}
- (void)reveal:(BOOL)b{
    if(!self.panel)return;
    self.revealed=b;self.panel.accessibilityElementsHidden=!b;
    self.panel.userInteractionEnabled=b;
#if !GK_PORTABLE
    self.nativeUI.controller.view.accessibilityElementsHidden=b;
    if(b)[self.nativeUI.controller.view endEditing:YES];
#else
    self.local.accessibilityElementsHidden=b;
#endif
    if(b)[self.view bringSubviewToFront:self.panel];
    else{[self.panel endEditing:YES];[self.view sendSubviewToBack:self.panel];}
    self.dock.hidden=b||self.hideDock;
}
- (void)removeSite{
    self.epoch++;self.siteReady=NO;
    if(self.site){
        self.site.navigationDelegate=nil;self.site.UIDelegate=nil;
        [self.site stopLoading];[self reveal:NO];[self.panel removeFromSuperview];
        self.panel=nil;self.site=nil;self.bar=nil;
        self.action=nil;self.backButton=nil;self.closeButton=nil;self.domain=nil;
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
- (void)navigate:(NSString *)url{
    self.epoch++;self.siteReady=NO;
    [self.site loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:url] cachePolicy:NSURLRequestReloadIgnoringLocalCacheData timeoutInterval:45]];
}
- (void)emit:(NSString *)type{
    if(!self.inSync||!self.ticket||!self.phase)return;
    [self send:@"gkSyncReport" args:@[self.ticket,@{@"type":type,@"phase":self.phase}]];
}
- (void)command:(NSDictionary *)c{
    NSString *cmd=str(c[@"cmd"]),*token=str(c[@"ticket"]);
    if(token.length<3||token.length>64)return;
    if([cmd isEqualToString:@"logout"]){
        [self removeSite];
        WKWebsiteDataStore *store=[WKWebsiteDataStore defaultDataStore];
        NSSet *types=[WKWebsiteDataStore allWebsiteDataTypes];
        [store fetchDataRecordsOfTypes:types completionHandler:^(NSArray<WKWebsiteDataRecord *> *records){
            for(NSUInteger i=0;i<records.count;i++){
                WKWebsiteDataRecord *record=records[i];
                if(allowedHost(record.displayName))[store removeDataOfTypes:types forDataRecords:@[record] completionHandler:^{}];
            }
        }];return;
    }
    if([cmd isEqualToString:@"start"]){
        if(self.site&&!self.inSync){[self send:@"gkSyncReport" args:@[token,@{@"type":@"cancel"}]];return;}
        NSString *next=str(c[@"phase"]);
        if(![@[@"course",@"grade",@"exam",@"attendance",@"completion",@"classroom",@"plan",@"result",@"inclass",@"level",@"teach",@"cal",@"list"] containsObject:next])return;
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
        self.phase=@"changes";[self reveal:NO];self.epoch++;
        if(!isSchool(self.site.URL)||![self.site.URL.path isEqualToString:@"/framework/xsMainV.htmlx"])[self navigate:Home];
        return;
    }
    if(![cmd isEqualToString:@"poll"]||![self.phase isEqualToString:str(c[@"phase"])])return;
    if(!self.siteReady){[self emit:@"wait"];return;}
    if(loginPage(self.site.URL)){[self emit:@"login"];return;}
    if(!isSchool(self.site.URL)){[self emit:@"blocked"];return;}
    if(!self.inspector)self.inspector=resource(@"bridge/school-sync.js");
    if(!self.inspector.length){[self emit:@"invalid"];return;}
    NSDictionary *config=@{@"ticket":self.ticket,@"phase":self.phase,@"confirmEmpty":@([c[@"confirmEmpty"] boolValue]),@"page":@([c[@"page"] integerValue]),@"seen":@([c[@"seen"] integerValue]),@"week":@([c[@"week"] integerValue]),@"part":@([c[@"part"] integerValue]),@"keyword":([self.phase isEqualToString:@"list"]&&str(c[@"keyword"]).length<=48?str(c[@"keyword"]):@"")};
    NSString *script=[NSString stringWithFormat:@"%@(%@)",self.inspector,json(config)];
    NSInteger generation=self.epoch;
    [self.site evaluateJavaScript:script completionHandler:^(id result,NSError *error){
        if(generation!=self.epoch||!self.inSync||!isSchool(self.site.URL))return;
        if(error||![result isKindOfClass:[NSDictionary class]]||json(result).length>550000){[self emit:@"wait"];return;}
        [self send:@"gkSyncReport" args:@[token,result]];
    }];
}
- (void)delayedReject{
#if !GK_PORTABLE
    NSInteger generation=self.epoch;
    NSString *token=self.ticket;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.5*NSEC_PER_SEC)),dispatch_get_main_queue(),^{
        if(self.inSync&&self.epoch==generation&&[token isEqualToString:self.ticket])[self emit:@"blocked"];
    });
#else
    [self emit:@"blocked"];
#endif
}
- (void)webView:(WKWebView *)web decidePolicyForNavigationAction:(WKNavigationAction *)a decisionHandler:(void (^)(WKNavigationActionPolicy))decide{
    NSURL *url=a.request.URL;
    if(web==self.local){
        if(localPage(url)&&a.targetFrame.isMainFrame){decide(WKNavigationActionPolicyAllow);return;}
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
        self.siteReady=NO;self.epoch++;
        BOOL auth=loginPage(url);
        self.domain.text=[NSString stringWithFormat:@"%@\n%@",auth?@"学校统一身份认证":@"教务系统",url.host];
        if(self.inSync&&self.interactive&&auth)[self emit:@"login"];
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
        if(localPage(web.URL)){
            [self systemAppearance];
            [self.local evaluateJavaScript:@"Boolean(window.gkReady)" completionHandler:^(id ok,NSError *e){
                if(web!=self.local)return;
                if(!e&&[ok boolValue])[self finishBoot];
                else if(!self.started)[self bootProblem:@"本机课表资源未就绪（A3）"];
            }];
        }
        return;
    }
    if(web!=self.site||!campus(web.URL))return;
    BOOL auth=loginPage(web.URL);
    self.domain.text=[NSString stringWithFormat:@"%@\n%@",auth?@"学校统一身份认证":@"教务系统",web.URL.host];
    self.siteReady=YES;
    if(!self.inSync&&!auth&&self.menu.length&&[web.URL.path isEqualToString:@"/framework/xsMainV.htmlx"])[self siteAction];
    if(self.inSync){
        if(auth)[self emit:@"login"];
        else if(self.revealed&&isSchool(web.URL)&&([web.URL.path isEqualToString:@"/xskb/xskb_list.do"]||[web.URL.path isEqualToString:@"/framework/xsMainV.htmlx"]))[self emit:@"trusted"];
    }
}
- (void)failure:(NSError *)e page:(WKWebView *)web{
    if(web==self.local&&e.code!=NSURLErrorCancelled){[self bootProblem:@"未能载入本机课表（A4）"];return;}
    if(web!=self.site||e.code==NSURLErrorCancelled||([e.domain isEqualToString:@"WebKitErrorDomain"]&&e.code==102))return;
    if(self.inSync&&!self.retriedNetwork&&!self.revealed&&
       (e.code==-1001||e.code==-1003||e.code==-1004||e.code==-1005)){
        self.retriedNetwork=YES;[self navigate:Home];return;
    }
    if(self.inSync){[self emit:(e.code<=-1200&&e.code>=-1206)?@"tls":@"network"];return;}
    self.domain.text=@"连接失败\n请检查网络后重试";
    self.menu=@"";[self.action setTitle:@"刷新" forState:UIControlStateNormal];
}
- (void)webView:(WKWebView *)w didFailNavigation:(WKNavigation *)n withError:(NSError *)e{[self failure:e page:w];}
- (void)webView:(WKWebView *)w didFailProvisionalNavigation:(WKNavigation *)n withError:(NSError *)e{[self failure:e page:w];}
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
- (void)share:(NSURL *)u{
    if(!u||self.presentedViewController)return;
    UIActivityViewController *vc=[[UIActivityViewController alloc]initWithActivityItems:@[u] applicationActivities:nil];
    vc.popoverPresentationController.sourceView=self.view;
    vc.popoverPresentationController.sourceRect=CGRectMake(self.view.bounds.size.width/2,self.view.bounds.size.height/2,1,1);
    vc.completionWithItemsHandler=^(NSString *activity,BOOL done,NSArray *returned,NSError *err){
        [[NSFileManager defaultManager] removeItemAtURL:u error:0];
    };
    [self presentViewController:vc animated:YES completion:nil];
}
// Public release lookups use a separate ephemeral URL session. This never
// uses the WebKit cookie store, and accepts no user-controlled download URL.
- (void)releaseCommand:(NSDictionary *)cfg{
    NSString *op=str(cfg[@"cmd"]);
    if([op isEqualToString:@"releases"]){
        [[UIApplication sharedApplication] openURL:[NSURL URLWithString:@"https://github.com/liusir01/Guanke/releases/latest"] options:[NSMutableDictionary dictionary] completionHandler:nil];
        return;
    }
    BOOL download=[op isEqualToString:@"download"];
    if(!download&&![op isEqualToString:@"check"])return;
    NSNumber *requestID=@([cfg[@"id"] integerValue]);
    if(self.releaseBusy){[self send:@"gkRelease" args:@[@{@"type":@"busy",@"id":requestID}]];return;}
    NSString *v=str(cfg[@"v"]),*digest=str(cfg[@"hash"]);
    NSInteger size=[cfg[@"size"] integerValue];
    NSString *path=@"https://api.github.com/repos/liusir01/Guanke/releases/latest";
    NSString *file=nil;
    if(download){
        BOOL valid=v.length>=5&&v.length<=14&&[v componentsSeparatedByString:@"."].count==3&&
            digest.length==64&&size>=10000&&size<=33554432;
        for(NSUInteger i=0;valid&&i<v.length;i++){
            unsigned short x=[v characterAtIndex:i];
            if((x<'0'||x>'9')&&x!='.')valid=NO;
        }
        if(!valid){[self send:@"gkRelease" args:@[@{@"type":@"verify",@"id":requestID}]];return;}
        file=[NSString stringWithFormat:@"Guanke-%@-ios-unsigned.ipa",v];
        path=[NSString stringWithFormat:@"https://github.com/liusir01/Guanke/releases/download/v%@/%@",v,file];
    }
    self.releaseBusy=YES;
    NSURLSessionConfiguration *config=[NSURLSessionConfiguration ephemeralSessionConfiguration];
    config.HTTPShouldSetCookies=NO;
    config.timeoutIntervalForRequest=20;
    config.timeoutIntervalForResource=download?180:30;
    NSURLSession *session=[NSURLSession sessionWithConfiguration:config];
    NSMutableURLRequest *request=[NSMutableURLRequest requestWithURL:[NSURL URLWithString:path]];
    request.cachePolicy=NSURLRequestReloadIgnoringLocalCacheData;
    [request setValue:@"Guanke-Release-Check" forHTTPHeaderField:@"User-Agent"];
    [request setValue:@"no-cache" forHTTPHeaderField:@"Cache-Control"];
    [request setValue:(download?@"application/octet-stream":@"application/vnd.github+json") forHTTPHeaderField:@"Accept"];
    NSURLSessionDataTask *job=[session dataTaskWithRequest:request completionHandler:^(NSData *data,NSURLResponse *response,NSError *error){
        NSInteger status=[response isKindOfClass:[NSHTTPURLResponse class]]?[(NSHTTPURLResponse *)response statusCode]:0;
        NSString *reason=error.code==NSURLErrorTimedOut?@"timeout":
            (status==429||status==403)?@"limited":(status==404&&!download)?@"missing":@"error";
        NSDictionary *result=@{@"type":reason};
        NSURL *u=response.URL,*out=nil;
        BOOL ok=!error&&[response isKindOfClass:[NSHTTPURLResponse class]]&&
            [(NSHTTPURLResponse *)response statusCode]==200&&[u.scheme isEqualToString:@"https"]&&
            !u.user&&!u.password&&(!u.port||u.port.integerValue==443);
        if(ok&&!download&&[u.host.lowercaseString isEqualToString:@"api.github.com"]&&data.length>0&&data.length<=262144){
            id item=[NSJSONSerialization JSONObjectWithData:data options:0 error:0];
            if([item isKindOfClass:[NSDictionary class]])result=@{@"type":@"metadata",@"release":item};
        }else if(ok&&download&&[@[@"github.com",@"objects.githubusercontent.com",@"release-assets.githubusercontent.com",@"github-releases.githubusercontent.com"] containsObject:u.host.lowercaseString]){
            result=@{@"type":@"verify"};
            if(data.length==(NSUInteger)size){
                unsigned char bytes[32];char hex[65];const char *digits="0123456789abcdef";
                CC_SHA256(data.bytes,(unsigned int)data.length,bytes);
                for(int i=0;i<32;i++){hex[i*2]=digits[bytes[i]>>4];hex[i*2+1]=digits[bytes[i]&15];}
                hex[64]=0;
                if([[NSString stringWithUTF8String:hex] isEqualToString:digest]){
                    NSURL *dest=[self temp:file];
                    if(dest&&[data writeToURL:dest atomically:YES]){
                        out=dest;result=@{@"type":@"ready"};
                    }else result=@{@"type":@"error"};
                }
            }
        }
        [[NSOperationQueue mainQueue] addOperationWithBlock:^{
            self.releaseBusy=NO;
            NSMutableDictionary *reply=[result mutableCopy];
            reply[@"id"]=requestID;
            [self send:@"gkRelease" args:@[reply]];
            if(out)[self share:out];
        }];
    }];
    [job resume];[session finishTasksAndInvalidate];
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
@end
@implementation GKScene
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options{
    if(![scene isKindOfClass:[UIWindowScene class]])return;
    self.window=[[UIWindow alloc]initWithWindowScene:(UIWindowScene *)scene];
    self.home=[GKHome new];self.window.rootViewController=self.home;
    [self.window makeKeyAndVisible];
}
- (void)sceneDidBecomeActive:(UIScene *)scene{[self.home resume];}
- (void)sceneWillResignActive:(UIScene *)scene{[self.home pause];}
@end
@interface GKApp:UIResponder <UIApplicationDelegate>
@end
@implementation GKApp
- (UISceneConfiguration *)application:(UIApplication *)application configurationForConnectingSceneSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options{
    UISceneConfiguration *main=[[UISceneConfiguration alloc]initWithName:@"Main" sessionRole:session.role];
    main.sceneClass=[UIWindowScene class];main.delegateClass=[GKScene class];return main;
}
- (BOOL)application:(UIApplication *)application didFinishLaunchingWithOptions:(NSDictionary *)options{return YES;}
@end
int main(int argc,char **argv){
    @autoreleasepool{return UIApplicationMain(argc,argv,nil,@"GKApp");}
}
