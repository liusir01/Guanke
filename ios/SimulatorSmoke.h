// Simulator-only smoke checks. This runs in a new, empty app container.
// The optional network probe stops on the public school sign-in page.
// A successful, offline wallpaper exercise persists preferences through
// the real cache path. Bind the next simulator launch to that exact empty
// fixture. Never install the projection hook over an existing timetable.
- (BOOL)gkSmokeEmptyStyle:(NSString *)snapshot {
    if(!snapshot.length||snapshot.length>8192)return NO;
    id value=[NSJSONSerialization JSONObjectWithData:[snapshot dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
    if(![value isKindOfClass:NSDictionary.class])return NO;
    NSDictionary *model=value;
    if(![model[@"terms"] isEqual:@[]]||![model[@"current"] isEqual:@""]||
       ![model[@"grid"] isKindOfClass:NSDictionary.class])return NO;
    NSSet *known=[NSSet setWithArray:@[@"terms",@"current",@"view",@"days",@"size",@"theme",@"alarm",@"revision",@"grid"]];
    return [[NSSet setWithArray:model.allKeys] isSubsetOfSet:known];
}
- (BOOL)gkSmokeReuseStyle:(NSString *)snapshot {
    if(![NSProcessInfo.processInfo.environment[@"GUANKE_NETWORK"] isEqualToString:@"1"]||
       ![NSProcessInfo.processInfo.environment[@"GUANKE_MEMORY_BOOT"] isEqualToString:@"1"]||
       ![self gkSmokeEmptyStyle:snapshot])return NO;
    NSString *proof=[[self dataFile].URLByDeletingLastPathComponent.path stringByAppendingPathComponent:@"gk-smoke-prefs"];
    return proof.length && [[NSString stringWithContentsOfFile:proof encoding:NSUTF8StringEncoding error:nil] isEqualToString:snapshot];
}
- (void)gkSmokeWrite:(NSString *)result {
    if([result hasPrefix:@"passed "]&&[self gkSmokeFresh]){
        NSURL *location=[self dataFile];
        NSString *snapshot=location?[NSString stringWithContentsOfURL:location encoding:NSUTF8StringEncoding error:nil]:nil;
        NSURL *proof=[location.URLByDeletingLastPathComponent URLByAppendingPathComponent:@"gk-smoke-prefs"];
        if(![self gkSmokeEmptyStyle:snapshot]||![snapshot writeToURL:proof atomically:YES encoding:NSUTF8StringEncoding error:nil])
            result=@"failed empty simulator style round trip";
    }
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
// Wait for the actual model and UIKit presentation. A busy simulator can
// be encoding a PNG while the main thread is already free to fire timers.
// Never replay a tap or dismiss a sheet on behalf of the app.
- (void)gkSmokeAwaitRow:(NSString *)kind then:(SEL)next attempt:(NSUInteger)attempt {
    UIViewController *root=self.view.window.rootViewController;
    UIViewController *sheet=root.presentedViewController;
    if([kind isEqualToString:@"wallpaper"])sheet=sheet.presentedViewController;
    BOOL visible=sheet && !sheet.isBeingDismissed && !sheet.isBeingPresented && sheet.viewIfLoaded.window;
    BOOL matches=[kind hasPrefix:@"title:"]?[self.nativeUI.panelTitle isEqualToString:[kind substringFromIndex:6]]:
        (kind.length && [self.nativeUI smokeContainsRow:kind]);
    BOOL ready=root && (kind.length?(visible && matches):
        (!sheet&&!self.nativeUI.panelTitle.length));
    if(ready){
        [self performSelector:next withObject:nil afterDelay:kind.length?0.38:0.15];
        return;
    }
    if(attempt>=88 || self.inSync || self.site){
        [self gkSmokeWrite:[NSString stringWithFormat:@"failed UI transition expected=%@ first=%@ shown=%d sheet=%d",kind.length?kind:@"dismissed",self.nativeUI.panelKind,visible,sheet!=nil]];
        return;
    }
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,(int64_t)(0.25*NSEC_PER_SEC)),dispatch_get_main_queue(),^{
        [self gkSmokeAwaitRow:kind then:next attempt:attempt+1];
    });
}
- (void)gkSmokeCheck { [self gkSmokeCheckAttempt:0]; }
- (void)gkSmokeCheckAttempt:(NSUInteger)attempt {
    if(!self.retryLocal.hidden) {
        [self gkSmokeWrite:[@"failed offline boot: " stringByAppendingString:self.bootLabel.text?:@""]];
        return;
    }
    if(!self.started || !self.nativeUI.ready || !self.nativeUI.homeReady || ![self gkNativeTabsAvailable] ||
       !self.nativeUI.controller.viewIfLoaded.window || self.nativeUI.controller.view.hidden ||
       self.nativeUI.controller.view.bounds.size.width<=240) {
        if(attempt>=300){[self gkSmokeWrite:@"failed native launch readiness"];return;}
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW,NSEC_PER_SEC/2),dispatch_get_main_queue(),^{
            [self gkSmokeCheckAttempt:attempt+1];
        });
        return;
    }
    if(![self gkNativeTabsAvailable] || !NSClassFromString(@"UIGlassEffect")) {
        [self gkSmokeWrite:@"failed native tab controller or Liquid Glass availability"];return;
    }
    UIView *view=self.nativeUI.controller.view;
    BOOL shown=self.nativeUI.ready && self.nativeUI.homeReady && view.window && !view.hidden &&
        view.bounds.size.width>240 && self.local.bounds.size.width<2 && self.local.accessibilityElementsHidden;
    if(!shown) { [self gkSmokeWrite:@"failed initial native home"];return; }
    [self.local evaluateJavaScript:@"Boolean(window.gkReady && window.gkEmbedded && window.gkBootPart===99 && window.GKNative && !document.querySelector('#board,script[src]'))" completionHandler:^(id ok,NSError *error) {
        if(error || ![ok boolValue]) { [self gkSmokeWrite:@"failed local data bridge"]; return; }
        [self gkSmokeWelcome];
    }];
}
- (BOOL)gkSmokeFresh {
    NSDictionary *env=NSProcessInfo.processInfo.environment;
    return [env[@"GUANKE_SMOKE"] isEqualToString:@"1"] && [env[@"GUANKE_NETWORK"] isEqualToString:@"0"] &&
        ![env[@"GUANKE_ROTATION"] isEqualToString:@"1"];
}
- (NSString *)gkSmokeEngine:(NSString *)engine {
    // pack_runtime.py encloses all app state in an IIFE. Install this fixed
    // test hook immediately before its return, only in an empty simulator.
    NSString *tail=@"window.gkBootPart=99;return Boolean(window.gkReady && window.GKNative);})()";
    if(![engine hasSuffix:tail])return engine;
    // Take synchronous copies of the real native sheet models in the fresh,
    // offline run only. Do not expose the fixture to the network or UI tests.
    if([self gkSmokeFresh]){
        engine=[engine stringByReplacingOccurrencesOfString:@"window.GKNative={schedule,toast,start,"
            withString:@"window.GKNative={__gkSmokePanel:panel,schedule,toast,start,"];
    }
    NSString *hook=@";(()=>{if(!demo||broken||db.terms.length||GKPlanner.active())return;"
        "let fixture=null,phase='dashboard';"
        "window.__gkSmokeTerm=(step,dark=false)=>{"
        "if(broken||db.terms.length||tab!=='agenda'||GKPlanner.active())return false;"
        "if(step==='centers'&&phase==='restore'&&demo&&fixture&&GKNative.__gkSmokePanel){"
        "if(modal||t.title!=='课表示例'||GKLink.active()||GKLink.isBusy()||db.centerProfiles?.length||"
        "db.centerAvatar||Object.keys(db.campus?.sheets||{}).length)return false;"
        "const base=t,originalItems=items,originalContext=GKStudyUI.academicContext,query=GKLink.queryStudy;"
        "const frames=[],picture=(page,model,filter,title='')=>{"
        "const sheet=GKNative.__gkSmokePanel();"
        "if((sheet?.title||'')!==title||(title&&!sheet.rows.length))throw Error('sheet '+filter);"
        "if(filter==='grades'||filter==='trial'){"
        "const marks=sheet.rows.filter(r=>r.type==='grade'),hints=marks.map(r=>r.termHint).filter(Boolean);"
        "if(marks.length!==4||hints.length!==2||new Set(hints).size!==2)throw Error('grade labels');"
        "if(marks.map(x=>x.gradeKind).join(',')!=='required,major,required,general')throw Error('grade categories');"
        "if(filter==='trial'&&(!marks.every(r=>r.selectable)||marks.filter(r=>!r.on).length!==1))throw Error('grade selection');}"
        "if(filter==='parts'&&(sheet.rows.filter(r=>r.type==='part').length!==2||"
        "!sheet.rows.some(r=>r.type==='metric'&&r.gradeKind==='required'&&r.attribute==='必修')))throw Error('grade parts');"
        "frames.push(JSON.stringify(GKSymbols.screen({version:3,session:'smoke',tab:page,filter,dark,"
        "theme:dark?'dark':'light',...model,modal:sheet})));};"
        "try{"
        "const guest=GKCenters.profile();if(!guest.rows[0].guest)return false;"
        "picture('me',guest,'guest');"
        "t=fixture;items=K.slots(t);demo=false;"
        "const profile=GKCenters.profile();"
        "if(profile.rows[0].guest||!profile.rows.some(x=>x.rowKey==='profile-report'))return false;"
        "picture('me',profile,'me');"
        "GKCenters.openReport();picture('me',profile,'report','学期报告');close();"
        "const grades=t.courses.map((c,i)=>({name:i===2?t.courses[0].name:c.name,code:'TEST'+i,term:i<2?'2025-2026-1':'2025-2026-2',"
        "category:['必修','专业选修','必修','公共选修'][i],credit:i%2?'2':'3',score:['83','89','92','86'][i],points:['3.3','3.9','4.2','3.6'][i]}));"
        "const updatedAt=Date.now(),progress=[{name:'合计',got:'10',need:'120'}];"
        "GKStudyUI.academicContext=()=>({grades,progress,exams:[],updatedAt});"
        "const offline=k=>k==='grade';GKLink.queryStudy=offline;"
        "if(GKLink.queryStudy!==offline)return false;"
        "const school=GKCenters.school();"
        "if(school.title!=='教务'||!school.rows.some(x=>x.rowKey==='school-major'))return false;"
        "picture('school',school,'school');"
        "GKAcademics.action('academic:plans');picture('school',school,'plans','学业规划');close();"
        "GKStudyUI.openAnalysis();GKStudyUI.loaded('grade',{rows:grades,at:updatedAt,term:'课表示例',more:false});"
        "picture('school',school,'analysis','成绩分析');"
        "if(!GKStudyUI.partBack())return false;"
        "picture('school',school,'grades','课程成绩');"
        "GKStudyUI.action('gradePick');"
        "const selected=SHEET.querySelector('[data-include]');if(!selected?.checked)return false;"
        "selected.click();picture('school',school,'trial','课程成绩');"
        "GKStudyUI.action('parts:0');"
        "GKStudyUI.partLoaded({...grades[0],index:1,total:grades[0].score,parts:["
        "{name:'平时成绩',score:'80',weight:'40%'},{name:'期末考核',score:'85',weight:'60%'}]});"
        "picture('school',school,'parts','成绩明细');return frames;"
        "}finally{GKLink.queryStudy=query;GKStudyUI.academicContext=originalContext;"
        "t=base;items=originalItems;demo=true;close();GKStudyUI.forget();delete GKNative.__gkSmokePanel;}}"
        "if(step==='onlyPlan'&&phase==='restore'&&demo&&fixture){"
        "const stamp=K.now(),term={...fixture,courses:[],events:[{id:K.uid(),date:stamp.date,name:'社团例会',"
        "begin:'17:00',end:'18:30',kind:'活动',room:'活动中心',color:1}]};"
        "const home=GKDashboard.build({term,items:K.slots(term),study:{},stamp:{date:stamp.date,time:'16:50'},calendar:GKCalendar});"
        "if(home.timeline.length||home.emptyAction!=='detail:'+term.events[0].id||home.metrics[0].value!=='0 节')return null;"
        "return JSON.stringify({version:3,tab:'agenda',filter:'smokePlan',home,rows:[],theme:db.theme||'auto'});}"
        "if(step!==phase)return false;"
        "if(step==='finish'){"
        "if(t!==fixture||demo)return false;"
        "selectData();lastPreview=items;fixture=null;delete window.__gkSmokeTerm;return demo&&!db.terms.length;}"
        "if(!demo||t.title!=='课表示例')return false;"
        "if(step==='restore'){selectData();phase='agenda';return demo&&!db.terms.length;}"
        "if(step==='agenda'){"
        "t=fixture;items=K.slots(t);lastPreview=items;demo=false;"
        "w=K.week(t);d=K.day(K.now().date);phase='finish';return true;}"
        "const stamp=K.now(),date=stamp.date,term=K.blank(date);"
        "Object.assign(term,{title:t.title,start:t.start,count:t.count});"
        "const wk=K.week(term,date),weekday=K.day(date);if(wk<1||wk>term.count)return null;"
        "term.courses=[0,2,1,5].map(i=>({...t.courses[i],day:weekday,weeks:[wk]}));"
        "const lessons=K.slots(term);"
        "if(lessons.length!==4||lessons.some(x=>x.date!==date||x.conflict||!x.name))return null;"
        "const home=GKDashboard.build({term,items:lessons,study:{},stamp,calendar:GKCalendar,sync:'同步'});"
        "if(window.GKNotices)home.notice=window.GKNotices.headline();"
        "if(home.demo||home.expanded||home.metrics.length!==4||home.timeline.length!==4||"
        "!['active','next','ended'].includes(home.hero.state)||home.timeline.some((x,i)=>"
        "x.name!==lessons[i].name||x.begin!==lessons[i].begin||x.end!==lessons[i].end||!x.action))return null;"
        "fixture=term;phase='restore';"
        "return JSON.stringify({version:3,tab:'agenda',filter:'smokeToday',home,rows:[],theme:db.theme||'auto'});"
        "};})();";
    return [engine stringByReplacingCharactersInRange:NSMakeRange(engine.length-tail.length,0) withString:hook];
}
- (void)gkSmokeWelcome {
    [self.local evaluateJavaScript:@"window.__gkSmokeTerm('dashboard')" completionHandler:^(id raw,NSError *error) {
        if(error||![raw isKindOfClass:NSString.class]||!self.nativeUI.homeReady){
            [self gkSmokeWrite:[NSString stringWithFormat:@"failed welcome projection error=%ld result=%d home=%d",
                (long)error.code,[raw isKindOfClass:NSString.class],self.nativeUI.homeReady]];return;
        }
        [self gkSmokeCapture:@"gk-welcome.png"];
        [self.nativeUI apply:raw];
        [self performSelector:@selector(gkSmokeDashboard:) withObject:raw afterDelay:0.95];
    }];
}
- (void)gkSmokeDashboard:(NSString *)raw {
    // A launch callback may have refreshed the welcome screen during layout.
    if(raw&&![self.nativeUI.agendaSelection isEqualToString:@"smokeToday"]){
        [self.nativeUI apply:raw];
        [self performSelector:@selector(gkSmokeDashboard:) withObject:nil afterDelay:0.85];
        return;
    }
    if(!self.nativeUI.homeReady||![self.nativeUI.agendaSelection isEqualToString:@"smokeToday"]||
       self.inSync||self.site||self.nativeUI.panelTitle.length){
        [self gkSmokeWrite:@"failed native dashboard"];return;
    }
    [self gkSmokeCapture:@"gk-dashboard.png"];
    if([NSProcessInfo.processInfo.environment[@"GUANKE_NETWORK"] isEqualToString:@"1"]){
        [self gkSmokeResumeSchedule];return;
    }
    // Request a real full-scene rotation. A second, independent XCUITest
    // checks the landscape action and navigation on the clean launch screen.
    if(UIDevice.currentDevice.userInterfaceIdiom==UIUserInterfaceIdiomPad){
        [self gkSmokeOrientation:UIInterfaceOrientationMaskLandscapeLeft];
        [self performSelector:@selector(gkSmokeWideHome) withObject:nil afterDelay:2.1];
    }else [self gkSmokeAccessibility];
}
- (void)gkSmokeOrientation:(UIInterfaceOrientationMask)mask {
    UIWindowSceneGeometryPreferencesIOS *request=[[UIWindowSceneGeometryPreferencesIOS alloc] initWithInterfaceOrientations:mask];
    [self.view.window.windowScene requestGeometryUpdateWithPreferences:request errorHandler:^(NSError *e){
        NSLog(@"Dashboard scene rotation was unavailable (%ld)",(long)e.code);
    }];
}
- (void)gkSmokeWideHome {
    if(self.view.bounds.size.width>self.view.bounds.size.height&&[self.nativeUI.agendaSelection isEqualToString:@"smokeToday"])
        [self gkSmokeCapture:@"gk-board.png"];
    [self gkSmokeOrientation:UIInterfaceOrientationMaskPortrait];
    [self performSelector:@selector(gkSmokeAccessibility) withObject:nil afterDelay:1.8];
}
- (void)gkSmokeAccessibility {
    UIViewController *child=self.nativeUI.controller;
    child.overrideUserInterfaceStyle=UIUserInterfaceStyleDark;
    if(@available(iOS 17.0,*)){
        child.traitOverrides.preferredContentSizeCategory=UIContentSizeCategoryExtraExtraExtraLarge;
    }else{
        [self setOverrideTraitCollection:[UITraitCollection traitCollectionWithPreferredContentSizeCategory:UIContentSizeCategoryExtraExtraExtraLarge] forChildViewController:child];
    }
    [self performSelector:@selector(gkSmokeLargeHome) withObject:nil afterDelay:1.15];
}
- (void)gkSmokeLargeHome {
    UIViewController *child=self.nativeUI.controller;
    if(!self.nativeUI.homeReady||child.traitCollection.userInterfaceStyle!=UIUserInterfaceStyleDark||
       ![child.traitCollection.preferredContentSizeCategory isEqual:UIContentSizeCategoryExtraExtraExtraLarge]){
        [self gkSmokeWrite:@"failed home appearance or type change"];return;
    }
    [self gkSmokeCapture:@"gk-accessible.png"];
    child.overrideUserInterfaceStyle=UIUserInterfaceStyleUnspecified;
    if(@available(iOS 17.0,*)){
        child.traitOverrides.preferredContentSizeCategory=self.traitCollection.preferredContentSizeCategory;
    }else [self setOverrideTraitCollection:nil forChildViewController:child];
    [self.local evaluateJavaScript:@"window.__gkSmokeTerm('onlyPlan')" completionHandler:^(id raw,NSError *error){
        if(error||![raw isKindOfClass:NSString.class]){[self gkSmokeWrite:@"failed activity day projection"];return;}
        [self gkSmokeOnlyPlan:raw attempt:0];
    }];
}
// The demo refresh and the appearance change can both publish a layout while
// an offline fixture is presented. Rebind only this test's read-only model,
// then require the correct native tab, selection and attached view together.
- (void)gkSmokeOnlyPlan:(NSString *)frame attempt:(NSUInteger)attempt {
    if(![self gkSmokeFresh]||self.inSync||self.site||!frame.length){
        [self gkSmokeWrite:@"failed isolated personal activity"];return;
    }
    if(!attempt||![self.nativeUI.agendaSelection isEqualToString:@"smokePlan"])
        [self.nativeUI apply:frame];
    NSTimeInterval settle=attempt?0.38:0.95;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,(int64_t)(settle*NSEC_PER_SEC)),dispatch_get_main_queue(),^{
        BOOL active=self.nativeUI.homeReady&&[self.nativeUI.currentTab isEqualToString:@"agenda"];
        BOOL selected=[self.nativeUI.agendaSelection isEqualToString:@"smokePlan"];
        BOOL visible=self.nativeUI.controller.viewIfLoaded.window&&!self.nativeUI.controller.view.hidden&&
            !self.nativeUI.panelTitle.length&&!self.view.window.rootViewController.presentedViewController;
        if(!active||!selected||!visible||self.site||self.inSync){
            if(attempt<26){[self gkSmokeOnlyPlan:frame attempt:attempt+1];return;}
            [self gkSmokeWrite:[NSString stringWithFormat:@"failed home with a personal activity active=%d selected=%d visible=%d",active,selected,visible]];
            return;
        }
        [self gkSmokePlanReady];
    });
}
- (void)gkSmokePlanReady {
    [self gkSmokeCapture:@"gk-plan.png"];
    if(![self gkSmokeFresh]){[self gkSmokeResumeSchedule];return;}
    BOOL pad=UIDevice.currentDevice.userInterfaceIdiom==UIUserInterfaceIdiomPad;
    if(pad)[self gkSmokeOrientation:UIInterfaceOrientationMaskLandscapeLeft];
    NSString *script=pad?@"window.__gkSmokeTerm('centers',true)":@"window.__gkSmokeTerm('centers')";
    [self.local evaluateJavaScript:script completionHandler:^(id frames,NSError *error){
        if(error||![frames isKindOfClass:NSArray.class]||[(NSArray *)frames count]!=9){
            [self gkSmokeWrite:@"failed isolated center projections"];return;
        }
        // Let the previous MutationObserver and the iPad rotation settle.
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW,(int64_t)((pad?1.85:0.4)*NSEC_PER_SEC)),dispatch_get_main_queue(),^{
            [self gkSmokeCenters:frames index:0 attempt:0];
        });
    }];
}
// Close the current sheet on its original tab before changing selection.
// This is how users move from the report to the school tab. Dismissal can
// span multiple frames on the simulator, especially on Intel hosts.
- (void)gkSmokeCloseCenter:(NSArray<NSString *> *)frames next:(NSUInteger)next attempt:(NSUInteger)attempt {
    if(![self gkSmokeFresh]||self.inSync||self.site){
        [self gkSmokeWrite:@"failed isolated center dismissal state"];return;
    }
    NSUInteger previous=next==3?1:3;
    if(!attempt)[self.nativeUI apply:frames[previous]];
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,(int64_t)((attempt?0.25:0.55)*NSEC_PER_SEC)),dispatch_get_main_queue(),^{
        UIViewController *root=self.view.window.rootViewController;
        if(!root||root.presentedViewController||self.nativeUI.panelTitle.length){
            if(attempt<32){[self gkSmokeCloseCenter:frames next:next attempt:attempt+1];return;}
            [self gkSmokeWrite:@"failed center sheet dismissal"];return;
        }
        if(next<frames.count){[self gkSmokeCenters:frames index:next attempt:0];return;}
        BOOL pad=UIDevice.currentDevice.userInterfaceIdiom==UIUserInterfaceIdiomPad;
        if(pad)[self gkSmokeOrientation:UIInterfaceOrientationMaskPortrait];
        [self performSelector:@selector(gkSmokeResumeSchedule) withObject:nil afterDelay:pad?1.9:0.85];
    });
}
- (void)gkSmokeCenters:(NSArray<NSString *> *)frames index:(NSUInteger)i attempt:(NSUInteger)attempt {
    if(![self gkSmokeFresh]||self.inSync||self.site||![frames[i] isKindOfClass:NSString.class]){
        [self gkSmokeWrite:@"failed isolated center state"];return;
    }
    NSString *name=@[@"guest",@"me",@"report",@"school",@"plans",@"analysis",@"grades",@"trial",@"parts"][i];
    NSString *title=@[@"",@"",@"学期报告",@"",@"学业规划",@"成绩分析",@"课程成绩",@"课程成绩",@"成绩明细"][i];
    NSString *tab=i<3?@"me":@"school";
    // A minute tick can replace an in-memory preview. Re-apply only if
    // necessary, never keep restarting a valid presentation animation.
    BOOL rebound=!attempt||![self.nativeUI.agendaSelection isEqualToString:name]||
        ![self.nativeUI.currentTab isEqualToString:tab]||![self.nativeUI.panelTitle isEqualToString:title];
    if(rebound)[self.nativeUI apply:frames[i]];
    NSTimeInterval settle=rebound?(i>=6?0.72:1.05):0.3;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,(int64_t)(settle*NSEC_PER_SEC)),dispatch_get_main_queue(),^{
        BOOL model=self.nativeUI.ready&&[self.nativeUI.currentTab isEqualToString:tab]&&
            [self.nativeUI.agendaSelection isEqualToString:name]&&[self.nativeUI.panelTitle isEqualToString:title];
        UIViewController *root=self.view.window.rootViewController;
        UIViewController *sheet=root.presentedViewController;
        BOOL visible=root&&(title.length?([self gkSmokeHasSheet]&&!sheet.isBeingPresented&&!sheet.isBeingDismissed&&sheet.viewIfLoaded.window!=nil):!sheet);
        BOOL tools=i<3||self.nativeUI.toolsAvailable;
        if(!model||!visible||!tools){
            if(attempt<18){[self gkSmokeCenters:frames index:i attempt:attempt+1];return;}
            [self gkSmokeWrite:[NSString stringWithFormat:@"failed center %@ model=%d visible=%d tools=%d",name,model,visible,tools]];return;
        }
        [self gkSmokeCapture:[NSString stringWithFormat:@"gk-%@.png",name]];
        if(i==2||i+1==frames.count){[self gkSmokeCloseCenter:frames next:i+1 attempt:0];return;}
        [self gkSmokeCenters:frames index:i+1 attempt:0];
    });
}
// Poll the native projection after one input. Slow simulator work must not
// cause a duplicate navigation, or let an assertion run on the previous tab.
- (void)gkSmokeAwaitState:(BOOL (^)(void))condition then:(SEL)next object:(id)value attempt:(NSUInteger)attempt {
    if(self.inSync||self.site||attempt>=88) {
        [self gkSmokeWrite:[NSString stringWithFormat:@"failed transition before %@",NSStringFromSelector(next)]];
        return;
    }
    if(condition()){
        [self performSelector:next withObject:value afterDelay:0.43];
        return;
    }
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,NSEC_PER_SEC/4),dispatch_get_main_queue(),^{
        [self gkSmokeAwaitState:condition then:next object:value attempt:attempt+1];
    });
}
- (void)gkSmokeResumeSchedule {
    [self.local evaluateJavaScript:@"window.__gkSmokeTerm('restore')" completionHandler:^(id ok,NSError *error){
        if(error||![ok boolValue]){[self gkSmokeWrite:@"failed restore after dashboard"];return;}
        [self.nativeUI smoke:@"tab:table"];
        [self gkSmokeAwaitState:^BOOL{ return self.nativeUI.ready && self.nativeUI.weekNumber>0 && [self.nativeUI.currentTab isEqualToString:@"table"] && [self gkNativeTabsAvailable]; } then:@selector(gkSmokeInitialTable) object:nil attempt:0];
    }];
}
- (void)gkSmokeInitialTable {
    if(!self.nativeUI.ready||self.nativeUI.weekNumber<=0||![self.nativeUI.currentTab isEqualToString:@"table"]||
       ![self gkNativeTabsAvailable]||self.nativeUI.controller.view.hidden){
        [self gkSmokeWrite:@"failed initial native timetable"];return;
    }
    [self.nativeUI smoke:@"tab:agenda"];
    [self gkSmokeAwaitState:^BOOL{ return self.nativeUI.homeReady && !self.nativeUI.agendaHasRows; } then:@selector(gkSmokeExpandAgenda) object:nil attempt:0];
}
- (void)gkSmokeExpandAgenda {
    if(!self.nativeUI.homeReady||self.nativeUI.agendaHasRows){
        [self gkSmokeWrite:@"failed collapsed native agenda"];return;
    }
    // Production deliberately hides example courses here. Exercise the real
    // filters with the same temporary term. lastPreview blocks widget export.
    [self.local evaluateJavaScript:@"window.__gkSmokeTerm('agenda')" completionHandler:^(id ok,NSError *error){
        if(error||![ok boolValue]){[self gkSmokeWrite:@"failed isolated agenda setup"];return;}
        [self.nativeUI smoke:@"homePlans"];
        [self gkSmokeAwaitState:^BOOL{ return [self.nativeUI.currentTab isEqualToString:@"agenda"] && [self.nativeUI.agendaSelection isEqualToString:@"courses"]; } then:@selector(gkSmokeAgenda:) object:@0 attempt:0];
    }];
}
- (void)gkSmokeAgenda:(NSNumber *)index {
    NSArray *filters=@[@"courses",@"exams",@"tasks",@"plans",@"courses"];
    NSUInteger i=index.unsignedIntegerValue;
    if(![self.nativeUI.currentTab isEqualToString:@"agenda"]||![self.nativeUI.agendaSelection isEqualToString:filters[i]]){
        [self gkSmokeWrite:@"failed native agenda filter"];return;
    }
    if(i+1<filters.count){
        [self.nativeUI smoke:[@"filter:" stringByAppendingString:filters[i+1]]];
        [self gkSmokeAwaitState:^BOOL{ return [self.nativeUI.agendaSelection isEqualToString:filters[i+1]] && (i+2!=filters.count||self.nativeUI.agendaHasRows); } then:@selector(gkSmokeAgenda:) object:@(i+1) attempt:0];
    }else{
        if(!self.nativeUI.agendaHasRows){[self gkSmokeWrite:@"failed native timeline"];return;}
        [self gkSmokeCapture:@"gk-agenda.png"];
        [self.local evaluateJavaScript:@"window.__gkSmokeTerm('finish')" completionHandler:^(id ok,NSError *error){
            if(error||![ok boolValue]){[self gkSmokeWrite:@"failed restore after agenda"];return;}
            [self.nativeUI smoke:@"tab:school"];
            [self gkSmokeAwaitState:^BOOL{ return [self.nativeUI.currentTab isEqualToString:@"school"] && self.nativeUI.toolsAvailable; } then:@selector(gkSmokeAfterTap) object:nil attempt:0];
        }];
    }
}
- (void)gkSmokeAfterTap {
    if(![self.nativeUI.currentTab isEqualToString:@"school"] || !self.nativeUI.toolsAvailable) {
        [self gkSmokeWrite:@"failed native school navigation"]; return;
    }
    [self.nativeUI smoke:@"bells"];
    [self gkSmokeAwaitRow:@"title:上课时间" then:@selector(gkSmokeTimes) attempt:0];
}
- (void)gkSmokeTimes {
    if(![self.nativeUI.panelTitle isEqualToString:@"上课时间"] || ![self gkSmokeHasSheet]) {
        [self gkSmokeWrite:@"failed time panel"]; return;
    }
    [self.nativeUI smoke:@"close"];
    [self gkSmokeAwaitRow:@"" then:@selector(gkSmokeHome) attempt:0];
}
- (void)gkSmokeHome {
    if(self.nativeUI.panelTitle.length || ![self gkNativeTabsAvailable]){[self gkSmokeWrite:@"failed dismiss system sheet"];return;}
    [self.nativeUI smoke:@"tab:table"];
    [self gkSmokeAwaitState:^BOOL{ return self.nativeUI.weekNumber>0 && [self.nativeUI.currentTab isEqualToString:@"table"] && [self gkNativeTabsAvailable]; } then:@selector(gkSmokeReturn) object:nil attempt:0];
}
- (void)gkSmokeReturn {
    BOOL good=self.nativeUI.weekNumber>0 && [self.nativeUI.currentTab isEqualToString:@"table"] &&
        [self gkNativeTabsAvailable] && self.bootLabel.hidden && !self.inSync && !self.site;
    if(!good){[self gkSmokeWrite:@"failed return to native timetable"];return;}
    [self.nativeUI smoke:@"sideDay:3"];
    [self gkSmokeAwaitState:^BOOL{ return self.nativeUI.selectedDay==3; } then:@selector(gkSmokeDay) object:nil attempt:0];
}
- (void)gkSmokeDay {
    if(self.nativeUI.selectedDay!=3){[self gkSmokeWrite:@"failed day selection"];return;}
    [self.nativeUI smoke:@"weeks"];
    [self gkSmokeAwaitRow:@"weekPicker" then:@selector(gkSmokePicker) attempt:0];
}
- (void)gkSmokeCapture:(NSString *)slug {
    if(self.site||self.inSync)return;
    if(![@[@"table",@"agenda"] containsObject:self.nativeUI.currentTab]){
        if(![self gkSmokeFresh]||![@[@"me",@"school"] containsObject:self.nativeUI.currentTab]||
           ![@[@"guest",@"me",@"report",@"school",@"plans",@"analysis",@"grades",@"trial",@"parts"] containsObject:self.nativeUI.agendaSelection]||
           ![slug isEqualToString:[NSString stringWithFormat:@"gk-%@.png",self.nativeUI.agendaSelection]])return;
    }
    NSURL *dir=[[NSFileManager defaultManager] URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
    UIGraphicsImageRendererFormat *format=[UIGraphicsImageRendererFormat defaultFormat];format.scale=1;
    BOOL board=[slug hasPrefix:@"gk-window-"];
    BOOL paper=[slug isEqualToString:@"gk-paper.png"]||[slug isEqualToString:@"gk-paperday.png"];
    UIView *target=([self gkSmokeHasSheet]||board||paper)?self.view.window:self.view;
    UIGraphicsImageRenderer *renderer=[[UIGraphicsImageRenderer alloc] initWithSize:target.bounds.size format:format];
    UIImage *image=[renderer imageWithActions:^(UIGraphicsImageRendererContext *context){
        [target drawViewHierarchyInRect:target.bounds afterScreenUpdates:YES];
    }];
    [UIImagePNGRepresentation(image) writeToURL:[dir URLByAppendingPathComponent:slug] atomically:YES];
}
// Only the dedicated capture test enables GUANKE_ROTATION. The normal
// rotation and notification tests never inject a projection or encode PNGs.
- (BOOL)gkWideWindowReady {
    return self.nativeUI.ready && !self.site && !self.inSync && self.view.window &&
        self.view.bounds.size.width>self.view.bounds.size.height;
}
- (void)gkCaptureWideScene {
    // Both layout callbacks and WebKit deliveries can schedule this method.
    // The UI test launches a fresh process for each case.
    static BOOL started=NO;
    if(started||![NSProcessInfo.processInfo.environment[@"GUANKE_ROTATION"] isEqualToString:@"1"]||
       ![self gkWideWindowReady]||!self.nativeUI.homeReady||self.nativeUI.panelTitle.length)return;
    started=YES;
    [self.local evaluateJavaScript:@"window.__gkSmokeTerm?.('dashboard')" completionHandler:^(id raw,NSError *error){
        if(error||![raw isKindOfClass:NSString.class]) {
            NSLog(@"Guanke landscape: empty simulator projection unavailable");
            return;
        }
        if([self gkWideWindowReady]&&self.nativeUI.homeReady&&!self.nativeUI.panelTitle.length) {
            [self gkSmokeCapture:@"gk-window-home.png"];
            [self.nativeUI apply:raw];
        }
        [self performSelector:@selector(gkCaptureRotatedHome:) withObject:raw afterDelay:0.8];
    }];
}
- (void)gkCaptureRotatedHome:(NSString *)raw {
    UIViewController *child=self.nativeUI.controller;
    UIUserInterfaceStyle previous=child.overrideUserInterfaceStyle;
    if([self gkWideWindowReady]&&self.nativeUI.homeReady&&!self.nativeUI.panelTitle.length) {
        if(![self.nativeUI.agendaSelection isEqualToString:@"smokeToday"])[self.nativeUI apply:raw];
        child.overrideUserInterfaceStyle=UIUserInterfaceStyleLight;
    }
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,(int64_t)(0.65*NSEC_PER_SEC)),dispatch_get_main_queue(),^{
        if([self gkWideWindowReady]&&self.nativeUI.homeReady&&!self.nativeUI.panelTitle.length&&
           [self.nativeUI.agendaSelection isEqualToString:@"smokeToday"]&&
           child.traitCollection.userInterfaceStyle==UIUserInterfaceStyleLight) {
            [self gkSmokeCapture:@"gk-window-board.png"];
            child.overrideUserInterfaceStyle=UIUserInterfaceStyleDark;
        }
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW,(int64_t)(0.65*NSEC_PER_SEC)),dispatch_get_main_queue(),^{
            if([self gkWideWindowReady]&&self.nativeUI.homeReady&&!self.nativeUI.panelTitle.length&&
               [self.nativeUI.agendaSelection isEqualToString:@"smokeToday"]&&
               child.traitCollection.userInterfaceStyle==UIUserInterfaceStyleDark)
                [self gkSmokeCapture:@"gk-window-board-dark.png"];
            // Always restore, even if a window or trait check above failed.
            child.overrideUserInterfaceStyle=previous;
            [self.local evaluateJavaScript:@"(()=>{const ok=window.__gkSmokeTerm?.('restore');window.GKNative?.schedule();return ok})()"
                         completionHandler:^(id ok,NSError *error){
                if(error||![ok boolValue]||![self gkWideWindowReady]||!self.nativeUI.homeReady)return;
                [self.nativeUI smoke:@"tab:table"];
                [self gkSmokeAwaitState:^BOOL{
                    return [self gkWideWindowReady]&&self.nativeUI.weekNumber>0&&
                        [self.nativeUI.currentTab isEqualToString:@"table"]&&!self.nativeUI.panelTitle.length;
                } then:@selector(gkCaptureWideTable) object:nil attempt:0];
            }];
        });
    });
}
- (void)gkCaptureWideTable {
    if(![self gkWideWindowReady]||self.nativeUI.panelTitle.length)return;
    [self gkSmokeCapture:@"gk-window-wide.png"];
    [self.nativeUI smoke:@"weeks"];
    [self gkSmokeAwaitRow:@"weekPicker" then:@selector(gkCaptureWideWeeks) attempt:0];
}
- (void)gkCaptureWideWeeks {
    if(![self gkWideWindowReady]||![self gkSmokeHasSheet])return;
    [self gkSmokeCapture:@"gk-window-weeks.png"];
    [self.nativeUI smoke:@"close"];
    [self gkSmokeAwaitRow:@"" then:@selector(gkCaptureWideDone) attempt:0];
}
- (void)gkCaptureWideDone {
    // Use a real sheet as the final observable state. No polling of the app
    // container and no test-only widgets in the images or production UI.
    if([self gkWideWindowReady])[self.nativeUI smoke:@"bells"];
}
- (void)gkSmokePicker {
    if(![self.nativeUI.panelKind isEqualToString:@"weekPicker"] || ![self gkSmokeHasSheet]){
        [self gkSmokeWrite:@"failed native week chooser"];return;
    }
    [self gkSmokeCapture:@"gk-weeks.png"];
    [self.nativeUI smoke:@"close"];
    [self gkSmokeAwaitRow:@"" then:@selector(gkSmokeCourse) attempt:0];
}
- (void)gkSmokeCourse {
    [self.nativeUI smokeCourse];
    [self gkSmokeAwaitRow:@"classHero" then:@selector(gkSmokeDetails) attempt:0];
}
- (void)gkSmokeDetails {
    if(![self.nativeUI.panelKind isEqualToString:@"classHero"] || ![self gkSmokeHasSheet]){
        [self gkSmokeWrite:@"failed course details"];return;
    }
    [self gkSmokeCapture:@"gk-course.png"];
    [self.nativeUI smoke:@"close"];
    [self gkSmokeAwaitRow:@"" then:@selector(gkSmokeStyle) attempt:0];
}
// Leave the system sheet enough time to finish the dismissal and subsequent
// appearance before taking its screenshot on a loaded CI simulator.
- (void)gkSmokeStyle {
    if([self gkSmokeFresh]){
        [self.nativeUI smoke:@"settings"];
        [self gkSmokeAwaitRow:@"styleSwitch" then:@selector(gkSmokePreferences) attempt:0];
    }else [self gkSmokeOpenGrid];
}
- (void)gkSmokePreferences {
    if(![self.nativeUI.panelTitle isEqualToString:@"全局设置"]){[self gkSmokeWrite:@"failed global settings"];return;}
    [self gkSmokeCapture:@"gk-prefs.png"];
    [self gkSmokeOpenGrid];
}
- (void)gkSmokeOpenGrid {
    [self.nativeUI smoke:@"grid:open"];
    [self gkSmokeAwaitRow:@"preview" then:@selector(gkSmokeStyleDetail) attempt:0];
}
- (void)gkSmokeStyleDetail {
    if(![self.nativeUI.panelKind isEqualToString:@"preview"]||![self gkSmokeHasSheet]){
        [self gkSmokeWrite:@"failed native grid controls"];return;
    }
    [self.nativeUI smoke:@"grid:section:layout"];
    [self gkSmokeAwaitRow:@"slider" then:@selector(gkSmokeCloseStyle) attempt:0];
}
- (void)gkSmokeCloseStyle {
    [self gkSmokeCapture:@"gk-style.png"];
    if([self gkSmokeFresh]){
        [self.nativeUI smoke:@"grid:section:paint"];
        [self gkSmokeAwaitRow:@"courseColors" then:@selector(gkSmokePaint) attempt:0];
    }else [self gkSmokeDismissGrid];
}
- (void)gkSmokePaint {
    [self gkSmokeCapture:@"gk-paint.png"];
    [self.nativeUI smoke:@"grid:section:wall"];
    [self gkSmokeAwaitRow:@"wallpaper" then:@selector(gkSmokeWall) attempt:0];
}
// Read the actual timetable behind the sheet. The controls themselves are
// already visible before a grid change makes the round trip through WebKit.
- (void)gkSmokeAwaitPaper:(BOOL)daily reset:(BOOL)reset then:(SEL)next attempt:(NSUInteger)attempt {
    if(![self gkSmokeFresh]||self.inSync||self.site){
        [self gkSmokeWrite:@"failed wallpaper fixture isolation"];return;
    }
    UIViewController *parent=self.view.window.rootViewController.presentedViewController;
    BOOL restored=parent && !parent.presentedViewController && !parent.isBeingDismissed &&
        !parent.isBeingPresented && parent.viewIfLoaded.window;
    BOOL ready=self.nativeUI.weekNumber>0 && [self.nativeUI.currentTab isEqualToString:@"table"] &&
        (daily?!parent:(restored && [self.nativeUI smokeContainsRow:@"preview"])) &&
        self.nativeUI.smokeDaily==daily && self.nativeUI.smokeGridWall==(reset?0:3) &&
        self.nativeUI.smokeGridVeil==(reset?50:12);
    if(ready){
        [self performSelector:next withObject:nil afterDelay:0.60];
        return;
    }
    if(attempt>=88){
        [self gkSmokeWrite:[NSString stringWithFormat:@"failed wallpaper transition day=%d wall=%ld veil=%ld",
            self.nativeUI.smokeDaily,(long)self.nativeUI.smokeGridWall,(long)self.nativeUI.smokeGridVeil]];
        return;
    }
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,(int64_t)(0.25*NSEC_PER_SEC)),dispatch_get_main_queue(),^{
        [self gkSmokeAwaitPaper:daily reset:reset then:next attempt:attempt+1];
    });
}
- (void)gkSmokeWall {
    [self.nativeUI smoke:@"grid:wall:3"];
    [self.nativeUI smoke:@"grid:veil:12"];
    [self gkSmokeAwaitDraft:0];
}
- (void)gkSmokeAwaitDraft:(NSUInteger)attempt {
    if(![self gkSmokeFresh]||self.inSync||self.site||attempt>=88){
        [self gkSmokeWrite:@"failed wallpaper draft"];return;
    }
    if(self.nativeUI.smokePaperDraftReady){
        [self performSelector:@selector(gkSmokeApplyPaper) withObject:nil afterDelay:0.5];
        return;
    }
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,(int64_t)(0.25*NSEC_PER_SEC)),dispatch_get_main_queue(),^{
        [self gkSmokeAwaitDraft:attempt+1];
    });
}
- (void)gkSmokeApplyPaper {
    [self gkSmokeCapture:@"gk-wall.png"];
    [self.nativeUI smoke:@"grid:paperApply"];
    [self gkSmokeAwaitPaper:NO reset:NO then:@selector(gkSmokeClosePaper) attempt:0];
}
- (void)gkSmokeClosePaper {
    [self.nativeUI smoke:@"close"];
    [self gkSmokeAwaitRow:@"" then:@selector(gkSmokePaperWeek) attempt:0];
}
- (void)gkSmokePaperWeek {
    [self gkSmokeCapture:@"gk-paper.png"];
    [self.nativeUI smoke:@"view:day"];
    [self gkSmokeAwaitPaper:YES reset:NO then:@selector(gkSmokePaperDay) attempt:0];
}
- (void)gkSmokePaperDay {
    if(self.nativeUI.panelTitle.length||self.view.window.rootViewController.presentedViewController){
        [self gkSmokeWrite:@"failed obstructed daily wallpaper"];return;
    }
    [self gkSmokeCapture:@"gk-paperday.png"];
    [self.nativeUI smoke:@"view:week"];
    [self.nativeUI smoke:@"grid:open"];
    [self gkSmokeAwaitRow:@"preview" then:@selector(gkSmokeResetPaper) attempt:0];
}
- (void)gkSmokeResetPaper {
    [self.nativeUI smoke:@"grid:reset"];
    [self gkSmokeAwaitPaper:NO reset:YES then:@selector(gkSmokeDismissGrid) attempt:0];
}
- (void)gkSmokeDismissGrid {
    [self.nativeUI smoke:@"close"];
    [self gkSmokeAwaitRow:@"" then:@selector(gkSmokeReminders) attempt:0];
}
- (void)gkSmokeReminders {
    NSTimeInterval now=NSDate.date.timeIntervalSince1970;
    UNNotificationRequest *notice=[GKPlannerService lesson:@{@"at":@((long long)((now+120)*1000)),@"title":@"测试课程",@"body":@"测试地点"} now:now];
    UNCalendarNotificationTrigger *trigger=(UNCalendarNotificationTrigger *)notice.trigger;
    if(!trigger || trigger.repeats || !trigger.nextTriggerDate || fabs(trigger.nextTriggerDate.timeIntervalSince1970-now-120)>1.1){
        [self gkSmokeWrite:@"failed local notification trigger"];return;
    }
    [self.nativeUI smoke:@"alerts"];
    [self gkSmokeAwaitRow:@"styleSwitch" then:@selector(gkSmokeAlertControls) attempt:0];
}
- (void)gkSmokeAlertControls {
    if(![self.nativeUI.panelTitle isEqualToString:@"课程与考试提醒"]||![self.nativeUI.panelKind isEqualToString:@"styleSwitch"]||![self gkSmokeHasSheet]){
        [self gkSmokeWrite:@"failed native reminder controls"];return;
    }
    [self gkSmokeCapture:@"gk-alerts.png"];
    [self.nativeUI smoke:@"close"];
    [self gkSmokeAwaitRow:@"" then:@selector(gkSmokeCalendar) attempt:0];
}
- (void)gkSmokeCalendar {
    [self.nativeUI smoke:@"calendarInfo"];
    [self gkSmokeAwaitRow:@"title:校历与节假日" then:@selector(gkSmokeCalendarControls) attempt:0];
}
- (void)gkSmokeCalendarControls {
    if(![self.nativeUI.panelTitle isEqualToString:@"校历与节假日"]||![self gkSmokeHasSheet]){
        [self gkSmokeWrite:@"failed native calendar controls"];return;
    }
    [self gkSmokeCapture:@"gk-calendar.png"];
    [self.nativeUI smoke:@"close"];
    [self gkSmokeAwaitRow:@"" then:@selector(gkSmokeRangeStart) attempt:0];
}
- (void)gkSmokeRangeStart {
    [self.nativeUI smoke:@"week:1"];
    [self gkSmokeAwaitState:^BOOL{ return self.nativeUI.ready && self.nativeUI.weekNumber==1; } then:@selector(gkSmokeRangeEnd) object:nil attempt:0];
}
- (void)gkSmokeRangeEnd {
    if(!self.nativeUI.ready||self.nativeUI.weekNumber!=1){
        [self gkSmokeWrite:@"failed first week"];return;
    }
    if(self.nativeUI.teachingWeeks<1){[self gkSmokeWrite:@"missing week range"];return;}
    [self.nativeUI smoke:[NSString stringWithFormat:@"week:%ld",(long)self.nativeUI.teachingWeeks]];
    [self gkSmokeAwaitState:^BOOL{ return self.nativeUI.ready && self.nativeUI.weekNumber==self.nativeUI.teachingWeeks; } then:@selector(gkSmokeAvailability) object:nil attempt:0];
}
- (void)gkSmokeAvailability {
    if(!self.nativeUI.ready||self.nativeUI.weekNumber!=self.nativeUI.teachingWeeks){
        [self gkSmokeWrite:@"failed last week"];return;
    }
    [self.nativeUI smoke:@"today"];
    [self performSelector:@selector(gkSmokeShowFree) withObject:nil afterDelay:0.90];
}
- (void)gkSmokeShowFree {
    [self.nativeUI smoke:@"free"];
    [self gkSmokeAwaitRow:@"freeChart" then:@selector(gkSmokeCaptureFree) attempt:0];
}
- (void)gkSmokeCaptureFree {
    if(![self.nativeUI.panelKind isEqualToString:@"freeChart"]||![self gkSmokeHasSheet]){
        [self gkSmokeWrite:@"failed availability map"];return;
    }
    [self gkSmokeCapture:@"gk-free.png"];
    [self.nativeUI smoke:@"close"];
    [self gkSmokeAwaitRow:@"" then:@selector(gkSmokeShowImage) attempt:0];
}
- (void)gkSmokeShowImage {
    [self.nativeUI smoke:@"weekImage"];
    [self gkSmokeAwaitRow:@"weekPreview" then:@selector(gkSmokeCaptureImage) attempt:0];
}
- (void)gkSmokeCaptureImage {
    if(![self.nativeUI.panelKind isEqualToString:@"weekPreview"]||![self gkSmokeHasSheet]){
        [self gkSmokeWrite:@"failed native week image preview"];return;
    }
    [self gkSmokeCapture:@"gk-image.png"];
    [self.nativeUI smoke:@"close"];
    [self gkSmokeAwaitRow:@"" then:@selector(gkSmokeDone) attempt:0];
}
- (void)gkSmokeDone {
    CGSize size=self.view.bounds.size;
    BOOL wide=size.width>size.height && size.width>=975;
    if(self.inSync||self.site||self.nativeUI.panelTitle.length){[self gkSmokeWrite:@"failed manual-only sync"];return;}
    if(!self.nativeUI.ready||![self.nativeUI.currentTab isEqualToString:@"table"]||
       self.nativeUI.weekNumber<1||![self gkNativeTabsAvailable]){
        [self gkSmokeWrite:@"failed final offline timetable"];return;
    }
    NSString *mode=wide?@"landscape scene":@"portrait";
    [self gkSmokeWrite:[NSString stringWithFormat:@"passed SwiftUI, native timetable, 11 time pairs, system TabView, Liquid Glass available, four agenda filters, academic tools, panel, school calendar, reminder controls, local notification trigger, grid style, week chooser, first and last week, availability map, preview before save, course details, manual-only sync, embedded %@ and %@ layout %.0fx%.0f",self.inMemory?@"memory":@"shell",mode,size.width,size.height]];
    if([[[NSProcessInfo processInfo] environment][@"GUANKE_NETWORK"] isEqualToString:@"1"])
        [self performSelector:@selector(gkSmokeProbe:) withObject:@0 afterDelay:0.3];
}
// A later probe must never overwrite the offline launch verdict.
- (void)gkSmokeProbeFailure:(NSString *)message {
    NSURL *dir=[[NSFileManager defaultManager] URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
    [message writeToURL:[dir URLByAppendingPathComponent:@"gk-probe-error.txt"] atomically:YES encoding:NSUTF8StringEncoding error:nil];
}
- (void)gkSmokeProbe:(NSNumber *)attempt {
    // Wait for simctl to finish capturing the offline app before allowing
    // navigation to a public login page. A timeout never opens that page.
    NSURL *dir=[[NSFileManager defaultManager] URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
    NSURL *ready=[dir URLByAppendingPathComponent:@"gk-probe-ready"];
    if(![NSFileManager.defaultManager fileExistsAtPath:ready.path]){
        // simctl is bounded at 100 seconds on the host. Check quickly in the
        // common case, but leave room for a slow simulator and PNG validation.
        if(attempt.integerValue<400)[self performSelector:_cmd withObject:@(attempt.integerValue+1) afterDelay:0.3];
        else [self gkSmokeProbeFailure:@"failed offline screenshot handshake"];
        return;
    }
    if(!self.started||self.inSync||self.site||!self.nativeUI.ready||self.nativeUI.panelTitle.length||
       ![self.nativeUI.currentTab isEqualToString:@"table"]){[self gkSmokeProbeFailure:@"failed update probe state"];return;}
    [self.nativeUI smoke:@"version"];
    [self performSelector:@selector(gkSmokeUpdatePanel) withObject:nil afterDelay:1.0];
}
- (void)gkSmokeUpdatePanel {
    if(![@[@"应用更新",@"检查更新"] containsObject:self.nativeUI.panelTitle]) {
        [self gkSmokeProbeFailure:@"failed native update panel"];
        return;
    }
    [self.nativeUI smoke:@"close"];
    [self performSelector:@selector(gkSmokeOpenLogin) withObject:nil afterDelay:0.85];
}
- (void)gkSmokeOpenLogin {
    if(self.inSync||self.site||!self.nativeUI.ready){[self gkSmokeProbeFailure:@"failed login probe state"];return;}
    [[NSUserDefaults standardUserDefaults] removeObjectForKey:@"gkSmokeLoginRendered"];
    [self.nativeUI smoke:@"syncMain"];
    [self performSelector:@selector(gkSmokeNetwork:) withObject:@0 afterDelay:1.0];
}
- (void)gkSmokeNetwork:(NSNumber *)attempt {
    BOOL shown=self.inSync && self.revealed && self.siteReady && self.site.window && loginPage(self.site.URL);
    if(!self.inSync && !self.site && attempt.integerValue==23)[self.nativeUI smoke:@"syncMain"];
    // A slow asset can delay didFinish even after the public login UI has
    // already rendered. In the empty simulator, record a boolean only. Never
    // collect form values, URLs, text, cookies or login screenshots.
    if(!shown && (attempt.integerValue==12 || attempt.integerValue==41) &&
       self.inSync && self.revealed && self.site.window && loginRoute(self.site.URL)){
        WKWebView *login=self.site;
        [login evaluateJavaScript:@"document.readyState!=='loading' && !!document.body && Array.from(document.querySelectorAll('form,button,[role=button],input')).some(el=>el.offsetWidth>0 && el.offsetHeight>0)"
           inFrame:nil inContentWorld:WKContentWorld.defaultClientWorld completionHandler:^(id visible,NSError *error){
            if(login==self.site && self.revealed && loginRoute(login.URL) && !error &&
               [visible isKindOfClass:NSNumber.class] && [visible boolValue])
                [[NSUserDefaults standardUserDefaults] setBool:YES forKey:@"gkSmokeLoginRendered"];
        }];
    }
    if((!shown||attempt.integerValue<6) && attempt.integerValue<53) {
        [self performSelector:@selector(gkSmokeNetwork:) withObject:@(attempt.integerValue+1) afterDelay:1.0];
        return;
    }
    NSURL *dir=[[NSFileManager defaultManager] URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
    NSString *value=shown?@"school HTTPS login visible, no credentials":
        [NSString stringWithFormat:@"school HTTPS login not confirmed on CI network (active %d, ready %d, shown %d)",self.inSync,self.siteReady,self.revealed];
    if(!shown&&[[NSUserDefaults standardUserDefaults] boolForKey:@"gkSmokeLoginRendered"])
        value=@"school HTTPS login controls rendered, page load incomplete, no credentials";
    // Only emit fixed statuses. Never include a web address, page content, or identifiers.
    [self.local evaluateJavaScript:@"(()=>{const s=window.GKUpdate?.summary()||'';return [window.GKNotices?.view(true).items.length||0,s.includes('已是最新版')?1:s.includes('检查受限')?2:s.includes('检查超时')?3:s.includes('检查失败')?4:s.includes('版本列表正在更新')?5:0]})()" completionHandler:^(id ok,NSError *error) {
        BOOL valid=!error&&[ok isKindOfClass:NSArray.class]&&[(NSArray *)ok count]==2;
        NSInteger code=valid?[[(NSArray *)ok lastObject] integerValue]:0;
        NSInteger count=valid?[[(NSArray *)ok firstObject] integerValue]:0;
        NSString *updates=code==1?@"public release version verified":code==2?@"release rate limited":code==3?@"release check timed out":code==4?@"release check failed":code==5?@"mirror metadata received, published version behind build":@"public release version not confirmed";
        NSString *result=[NSString stringWithFormat:@"%@, %@, public notice count %ld",value,updates,(long)count];
        [result writeToURL:[dir URLByAppendingPathComponent:@"gk-network.txt"] atomically:YES encoding:NSUTF8StringEncoding error:nil];
        [self performSelector:@selector(gkSmokeFetchPublishedIPA:) withObject:@0 afterDelay:1];
    }];
    if(self.inSync){[self emit:@"cancel"];[self removeSite];}
}
- (void)gkSmokeShareResult:(NSString *)state {
    NSURL *dir=[[NSFileManager defaultManager] URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
    [state writeToURL:[dir URLByAppendingPathComponent:@"gk-share.txt"] atomically:YES encoding:NSUTF8StringEncoding error:nil];
}
- (void)gkSmokeFetchPublishedIPA:(NSNumber *)attempt {
    // CI supplies only the repository's last public release descriptor.
    // Pass the same fixed-origin transfer through releaseCommand and check
    // for the real system sheet without selecting an app or sending a file.
    if(self.inSync||self.site||self.releaseBusy||self.presentedViewController){
        if(attempt.integerValue<9)
            [self performSelector:_cmd withObject:@(attempt.integerValue+1) afterDelay:1];
        else [self gkSmokeShareResult:@"public IPA handoff unavailable: busy"];
        return;
    }
    NSData *data=[NSProcessInfo.processInfo.environment[@"GUANKE_ASSET"] dataUsingEncoding:NSUTF8StringEncoding];
    NSDictionary *release=data?GKReleaseMetadata(data):nil;
    NSDictionary *ipa=[release[@"assets"] firstObject];
    if(!ipa){[self gkSmokeShareResult:@"public IPA handoff unavailable: no release metadata"];return;}
    NSString *version=[str(release[@"tag_name"]) substringFromIndex:1];
    [self.nativeUI smoke:@"version"];
    [self releaseCommand:@{@"cmd":@"download",@"v":version,@"size":ipa[@"size"],
        @"hash":[str(ipa[@"digest"]) substringFromIndex:7],@"assetId":ipa[@"id"]?:@0,@"id":@917364}];
    [self performSelector:@selector(gkSmokePublicShare:) withObject:@0 afterDelay:1.5];
}
- (void)gkSmokePublicShare:(NSNumber *)attempt {
    // Some system versions present another controller over the activity
    // controller, so check each link and the native presentation completion.
    BOOL attached=NO,menu=NO;
    for(UIViewController *v=self.presentedViewController;v;v=v.presentedViewController){
        if(v.viewIfLoaded.window){
            attached=YES;
            if([v isKindOfClass:UIActivityViewController.class])menu=YES;
        }
    }
    BOOL ready=[self.gkPublicTransfer isEqualToString:@"ready"]&&self.gkPublicSize>0;
    BOOL presented=ready&&attached&&!self.inSync&&!self.site;
    if(!presented&&attempt.integerValue<65&&(self.releaseBusy||attempt.integerValue<6)){
        [self performSelector:_cmd withObject:@(attempt.integerValue+1) afterDelay:1];
        return;
    }
    NSString *status=presented?@"verified public IPA, system share sheet visible, no destination selected":@"public IPA handoff unavailable";
    NSString *state=[NSString stringWithFormat:@"%@ (transfer %@, bytes %lu, attached %d, activity %d)",status,
        self.gkPublicTransfer?:@"pending",(unsigned long)self.gkPublicSize,attached,menu];
    if(!self.site&&!self.inSync&&!self.panel&&!self.schoolNavigation)
        state=[state stringByAppendingString:@", capture safe"];
    [self gkSmokeShareResult:state];
}
