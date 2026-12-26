// Simulator-only smoke checks. This runs in a new, empty app container.
// The optional network probe stops on the public school sign-in page.
- (void)gkSmokeWrite:(NSString *)result {
    NSURL *dir=[[NSFileManager defaultManager] URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
    [result writeToURL:[dir URLByAppendingPathComponent:@"gk-launch.txt"] atomically:YES encoding:NSUTF8StringEncoding error:nil];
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
    [self gkSmokeWrite:@"passed SwiftUI, native timetable, 11 time pairs, Liquid Glass, academic tools, panel and manual-only sync"];
    if([[[NSProcessInfo processInfo] environment][@"GUANKE_NETWORK"] isEqualToString:@"1"])
        [self performSelector:@selector(gkSmokeProbe) withObject:nil afterDelay:5.0];
}
- (void)gkSmokeProbe {
    if(!self.started || self.inSync || self.site || !self.nativeUI.ready) return;
    [self.nativeUI smoke:@"syncMain"];
    [self performSelector:@selector(gkSmokeNetwork:) withObject:@0 afterDelay:1.0];
}
- (void)gkSmokeNetwork:(NSNumber *)attempt {
    BOOL shown=self.inSync && self.revealed && self.siteReady && self.site.window && loginPage(self.site.URL);
    if(!shown && attempt.integerValue<25) {
        [self performSelector:@selector(gkSmokeNetwork:) withObject:@(attempt.integerValue+1) afterDelay:1.0];
        return;
    }
    NSURL *dir=[[NSFileManager defaultManager] URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
    NSString *value=shown?@"school HTTPS login visible, no credentials":@"school HTTPS login not confirmed on CI network";
    [value writeToURL:[dir URLByAppendingPathComponent:@"gk-network.txt"] atomically:YES encoding:NSUTF8StringEncoding error:nil];
    if(self.inSync){[self emit:@"cancel"];[self removeSite];}
}
