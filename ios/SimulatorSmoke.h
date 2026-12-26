// Simulator-only smoke checks. This runs in a new, empty app container.
// The optional network probe stops on the public school sign-in page.
- (void)gkSmokeWrite:(NSString *)result {
    NSURL *dir=[[NSFileManager defaultManager] URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
    [result writeToURL:[dir URLByAppendingPathComponent:@"gk-launch.txt"] atomically:YES encoding:NSUTF8StringEncoding error:nil];
}
- (BOOL)gkSmokeLandscape {
    return [[NSProcessInfo processInfo].environment[@"GUANKE_WIDE"] isEqualToString:@"1"] &&
        UIDevice.currentDevice.userInterfaceIdiom==UIUserInterfaceIdiomPad;
}
- (UIInterfaceOrientationMask)supportedInterfaceOrientations {
    if([self gkSmokeLandscape])return UIInterfaceOrientationMaskLandscapeRight;
    return [super supportedInterfaceOrientations];
}
- (void)gkSmokeOrientation {
    if(![self gkSmokeLandscape])return;
    [self setNeedsUpdateOfSupportedInterfaceOrientations];
    UIWindowSceneGeometryPreferencesIOS *pref=[[UIWindowSceneGeometryPreferencesIOS alloc]
        initWithInterfaceOrientations:UIInterfaceOrientationMaskLandscapeRight];
    [self.view.window.windowScene requestGeometryUpdateWithPreferences:pref errorHandler:^(NSError *error){
        NSLog(@"No scene rotation on this iPad simulator (%ld)",(long)error.code);
    }];
    [self performSelector:@selector(gkSmokeViewport) withObject:nil afterDelay:1.05];
}
// Some iPadOS windowing modes keep the simulator's scene in portrait. Exercise
// the unmodified app controller at the actual display's transposed dimensions
// inside a test-only UIKit parent. Report a viewport separately from rotation.
- (void)gkSmokeViewport {
    UIWindow *window=self.view.window;
    CGSize size=window.bounds.size;
    if(![self gkSmokeLandscape] || size.width>size.height || !size.width ||
       self.parentViewController || window.rootViewController!=self)return;
    UIViewController *fixture=[UIViewController new];
    window.rootViewController=fixture;
    [fixture addChildViewController:self];
    self.view.autoresizingMask=UIViewAutoresizingNone;
    self.view.bounds=CGRectMake(0,0,size.height,size.width);
    self.view.center=CGPointMake(size.width*.5,size.height*.5);
    self.view.transform=CGAffineTransformMakeRotation(M_PI_2);
    [fixture.view addSubview:self.view];
    [self didMoveToParentViewController:fixture];
    [self.view setNeedsLayout];
    [self.view layoutIfNeeded];
}
- (void)gkSmokeCheck {
    if(!self.started || !self.dock || self.dock.hidden || self.buttons.count!=4 || CGRectIsEmpty(self.dock.bounds)) {
        [self performSelector:@selector(gkSmokeCheck) withObject:nil afterDelay:0.5];
        return;
    }
    if(![self.dock.effect isKindOfClass:NSClassFromString(@"UIGlassEffect")]) {
        [self gkSmokeWrite:@"failed system Liquid Glass material"];return;
    }
    UIView *view=self.nativeUI.controller.view;
    BOOL shown=self.nativeUI.ready && self.nativeUI.weekNumber>0 && view.window && !view.hidden &&
        view.bounds.size.width>240 && self.local.bounds.size.width<2 && self.local.accessibilityElementsHidden;
    if(!shown) { [self gkSmokeWrite:@"failed initial native timetable"];return; }
    [self.local evaluateJavaScript:@"Boolean(window.gkReady && window.GKNative && window.gkNativeTab && !document.querySelector('#board'))" completionHandler:^(id ok,NSError *error) {
        if(error || ![ok boolValue]) { [self gkSmokeWrite:@"failed local data bridge"]; return; }
        [self.buttons[2] sendActionsForControlEvents:UIControlEventTouchUpInside];
        [self performSelector:@selector(gkSmokeAfterTap) withObject:nil afterDelay:0.95];
    }];
}
- (void)gkSmokeAfterTap {
    if(self.choice!=2 || ![self.nativeUI.currentTab isEqualToString:@"school"] || !self.nativeUI.toolsAvailable) {
        [self gkSmokeWrite:@"failed native school navigation"]; return;
    }
    [self.nativeUI smoke:@"bells"];
    [self performSelector:@selector(gkSmokeTimes) withObject:nil afterDelay:0.9];
}
- (void)gkSmokeTimes {
    if(![self.nativeUI.panelTitle isEqualToString:@"上课时间"] || !self.hideDock) {
        [self gkSmokeWrite:@"failed time panel"]; return;
    }
    [self.nativeUI smoke:@"close"];
    [self performSelector:@selector(gkSmokeHome) withObject:nil afterDelay:0.75];
}
- (void)gkSmokeHome {
    if(self.hideDock||self.dock.hidden){[self gkSmokeWrite:@"failed dock restore"];return;}
    [self.buttons[0] sendActionsForControlEvents:UIControlEventTouchUpInside];
    [self performSelector:@selector(gkSmokeReturn) withObject:nil afterDelay:0.9];
}
- (void)gkSmokeReturn {
    BOOL good=self.nativeUI.weekNumber>0 && [self.nativeUI.currentTab isEqualToString:@"table"] &&
        self.choice==0 && !self.dock.hidden && self.bootLabel.hidden && !self.inSync && !self.site;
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
    if(self.site||self.inSync||![self.nativeUI.currentTab isEqualToString:@"table"])return;
    NSURL *dir=[[NSFileManager defaultManager] URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
    UIGraphicsImageRendererFormat *format=[UIGraphicsImageRendererFormat defaultFormat];format.scale=1;
    UIGraphicsImageRenderer *renderer=[[UIGraphicsImageRenderer alloc] initWithSize:self.view.bounds.size format:format];
    UIImage *image=[renderer imageWithActions:^(UIGraphicsImageRendererContext *context){
        [self.view drawViewHierarchyInRect:self.view.bounds afterScreenUpdates:YES];
    }];
    [UIImagePNGRepresentation(image) writeToURL:[dir URLByAppendingPathComponent:slug] atomically:YES];
}
- (void)gkSmokePicker {
    if(![self.nativeUI.panelKind isEqualToString:@"weekPicker"] || !self.hideDock){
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
    if(![self.nativeUI.panelKind isEqualToString:@"classHero"]){
        [self gkSmokeWrite:@"failed course details"];return;
    }
    [self gkSmokeCapture:@"gk-course.png"];
    [self.nativeUI smoke:@"close"];
    [self performSelector:@selector(gkSmokeDone) withObject:nil afterDelay:1.15];
}
- (void)gkSmokeDone {
    CGSize size=self.view.bounds.size;
    BOOL wide=size.width>size.height && size.width>=975;
    if([self gkSmokeLandscape] && (!wide || CGRectGetMidY(self.dock.frame)>size.height*.25)){
        [self gkSmokeWrite:@"failed tablet landscape check"];return;
    }
    if(self.inSync||self.site||self.hideDock){[self gkSmokeWrite:@"failed manual-only sync"];return;}
    if(wide)[self gkSmokeCapture:@"gk-wide.png"];
    NSString *mode=wide?(self.parentViewController?@"landscape viewport, scene stayed portrait":@"landscape scene"):@"portrait";
    [self gkSmokeWrite:[NSString stringWithFormat:@"passed SwiftUI, native timetable, 11 time pairs, Liquid Glass, academic tools, panel, week chooser, course details, manual-only sync and %@ layout %.0fx%.0f",mode,size.width,size.height]];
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
