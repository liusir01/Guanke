// Only the local model can submit typed commands. Public calendar downloads
// use dedicated ephemeral sessions with fixed paths and no school cookies.
#import <UserNotifications/UserNotifications.h>

typedef void (^GKPlannerReply)(NSDictionary *);

@interface GKPublicYear : NSObject <NSURLSessionDataDelegate>
@property(nonatomic,copy) GKPlannerReply result;
@property(nonatomic,strong) NSMutableData *bytes;
@property(nonatomic,copy) NSURL *requested;
@property NSInteger year,ticket,attempt;
@end
@implementation GKPublicYear
- (void)fetch {
    NSString *base=self.attempt==0?@"https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master/":@"https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/";
    self.requested=[NSURL URLWithString:[NSString stringWithFormat:@"%@%ld.json",base,(long)self.year]];
    self.bytes=[NSMutableData data];
    NSURLSessionConfiguration *cfg=[NSURLSessionConfiguration ephemeralSessionConfiguration];
    cfg.HTTPCookieStorage=nil;cfg.HTTPShouldSetCookies=NO;cfg.URLCache=nil;cfg.URLCredentialStorage=nil;
    cfg.timeoutIntervalForRequest=7;cfg.timeoutIntervalForResource=11;
    NSURLSession *session=[NSURLSession sessionWithConfiguration:cfg delegate:self delegateQueue:nil];
    [[session dataTaskWithURL:self.requested] resume];
    [session finishTasksAndInvalidate];
}
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task willPerformHTTPRedirection:(NSHTTPURLResponse *)response newRequest:(NSURLRequest *)request completionHandler:(void (^)(NSURLRequest *))completion {
    completion(nil);
}
- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task didReceiveResponse:(NSURLResponse *)response completionHandler:(void (^)(NSURLSessionResponseDisposition))completion {
    BOOL ok=[response isKindOfClass:NSHTTPURLResponse.class]&&((NSHTTPURLResponse *)response).statusCode==200&&
            [response.URL isEqual:self.requested]&&response.expectedContentLength<=49152;
    completion(ok?NSURLSessionResponseAllow:NSURLSessionResponseCancel);
}
- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task didReceiveData:(NSData *)data {
    if(self.bytes.length+data.length>49152){[task cancel];return;}
    [self.bytes appendData:data];
}
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task didCompleteWithError:(NSError *)error {
    id data=(!error&&self.bytes.length)?[NSJSONSerialization JSONObjectWithData:self.bytes options:0 error:nil]:nil;
    if(![data isKindOfClass:NSDictionary.class]||![data[@"year"] isEqual:@(self.year)]||![data[@"days"] isKindOfClass:NSArray.class]){
        if(!self.attempt){self.attempt=1;[self fetch];return;}
        data=@{};
    }
    self.result(@{@"type":@"holidays",@"year":@(self.year),@"ticket":@(self.ticket),@"data":data});
}
@end

@interface GKPlannerService : NSObject
@property(nonatomic,copy) GKPlannerReply reply;
@property(nonatomic,strong) NSDictionary *queued;
@property BOOL writing;
@end

@implementation GKPlannerService
- (void)permissions:(BOOL)requested {
    UNUserNotificationCenter *center=UNUserNotificationCenter.currentNotificationCenter;
    [center getNotificationSettingsWithCompletionHandler:^(UNNotificationSettings *s){
        BOOL enabled=s.authorizationStatus==UNAuthorizationStatusAuthorized||s.authorizationStatus==UNAuthorizationStatusProvisional||
                       s.authorizationStatus==UNAuthorizationStatusEphemeral;
        self.reply(@{@"type":@"permission",@"enabled":@(enabled),@"precise":@YES,@"request":@(requested),
                     @"denied":@(s.authorizationStatus==UNAuthorizationStatusDenied)});
    }];
}
+ (UNNotificationRequest *)lesson:(NSDictionary *)row now:(NSTimeInterval)now {
    if(![row isKindOfClass:NSDictionary.class]||![row[@"at"] isKindOfClass:NSNumber.class])return nil;
    long long at=[row[@"at"] longLongValue];
    NSString *name=str(row[@"title"]),*body=str(row[@"body"]);
    if(at<=now*1000||at>now*1000+3660.0*86400000||!name.length||name.length>180||body.length>336)return nil;
    UNMutableNotificationContent *c=[UNMutableNotificationContent new];
    c.title=name;c.body=body;c.sound=UNNotificationSound.defaultSound;c.threadIdentifier=@"guanke.courses";
    NSDate *date=[NSDate dateWithTimeIntervalSince1970:at/1000.0];
    NSCalendar *calendar=[[NSCalendar alloc] initWithCalendarIdentifier:NSCalendarIdentifierGregorian];
    calendar.timeZone=[NSTimeZone timeZoneForSecondsFromGMT:0];
    NSDateComponents *parts=[calendar components:(NSCalendarUnitYear|NSCalendarUnitMonth|NSCalendarUnitDay|NSCalendarUnitHour|NSCalendarUnitMinute|NSCalendarUnitSecond) fromDate:date];
    parts.timeZone=calendar.timeZone;
    UNCalendarNotificationTrigger *trigger=[UNCalendarNotificationTrigger triggerWithDateMatchingComponents:parts repeats:NO];
    if(!trigger.nextTriggerDate)return nil;
    return [UNNotificationRequest requestWithIdentifier:[NSString stringWithFormat:@"guanke.class.%lld",at] content:c trigger:trigger];
}
- (void)drain {
    if(self.writing||!self.queued)return;
    self.writing=YES;
    NSDictionary *command=self.queued;self.queued=nil;
    NSNumber *ticket=@([command[@"id"] integerValue]);
    NSArray *rows=[str(command[@"op"]) isEqualToString:@"cancel"]?@[]:command[@"rows"];
    UNUserNotificationCenter *center=UNUserNotificationCenter.currentNotificationCenter;
    [center getPendingNotificationRequestsWithCompletionHandler:^(NSArray<UNNotificationRequest *> *pending){
        NSMutableDictionary *existing=[NSMutableDictionary dictionary];
        for(UNNotificationRequest *it in pending)if([it.identifier hasPrefix:@"guanke.class."])existing[it.identifier]=it;
        NSMutableArray *changes=[NSMutableArray array];
        NSTimeInterval now=NSDate.date.timeIntervalSince1970;
        NSInteger count=0;long long next=0;
        for(NSDictionary *row in rows){
            if(count==60)break;
            UNNotificationRequest *request=[GKPlannerService lesson:row now:now];
            if(!request)continue;
            count++;
            if(!next)next=[row[@"at"] longLongValue];
            UNNotificationRequest *current=existing[request.identifier];
            if(!current||![current.content.title isEqual:request.content.title]||
               ![current.content.body isEqual:request.content.body])[changes addObject:request];
            [existing removeObjectForKey:request.identifier];
        }
        if(existing.count)[center removePendingNotificationRequestsWithIdentifiers:existing.allKeys];
        dispatch_group_t group=dispatch_group_create();
        __block NSInteger failed=0;
        for(UNNotificationRequest *request in changes){
            dispatch_group_enter(group);
            [center addNotificationRequest:request withCompletionHandler:^(NSError *error){
                dispatch_async(dispatch_get_main_queue(),^{
                    if(error)failed++;
                    dispatch_group_leave(group);
                });
            }];
        }
        dispatch_group_notify(group,dispatch_get_main_queue(),^{
            self.reply(@{@"type":@"scheduled",@"id":ticket,@"count":@(count-failed),@"next":@(next),@"error":@(failed!=0)});
            self.writing=NO;
            [self drain];
        });
    }];
}
- (void)command:(NSString *)string {
    if(!string.length||string.length>120000)return;
    id packet=[NSJSONSerialization JSONObjectWithData:[string dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
    if(![packet isKindOfClass:NSDictionary.class])return;
    NSString *op=str(packet[@"op"]);
    if([op isEqualToString:@"holidays"]){
        if(![packet[@"year"] isKindOfClass:NSNumber.class]||![packet[@"ticket"] isKindOfClass:NSNumber.class])return;
        NSInteger year=[packet[@"year"] integerValue];if(year<2010||year>2099)return;
        GKPublicYear *client=[GKPublicYear new];client.year=year;client.ticket=[packet[@"ticket"] integerValue];client.result=self.reply;[client fetch];
        return;
    }
    UNUserNotificationCenter *center=UNUserNotificationCenter.currentNotificationCenter;
    if([op isEqualToString:@"status"]){[self permissions:NO];return;}
    if([op isEqualToString:@"request"]){
        [center requestAuthorizationWithOptions:(UNAuthorizationOptionAlert|UNAuthorizationOptionSound) completionHandler:^(BOOL granted,NSError *error){[self permissions:YES];}];
    }else if([op isEqualToString:@"settings"]){
        [UIApplication.sharedApplication openURL:[NSURL URLWithString:UIApplicationOpenNotificationSettingsURLString] options:@{} completionHandler:nil];
    }else if([op isEqualToString:@"preview"]){
        UNMutableNotificationContent *content=[UNMutableNotificationContent new];
        content.title=@"i莞大 · 测试提醒";content.body=@"可以收到本机通知。这条通知不会修改课表。";content.sound=UNNotificationSound.defaultSound;
        UNNotificationRequest *request=[UNNotificationRequest requestWithIdentifier:@"guanke.preview" content:content trigger:nil];
        [center addNotificationRequest:request withCompletionHandler:^(NSError *error){self.reply(@{@"type":@"preview",@"ok":@(error==nil)});}];
    }else if([op isEqualToString:@"cancel"]||[op isEqualToString:@"replace"]){
        if(![packet[@"id"] isKindOfClass:NSNumber.class])return;
        if([op isEqualToString:@"replace"]&&(![packet[@"rows"] isKindOfClass:NSArray.class]||[packet[@"rows"] count]>60))return;
        self.queued=packet;
        [self drain];
    }
}
@end
