// Compiled only into the iOS Simulator target. Opt in on an empty simulator.
// A successful launch must render WKWebView content, construct a UIKit dock,
// open the academic tools using a native button and return to the timetable.
- (void)gkSmokeWrite:(NSString *)result {
    NSURL *dir=[[NSFileManager defaultManager] URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
    [result writeToURL:[dir URLByAppendingPathComponent:@"gk-launch.txt"] atomically:YES encoding:NSUTF8StringEncoding error:nil];
}
- (void)gkSmokeAfterTap {
    [self.local evaluateJavaScript:@"Boolean(document.querySelector('[data-a=\"study:grade\"]') && document.querySelector('[data-a=\"study:classroom\"]'))" completionHandler:^(id ok, NSError *error) {
        if(error || ![ok boolValue] || self.choice!=2) { [self gkSmokeWrite:@"failed native school navigation"]; return; }
        [self.buttons.firstObject sendActionsForControlEvents:UIControlEventTouchUpInside];
        [self performSelector:@selector(gkSmokeReturn) withObject:nil afterDelay:0.75];
    }];
}
- (void)gkSmokeReturn {
    [self.local evaluateJavaScript:@"Boolean(document.querySelector('#board') && window.gkReady)" completionHandler:^(id ok, NSError *error) {
        BOOL good=!error && [ok boolValue] && self.choice==0 && !self.dock.hidden && self.bootLabel.hidden;
        [self gkSmokeWrite:good?@"passed WKWebView, Liquid Glass, academic tools and timetable":@"failed return to timetable"];
    }];
}
- (void)gkSmokeCheck {
    if(!self.started || !self.dock || self.dock.hidden || self.buttons.count!=4 || CGRectIsEmpty(self.dock.bounds)) {
        [self performSelector:@selector(gkSmokeCheck) withObject:nil afterDelay:0.5];
        return;
    }
    if(![self.dock.effect isKindOfClass:NSClassFromString(@"UIGlassEffect")]) {
        [self gkSmokeWrite:[@"unexpected material " stringByAppendingString:NSStringFromClass(self.dock.effect.class)?:@"none"]];
        return;
    }
    [self.local evaluateJavaScript:@"Boolean(window.gkReady && window.gkNativeTab && document.querySelector('#board') && document.querySelector('.firstSync'))" completionHandler:^(id ok, NSError *error) {
        if(error || ![ok boolValue]) { [self gkSmokeWrite:@"failed initial timetable"]; return; }
        [self.buttons[2] sendActionsForControlEvents:UIControlEventTouchUpInside];
        [self performSelector:@selector(gkSmokeAfterTap) withObject:nil afterDelay:0.75];
    }];
}
