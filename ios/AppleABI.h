/*
 * The Windows build only needs the public declarations used below. No SDK
 * headers, runtime implementations or framework binaries are bundled. On
 * macOS the app imports UIKit/WebKit from the regular iPhoneOS SDK instead.
 */
#pragma once
typedef _Bool BOOL;
typedef long NSInteger;
typedef unsigned long NSUInteger;
typedef double CGFloat;
typedef double NSTimeInterval;
typedef struct CGPoint { CGFloat x,y; } CGPoint;
typedef struct CGSize { CGFloat width,height; } CGSize;
typedef struct CGRect { CGPoint origin; CGSize size; } CGRect;
typedef struct UIEdgeInsets { CGFloat top,left,bottom,right; } UIEdgeInsets;
static inline CGRect CGRectMake(double x,double y,double w,double h){return (CGRect){{x,y},{w,h}};}
#define CGRectZero ((CGRect){{0,0},{0,0}})
#define nil ((id)0)
#define YES ((BOOL)1)
#define NO ((BOOL)0)
#define NSUTF8StringEncoding 4
#define NSApplicationSupportDirectory 14
#define NSUserDomainMask 1
#define NSDataWritingAtomic 1
#define NSDataWritingFileProtectionCompleteUntilFirstUserAuthentication (4UL<<28)
#define WKUserScriptInjectionTimeAtDocumentStart 0
#define NSNotFound ((NSInteger)0x7fffffffffffffffL)
#define NSURLErrorCancelled -999
#define NSURLRequestReloadIgnoringLocalCacheData 1
#define UIControlEventTouchUpInside (1UL<<6)
#define UIControlStateNormal 0
#define UIUserInterfaceStyleLight 1
#define UIUserInterfaceStyleDark 2
#define NSTextAlignmentCenter 1
#define UIButtonTypeSystem 1
#define NSDirectionalRectEdgeTop 1
#define UIScrollViewContentInsetAdjustmentNever 2
#define UIBlurEffectStyleSystemMaterial 8
#define UIAlertControllerStyleAlert 1
#define UIAlertActionStyleDefault 0
#define UIAlertActionStyleCancel 1
#define WKNavigationActionPolicyCancel 0
#define WKNavigationActionPolicyAllow 1
#define WKNavigationResponsePolicyAllow 1
#define WKNavigationResponsePolicyDownload 2
#define WKNavigationResponsePolicyCancel 0
typedef NSInteger WKNavigationActionPolicy;
typedef NSInteger WKNavigationResponsePolicy;
typedef NSUInteger WKWebsiteDataType;
@class NSString,NSArray,NSDictionary,NSNumber,NSData,NSURL,NSError,NSSet,NSFileManager;
@class UIView,UIViewController,UIColor,UIImage,UIFont,UILabel,UIWindow,UIWindowScene,UIButton;
@class NSLayoutConstraint,CALayer,UIScrollView,UIVisualEffect,UIButtonConfiguration;
@class WKNavigation,WKWebViewConfiguration,WKUserContentController,WKScriptMessage,WKFrameInfo,WKDownload,WKWebsiteDataStore;
@protocol NSObject @end
__attribute__((objc_root_class))
@interface NSObject <NSObject> { Class isa; }
+ (instancetype)alloc;
+ (instancetype)new;
+ (Class)class;
- (instancetype)init;
- (BOOL)isKindOfClass:(Class)c;
- (BOOL)respondsToSelector:(SEL)s;
+ (BOOL)respondsToSelector:(SEL)s;
- (BOOL)isEqual:(id)x;
- (id)copy;
- (void)performSelector:(SEL)action withObject:(id)arg afterDelay:(NSTimeInterval)delay;
@end
extern Class NSClassFromString(NSString *);
extern NSString *NSTemporaryDirectory(void);
extern int UIApplicationMain(int,char **,NSString *,NSString *);
@interface NSString:NSObject
+ (instancetype)stringWithUTF8String:(const char *)value;
- (unsigned short)characterAtIndex:(NSUInteger)index;
+ (instancetype)stringWithFormat:(NSString *)format,... __attribute__((format(__NSString__,1,2)));
+ (instancetype)stringWithContentsOfFile:(NSString *)path encoding:(NSUInteger)e error:(NSError **)error;
- (instancetype)initWithData:(NSData *)data encoding:(NSUInteger)e;
- (BOOL)hasPrefix:(NSString *)s;
- (BOOL)hasSuffix:(NSString *)s;
- (BOOL)isEqualToString:(NSString *)s;
- (BOOL)containsString:(NSString *)s;
- (NSString *)substringFromIndex:(NSUInteger)index;
- (NSString *)stringByAppendingString:(NSString *)s;
- (NSString *)stringByAppendingPathComponent:(NSString *)s;
- (NSString *)stringByReplacingOccurrencesOfString:(NSString *)a withString:(NSString *)b;
- (NSArray *)componentsSeparatedByString:(NSString *)sep;
- (NSData *)dataUsingEncoding:(NSUInteger)enc;
- (BOOL)boolValue;
- (NSInteger)integerValue;
@property(readonly) NSUInteger length;
@property(readonly) NSString *lowercaseString,*lastPathComponent,*pathExtension;
@end
@interface NSNumber:NSObject
+ (instancetype)numberWithBool:(BOOL)b;
+ (instancetype)numberWithInteger:(NSInteger)n;
+ (instancetype)numberWithUnsignedInteger:(NSUInteger)n;
+ (instancetype)numberWithInt:(int)n;
- (BOOL)boolValue;
- (NSInteger)integerValue;
@end
@interface NSArray<__covariant ObjectType>:NSObject
+ (instancetype)array;
+ (instancetype)arrayWithObjects:(const id [])objs count:(NSUInteger)count;
- (ObjectType)objectAtIndexedSubscript:(NSUInteger)i;
- (BOOL)containsObject:(id)o;
- (NSUInteger)indexOfObject:(id)o;
@property(readonly) NSUInteger count;
@property(readonly) ObjectType firstObject;
@end
@interface NSDictionary<__covariant KeyType,__covariant ObjectType>:NSObject
+ (instancetype)dictionaryWithObjects:(const id [])objects forKeys:(const id [])keys count:(NSUInteger)count;
- (ObjectType)objectForKeyedSubscript:(KeyType)key;
@end
@interface NSMutableDictionary:NSDictionary
+ (instancetype)dictionary;
- (void)setObject:(id)obj forKeyedSubscript:(id)key;
@end
@interface NSData:NSObject
@property(readonly) const void *bytes;
- (instancetype)initWithBase64EncodedString:(NSString *)s options:(NSUInteger)o;
- (BOOL)writeToURL:(NSURL *)url atomically:(BOOL)b;
- (BOOL)writeToURL:(NSURL *)url options:(NSUInteger)mode error:(NSError **)err;
@property(readonly) NSUInteger length;
@end
@interface NSError:NSObject
@property(readonly) NSInteger code;
@property(readonly) NSString *domain;
@end
@interface NSJSONSerialization:NSObject
+ (id)JSONObjectWithData:(NSData *)d options:(NSUInteger)o error:(NSError **)err;
+ (NSData *)dataWithJSONObject:(id)o options:(NSUInteger)opts error:(NSError **)err;
+ (BOOL)isValidJSONObject:(id)o;
@end
@interface NSBundle:NSObject
- (id)objectForInfoDictionaryKey:(NSString *)key;
+ (NSBundle *)mainBundle;
@property(readonly) NSString *resourcePath;
@end
@interface NSUserDefaults:NSObject
+ (instancetype)standardUserDefaults;
- (void)setBool:(BOOL)value forKey:(NSString *)key;
- (BOOL)boolForKey:(NSString *)key;
@end
@interface NSUUID:NSObject
+ (NSUUID *)UUID;
@property(readonly) NSString *UUIDString;
@end
@interface NSFileManager:NSObject
+ (NSFileManager *)defaultManager;
- (NSArray<NSURL *> *)URLsForDirectory:(NSUInteger)directory inDomains:(NSUInteger)domain;
- (BOOL)removeItemAtURL:(NSURL *)u error:(NSError **)e;
- (BOOL)createDirectoryAtURL:(NSURL *)u withIntermediateDirectories:(BOOL)b attributes:(NSDictionary *)a error:(NSError **)e;
@end
@interface NSURL:NSObject
- (NSURL *)URLByResolvingSymlinksInPath;
+ (NSURL *)fileURLWithPath:(NSString *)path;
+ (NSURL *)URLWithString:(NSString *)str;
- (NSURL *)URLByAppendingPathComponent:(NSString *)s;
@property(readonly) NSString *absoluteString,*user,*password,*host,*scheme,*path;
@property(readonly) NSNumber *port;
@property(readonly,getter=isFileURL) BOOL fileURL;
@end
@interface NSURLRequest:NSObject
@property(readonly) NSString *HTTPMethod;
+ (instancetype)requestWithURL:(NSURL *)u cachePolicy:(NSUInteger)p timeoutInterval:(NSTimeInterval)t;
@property(readonly) NSURL *URL;
@end
@interface NSURLResponse:NSObject
@property(readonly) NSURL *URL;
@property(readonly) NSString *suggestedFilename;
@end
@interface NSOperationQueue:NSObject
+ (instancetype)mainQueue;
- (void)addOperationWithBlock:(void (^)(void))block;
@end
@interface NSURLSessionConfiguration:NSObject
+ (instancetype)ephemeralSessionConfiguration;
@property NSTimeInterval timeoutIntervalForRequest,timeoutIntervalForResource;
@property BOOL HTTPShouldSetCookies;
@end
@interface NSURLSessionDataTask:NSObject
- (void)resume;
@end
@interface NSURLSession:NSObject
+ (instancetype)sessionWithConfiguration:(NSURLSessionConfiguration *)configuration;
- (NSURLSessionDataTask *)dataTaskWithURL:(NSURL *)url completionHandler:(void (^)(NSData *,NSURLResponse *,NSError *))block;
- (void)finishTasksAndInvalidate;
@end
extern unsigned char *CC_SHA256(const void *,unsigned int,unsigned char *);
@interface NSHTTPURLResponse:NSURLResponse
@property(readonly) NSInteger statusCode;
@end
@interface UIResponder:NSObject @end
@protocol UIApplicationDelegate <NSObject> @end
@protocol UIWindowSceneDelegate <NSObject> @end
@interface UIApplication:UIResponder
+ (UIApplication *)sharedApplication;
- (void)openURL:(NSURL *)u options:(NSDictionary *)opt completionHandler:(void (^)(BOOL))completion;
@end
@interface UIScene:UIResponder @end
@interface UIWindowScene:UIScene @end
@interface UISceneSession:NSObject
@property(readonly) NSString *role;
@end
@interface UISceneConfiguration:NSObject
- (instancetype)initWithName:(NSString *)name sessionRole:(NSString *)role;
@property Class sceneClass,delegateClass;
@end
@interface UISceneConnectionOptions:NSObject @end
@interface CALayer:NSObject
@property CGFloat cornerRadius;
@end
@interface UIView:UIResponder
- (instancetype)initWithFrame:(CGRect)frame;
@property CGRect frame;
@property(readonly) CGRect bounds;
@property(readonly) UIEdgeInsets safeAreaInsets;
@property(readonly) CALayer *layer;
@property(readonly) NSArray<UIView *> *subviews;
@property(strong) UIColor *backgroundColor,*tintColor;
@property NSInteger tag,overrideUserInterfaceStyle;
@property CGFloat alpha;
@property BOOL clipsToBounds,accessibilityElementsHidden;
@property(getter=isHidden) BOOL hidden;
@property(getter=isUserInteractionEnabled) BOOL userInteractionEnabled;
@property(copy) NSString *accessibilityLabel;
- (void)addSubview:(UIView *)v;
- (void)insertSubview:(UIView *)v belowSubview:(UIView *)other;
- (void)bringSubviewToFront:(UIView *)v;
- (void)sendSubviewToBack:(UIView *)v;
- (void)removeFromSuperview;
- (void)setNeedsLayout;
- (BOOL)endEditing:(BOOL)force;
+ (void)animateWithDuration:(NSTimeInterval)d animations:(void (^)(void))animations;
+ (void)animateWithDuration:(NSTimeInterval)d delay:(NSTimeInterval)delay usingSpringWithDamping:(CGFloat)damping initialSpringVelocity:(CGFloat)v options:(NSUInteger)o animations:(void (^)(void))animation completion:(void (^)(BOOL))completion;
@end
@interface UIWindow:UIView
- (instancetype)initWithWindowScene:(UIWindowScene *)s;
@property(strong) UIViewController *rootViewController;
- (void)makeKeyAndVisible;
@end
@interface UIPopoverPresentationController:NSObject
@property(weak) UIView *sourceView;
@property CGRect sourceRect;
@end
@interface UIViewController:UIResponder
@property(strong) UIView *view;
@property(readonly) UIViewController *presentedViewController;
@property(readonly) UIPopoverPresentationController *popoverPresentationController;
- (void)viewDidLoad;
- (void)viewDidAppear:(BOOL)animated;
- (void)viewDidLayoutSubviews;
- (void)presentViewController:(UIViewController *)controller animated:(BOOL)b completion:(void (^)(void))block;
@end
@interface UILabel:UIView
@property(copy) NSString *text;
@property NSInteger numberOfLines,textAlignment;
@property(strong) UIFont *font;
@property(strong) UIColor *textColor;
@end
@interface UIColor:NSObject
+ (UIColor *)systemBackgroundColor;
+ (UIColor *)secondarySystemBackgroundColor;
+ (UIColor *)labelColor;
+ (UIColor *)secondaryLabelColor;
+ (UIColor *)systemBlueColor;
+ (UIColor *)clearColor;
- (UIColor *)colorWithAlphaComponent:(CGFloat)alpha;
@end
@interface UIFont:NSObject
+ (UIFont *)systemFontOfSize:(CGFloat)size;
+ (UIFont *)boldSystemFontOfSize:(CGFloat)size;
@end
@interface UIImageSymbolConfiguration:NSObject
+ (instancetype)configurationWithPointSize:(CGFloat)size weight:(NSInteger)weight;
@end
@interface UIImage:NSObject
+ (instancetype)systemImageNamed:(NSString *)n;
+ (instancetype)systemImageNamed:(NSString *)n withConfiguration:(id)c;
@end
@interface UIControl:UIView
- (void)addTarget:(id)t action:(SEL)a forControlEvents:(NSUInteger)events;
@end
@interface UIButtonConfiguration:NSObject
+ (instancetype)plainButtonConfiguration;
@property(strong) UIImage *image;
@property(copy) NSString *title;
@property CGFloat imagePadding;
@property NSUInteger imagePlacement;
@property(strong) UIColor *baseForegroundColor;
@end
@interface UIButton:UIControl
+ (instancetype)buttonWithType:(NSInteger)type;
@property UIEdgeInsets imageEdgeInsets;
@property(copy) UIButtonConfiguration *configuration;
@property(readonly) UILabel *titleLabel;
- (void)setTitle:(NSString *)name forState:(NSUInteger)s;
- (void)setTitleColor:(UIColor *)color forState:(NSUInteger)s;
- (void)setImage:(UIImage *)image forState:(NSUInteger)s;
@end
@interface UIVisualEffect:NSObject @end
@interface UIBlurEffect:UIVisualEffect
+ (instancetype)effectWithStyle:(NSInteger)style;
@end
@interface UIVisualEffectView:UIView
- (instancetype)initWithEffect:(UIVisualEffect *)e;
@property(readonly) UIView *contentView;
@end
@interface UIScrollView:UIView
@property NSInteger contentInsetAdjustmentBehavior;
@property BOOL bounces;
@end
@interface UIActivityViewController:UIViewController
- (instancetype)initWithActivityItems:(NSArray *)items applicationActivities:(NSArray *)activities;
@property(copy) void (^completionWithItemsHandler)(NSString *,BOOL,NSArray *,NSError *);
@end
@interface UIAlertAction:NSObject
+ (instancetype)actionWithTitle:(NSString *)name style:(NSInteger)style handler:(void (^)(UIAlertAction *))handler;
@end
@interface UIAlertController:UIViewController
+ (instancetype)alertControllerWithTitle:(NSString *)title message:(NSString *)msg preferredStyle:(NSInteger)style;
- (void)addAction:(UIAlertAction *)a;
@end
@protocol WKScriptMessageHandler <NSObject>
- (void)userContentController:(WKUserContentController *)c didReceiveScriptMessage:(WKScriptMessage *)m;
@end
@protocol WKUIDelegate <NSObject> @end
@protocol WKNavigationDelegate <NSObject> @end
@protocol WKDownloadDelegate <NSObject> @end
@interface WKFrameInfo:NSObject
@property(readonly,getter=isMainFrame) BOOL mainFrame;
@property(readonly) NSURLRequest *request;
@end
@interface WKNavigationAction:NSObject
@property(readonly) NSURLRequest *request;
@property(readonly) WKFrameInfo *targetFrame;
@end
@interface WKNavigationResponse:NSObject
@property(readonly,getter=isForMainFrame) BOOL forMainFrame;
@property(readonly) NSURLResponse *response;
@property(readonly) BOOL canShowMIMEType;
@end
@interface WKWebsiteDataRecord:NSObject
@property(readonly) NSString *displayName;
@end
@interface WKWebsiteDataStore:NSObject
+ (instancetype)defaultDataStore;
+ (NSSet *)allWebsiteDataTypes;
- (void)fetchDataRecordsOfTypes:(NSSet *)types completionHandler:(void (^)(NSArray<WKWebsiteDataRecord *> *))handler;
- (void)removeDataOfTypes:(NSSet *)types forDataRecords:(NSArray *)records completionHandler:(void (^)(void))handler;
@end
@interface WKUserScript:NSObject
- (instancetype)initWithSource:(NSString *)src injectionTime:(NSInteger)time forMainFrameOnly:(BOOL)top;
@end
@interface WKUserContentController:NSObject
- (void)addUserScript:(WKUserScript *)script;
- (void)removeAllUserScripts;
- (void)addScriptMessageHandler:(id<WKScriptMessageHandler>)handler name:(NSString *)name;
@end
@interface WKWebViewConfiguration:NSObject
@property(strong) WKWebsiteDataStore *websiteDataStore;
@property(strong) WKUserContentController *userContentController;
@end
@interface WKWebView:UIView
- (instancetype)initWithFrame:(CGRect)frame configuration:(WKWebViewConfiguration *)config;
- (WKNavigation *)loadFileURL:(NSURL *)u allowingReadAccessToURL:(NSURL *)root;
- (WKNavigation *)loadRequest:(NSURLRequest *)req;
- (void)evaluateJavaScript:(NSString *)script completionHandler:(void (^)(id,NSError *))handler;
- (WKNavigation *)goBack;
- (WKNavigation *)reload;
- (void)stopLoading;
@property(weak) id<WKNavigationDelegate> navigationDelegate;
@property(weak) id<WKUIDelegate> UIDelegate;
@property BOOL allowsBackForwardNavigationGestures;
@property(readonly) UIScrollView *scrollView;
@property(readonly) NSURL *URL;
@property(readonly) BOOL canGoBack;
@property(readonly,getter=isLoading) BOOL loading;
@end
@interface WKScriptMessage:NSObject
@property(readonly) id body;
@property(readonly) NSString *name;
@property(readonly) WKFrameInfo *frameInfo;
@property(readonly) WKWebView *webView;
@end
@interface WKDownload:NSObject
@property(weak) id<WKDownloadDelegate> delegate;
@end
