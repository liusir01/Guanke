import XCTest

/// Exercise UIKit orientation with a real simulated iPad and an empty container.
/// No school login, grades, account data or update downloads are required.
final class RotationTests: XCTestCase {
    private let app = XCUIApplication()
    private var device: XCUIDevice { .shared }

    override func setUpWithError() throws {
        continueAfterFailure = false
        device.orientation = .portrait
    }

    // The simulator's window renderer replaces the home projection and
    // changes appearance. Never run it while inspecting controls or swiping.
    private func launch(capture: Bool = false, alerts: Bool = false) {
        app.launchEnvironment = ["GUANKE_SMOKE":"0", "GUANKE_NETWORK":"0",
                                 "GUANKE_ROTATION":capture ? "1":"0",
                                 "GUANKE_ALERT_QA":alerts ? "1":"0"]
        app.launch()
    }

    override func tearDownWithError() throws {
        device.orientation = .portrait
        app.terminate()
    }

    private func labeled(_ prefix: String) -> XCUIElement {
        app.descendants(matching: .any)
            .matching(NSPredicate(format: "label BEGINSWITH %@", prefix)).firstMatch
    }

    private func frameIsWide(_ wide: Bool) -> Bool {
        let window = app.windows.firstMatch
        let expected = NSPredicate { _,_ in
            let frame = window.frame
            return !frame.isEmpty && (wide ? frame.width > frame.height : frame.width < frame.height)
        }
        let result = XCTWaiter.wait(for:[XCTNSPredicateExpectation(predicate:expected,object:nil)],
                                    timeout:45)
        if result != .completed { print("iPad window failed to settle, expected landscape = \(wide)") }
        return result == .completed
    }

    private func save(_ label: String) {
        let image = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        image.name = label
        image.lifetime = .keepAlways
        add(image)
    }

    private func tappable(_ target: XCUIElement) -> Bool {
        let ready = NSPredicate { value,_ in
            guard let element = value as? XCUIElement else { return false }
            return element.exists && element.isEnabled && element.isHittable
        }
        return XCTWaiter.wait(for:[XCTNSPredicateExpectation(predicate:ready,object:target)],
                              timeout:20) == .completed
    }

    private func homeSchedule() -> XCUIElement {
        let schedule = app.buttons.matching(NSPredicate(format:"label BEGINSWITH %@", "完整课表")).firstMatch
        XCTAssertTrue(schedule.waitForExistence(timeout:45), "Native home did not finish loading")
        XCTAssertTrue(labeled("等待同步课表").waitForExistence(timeout:8), "Expected an empty home in this simulator")
        XCTAssertFalse(labeled("此页暂时无法显示").exists)
        return schedule
    }

    private func openSchedule() {
        let button=homeSchedule()
        if !button.isHittable { app.swipeUp() }
        XCTAssertTrue(tappable(button), "Full schedule action not reachable")
        button.tap()
        XCTAssertTrue(labeled("选择教学周，当前").waitForExistence(timeout:45), "Timetable did not finish loading")
    }

    func testCaptureWideWindows() {
        launch(capture:true)
        _ = homeSchedule()
        device.orientation = .landscapeLeft
        // The native capture sequence opens the class-times sheet only
        // after writing the landscape PNGs and dismissing the week picker.
        XCTAssertTrue(labeled("上课时间").waitForExistence(timeout:110),
                      "Native landscape captures did not complete")
    }

    func testNotificationDelivery() {
        launch(alerts:true)
        openSchedule()
        // iPad can present the same native tab in a top bar or a sidebar.
        let profile = app.descendants(matching:.any)
            .matching(NSPredicate(format:"label == %@", "我的")).firstMatch
        XCTAssertTrue(tappable(profile), "The profile tab is not reachable")
        profile.tap()
        let item = app.buttons.matching(NSPredicate(format:"label CONTAINS %@", "通知设置")).firstMatch
        XCTAssertTrue(tappable(item), "Notification settings are not reachable from the profile")
        item.tap()
        XCTAssertTrue(labeled("课程与考试提醒").waitForExistence(timeout:8), "Wrong notification sheet")
        let toggle = app.switches.firstMatch
        XCTAssertTrue(tappable(toggle), "The class reminder switch is not reachable")
        // Tap the thumb side so both the label and a nested SwiftUI switch work.
        toggle.coordinate(withNormalizedOffset:CGVector(dx:0.92,dy:0.5)).tap()
        let spring = XCUIApplication(bundleIdentifier:"com.apple.springboard")
        let allowed = NSPredicate(format:"label IN %@", ["Allow","允许","Allow Notifications","允许通知"] as NSArray)
        let permit = spring.alerts.buttons.matching(allowed).firstMatch
        if permit.waitForExistence(timeout:6) {
            permit.tap()
        } else {
            let button = app.alerts.buttons.matching(allowed).firstMatch
            if button.waitForExistence(timeout:2) { button.tap() }
        }
        let send = app.buttons.matching(NSPredicate(
            format:"identifier == %@ OR (label == %@ AND value == %@) OR label BEGINSWITH %@",
            "gk-notification-preview","本机通知","发送测试","发送测试")).firstMatch
        XCTAssertTrue(send.waitForExistence(timeout:10), "Notifications permission was not granted")
        if !send.isHittable { app.swipeUp() }
        XCTAssertTrue(tappable(send), "The test notification action is not reachable")
        save("Guanke-iPad-notifications")
        send.tap()
        // A real UNCalendarNotificationTrigger runs five seconds after preview.
        // The shell checks its receipt in the app's simulator-only test container.
        Thread.sleep(forTimeInterval:9)
        XCTAssertTrue(app.state == .runningForeground)
        let control = app.switches.firstMatch
        if control.isHittable { control.coordinate(withNormalizedOffset:CGVector(dx:0.92,dy:0.5)).tap() }
    }

    // UIKit can expose either the visible segment or its accessibility label.
    // A single character must never match a timetable button elsewhere.
    private func inspectorButton(_ day: String) -> XCUIElement {
        let title = "星期" + day
        let labels = NSPredicate(format: "label IN %@", [title, day] as NSArray)
        let segment = app.segmentedControls.buttons.matching(labels).firstMatch
        return segment.exists ? segment : app.buttons[title]
    }

    // Five- and seven-day weeks have different cell widths, but their left
    // edges coincide. Wait for the title, selected column and geometry together.
    private func settled(weeks: [Int], weekday: Int, left: CGFloat) -> Bool {
        let ready = NSPredicate { [weak self] _,_ in
            guard let self else { return false }
            let picker = self.labeled("选择教学周，当前")
            guard picker.exists, let week = Int(picker.label.filter { $0.isNumber }),
                  weeks.contains(week) else { return false }
            let monday = self.app.buttons["gk-day-1"], friday = self.app.buttons["gk-day-5"]
            let chosen = self.app.buttons["gk-day-\(weekday)"]
            guard monday.exists, friday.exists, chosen.exists, chosen.isSelected,
                  monday.isHittable, friday.isHittable else { return false }
            let frame = monday.frame
            return abs(frame.minX-left) < max(8,frame.width*0.18)
        }
        let expectation = XCTNSPredicateExpectation(predicate:ready,object:app)
        return XCTWaiter.wait(for:[expectation],timeout:25) == .completed
    }

    private func checkSwipes() {
        let picker = labeled("选择教学周，当前")
        let monday = app.buttons["gk-day-1"], friday = app.buttons["gk-day-5"]
        XCTAssertTrue(picker.waitForExistence(timeout:10))
        XCTAssertTrue(monday.waitForExistence(timeout:10))
        XCTAssertTrue(friday.waitForExistence(timeout:10))
        guard let week = Int(picker.label.filter { $0.isNumber }),week>0 else {
            XCTFail("Missing teaching week on toolbar");return
        }
        let origin = monday.frame.minX
        let weekday = app.buttons["gk-day-3"].isSelected ? 2 : 3
        let button = inspectorButton(weekday == 2 ? "二" : "三")
        XCTAssertTrue(button.waitForExistence(timeout:6))
        button.tap()
        XCTAssertTrue(settled(weeks:[week],weekday:weekday,left:origin), "Inspector did not select the same day on the grid")
        let step = week>2 ? -1:1
        var expected=week
        for direction in [step,step,-step,-step] {
            let from = (direction>0 ? friday:monday).coordinate(withNormalizedOffset:CGVector(dx:0.5,dy:0.5))
            let to = (direction>0 ? monday:friday).coordinate(withNormalizedOffset:CGVector(dx:0.5,dy:0.5))
            let down=CGVector(dx:0,dy:132)
            from.withOffset(down).press(forDuration:0.09,thenDragTo:to.withOffset(down),withVelocity:.fast,thenHoldForDuration:0.02)
            expected+=direction
            XCTAssertTrue(settled(weeks:[expected],weekday:weekday,left:origin),
                          "Week \(expected) did not align with weekday \(weekday) selected")
            XCTAssertFalse(labeled("此页暂时无法显示").exists)
        }
        print("iPad horizontal swipes returned to week \(week) with both edges visible")

        // A two-column drag is less than half a board. UIKit may bounce back or
        // advance depending on momentum. A stopped partial page is never valid.
        let offset = CGVector(dx:0,dy:132)
        let center = CGVector(dx:0.5,dy:0.5)
        let start = app.buttons["gk-day-3"].coordinate(withNormalizedOffset:center)
        let end = (step>0 ? monday:friday).coordinate(withNormalizedOffset:center)
        start.withOffset(offset).press(forDuration:0.09,thenDragTo:end.withOffset(offset))
        XCTAssertTrue(settled(weeks:[week,week+step],weekday:weekday,left:origin),
                      "Partial swipe left the timetable between pages or dropped the selected weekday")
        XCTAssertFalse(labeled("此页暂时无法显示").exists)
    }

    func testRotateAndInspectSchedule() {
        launch()
        let full=homeSchedule()
        XCTAssertTrue(frameIsWide(false), "Expected an upright home")
        device.orientation = .landscapeLeft
        XCTAssertTrue(frameIsWide(true), "Home did not rotate")
        XCTAssertTrue(tappable(full), "Landscape home is missing the schedule action")
        XCTAssertGreaterThan(full.frame.midX, app.windows.firstMatch.frame.midX, "Expected today's timeline on the right")
        save("Guanke-iPad-home-wide")
        device.orientation = .portrait
        XCTAssertTrue(frameIsWide(false), "Failed to restore upright home")
        openSchedule()
        let sync = labeled("手动同步课表和调停课")
        XCTAssertTrue(sync.waitForExistence(timeout: 45), "Native timetable missing on iPad")
        XCTAssertTrue(frameIsWide(false), "Expected an upright launch")
        XCTAssertFalse(labeled("空闲节次").exists)
        let portrait = app.windows.firstMatch.frame
        print("iPad portrait \(portrait.width)x\(portrait.height)")

        device.orientation = .landscapeLeft
        XCTAssertTrue(frameIsWide(true), "iPad simulator did not rotate")
        let landscape = app.windows.firstMatch.frame
        print("iPad rotated \(landscape.width)x\(landscape.height)")
        let free = app.staticTexts["空闲节次"]
        XCTAssertTrue(free.waitForExistence(timeout: 25), "The daily inspector is missing")
        XCTAssertTrue(app.staticTexts["本周课量"].waitForExistence(timeout: 8))
        XCTAssertGreaterThan(free.frame.midX, landscape.midX)
        checkSwipes()
        let midweek = inspectorButton("三")
        XCTAssertTrue(midweek.waitForExistence(timeout: 6))
        midweek.tap()
        XCTAssertTrue(labeled("当日安排").waitForExistence(timeout: 6))
        XCTAssertTrue(free.isHittable, "The side panel must be visible and reachable")
        XCTAssertLessThanOrEqual(free.frame.maxX, landscape.maxX)
        save("Guanke-iPad-rotated")
        let weeks = labeled("选择教学周，当前")
        XCTAssertTrue(weeks.waitForExistence(timeout: 5))
        weeks.tap()
        let close = labeled("关闭")
        XCTAssertTrue(tappable(close), "Week picker close control is not reachable")
        XCTAssertTrue(labeled("切换学期，").waitForExistence(timeout: 5))
        save("Guanke-iPad-rotated-weeks")
        close.tap()
        XCTAssertTrue(tappable(sync), "Timetable is still covered after closing the week picker")
        device.orientation = .portrait
        XCTAssertTrue(frameIsWide(false), "Unable to return to portrait")
        let gone = XCTNSPredicateExpectation(predicate: NSPredicate(format:"exists == false"), object: free)
        XCTAssertEqual(XCTWaiter.wait(for:[gone],timeout:25),.completed)
        XCTAssertTrue(sync.exists)
        save("Guanke-iPad-upright")
        // Supplementary frame after all required rotation and swipe checks.
        device.orientation = .landscapeLeft
        guard frameIsWide(true), free.waitForExistence(timeout:6) else {return}
        let more=labeled("更多课表操作")
        guard tappable(more) else {return}
        more.tap()
        let style=labeled("课表样式")
        guard tappable(style) else {return}
        style.tap()
        let wall=app.buttons["壁纸"]
        guard wall.waitForExistence(timeout:5) else {return}
        if !wall.isHittable {app.swipeUp()}
        guard tappable(wall) else {return}
        wall.tap()
        let sunset=app.buttons["gk-wall-sunset"]
        guard sunset.waitForExistence(timeout:5) else {return}
        if !sunset.isHittable {app.swipeUp()}
        guard tappable(sunset) else {return}
        sunset.tap()
        let selected=XCTNSPredicateExpectation(predicate:NSPredicate { value,_ in
            (value as? XCUIElement)?.isSelected == true
        },object:sunset)
        guard XCTWaiter.wait(for:[selected],timeout:6) == .completed else {return}
        let apply=app.buttons["应用"]
        guard tappable(apply) else {return}
        apply.tap()
        let done=app.buttons["完成"]
        guard tappable(done) else {return}
        done.tap()
        guard tappable(sync),free.isHittable else {return}
        save("Guanke-iPad-wallpaper")
    }
}
