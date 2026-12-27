import XCTest

/// Exercise UIKit orientation with a real simulated iPad and an empty container.
/// No school login, grades, account data or update downloads are required.
final class RotationTests: XCTestCase {
    private let app = XCUIApplication()
    private var device: XCUIDevice { .shared }

    override func setUpWithError() throws {
        continueAfterFailure = false
        device.orientation = .portrait
        app.launchEnvironment = ["GUANKE_SMOKE":"0", "GUANKE_NETWORK":"0", "GUANKE_ROTATION":"1", "GUANKE_ALERT_QA":"1"]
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
        let expected = NSPredicate { [weak self] _,_ in
            guard let frame = self?.app.frame, !frame.isEmpty else { return false }
            return wide ? frame.width > frame.height : frame.width < frame.height
        }
        return XCTWaiter.wait(for: [XCTNSPredicateExpectation(predicate: expected, object: app)],
                              timeout: 16) == .completed
    }

    private func save(_ label: String) {
        let image = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        image.name = label
        image.lifetime = .keepAlways
        add(image)
    }

    func testNotificationDelivery() {
        let menu = labeled("更多课表操作")
        XCTAssertTrue(menu.waitForExistence(timeout:25))
        menu.tap()
        let item = labeled("课程与考试提醒")
        XCTAssertTrue(item.waitForExistence(timeout:8))
        item.tap()
        let toggle = app.switches.firstMatch
        XCTAssertTrue(toggle.waitForExistence(timeout:10))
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
        let send = labeled("发送测试")
        XCTAssertTrue(send.waitForExistence(timeout:10), "Notifications permission was not granted")
        if !send.isHittable { app.swipeUp() }
        save("Guanke-iPad-notifications")
        send.tap()
        // A real UNCalendarNotificationTrigger runs five seconds after preview.
        // The shell checks its receipt in the app's simulator-only test container.
        Thread.sleep(forTimeInterval:9)
        XCTAssertTrue(app.state == .runningForeground)
        let control = app.switches.firstMatch
        if control.isHittable { control.coordinate(withNormalizedOffset:CGVector(dx:0.92,dy:0.5)).tap() }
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
        let origin = monday.frame.midX
        let step = week>2 ? -1:1
        var expected=week
        for direction in [step,step,-step,-step] {
            let from = (direction>0 ? friday:monday).coordinate(withNormalizedOffset:CGVector(dx:0.5,dy:0.5))
            let to = (direction>0 ? monday:friday).coordinate(withNormalizedOffset:CGVector(dx:0.5,dy:0.5))
            let down=CGVector(dx:0,dy:132)
            from.withOffset(down).press(forDuration:0.09,thenDragTo:to.withOffset(down),withVelocity:.fast,thenHoldForDuration:0.02)
            expected+=direction
            let heading = labeled("选择教学周，当前第 \(expected) 周")
            XCTAssertTrue(heading.waitForExistence(timeout:8), "Pager did not settle on week \(expected)")
            XCTAssertTrue(monday.isHittable && friday.isHittable, "Only part of a week is visible")
            XCTAssertLessThan(abs(monday.frame.midX-origin),app.frame.width*0.10)
            XCTAssertFalse(labeled("此页暂时无法显示").exists)
        }
        print("iPad horizontal swipes returned to week \(week) with both edges visible")
    }

    func testRotateAndInspectSchedule() {
        let sync = labeled("手动同步课表和调停课")
        XCTAssertTrue(sync.waitForExistence(timeout: 25), "Native timetable missing on iPad")
        XCTAssertTrue(frameIsWide(false), "Expected an upright launch")
        XCTAssertFalse(labeled("空闲节次").exists)
        let portrait = app.frame
        print("iPad portrait \(portrait.width)x\(portrait.height)")

        device.orientation = .landscapeLeft
        XCTAssertTrue(frameIsWide(true), "iPad simulator did not rotate")
        let landscape = app.frame
        print("iPad rotated \(landscape.width)x\(landscape.height)")
        let free = app.staticTexts["空闲节次"]
        XCTAssertTrue(free.waitForExistence(timeout: 12), "The daily inspector is missing")
        XCTAssertTrue(app.staticTexts["本周课量"].waitForExistence(timeout: 8))
        XCTAssertGreaterThan(free.frame.midX, landscape.midX)
        checkSwipes()
        let midweek = app.buttons["星期三"]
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
        XCTAssertTrue(close.waitForExistence(timeout: 6))
        XCTAssertTrue(labeled("切换学期，").waitForExistence(timeout: 5))
        save("Guanke-iPad-rotated-weeks")
        close.tap()
        XCTAssertTrue(sync.waitForExistence(timeout: 6))
        device.orientation = .portrait
        XCTAssertTrue(frameIsWide(false), "Unable to return to portrait")
        let gone = XCTNSPredicateExpectation(predicate: NSPredicate(format:"exists == false"), object: free)
        XCTAssertEqual(XCTWaiter.wait(for:[gone],timeout:10),.completed)
        XCTAssertTrue(sync.exists)
        save("Guanke-iPad-upright")
    }
}
