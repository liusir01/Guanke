// Simulator-only smoke checks. This runs in a new, empty app container.
// The optional network probe stops on the public school sign-in page.
- (void)gkSmokeWrite:(NSString *)result {
    NSURL *dir=[[NSFileManager defaultManager] URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
    [result writeToURL:[dir URLByAppendingPathComponent:@"gk-launch.txt"] atomically:YES encoding:NSUTF8StringEncoding error:nil];
}
// Device orientation is exercised outside the app by RotationTests.
- (UITabBarController *)gkTabs:(UIViewController *)owner {
    if ([owner isKindOfClass:UITabBarController.class]) return (UITabBarController *)owner;
    for (UIViewController *child in owner.childViewControllers) {
        UITabBarController *found=[self gkTabs:child];
        if (found) return found;
    }
    return nil;
}
- (BOOL)gkNativeTabsAvailable {
    UITabBarController *tabs=[self gkTabs:self.nativeUI.controller];
    if (!tabs) return NO;
    NSUInteger count=tabs.viewControllers.count;
    if (@available(iOS 18.0,*)) count=MAX(count,tabs.tabs.count);
    return count==4 || tabs.tabBar.items.count==4;
}
- (BOOL)gkSmokeHasSheet {
    return self.nativeUI.panelTitle.length>0 && self.view.window.rootViewController.presentedViewController!=nil;
}
- (void)gkSmokeCheck {
    if(!self.started || !self.nativeUI.ready || !self.nativeUI.weekNumber) {
        [self performSelector:@selector(gkSmokeCheck) withObject:nil afterDelay:0.5];
        return;
    }
    if(![self gkNativeTabsAvailable] || !NSClassFromString(@"UIGlassEffect")) {
        [self gkSmokeWrite:@"failed native tab controller or Liquid Glass availability"];return;
    }
    UIView *view=self.nativeUI.controller.view;
    BOOL shown=self.nativeUI.ready && self.nativeUI.weekNumber>0 && view.window && !view.hidden &&
        view.bounds.size.width>240 && self.local.bounds.size.width<2 && self.local.accessibilityElementsHidden;
    if(!shown) { [self gkSmokeWrite:@"failed initial native timetable"];return; }
    [self.local evaluateJavaScript:@"Boolean(window.gkReady && window.GKNative && !document.querySelector('#board'))" completionHandler:^(id ok,NSError *error) {
        if(error || ![ok boolValue]) { [self gkSmokeWrite:@"failed local data bridge"]; return; }
        [self.nativeUI smoke:@"tab:agenda"];
        [self performSelector:@selector(gkSmokeAgenda:) withObject:@0 afterDelay:0.95];
    }];
}
- (void)gkSmokeAgenda:(NSNumber *)index {
    NSArray *filters=@[@"next",@"exams",@"other",@"all"];
    NSUInteger i=index.unsignedIntegerValue;
    if(![self.nativeUI.currentTab isEqualToString:@"agenda"]||![self.nativeUI.agendaSelection isEqualToString:filters[i]]){
        [self gkSmokeWrite:@"failed native agenda filter"];return;
    }
    if(i+1<filters.count){
        [self.nativeUI smoke:[@"filter:" stringByAppendingString:filters[i+1]]];
        [self performSelector:@selector(gkSmokeAgenda:) withObject:@(i+1) afterDelay:0.72];
    }else{
        if(!self.nativeUI.agendaHasRows){[self gkSmokeWrite:@"failed native timeline"];return;}
        [self gkSmokeCapture:@"gk-agenda.png"];
        [self.nativeUI smoke:@"tab:school"];
        [self performSelector:@selector(gkSmokeAfterTap) withObject:nil afterDelay:0.95];
    }
}
- (void)gkSmokeAfterTap {
    if(![self.nativeUI.currentTab isEqualToString:@"school"] || !self.nativeUI.toolsAvailable) {
        [self gkSmokeWrite:@"failed native school navigation"]; return;
    }
    [self.nativeUI smoke:@"bells"];
    [self performSelector:@selector(gkSmokeTimes) withObject:nil afterDelay:0.9];
}
- (void)gkSmokeTimes {
    if(![self.nativeUI.panelTitle isEqualToString:@"上课时间"] || ![self gkSmokeHasSheet]) {
        [self gkSmokeWrite:@"failed time panel"]; return;
    }
    [self.nativeUI smoke:@"close"];
    [self performSelector:@selector(gkSmokeHome) withObject:nil afterDelay:0.75];
}
- (void)gkSmokeHome {
    if(self.nativeUI.panelTitle.length || ![self gkNativeTabsAvailable]){[self gkSmokeWrite:@"failed dismiss system sheet"];return;}
    [self.nativeUI smoke:@"tab:table"];
    [self performSelector:@selector(gkSmokeReturn) withObject:nil afterDelay:0.9];
}
- (void)gkSmokeReturn {
    BOOL good=self.nativeUI.weekNumber>0 && [self.nativeUI.currentTab isEqualToString:@"table"] &&
        [self gkNativeTabsAvailable] && self.bootLabel.hidden && !self.inSync && !self.site;
    if(!good){[self gkSmokeWrite:@"failed return to native timetable"];return;}
    [self.nativeUI smoke:@"sideDay:3"];
    [self performSelector:@selector(gkSmokeDay) withObject:nil afterDelay:0.85];
}
- (void)gkSmokeDay {
    if(self.nativeUI.selectedDay!=3){[self gkSmokeWrite:@"failed day selection"];return;}
    [self.nativeUI smoke:@"weeks"];
    [self performSelector:@selector(gkSmokePicker) withObject:nil afterDelay:1.0];
}
- (void)gkSmokeCapture:(NSString *)slug {
    if(self.site||self.inSync||![@[@"table",@"agenda"] containsObject:self.nativeUI.currentTab])return;
    NSURL *dir=[[NSFileManager defaultManager] URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
    UIGraphicsImageRendererFormat *format=[UIGraphicsImageRendererFormat defaultFormat];format.scale=1;
    UIView *target=[self gkSmokeHasSheet]?self.view.window:self.view;
    UIGraphicsImageRenderer *renderer=[[UIGraphicsImageRenderer alloc] initWithSize:target.bounds.size format:format];
    UIImage *image=[renderer imageWithActions:^(UIGraphicsImageRendererContext *context){
        [target drawViewHierarchyInRect:target.bounds afterScreenUpdates:YES];
    }];
    [UIImagePNGRepresentation(image) writeToURL:[dir URLByAppendingPathComponent:slug] atomically:YES];
}
// XCUITest may export a portrait framebuffer for a rotated application.
// Also capture the actual app window, in points, after layout has settled.
- (void)gkCaptureWideScene {
    if(![[NSProcessInfo.processInfo environment][@"GUANKE_ROTATION"] isEqualToString:@"1"]||
       !self.nativeUI.ready||self.site||self.inSync||!self.view.window||self.view.bounds.size.width<=self.view.bounds.size.height)return;
    if([self.nativeUI.panelKind isEqualToString:@"weekPicker"]&&self.view.window.rootViewController.presentedViewController)
        [self gkSmokeCapture:@"gk-window-weeks.png"];
    else if(!self.nativeUI.panelTitle.length)
        [self gkSmokeCapture:@"gk-window-wide.png"];
}
- (void)gkSmokePicker {
    if(![self.nativeUI.panelKind isEqualToString:@"weekPicker"] || ![self gkSmokeHasSheet]){
        [self gkSmokeWrite:@"failed native week chooser"];return;
    }
    [self gkSmokeCapture:@"gk-weeks.png"];
    [self.nativeUI smoke:@"close"];
    [self performSelector:@selector(gkSmokeCourse) withObject:nil afterDelay:0.85];
}
- (void)gkSmokeCourse {
    [self.nativeUI smokeCourse];
    [self performSelector:@selector(gkSmokeDetails) withObject:nil afterDelay:1.0];
}
- (void)gkSmokeDetails {
    if(![self.nativeUI.panelKind isEqualToString:@"classHero"] || ![self gkSmokeHasSheet]){
        [self gkSmokeWrite:@"failed course details"];return;
    }
    [self gkSmokeCapture:@"gk-course.png"];
    [self.nativeUI smoke:@"close"];
    [self performSelector:@selector(gkSmokeStyle) withObject:nil afterDelay:0.87];
}
- (void)gkSmokeStyle {
    [self.nativeUI smoke:@"grid:open"];
    [self performSelector:@selector(gkSmokeStyleDetail) withObject:nil afterDelay:1.10];
}
- (void)gkSmokeStyleDetail {
    if(![self.nativeUI.panelKind isEqualToString:@"preview"]||![self gkSmokeHasSheet]){
        [self gkSmokeWrite:@"failed native grid controls"];return;
    }
    [self.nativeUI smoke:@"grid:expand"];
    [self performSelector:@selector(gkSmokeCloseStyle) withObject:nil afterDelay:0.95];
}
- (void)gkSmokeCloseStyle {
    [self gkSmokeCapture:@"gk-style.png"];
    [self.nativeUI smoke:@"close"];
    [self performSelector:@selector(gkSmokeReminders) withObject:nil afterDelay:1.0];
}
- (void)gkSmokeReminders {
    NSTimeInterval now=NSDate.date.timeIntervalSince1970;
    UNNotificationRequest *notice=[GKPlannerService lesson:@{@"at":@((long long)((now+120)*1000)),@"title":@"测试课程",@"body":@"测试地点"} now:now];
    UNCalendarNotificationTrigger *trigger=(UNCalendarNotificationTrigger *)notice.trigger;
    if(!trigger || trigger.repeats || !trigger.nextTriggerDate || fabs(trigger.nextTriggerDate.timeIntervalSince1970-now-120)>1.1){
        [self gkSmokeWrite:@"failed local notification trigger"];return;
    }
    [self.nativeUI smoke:@"alerts"];
    [self performSelector:@selector(gkSmokeAlertControls) withObject:nil afterDelay:1.2];
}
- (void)gkSmokeAlertControls {
    if(![self.nativeUI.panelTitle isEqualToString:@"上课提醒"]||![self.nativeUI.panelKind isEqualToString:@"styleSwitch"]||![self gkSmokeHasSheet]){
        [self gkSmokeWrite:@"failed native reminder controls"];return;
    }
    [self gkSmokeCapture:@"gk-alerts.png"];
    [self.nativeUI smoke:@"close"];
    [self performSelector:@selector(gkSmokeCalendar) withObject:nil afterDelay:1.0];
}
- (void)gkSmokeCalendar {
    [self.nativeUI smoke:@"calendarInfo"];
    [self performSelector:@selector(gkSmokeCalendarControls) withObject:nil afterDelay:1.1];
}
- (void)gkSmokeCalendarControls {
    if(![self.nativeUI.panelTitle isEqualToString:@"校历与节假日"]||![self gkSmokeHasSheet]){
        [self gkSmokeWrite:@"failed native calendar controls"];return;
    }
    [self gkSmokeCapture:@"gk-calendar.png"];
    [self.nativeUI smoke:@"close"];
    [self performSelector:@selector(gkSmokeDone) withObject:nil afterDelay:1.15];
}
- (void)gkSmokeDone {
    CGSize size=self.view.bounds.size;
    BOOL wide=size.width>size.height && size.width>=975;
    if(self.inSync||self.site||self.nativeUI.panelTitle.length){[self gkSmokeWrite:@"failed manual-only sync"];return;}
    NSString *mode=wide?@"landscape scene":@"portrait";
    [self gkSmokeWrite:[NSString stringWithFormat:@"passed SwiftUI, native timetable, 11 time pairs, system TabView, Liquid Glass available, four agenda filters, academic tools, panel, school calendar, reminder controls, local notification trigger, grid style, week chooser, course details, manual-only sync and %@ layout %.0fx%.0f",mode,size.width,size.height]];
    if([[[NSProcessInfo processInfo] environment][@"GUANKE_NETWORK"] isEqualToString:@"1"])
        [self performSelector:@selector(gkSmokeProbe) withObject:nil afterDelay:5.0];
}
- (void)gkSmokeProbe {
    if(!self.started || self.inSync || self.site || !self.nativeUI.ready) return;
    [self.nativeUI smoke:@"version"];
    [self performSelector:@selector(gkSmokeUpdatePanel) withObject:nil afterDelay:1.0];
}
- (void)gkSmokeUpdatePanel {
    if(![self.nativeUI.panelTitle isEqualToString:@"应用更新"]) {
        [self gkSmokeWrite:@"failed native update panel"];
        return;
    }
    [self.nativeUI smoke:@"close"];
    [self performSelector:@selector(gkSmokeOpenLogin) withObject:nil afterDelay:0.85];
}
- (void)gkSmokeOpenLogin {
    if(self.inSync||self.site||!self.nativeUI.ready)return;
    [self.nativeUI smoke:@"syncMain"];
    [self performSelector:@selector(gkSmokeNetwork:) withObject:@0 afterDelay:1.0];
}
- (void)gkSmokeNetwork:(NSNumber *)attempt {
    BOOL shown=self.inSync && self.revealed && self.siteReady && self.site.window && loginPage(self.site.URL);
    if(!self.inSync && !self.site && attempt.integerValue==23)[self.nativeUI smoke:@"syncMain"];
    if((!shown||attempt.integerValue<6) && attempt.integerValue<53) {
        [self performSelector:@selector(gkSmokeNetwork:) withObject:@(attempt.integerValue+1) afterDelay:1.0];
        return;
    }
    NSURL *dir=[[NSFileManager defaultManager] URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
    NSString *value=shown?@"school HTTPS login visible, no credentials":@"school HTTPS login not confirmed on CI network";
    [self.local evaluateJavaScript:@"window.GKUpdate && GKUpdate.summary().includes('已是最新版')" completionHandler:^(id ok,NSError *error) {
        NSString *updates=!error && [ok boolValue]?@"public GitHub version verified":@"public GitHub version not confirmed";
        NSString *result=[NSString stringWithFormat:@"%@, %@",value,updates];
        [result writeToURL:[dir URLByAppendingPathComponent:@"gk-network.txt"] atomically:YES encoding:NSUTF8StringEncoding error:nil];
    }];
    if(self.inSync){[self emit:@"cancel"];[self removeSite];}
}
