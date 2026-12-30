import SwiftUI
import UIKit
import Foundation
import UniformTypeIdentifiers
import PhotosUI
import CoreTransferable
import ImageIO

// The data channel accepts plain view models from the bundled local engine.
// The separate education site has no script-message handler.
struct Entry {
    fileprivate var raw: [String:Any]
    init(_ source: Any? = nil) { raw = source as? [String:Any] ?? [:] }
    subscript(_ key: String) -> String {
        (raw[key] as? String) ?? (raw[key] as? NSNumber)?.stringValue ?? ""
    }
    func int(_ key: String) -> Int { (raw[key] as? NSNumber)?.intValue ?? Int(self[key]) ?? 0 }
    func number(_ key: String) -> Double { (raw[key] as? NSNumber)?.doubleValue ?? -1 }
    func flag(_ key: String) -> Bool { (raw[key] as? NSNumber)?.boolValue ?? false }
    func group(_ key: String) -> Entry { Entry(raw[key]) }
    func items(_ key: String) -> [Entry] { (raw[key] as? [Any] ?? []).map { Entry($0) } }
    var empty: Bool { raw.isEmpty }
    var accent: Color {
        let colors: [Color] = [.blue, .teal, .orange, .purple, .pink, .cyan, .green, .brown]
        return colors[max(0, int("tone")) % colors.count]
    }
    var signal: Color? {
        guard let code = (raw["signal"] as? NSNumber)?.intValue else { return nil }
        let light:Int, dark:Int
        switch code {
        case 0: light = 0x0A4FA8; dark = 0xA5D7FF
        case 1: light = 0x00634F; dark = 0x77EBC4
        case 2: light = 0x904000; dark = 0xFFC785
        case 3: light = 0x6138A9; dark = 0xDBBCFF
        case 4: light = 0xAA1535; dark = 0xFFADB8
        case 7: light = 0x455972; dark = 0xC4D5EB
        default: return nil
        }
        return Color(uiColor: UIColor { traits in
            let rgb = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(red:CGFloat(rgb >> 16)/255,green:CGFloat((rgb >> 8) & 255)/255,
                           blue:CGFloat(rgb & 255)/255,alpha:1)
        })
    }
    var actionTitle:String { self["title"] }
    var icon: String {
        if self["action"].hasPrefix("studyWeek:") { return "calendar" }
        if self["symbol"].isEmpty || self["symbol"]=="square.grid.2x2" {
            switch self["action"] {
            case "aboutLog": return "clock.arrow.circlepath"
        case "aboutHelp": return "questionmark.circle"
        case "aboutCredits": return "doc.text"
        case "centerPolicy": return "hand.raised"
        case "aboutSite": return "globe"
            case "aboutGitHub": return "chevron.left.forwardslash.chevron.right"
            case "aboutGitee": return "shippingbox"
            case "aboutFeedback": return "bubble.left.and.bubble.right"
            default: break
            }
        }
        if self["type"]=="field" && self["name"]=="name" { return "character.cursor.ibeam" }
        if self["action"]=="weekImage" { return "square.and.arrow.up" }
        if self["action"]=="saveImage" { return "square.and.arrow.up" }
        if self["action"]=="filter:courses" { return "book" }
        if self["action"]=="filter:tasks" { return "checklist" }
        if self["action"]=="filter:plans" { return "calendar.badge.clock" }
        if self["action"]=="agendaPast" { return "clock.arrow.circlepath" }
        if !self["symbol"].isEmpty, UIImage(systemName:self["symbol"]) != nil { return self["symbol"] }
        switch self["action"] {
        case "study:grade": return "chart.bar.fill"
        case "gradeAnalysis": return "chart.line.uptrend.xyaxis"
        case "gradePick": return "line.3.horizontal.decrease.circle"
        case "widget": return "rectangle.stack"
        case "alerts": return "bell.badge"
        case "syncPanel","syncNow": return "arrow.triangle.2.circlepath"
        case "campusLinks": return "globe"
        case "dataTools": return "externaldrive"
        case "export": return "calendar.badge.plus"
        case "version": return "arrow.down.circle"
        case "about": return "info.circle"
        case "study:exam": return "doc.text"
        case "study:attendance": return "checkmark.circle"
        case "study:completion": return "chart.pie"
        case "study:classroom": return "building.2"
        case "changes": return "arrow.left.arrow.right"
        case "free": return "clock"
        case "summaryPanel": return "chart.bar"
        case "find","study:list": return "magnifyingglass"
        case "study:cal","weeks": return "calendar"
        case "study:plan": return "book"
        case "study:result": return "checkmark.rectangle"
        case "study:level": return "medal"
        case "study:inclass": return "pencil.and.outline"
        case "study:teach": return "rectangle.on.rectangle"
        case "terms": return "calendar"
        case "addExam": return "calendar.badge.plus"
        default: return "square.grid.2x2"
        }
    }
}

@MainActor final class Campus: ObservableObject {
    @Published var scene = Entry()
    @Published var selected = "agenda"
    @Published var external = false
    private(set) var paperParent:Entry?
    private var pages: [String:Entry] = [:]
    private var target: String?
    private let keys = ["agenda","table","school","me"]
    private var session = ""
    private var pageDay = Date.distantPast
    func choose(_ key:String) {
        guard keys.contains(key), key != selected, !external else { return }
        if !Calendar.autoupdatingCurrent.isDateInToday(pageDay) { pages.removeAll(keepingCapacity:true) }
        target = key
        selected = key
        dispatch("do","tab:"+key)
    }
    func accept(_ next:Entry) {
        let tab = next["tab"]
        guard keys.contains(tab) else { return }
        // Keep warm tabs only while their data belongs to this session and day.
        // The process-local revision never contains an account identifier.
        let revision = next["session"]
        if revision.isEmpty || revision != session || !Calendar.autoupdatingCurrent.isDateInToday(pageDay) || next.flag("fault") {
            pages.removeAll(keepingCapacity:true)
            session=revision
            pageDay=Date()
        }
        if let requested = target, tab != requested, !next.flag("fault") { return }
        target = nil
        var plain = next.raw
        plain.removeValue(forKey:"modal")
        plain.removeValue(forKey:"toast")
        // Keep the full identifier only in the current, authenticated scene.
        if tab == "me", var rows = plain["rows"] as? [[String:Any]] {
            for i in rows.indices { rows[i].removeValue(forKey:"studentNumber") }
            plain["rows"] = rows
        }
        pages[tab] = Entry(plain)
        if selected != tab { selected = tab }
        if scene.group("modal")["key"].hasPrefix("gridPaper|") {
            if !next.group("modal")["key"].hasPrefix("gridPaper|") {
                let modal=next.group("modal")
                let applied=modal["key"].hasPrefix("gridStyle|") && modal.flag("paperApplied")
                WallpaperStore.shared.leave(in:self,applied:applied)
            } else if applyingPaper && next.group("modal").int("paperError")>scene.group("modal").int("paperError") {
                WallpaperStore.shared.rollback(in:self)
            } else if next.group("modal").flag("paperSaving") {
                applyingPaper=true
            }
        }
        // Leave the originating sheet intact behind the full-screen editor.
        if !next.group("modal")["key"].hasPrefix("gridPaper|") {
            paperParent=nil
        } else if scene.group("modal")["key"].hasPrefix("gridStyle|") {
            paperParent=scene.group("modal")
        }
        scene = next
    }
    func page(_ key:String) -> Entry {
        if key == "me", key == selected, target == nil, scene["tab"] == key, pages[key] != nil {
            return scene
        }
        return pages[key] ?? Entry()
    }
    @Published var toast = ""
    @Published var picking = false
    @Published var applyingPaper=false
    @Published var widgetGuide = false
    var handler: (String) -> Void
    var dismissTask: DispatchWorkItem?
    fileprivate var noticeOpenUntil: ContinuousClock.Instant?
    init(handler: @escaping (String) -> Void) { self.handler = handler }
    func dispatch(_ action: String, _ key: String, _ value: String = "") {
        guard let bytes = try? JSONSerialization.data(withJSONObject:[action,key,value]),
              let command = String(data:bytes,encoding:.utf8) else { return }
        handler(command)
    }
    func tap(_ key: String) {
        // A background refresh may never hand a link off to another app.
        noticeOpenUntil = key == "noticeSource" ? ContinuousClock().now.advanced(by:.seconds(2)) : nil
        guard !applyingPaper else {return}
        if scene.group("modal")["key"].hasPrefix("gridPaper|") {
            if key=="grid:paperApply" {WallpaperStore.shared.apply(to:self);return}
            if key.hasPrefix("grid:wall:"),let wall=Int(key.dropFirst("grid:wall:".count)) {
                WallpaperStore.shared.expect(wall)
            }
        }
        if key == "widget" { widgetGuide = true; return }
        if key == "pick" { picking = true; return }
        if !key.isEmpty { dispatch("do",key) }
    }
    func restore(_ url: URL) {
        DispatchQueue.global(qos:.userInitiated).async { [weak self] in
            let access = url.startAccessingSecurityScopedResource()
            defer { if access { url.stopAccessingSecurityScopedResource() } }
            do {
                let reader = try FileHandle(forReadingFrom:url)
                defer { try? reader.close() }
                let limit = 16 * 1024 * 1024
                guard let bytes = try reader.read(upToCount:limit + 1),
                      !bytes.isEmpty && bytes.count <= limit else { throw CocoaError(.fileReadTooLarge) }
                let body = bytes.base64EncodedString()
                DispatchQueue.main.async { self?.dispatch("restore","",body) }
            } catch {
                DispatchQueue.main.async { self?.show("无法读取文件。JSON 备份最大 16 MB，Excel 最大 4 MB。") }
            }
        }
    }
    func back() { if !applyingPaper {dispatch("back","")} }
    func input(_ item: Entry, _ value: String) { dispatch("field",item["id"],value) }
    func show(_ message: String) {
        if message.isEmpty { return }
        dismissTask?.cancel()
        toast = message
        let work = DispatchWorkItem { [weak self] in self?.toast = "" }
        dismissTask = work
        DispatchQueue.main.asyncAfter(deadline:.now()+2.9,execute:work)
        UIAccessibility.post(notification:.announcement,argument:message)
    }
}

@MainActor @objc(GKNative) public final class NativeHome: NSObject {
    private let campus: Campus
    @objc public let controller: UIViewController
    @objc(initWithHandler:) public init(handler: @escaping (String) -> Void) {
        let state = Campus(handler:handler)
        campus = state
        controller = UIHostingController(rootView:Home().environmentObject(state))
        super.init()
        controller.view.backgroundColor = .systemGroupedBackground
    }
    @objc(apply:) public func apply(_ raw: String) {
        guard raw.utf8.count <= 5_500_000, let bytes = raw.data(using:.utf8),
              let data = try? JSONSerialization.jsonObject(with:bytes) else { return }
        let next = Entry(data)
        guard next.int("version") == 3 else { return }
        campus.accept(next)
        campus.show(next["toast"])
    }
    @objc public var showingSchool: Bool {
        get { campus.external }
        set { campus.external = newValue }
    }
    @objc public var followsSystem: Bool { campus.scene["theme"] == "auto" }
    @objc public var prefersNight: Bool { campus.scene.flag("dark") }
    @objc public func consumeNoticeOpen() -> Bool {
        guard let deadline=campus.noticeOpenUntil else { return false }
        campus.noticeOpenUntil=nil
        return ContinuousClock().now < deadline
    }
    @objc public var homeReady: Bool {
        campus.scene["tab"]=="agenda" && !campus.scene.flag("fault") && !campus.scene.group("home").empty
    }
    @objc public var ready: Bool {
        campus.scene["tab"]=="agenda" ? homeReady : !campus.scene.empty && !campus.scene.flag("fault")
    }
    #if targetEnvironment(simulator)
    @objc public var currentTab: String { campus.scene["tab"] }
    @objc public var agendaSelection: String { campus.scene["filter"] }
    @objc public var agendaHasRows: Bool { campus.scene.items("rows").contains { $0["type"]=="agendaSlot" } }
    @objc public var teachingWeeks: Int { campus.scene.group("week").int("count") }
    @objc public var smokeGridWall:Int { campus.scene.group("week").group("style").int("wall") }
    @objc public var smokeGridVeil:Int { campus.scene.group("week").group("style").int("veil") }
    @objc public var smokePaperDraftReady:Bool {
        guard let row=campus.scene.group("modal").items("rows").first(where:{$0["type"]=="paperPreview"}) else {return false}
        let style=row.group("style")
        return style.int("wall")==3 && style.int("veil")==12 && !campus.applyingPaper
    }
    @objc public var smokeDaily:Bool { campus.scene.group("week").flag("daily") }
    @objc public var weekNumber: Int {
        let wk = campus.scene.group("week")
        let b = wk.items("boards")
        guard b.count == 3, let times = wk.raw["times"] as? [[String]], times.count == 11,
              times.allSatisfy({ $0.count == 2 && $0.allSatisfy({ $0.count == 5 }) }) else { return 0 }
        return b[1].int("week")
    }
    @objc public var toolsAvailable: Bool {
        let actions = campus.scene.items("rows").flatMap { $0.items("choices") }.map { $0["action"] }
        return ["study:grade","study:level","outline","study:completion"].allSatisfy { actions.contains($0) }
    }
    @objc public var selectedDay: Int {
        let lists=campus.scene.group("week").items("boards")
        return lists.count==3 ? lists[1].int("day"):0
    }
    @objc public func smokeCourse() {
        let lists=campus.scene.group("week").items("boards")
        if lists.count==3, let course=lists[1].items("courses").first { campus.tap(course["action"]) }
    }
    @objc(smokeContainsRow:) public func smokeContainsRow(_ kind:String) -> Bool {
        campus.scene.group("modal").items("rows").contains { $0["type"] == kind }
    }
    @objc public var panelKind: String { campus.scene.group("modal").items("rows").first?["type"] ?? "" }
    @objc public var panelTitle: String { campus.scene.group("modal")["title"] }
    @objc public func smoke(_ key: String) {
        if key.hasPrefix("tab:") { campus.choose(String(key.dropFirst(4))) }
        else { campus.tap(key) }
    }
    #endif
}

// Controls supply their own material. Read-only content stays flat, even
// inside a sheet or alongside a button that has a glass effect.
private struct CampusControl<S:Shape>:ViewModifier {
    @Environment(\.campusOpaque) private var opaque
    let shape:S
    var interactive=true
    var tint:Color?=nil
    var colored=false
    func body(content:Content) -> some View {
        if opaque {
            if colored { content }
            else { content.background(tint ?? Color(uiColor:.secondarySystemGroupedBackground),in:shape) }
        } else if #available(iOS 26.0, *) {
            if !interactive { content.glassEffect(.clear,in:shape) }
            else if let tint { content.glassEffect(.clear.tint(tint).interactive(),in:shape) }
            else { content.glassEffect(.clear.interactive(),in:shape) }
        } else if colored {
            // A white label on a custom blue backing needs its original contrast.
            content
        } else if let tint {
            content.background(tint.opacity(0.9),in:shape).background(.thinMaterial,in:shape)
        } else { content.background(.thinMaterial,in:shape) }
    }
}

private struct ReadingSurface:View {
    @Environment(\.campusOpaque) private var opaque
    let radius:CGFloat
    var body:some View {
        RoundedRectangle(cornerRadius:radius,style:.continuous)
            .fill(Color(uiColor:.secondarySystemGroupedBackground).opacity(opaque ? 1:0.42))
    }
}

private extension View {
    // The hit region and the system's lifted preview must use the same path.
    // Do not clip the glass itself: the system draws its refraction outside it.
    func interactionContour<S: Shape>(_ shape:S) -> some View {
        contentShape([.interaction,.contextMenuPreview,.dragPreview,.hoverEffect],shape)
    }
    func cardContour(_ radius:CGFloat) -> some View {
        interactionContour(RoundedRectangle(cornerRadius:radius,style:.continuous))
    }
    func campusBackdrop() -> some View {
        background { Color(uiColor:.systemGroupedBackground).ignoresSafeArea() }
    }
    // NavigationStack and TabView share the system glass and scroll-edge
    // behaviour on iOS 26. Don't put a second material behind their controls.
    @ViewBuilder func campusBars() -> some View {
        if #available(iOS 26.0, *) { self }
        else { self.toolbarBackground(.regularMaterial,for:.navigationBar,.tabBar) }
    }
    @ViewBuilder func sheetActionBar() -> some View {
        if #available(iOS 26.0, *) { self }
        else { self.background(.bar) }
    }
    @ViewBuilder func actionMaterial(prominent: Bool = false) -> some View {
        if #available(iOS 26.0, *) {
            if prominent { self.buttonStyle(.glassProminent) }
            else { self.buttonStyle(.glass) }
        } else {
            if prominent { self.buttonStyle(.borderedProminent) }
            else { self.buttonStyle(.bordered) }
        }
    }
    @ViewBuilder func glassCard(_ radius:CGFloat = 18,tint:Color?=nil) -> some View {
        let shape = RoundedRectangle(cornerRadius:radius,style:.continuous)
        let control=self.buttonBorderShape(.roundedRectangle(radius:radius))
        control.interactionContour(shape).modifier(CampusControl(shape:shape,tint:tint))
    }
    @ViewBuilder func bubble() -> some View {
        let control=self.buttonBorderShape(.capsule).interactionContour(Capsule())
        control.modifier(CampusControl(shape:Capsule()))
    }
    // A list of related controls shares one surface. The individual rows,
    // switches and menus keep their own press feedback and accessibility.
    @ViewBuilder func glassPanel(_ radius:CGFloat,controlsOnly:Bool=true) -> some View {
        let shape=RoundedRectangle(cornerRadius:radius,style:.continuous)
        if !controlsOnly { self.surface(radius) }
        else { self.modifier(CampusControl(shape:shape,interactive:false)) }
    }
    // Apply before the colour layer so it stays behind the text. An opaque
    // material here would override the user's palette or wallpaper opacity.
    @ViewBuilder func colorControl<S:Shape>(_ shape:S,active:Bool=true) -> some View {
        if active { self.modifier(CampusControl(shape:shape,colored:true)) }
        else { self }
    }
    func surface(_ radius: CGFloat = 19) -> some View {
        self.background { ReadingSurface(radius:radius) }
    }
    @ViewBuilder func adaptTabs() -> some View {
        if #available(iOS 18.0, *) { self.tabViewStyle(.sidebarAdaptable) }
        else { self }
    }
}

private struct LocalImport: ViewModifier {
    @EnvironmentObject var app: Campus
    let sheet: Bool
    func body(content: Content) -> some View {
        let presented = Binding<Bool>(get:{
            app.picking && sheet == !app.scene.group("modal").empty
        },set:{ if !$0 { app.picking = false } })
        content.fileImporter(isPresented:presented, allowedContentTypes:[
            UTType.json,UTType.spreadsheet,UTType(filenameExtension:"xls") ?? .data,
            UTType(filenameExtension:"xlsx") ?? .data]) { result in
                if case let .success(url) = result { app.restore(url) }
        }
    }
}

private struct Announcement: View {
    @Environment(\.campusReducedMotion) var reduced
    @EnvironmentObject var app: Campus
    var body: some View {
        Group { if !app.toast.isEmpty {
            Text(app.toast).font(.subheadline.weight(.medium))
                .multilineTextAlignment(.center)
                .padding(.vertical,12).padding(.horizontal,18)
                .surface(12)
                .frame(maxWidth:500).padding(.horizontal,18).padding(.top,8)
                .allowsHitTesting(false)
                .transition(reduced ? .identity:.opacity.combined(with:.move(edge:.top)))
        }}.animation(reduced ? nil:.easeOut(duration:0.235),value:app.toast)
    }
}

private enum CampusMotionKey:EnvironmentKey {
    static let defaultValue=false
}
private extension EnvironmentValues {
    var campusOpaque:Bool { accessibilityReduceTransparency || colorSchemeContrast == .increased }
    var campusReducedMotion:Bool {
        get { accessibilityReduceMotion || self[CampusMotionKey.self] }
        set { self[CampusMotionKey.self]=newValue }
    }
}

private struct Home: View {
    @State private var windowSize=CGSize.zero
    @EnvironmentObject var app: Campus
    private var presenting: Binding<Bool> {
        // Ignore a late dismissal from the previous sheet after a quick save → edit.
        let presentedKey = app.scene.group("modal")["key"]
        return Binding(get:{ !app.scene.group("modal").empty && !app.external },
                set:{ visible in
                    if !visible && !app.external && !presentedKey.isEmpty &&
                        app.scene.group("modal")["key"] == presentedKey {
                        app.tap("close")
                    }
                })
    }
    var body: some View {
        let selected = Binding<String>(get:{ app.selected },set:{ app.choose($0) })
        TabView(selection:selected) {
            TabScreen(key:"agenda")
                .tabItem { Label("首页",systemImage:"house.fill") }.tag("agenda")
            TabScreen(key:"table")
                .tabItem { Label("课表",systemImage:"calendar") }.tag("table")
            TabScreen(key:"school")
                .tabItem { Label("教务",systemImage:"graduationcap.fill") }.tag("school")
            TabScreen(key:"me")
                .tabItem { Label("我的",systemImage:"person.crop.circle") }.tag("me")
        }
        .adaptTabs()
        .campusBackdrop()
        .background {
            GeometryReader { proxy in
                Color.clear.onAppear {windowSize=proxy.size}
                    .onChange(of:proxy.size) { windowSize=$0 }
            }.ignoresSafeArea(.keyboard)
        }
        .modifier(LocalImport(sheet:false))
        .overlay(alignment:.top) { Announcement() }
        .sheet(isPresented:$app.widgetGuide) { WidgetGuide(window:$windowSize).modifier(CampusSheetMaterial()) }
        .sheet(isPresented:presenting) {
            FormPanel(window:$windowSize)
                .modifier(CampusSheetMaterial(holidays:app.scene.group("modal")["key"].hasPrefix("holidays|")))
                .environmentObject(app)
                .modifier(LocalImport(sheet:true))
                .presentationDragIndicator(.visible)
        }
        .environment(\.campusReducedMotion,app.scene.flag("reduceMotion"))
        .environment(\.locale,Locale(identifier:"zh-Hans"))
        .preferredColorScheme(app.scene["theme"]=="dark" ? .dark : app.scene["theme"]=="light" ? .light:nil)
    }
}

// WidgetKit installation is initiated from the system widget gallery.
// A re-signed IPA can retain the extension but lose its shared container.
private struct CampusSheetMaterial: ViewModifier {
    @Environment(\.campusOpaque) private var opaque
    var holidays=false
    @ViewBuilder func body(content: Content) -> some View {
        if #available(iOS 16.4, *) {
            if opaque { content.presentationBackground(Color(uiColor:.systemGroupedBackground)) }
            else if holidays { content.presentationBackground(.regularMaterial) }
            else { content.presentationBackground(.thinMaterial) }
        } else { content }
    }
}

private struct WidgetGuide: View {
    @Binding var window:CGSize
    @State private var measured:CGFloat=0
    @Environment(\.dismiss) private var dismiss
    private let installed:Bool = Bundle.main.builtInPlugInsURL.map {
        FileManager.default.fileExists(atPath:$0.appendingPathComponent("GuankeWidget.appex").path)
    } ?? false
    private let shared:Bool = Bundle.main.bundleIdentifier.map {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier:"group."+$0) != nil
    } ?? false

    var body:some View {
        NavigationStack {
            ScrollView {
                VStack(alignment:.leading,spacing:16) {
                    VStack(alignment:.leading,spacing:12) {
                        Label("i莞大 · 今日安排",systemImage:"calendar")
                            .font(.title3.bold()).foregroundStyle(.tint)
                        if !installed {
                            Text("当前安装包没有小组件。请安装包含小组件的版本，再到主屏幕添加。")
                        } else if shared {
                            Text("添加后就能在主屏幕查看今天的安排。课表有变化时，打开 i莞大 同步，系统会在稍后刷新小组件。")
                        } else {
                            Text("当前安装方式未开启课表共享。小组件可以显示日期和作息，轻点就能打开 i莞大 查看课表。")
                        }
                    }
                    .fixedSize(horizontal:false,vertical:true).frame(maxWidth:.infinity,alignment:.leading)
                    .padding(18).surface(22)
                    if installed {
                        Text("添加到主屏幕").font(.headline)
                        step(1,"长按主屏幕上的空白处，直到图标开始抖动。")
                        step(2,"轻点左上角的「编辑」，选择「添加小组件」。如果看到的是加号，直接轻点加号。")
                        step(3,"搜索「i莞大」，左右轻扫选择尺寸，轻点「添加小组件」，再轻点「完成」。")
                        Text("搜不到 i莞大 时，请先打开一次应用。自行签名安装时，请保留小组件扩展并为它签名。")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                }
                .lineSpacing(4).padding(20).frame(maxWidth:600)
                .modifier(PanelHeight(value:$measured))
            }
            .frame(maxWidth:.infinity)
            .navigationTitle("桌面小组件").navigationBarTitleDisplayMode(.inline)
            .campusBars()
            .toolbar {
                ToolbarItem(placement:.confirmationAction) { Button("完成") { dismiss() } }
            }
        }
        .modifier(PanelSizing(window:window,measured:measured))
    }
    private func step(_ n:Int,_ text:String)->some View {
        HStack(alignment:.top,spacing:12) {
            Image(systemName:"\(n).circle.fill").font(.title2).foregroundStyle(.tint)
            Text(text).fixedSize(horizontal:false,vertical:true)
        }.accessibilityElement(children:.combine)
    }
}

private struct TabScreen: View {
    @EnvironmentObject var app: Campus
    let key: String
    var body: some View {
        let data = app.page(key)
        NavigationStack {
            if data.empty { ProgressView().controlSize(.large) }
            else if key=="agenda" { Dashboard(screen:data).modifier(Arrival()) }
            else if key=="me", let profile=ProfileContent(screen:data) {
                ProfilePage(screen:data,profile:profile).modifier(Arrival())
            }
            else if key=="school", let school=SchoolContent(screen:data) {
                SchoolPage(screen:data,school:school).modifier(Arrival())
            }
            else { Landing(screen:data).modifier(Arrival()) }
        }
        .campusBackdrop()
    }
}

// Keep the filters in place while changing a timeline. IDs survive a
// pagination append. System controls still provide their own press feedback.
private struct Arrival: ViewModifier {
    @Environment(\.campusReducedMotion) var reduced
    @State private var visible = false
    func body(content:Content) -> some View {
        content.opacity(visible || reduced ? 1:0.72)
            .offset(y:visible || reduced ? 0:5)
            .onAppear {
                guard !visible else { return }
                if reduced { visible = true }
                else { withAnimation(.easeOut(duration:0.17)) { visible = true } }
            }
    }
}
private struct Dashboard: View {
    @Environment(\.horizontalSizeClass) private var size
    @Environment(\.dynamicTypeSize) private var type
    let screen:Entry
    var body:some View {
        let home=screen.group("home")
        GeometryReader { geo in
            let minimumWidth:CGFloat=type > .large ? 900:790
            let tablet=UIDevice.current.userInterfaceIdiom == .pad
            let split=tablet && size == .regular && geo.size.width>=minimumWidth && type < .xxxLarge
            if split {
                TabletDashboard(screen:screen,home:home,space:geo.size)
            } else {
                ScrollView {
                    LazyVStack(alignment:.leading,spacing:18) {
                        TodaySummary(home:home,tablet:tablet)
                        TodaySchedule(home:home,screen:screen)
                    }.padding(.horizontal,16).padding(.top,10).padding(.bottom,24)
                        .frame(maxWidth:680).frame(maxWidth:.infinity)
                }
            }
        }
        .campusBackdrop()
        .navigationTitle("首页").toolbar(.hidden,for:.navigationBar)
        .campusBars()
    }
}

// Keep the date and teaching week together, with a quieter term caption.
private struct TodayDate:View {
    let home:Entry
    var tablet=false
    @ViewBuilder private var day:some View {
        if !home["dateLabel"].isEmpty {
            Text(home["dateLabel"]).font(tablet ? .body.weight(.medium):.subheadline.weight(.medium))
        }
    }
    @ViewBuilder private var week:some View {
        if !home["weekLabel"].isEmpty {
            Text(home["weekLabel"]).font(tablet ? .subheadline.weight(.semibold):.footnote.weight(.semibold))
                .foregroundStyle(Color.accentColor)
        }
    }
    var body:some View {
        VStack(alignment:.leading,spacing:2) {
            if !home["dateLabel"].isEmpty || !home["weekLabel"].isEmpty {
                ViewThatFits(in:.horizontal) {
                    HStack(alignment:.firstTextBaseline,spacing:10) { day; week }
                    VStack(alignment:.leading,spacing:2) { day; week }
                }.monospacedDigit()
            }
            if !home["term"].isEmpty {
                Text(home["term"]).font(tablet ? .footnote:.caption).foregroundStyle(.secondary)
            }
        }
        .lineLimit(nil).fixedSize(horizontal:false,vertical:true)
        .accessibilityElement(children:.combine)
    }
}

// One scroll surface keeps the two columns aligned as a window is resized.
// Only spacing depends on the viewport; content owns its natural height.
private struct TabletDashboard:View {
    @Environment(\.dynamicTypeSize) private var type
    @Environment(\.campusReducedMotion) private var reduced
    let screen:Entry
    let home:Entry
    let space:CGSize
    private var gap:CGFloat { min(22,max(15,min(space.width/50,space.height/44))) }
    private var header:some View {
        VStack(alignment:.leading,spacing:gap) {
            HStack(alignment:.center,spacing:gap) {
                VStack(alignment:.leading,spacing:7) {
                    Text(home["greeting"]).font(.largeTitle.bold()).accessibilityAddTraits(.isHeader)
                    TodayDate(home:home,tablet:true)
                }
                .fixedSize(horizontal:false,vertical:true)
                .frame(maxWidth:.infinity,alignment:.leading)
                TodayControls(home:home,tablet:true)
            }
            let notice=home.group("notice")
            if notice["action"]=="noticeList", !notice["source"].isEmpty,
               !notice["title"].trimmingCharacters(in:.whitespacesAndNewlines).isEmpty {
                TodayNotice(notice:notice,tablet:true).modifier(Arrival())
            }
        }
    }
    private var overview:some View {
        let hero=home.group("hero")
        let metrics=home.items("metrics")
        let hintsOnly=TodayMetric.allHints(metrics)
        let inset=gap*0.8
        return VStack(alignment:.leading,spacing:gap) {
            if !hero.empty { TodayFocus(hero:hero,tabletGap:gap) }
            if !metrics.isEmpty {
                MetricGrid(columns:type >= .xxLarge ? 1:2,gap:inset) {
                    ForEach(metrics.indices,id:\.self) { index in
                        TodayMetric(metric:metrics[index],hintsOnly:hintsOnly,tabletGap:gap)
                    }
                }
            }
        }
    }
    var body:some View {
        let expanded=home.flag("expanded")
        ScrollView {
            VStack(alignment:.leading,spacing:gap+4) {
                header
                HStack(alignment:.top,spacing:gap+6) {
                    overview.frame(maxWidth:.infinity,alignment:.topLeading)
                    TabletTimeline(home:home,screen:screen,gap:gap)
                        .frame(maxWidth:.infinity,alignment:.topLeading)
                }
                if expanded {
                    AgendaPage(screen:screen)
                        .transition(reduced ? .identity:.opacity.combined(with:.offset(y:8)))
                } else {
                    let warnings=screen.items("rows").filter { $0["type"]=="warning" }
                    ForEach(warnings.indices,id:\.self) { index in Note(item:warnings[index]) }
                }
            }
            .animation(reduced ? nil:.easeInOut(duration:0.21),value:expanded)
            .frame(maxWidth:1190).frame(maxWidth:.infinity)
            .padding(.horizontal,gap+10).padding(.top,gap+6).padding(.bottom,gap+18)
        }
        .scrollDismissesKeyboard(.interactively)
    }
}

private struct TabletTimeline:View {
    @EnvironmentObject private var app:Campus
    let home:Entry
    let screen:Entry
    let gap:CGFloat
    private var heading:some View {
        HStack(spacing:12) {
            Text(home.flag("hasEvents") ? "今日时间轴":"课程时间轴").font(.title2.bold()).accessibilityAddTraits(.isHeader)
                .frame(maxWidth:.infinity,alignment:.leading)
            if !home.flag("demo") && home.group("hero")["action"] != "homeTable" {
                Button { app.tap("homeTable") } label: {
                    HStack(spacing:5) {
                        Text("完整课表")
                        Image(systemName:"chevron.right").font(.caption.bold())
                    }.font(.body.weight(.medium)).padding(.horizontal,12).frame(minHeight:44)
                }.buttonStyle(.plain).foregroundStyle(Color.accentColor).bubble().accessibilityLabel("完整课表")
            }
        }
    }
    private var emptyState:some View {
        let plan = !home["emptyAction"].isEmpty
        let tint=plan ? Color.accentColor:Color.orange
        return VStack(spacing:14) {
            Image(systemName:plan ? "calendar":"sun.max")
                .font(.largeTitle.weight(.medium)).foregroundStyle(tint)
                .padding(18).background(tint.opacity(0.11),in:Circle())
                .accessibilityHidden(true)
            Text(home["emptyTitle"]).font(.title3.bold())
            if !home["emptySub"].isEmpty {
                Text(home["emptySub"]).font(.body).foregroundStyle(.secondary)
            }
            if plan { Label("查看安排",systemImage:"chevron.right").foregroundStyle(tint) }
        }
        .multilineTextAlignment(.center).fixedSize(horizontal:false,vertical:true)
        .padding(.vertical,gap*2).frame(maxWidth:.infinity).cardContour(20)
    }
    var body:some View {
        let timeline=home.items("timeline")
        VStack(alignment:.leading,spacing:gap) {
            VStack(spacing:0) {
                heading.padding(.bottom,gap*0.5)
                Divider()
                if timeline.isEmpty {
                    if home["emptyAction"].isEmpty { emptyState }
                    else {
                        Button { app.tap(home["emptyAction"]) } label: { emptyState }
                            .buttonStyle(.plain)
                    }
                } else {
                    ForEach(timeline.indices,id:\.self) { index in
                        TodayLesson(item:timeline[index],first:index==0,last:index==timeline.count-1,tabletGap:gap)
                    }
                }
            }
            .padding(.horizontal,gap+3).padding(.top,gap-4).padding(.bottom,8)
            .surface(24)
            TodayActions(home:home,screen:screen,tablet:true)
        }
    }
}

private struct TodayNotice: View {
    @EnvironmentObject private var app:Campus
    @Environment(\.campusReducedMotion) private var reduced
    let notice:Entry
    var tablet=false
    var body:some View {
        let title=notice["title"]
        let source=notice["source"]
        let date=notice["date"]
        let category=Label(source,systemImage:"megaphone.fill")
            .font(.footnote.weight(.semibold)).foregroundStyle(Color.accentColor)
        let stamp=Text(date).font(.footnote).monospacedDigit().foregroundStyle(.secondary)
        Button { app.tap(notice["action"]) } label: {
            HStack(spacing:8) {
                VStack(alignment:.leading,spacing:4) {
                    if date.isEmpty { category }
                    else {
                        ViewThatFits(in:.horizontal) {
                            HStack(alignment:.firstTextBaseline,spacing:10) { category; stamp }.fixedSize()
                            VStack(alignment:.leading,spacing:3) { category; stamp }
                        }
                    }
                    Text(title).font(tablet ? .body:.subheadline).foregroundStyle(.primary)
                }.lineLimit(nil).fixedSize(horizontal:false,vertical:true)
                    .frame(maxWidth:.infinity,alignment:.leading)
                Image(systemName:"chevron.right").font(.caption.bold()).foregroundStyle(.tertiary)
            }.multilineTextAlignment(.leading).padding(.horizontal,tablet ? 18:13).padding(.vertical,tablet ? 14:6)
                .frame(maxWidth:.infinity,minHeight:44).cardContour(15)
                .contentTransition(reduced ? .identity:.opacity)
                .animation(reduced ? nil:.easeOut(duration:0.18),value:title)
        }.buttonStyle(.plain).glassCard(15)
            .accessibilityLabel([source,date,title].filter{ !$0.isEmpty }.joined(separator:"，"))
            .accessibilityHint("查看学校和教务通知列表")
    }
}

private struct TodayControls:View {
    @EnvironmentObject private var app:Campus
    let home:Entry
    var tablet=false
    var body:some View {
        HStack(spacing:tablet ? 12:8) {
            if !home["syncAction"].isEmpty && home["syncAction"] != home.group("hero")["action"] {
                let sync=home["sync"].isEmpty ? "同步":home["sync"]
                Button { app.tap(home["syncAction"]) } label: {
                    HStack(spacing:5) {
                        if home.flag("busy") { ProgressView().controlSize(.small) }
                        else { Image(systemName:"arrow.triangle.2.circlepath") }
                        if !home["sync"].isEmpty { Text(sync).fixedSize(horizontal:false,vertical:true) }
                    }.font(tablet ? .body.weight(.medium):.subheadline.weight(.medium)).padding(.horizontal,tablet ? 16:12)
                        .frame(minWidth:44,minHeight:tablet ? 48:44)
                        .interactionContour(Capsule())
                }.buttonStyle(.plain).bubble().accessibilityLabel(sync)
            }
            Button { app.tap("settings") } label: {
                Image(systemName:"gearshape").font(.headline).frame(width:tablet ? 48:44,height:tablet ? 48:44)
                    .interactionContour(Circle())
            }.buttonStyle(.plain).bubble().accessibilityLabel("设置")
        }.foregroundStyle(Color.accentColor).modifier(PanelGlassGroup())
    }
}

private struct TodaySummary: View {
    @Environment(\.dynamicTypeSize) private var type
    let home:Entry
    var tablet=false
    var body:some View {
        let actions=type >= .xxLarge ? AnyLayout(VStackLayout(alignment:.leading,spacing:8)) :
            AnyLayout(HStackLayout(alignment:.center,spacing:8))
        let metrics=home.items("metrics")
        let hintsOnly=TodayMetric.allHints(metrics)
        VStack(alignment:.leading,spacing:14) {
            VStack(alignment:.leading,spacing:3) {
                actions {
                    Text(home["greeting"]).font(.title2.bold()).accessibilityAddTraits(.isHeader)
                        .frame(maxWidth:.infinity,alignment:.leading)
                    TodayControls(home:home,tablet:tablet)
                }
                TodayDate(home:home)
                let notice=home.group("notice")
                if notice["action"]=="noticeList", !notice["source"].isEmpty,
                   !notice["title"].trimmingCharacters(in:.whitespacesAndNewlines).isEmpty {
                    TodayNotice(notice:notice,tablet:tablet).padding(.top,7).modifier(Arrival())
                }
            }
            let hero=home.group("hero")
            if !hero.empty { TodayFocus(hero:hero) }
            if !metrics.isEmpty {
                MetricGrid(columns:type >= .xxLarge ? 1:2) {
                    ForEach(metrics.indices,id:\.self) { index in
                        TodayMetric(metric:metrics[index],hintsOnly:hintsOnly)
                    }
                }
            }
        }
    }
}

private struct TodayFocus: View {
    @EnvironmentObject private var app:Campus
    @Environment(\.campusReducedMotion) private var reduced
    @Environment(\.dynamicTypeSize) private var type
    let hero:Entry
    var tabletGap:CGFloat?=nil
    private var card:some View {
        let tablet=tabletGap != nil
        let gap=tabletGap ?? 0
        let bodyFont:Font=tablet ? .body:.subheadline
        let stack=type >= .xxLarge
        let line=stack ? AnyLayout(VStackLayout(alignment:.leading,spacing:6)) :
            AnyLayout(HStackLayout(alignment:.center,spacing:8))
        let place=[hero["room"],hero["campus"]].filter { !$0.isEmpty }.joined(separator:" · ")
        let login=hero["state"]=="login"
        let icon=login ? "building.columns" : hero.flag("event") ? "calendar.badge.clock":"clock"
        let shape=RoundedRectangle(cornerRadius:24,style:.continuous)
        return VStack(alignment:.leading,spacing:tablet ? gap-2:10) {
            line {
                if !hero["label"].isEmpty {
                    Label(hero["label"],systemImage:icon).font(bodyFont.bold())
                }
                if !stack { Spacer(minLength:0) }
                if !hero["countdown"].isEmpty {
                    Text(hero["countdown"]).font(bodyFont.weight(.semibold)).monospacedDigit()
                        .contentTransition(reduced ? .identity:.opacity)
                        .animation(reduced ? nil:.easeOut(duration:0.18),value:hero["countdown"])
                }
                if !hero["action"].isEmpty && !stack {
                    Image(systemName:"chevron.right").font(.footnote.bold()).accessibilityHidden(true)
                }
            }
            if !hero["name"].isEmpty {
                Text(hero["name"]).font(tablet ? .title.bold():.title2.bold()).fixedSize(horizontal:false,vertical:true)
            }
            if !hero["teacher"].isEmpty { Label(hero["teacher"],systemImage:"person") }
            if !hero["time"].isEmpty && !place.isEmpty {
                ViewThatFits(in:.horizontal) {
                    HStack(spacing:14) {
                        Label(hero["time"],systemImage:"clock").monospacedDigit()
                        Label(place,systemImage:"mappin.and.ellipse")
                    }.fixedSize()
                    VStack(alignment:.leading,spacing:8) {
                        Label(hero["time"],systemImage:"clock").monospacedDigit()
                        Label(place,systemImage:"mappin.and.ellipse")
                    }
                }
            } else if !hero["time"].isEmpty {
                Label(hero["time"],systemImage:"clock").monospacedDigit()
            } else if !place.isEmpty {
                Label(place,systemImage:"mappin.and.ellipse")
            }
            if !hero["hint"].isEmpty {
                if login {
                    Label(hero["hint"],systemImage:"arrow.right.circle.fill")
                        .font(bodyFont.weight(.semibold))
                } else { Text(hero["hint"]).font(bodyFont).lineSpacing(3) }
            }
        }.font(bodyFont).foregroundStyle(Color.white).multilineTextAlignment(.leading)
            .fixedSize(horizontal:false,vertical:true)
            .padding(tablet ? gap+7:18).padding(.vertical,tablet ? 6:0)
            .frame(maxWidth:.infinity,alignment:.leading)
            .colorControl(shape,active:!hero["action"].isEmpty)
            .background(LinearGradient(colors:[Color(red:0.06,green:0.35,blue:0.76),
                                               Color(red:0.25,green:0.20,blue:0.65)],
                                       startPoint:.topLeading,endPoint:.bottomTrailing),in:shape)
            .interactionContour(shape)
            .accessibilityElement(children:.combine)
    }
    var body:some View {
        if hero["action"].isEmpty { card }
        else {
            Button { app.tap(hero["action"]) } label: { card }.buttonStyle(.plain)
        }
    }
}

// Choose one column count from the widest intrinsic label or value in the
// whole group. The final single column can wrap, including at accessibility
// sizes. Never compress the font of an individual number to fit its cell.
private struct MetricGrid:Layout {
    let columns:Int
    var gap:CGFloat=10
    private func measure(_ children:Subviews,width proposed:CGFloat?) -> (CGSize,[CGRect]) {
        guard !children.isEmpty else { return (.zero,[]) }
        let maximum=min(children.count,max(1,columns))
        let intrinsic=children.map { max(CGFloat(44),ceil($0.sizeThatFits(.unspecified).width)) }
        let widest=intrinsic.max() ?? 1
        let ideal=widest*CGFloat(maximum)+gap*CGFloat(maximum-1)
        let width=max(1,proposed?.isFinite == true ? (proposed ?? ideal):ideal)
        var count=maximum
        // Three related scores stay together. A longer label may borrow
        // spare room before the whole group switches to one column.
        let triple=children.count==3 && maximum==3
        let spare=width-intrinsic.reduce(0,+)-2*gap
        while count>1 && widest*CGFloat(count)+gap*CGFloat(count-1)>width {
            if triple {
                if spare<0 { count=1 }
                break
            }
            count = count==4 ? 2:count-1
        }
        let cell=(width-gap*CGFloat(count-1))/CGFloat(count)
        let widths:[CGFloat]
        if triple && count==3 && widest>cell {
            widths=intrinsic.map { $0+spare/3 }
        } else {
            widths=Array(repeating:cell,count:count)
        }
        var frames:[CGRect]=[]
        var y:CGFloat=0
        for start in stride(from:0,to:children.count,by:count) {
            let end=min(start+count,children.count)
            let metrics=(start..<end).map { index in
                children[index].dimensions(in:ProposedViewSize(width:widths[index-start],height:nil))
            }
            let baselines=metrics.map { $0[VerticalAlignment.firstTextBaseline] }
            let baseline=baselines.max() ?? 0
            let descent=metrics.indices.map { metrics[$0].height-baselines[$0] }.max() ?? 0
            var x:CGFloat=0
            for index in metrics.indices {
                let inset=baseline-baselines[index]
                frames.append(CGRect(x:x,y:y+inset,width:widths[index],height:baseline+descent-inset))
                x+=widths[index]+gap
            }
            y+=baseline+descent+(end==children.count ? 0:gap)
        }
        return (CGSize(width:width,height:y),frames)
    }
    func sizeThatFits(proposal:ProposedViewSize,subviews:Subviews,cache:inout ())->CGSize {
        measure(subviews,width:proposal.width).0
    }
    func placeSubviews(in bounds:CGRect,proposal:ProposedViewSize,subviews:Subviews,cache:inout ()) {
        let frames=measure(subviews,width:bounds.width).1
        for i in frames.indices {
            let frame=frames[i]
            subviews[i].place(at:CGPoint(x:bounds.minX+frame.minX,y:bounds.minY+frame.minY),
                              anchor:.topLeading,proposal:ProposedViewSize(frame.size))
        }
    }
}

private extension Font {
    static var campusMetric:Font { .system(.title3,design:.rounded,weight:.bold) }
    static var campusMetricLabel:Font { .caption.weight(.medium) }
}

private struct TodayMetric: View {
    @EnvironmentObject private var app:Campus
    @Environment(\.campusReducedMotion) private var reduced
    let metric:Entry
    let hintsOnly:Bool
    var tabletGap:CGFloat?=nil
    static func allHints(_ metrics:[Entry])->Bool {
        !metrics.isEmpty && metrics.allSatisfy {
            ($0["value"].isEmpty || $0["value"]=="—") && !$0["detail"].isEmpty
        }
    }
    private var symbol:String {
        if !metric["symbol"].isEmpty { return metric.icon }
        switch metric["id"] {
        case "today":return "calendar"
        case "exam":return "doc.text"
        case "credits":return "chart.pie.fill"
        default:return "chart.bar.fill"
        }
    }
    private var tile:some View {
        let accent=metric.accent
        let progress=metric.number("progress")
        let tablet=tabletGap != nil
        let gap=tabletGap ?? 13
        let bodyFont:Font=tablet ? .body:.subheadline
        let valueFont:Font=tablet ? .title2:.title3
        let value=metric["value"].isEmpty ? "—":metric["value"]
        return VStack(alignment:.leading,spacing:tablet ? gap*0.45:6) {
            HStack(alignment:.firstTextBaseline,spacing:6) {
                Image(systemName:symbol).foregroundStyle(accent).accessibilityHidden(true)
                Text(metric["title"]).foregroundStyle(.secondary)
            }.font(bodyFont.weight(.semibold))
            if !hintsOnly {
                Text(value).font(valueFont.bold()).monospacedDigit()
                    .accessibilityLabel(value=="—" ? "暂无数据":value)
                    .contentTransition(reduced ? .identity:.opacity)
                    .animation(reduced ? nil:.easeOut(duration:0.17),value:value)
            }
            if !metric["detail"].isEmpty {
                Text(metric["detail"]).font(hintsOnly ? bodyFont.weight(.medium):(tablet ? .subheadline:.caption))
                    .foregroundStyle(hintsOnly ? Color.primary:Color.secondary)
            }
            if progress>=0 { ProgressView(value:min(1,progress)).tint(accent).controlSize(.small) }
        }.lineLimit(nil).multilineTextAlignment(.leading).fixedSize(horizontal:false,vertical:true).padding(gap)
            .frame(maxWidth:.infinity,maxHeight:.infinity,alignment:.topLeading)
            .cardContour(18).accessibilityElement(children:.combine)
    }
    var body:some View {
        if metric["action"].isEmpty { tile.surface(18) }
        else { Button { app.tap(metric["action"]) } label: { tile }.buttonStyle(.plain).glassCard(18) }
    }
}

private struct TodayActions:View {
    @EnvironmentObject private var app:Campus
    @Environment(\.dynamicTypeSize) private var type
    let home:Entry
    let screen:Entry
    var tablet=false
    var body:some View {
        let expanded=home.flag("expanded")
        let add=expanded && !screen["action"].isEmpty ? screen["action"]:"homeAdd"
        let title=expanded && !screen["actionLabel"].isEmpty ? screen["actionLabel"]:"添加安排"
        let line=type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment:.leading,spacing:6)) :
            AnyLayout(HStackLayout(alignment:.center,spacing:tablet ? 14:10))
        line {
            Button { app.tap("homePlans") } label: {
                Label(expanded ? "收起安排":"全部安排",systemImage:expanded ? "chevron.up":"chevron.down")
                    .frame(maxWidth:.infinity,minHeight:tablet ? 38:34)
            }.actionMaterial().accessibilityValue(expanded ? "已展开":"已收起")
            Button { app.tap(add) } label: {
                Label(title,systemImage:"plus").frame(maxWidth:.infinity,minHeight:tablet ? 38:34)
            }.actionMaterial(prominent:true)
        }.font(tablet ? .body.weight(.semibold):.subheadline.weight(.semibold))
    }
}

private struct TodaySchedule: View {
    @EnvironmentObject private var app:Campus
    @Environment(\.campusReducedMotion) private var reduced
    @Environment(\.dynamicTypeSize) private var type
    let home:Entry
    let screen:Entry
    private var emptyState:some View {
        let plan = !home["emptyAction"].isEmpty
        let tint = plan ? Color.accentColor:Color.orange
        return HStack(spacing:12) {
            Image(systemName:plan ? "calendar":"sun.max").font(.title).foregroundStyle(tint)
                .frame(width:48,height:48).background(tint.opacity(0.1),in:Circle())
                .accessibilityHidden(true)
            VStack(alignment:.leading,spacing:5) {
                Text(home["emptyTitle"]).font(.headline)
                if !home["emptySub"].isEmpty {
                    Text(home["emptySub"]).font(.subheadline).foregroundStyle(.secondary)
                }
            }.frame(maxWidth:.infinity,alignment:.leading)
            if plan {
                Image(systemName:"chevron.right").font(.footnote.bold())
                    .foregroundStyle(Color.accentColor).accessibilityHidden(true)
            }
        }.multilineTextAlignment(.leading).padding(16)
    }
    var body:some View {
        let timeline=home.items("timeline")
        let expanded=home.flag("expanded")
        let line=type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment:.leading,spacing:6)) :
            AnyLayout(HStackLayout(alignment:.center,spacing:10))
        LazyVStack(alignment:.leading,spacing:12) {
            line {
                Text(home.flag("hasEvents") ? "今日时间轴":"课程时间轴").font(.headline).accessibilityAddTraits(.isHeader)
                    .frame(maxWidth:.infinity,alignment:.leading)
                if !home.flag("demo") && home.group("hero")["action"] != "homeTable" {
                    Button { app.tap("homeTable") } label: {
                        HStack(spacing:4) {
                            Text("完整课表")
                            Image(systemName:"chevron.right").font(.caption.bold())
                        }.font(.subheadline.weight(.medium)).padding(.horizontal,12).frame(minHeight:44)
                    }.buttonStyle(.plain).foregroundStyle(Color.accentColor).bubble()
                }
            }
            if timeline.isEmpty {
                if home["emptyAction"].isEmpty { emptyState.surface() }
                else {
                    Button { app.tap(home["emptyAction"]) } label: { emptyState }
                        .buttonStyle(.plain).glassCard(19)
                }
            } else {
                VStack(spacing:0) {
                    ForEach(timeline.indices,id:\.self) { i in
                        TodayLesson(item:timeline[i],first:i==0,last:i==timeline.count-1)
                    }
                }.padding(.horizontal,15).padding(.vertical,5).surface(19)
            }
            TodayActions(home:home,screen:screen)
            if expanded {
                AgendaPage(screen:screen)
                    .transition(reduced ? .identity:.opacity.combined(with:.offset(y:8)))
            } else {
                let warnings=screen.items("rows").filter { $0["type"]=="warning" }
                ForEach(warnings.indices,id:\.self) { i in Note(item:warnings[i]) }
            }
        }.animation(reduced ? nil:.easeInOut(duration:0.21),value:expanded)
    }
}

private struct TodayLesson: View {
    @EnvironmentObject private var app:Campus
    @Environment(\.dynamicTypeSize) private var type
    let item:Entry
    let first,last:Bool
    var tabletGap:CGFloat?=nil
    private var color:Color {
        switch item["state"] {
        case "active":return .green
        case "next":return .blue
        case "ended":return .secondary
        default:return Entry(["tone":item.int("color")]).accent
        }
    }
    private var content:some View {
        let place=[item["room"],item["campus"]].filter { !$0.isEmpty }.joined(separator:" · ")
        let line=type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment:.leading,spacing:5)) :
            AnyLayout(HStackLayout(alignment:.center,spacing:8))
        let tint=color
        let tablet=tabletGap != nil
        let inset=(tabletGap ?? 16)*0.75
        let dotTop:CGFloat=tablet ? inset+8:18
        let center:CGFloat=dotTop+(tablet ? 5.5:5)
        let dot:CGFloat=tablet ? 11:9
        let bodyFont:Font=tablet ? .body:.subheadline
        return VStack(alignment:.leading,spacing:tablet ? 7:5) {
            line {
                Text([item["begin"],item["end"]].filter{ !$0.isEmpty }.joined(separator:" – "))
                    .font(bodyFont.weight(.semibold)).monospacedDigit()
                if !type.isAccessibilitySize { Spacer(minLength:0) }
                if item.flag("changed") && !item["label"].contains("调") && !item["label"].contains("补") {
                    Text("变动").font(.caption.bold()).foregroundStyle(.orange)
                }
                if !item["label"].isEmpty {
                    Text(item["label"]).font(tablet ? .footnote.weight(.semibold):.caption.weight(.semibold)).foregroundStyle(tint)
                }
            }
            HStack(alignment:.firstTextBaseline,spacing:6) {
                if item.flag("event") {
                    Image(systemName:"calendar.badge.clock").font(.subheadline).foregroundStyle(tint)
                        .accessibilityLabel(item["kind"].isEmpty ? "日程":item["kind"])
                }
                Text(item["name"]).font(tablet ? .title3.weight(.semibold):.headline)
                    .foregroundStyle(item["state"]=="ended" ? Color.secondary:Color.primary)
            }
            if !place.isEmpty { Text(place).font(bodyFont).foregroundStyle(.secondary) }
        }.fixedSize(horizontal:false,vertical:true).frame(maxWidth:.infinity,alignment:.leading).multilineTextAlignment(.leading)
            .padding(.vertical,inset).padding(.leading,tablet ? 28:23)
            .background(alignment:.topLeading) {
                ZStack(alignment:.top) {
                    if !(first && last) {
                        Rectangle().fill(Color.secondary.opacity(0.21)).frame(width:1,height:last ? center:nil)
                            .padding(.top,first ? center:0)
                    }
                    Circle().fill(tint).frame(width:dot,height:dot)
                        .background(Circle().fill(Color(uiColor:.secondarySystemGroupedBackground)).padding(-3))
                        .padding(.top,dotTop)
                }.accessibilityHidden(true)
            }.cardContour(15).accessibilityElement(children:.combine)
    }
    var body:some View {
        if item["action"].isEmpty { content }
        else { Button { app.tap(item["action"]) } label: { content }.buttonStyle(.plain) }
    }
}

private struct AgendaPage: View {
    @Environment(\.campusReducedMotion) var reduced
    let screen:Entry
    var body:some View {
        let allRows=screen.items("rows")
        let filters=allRows.first(where:{ $0["type"]=="strip" })
        let rows=allRows.filter { $0["type"] != "strip" }
        let selected=screen["filter"]
        LazyVStack(alignment:.leading,spacing:9) {
            if !screen["sub"].isEmpty {
                Text(screen["sub"]).font(.subheadline).foregroundStyle(.secondary).padding(.horizontal,5)
            }
            if let filters {
                AgendaFilters(entries:filters.items("choices")).accessibilityElement(children:.contain)
                    .accessibilityLabel("日程分类")
            }
            LazyVStack(alignment:.leading,spacing:9) {
                    ForEach(rows.indices,id:\.self) { index in
                        let row=rows[index]
                        Group {
                            if row["type"]=="agendaSlot" { AgendaRow(row:row) }
                            else if row["type"]=="heading" {
                                Text(row["title"]).font(.headline).padding(.leading,4).padding(.top,index == 0 ? 2:10)
                                    .accessibilityAddTraits(.isHeader)
                            } else if row["type"]=="note" { Note(item:row) }
                            else if row["type"]=="warning" { Note(item:row) }
                            else if row["type"]=="actions" { ActionRow(entries:row.items("choices")) }
                            else if row["type"]=="tools" { Options(data:row) }
                            else if row["type"]=="inline" { SmallAction(item:row) }
                            else { LineItem(item:row) }
                        }
                        .id(String(index)+row["action"]+row["title"])
                        .transition(reduced ? .identity:.opacity.combined(with:.offset(y:10)))
                    }
            }
            .padding(.horizontal,2).padding(.bottom,16)
            .animation(reduced ? nil:.easeOut(duration:0.23),value:rows.count)
            .id(selected+"-"+(rows.first?["title"] ?? ""))
            .transition(reduced ? .identity:.asymmetric(insertion:.opacity.combined(with:.offset(y:10)),removal:.opacity))
        }
        .animation(reduced ? nil:.easeInOut(duration:0.23),value:selected)
    }
}
private struct AgendaFilters: View {
    @EnvironmentObject var app:Campus
    @Environment(\.dynamicTypeSize) var size
    @Environment(\.campusReducedMotion) var reduced
    let entries:[Entry]

    private var buttons:some View {
        let columns = size.isAccessibilitySize ? 2:4
        return LazyVGrid(columns:Array(repeating:GridItem(.flexible(minimum:1),spacing:6),count:columns),spacing:6) {
            ForEach(entries.indices,id:\.self) { index in
                let entry = entries[index]
                let selected = entry.flag("on")
                Button { app.tap(entry["action"]) } label: {
                    ViewThatFits(in:.horizontal) {
                        HStack(spacing:4) {
                            Image(systemName:entry.icon)
                            Text(entry["title"])
                        }.fixedSize(horizontal:true,vertical:false)
                        VStack(spacing:2) {
                            Image(systemName:entry.icon)
                            Text(entry["title"]).lineLimit(2).minimumScaleFactor(0.8)
                        }
                    }
                    .font(.subheadline.weight(.medium))
                    .frame(maxWidth:.infinity,minHeight:32)
                }
                .actionMaterial(prominent:selected)
                .accessibilityLabel(entry["title"])
                .accessibilityAddTraits(selected ? .isSelected:[])
                .animation(reduced ? nil:.easeInOut(duration:0.2),value:selected)
            }
        }
    }
    var body:some View {
        if #available(iOS 26.0, *) {
            GlassEffectContainer(spacing:5) { buttons }
        } else { buttons }
    }
}

private struct AgendaRow: View {
    @EnvironmentObject var app:Campus
    @Environment(\.dynamicTypeSize) private var type
    let row: Entry
    var body: some View {
        let color=row.signal ?? row.accent
        let live=row.flag("live") && row.signal == nil
        let line=type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment:.leading,spacing:6)) :
            AnyLayout(HStackLayout(alignment:.center,spacing:10))
        HStack(spacing:6) {
          Button { app.tap(row["action"]) } label: {
            line {
                if type.isAccessibilitySize {
                    Text(row["begin"]+" – "+row["end"]).font(.subheadline.weight(.semibold)).monospacedDigit()
                } else {
                    VStack(spacing:5) {
                        Text(row["begin"]).font(.subheadline.weight(.semibold))
                        Text(row["end"]).font(.caption).foregroundStyle(.secondary)
                    }.monospacedDigit().fixedSize()
                    Circle().fill(row.accent).frame(width:8,height:8)
                }
                VStack(alignment:.leading,spacing:5) {
                    Text(row["title"]).font(.body.weight(.medium)).foregroundStyle(.primary)
                    if !row["place"].isEmpty {
                        Text(row["place"]).font(.subheadline).foregroundStyle(.secondary)
                    }
                }.frame(maxWidth:.infinity,alignment:.leading)
                if !row["value"].isEmpty || live {
                    Text(live ? "进行中":row["value"]).font(.caption.weight(.medium))
                        .foregroundStyle(color).lineLimit(2).minimumScaleFactor(0.82)
                }
            }.padding(.vertical,8).padding(.horizontal,2).multilineTextAlignment(.leading)
                .cardContour(20)
          }
          .actionMaterial().buttonBorderShape(.roundedRectangle(radius:20))
          .accessibilityLabel([row["title"],row["sub"],row["value"]].joined(separator:" "))
          EditEventButton(item:row)
        }
    }
}

// A separate target keeps the pencil out of the details button's hit area.
private struct EditEventButton: View {
    @EnvironmentObject private var app:Campus
    let item:Entry
    var body:some View {
        if item["editAction"].hasPrefix("editEvent:") {
            Button { app.tap(item["editAction"]) } label: {
                Image(systemName:"pencil").font(.headline)
                    .frame(width:44,height:44).interactionContour(Circle())
            }
            .buttonStyle(.plain).foregroundStyle(Color.accentColor).bubble()
            .accessibilityLabel("编辑日程，"+item["title"])
        }
    }
}

// Read only the display model. A legacy or recovery page still uses Landing,
// so a missing account or a new action never makes an entire page disappear.
private struct ProfileContent {
    let account:Entry
    let term:Entry
    let stats:[Entry]
    let report:Entry?
    let groups:[Entry]
    init?(screen:Entry) {
        let rows=screen.items("rows")
        guard let account=rows.first(where: { $0["rowKey"]=="profile-account" }),
              let term=rows.first(where: { $0["rowKey"]=="profile-term" }) else { return nil }
        self.account=account
        self.term=term
        stats=rows.first(where: { $0["rowKey"]=="profile-stats" })?.items("choices") ?? []
        report=rows.first { $0["rowKey"]=="profile-report" && !$0["action"].isEmpty }
        groups=rows.compactMap { row -> Entry? in
            if ["profile-account","profile-term","profile-stats","profile-report"].contains(row["rowKey"]) {return nil}
            guard row["rowKey"]=="profile-links" else {return row}
            var links=row
            let choices=row.items("choices")
            let visible=["version","about"].compactMap { action in
                choices.first(where:{$0["action"]==action})?.raw
            }
            links.raw["choices"]=visible
            return visible.isEmpty ? nil:links
        }
    }
}

// The scroll position belongs to one tab. Rearranging its two sections keeps
// actions and VoiceOver order stable during rotation and window resizing.
private struct CenterColumns<Lead:View,Rest:View>:View {
    @Environment(\.dynamicTypeSize) private var type
    @Environment(\.horizontalSizeClass) private var size
    let screen:Entry
    let lead:Lead
    let rest:Rest
    init(screen:Entry,@ViewBuilder lead:()->Lead,@ViewBuilder rest:()->Rest) {
        self.screen=screen
        self.lead=lead()
        self.rest=rest()
    }
    var body:some View {
        GeometryReader { geo in
            let wide=size == .regular && geo.size.width>=810 && !type.isAccessibilitySize
            let layout=wide ? AnyLayout(HStackLayout(alignment:.top,spacing:22)):
                AnyLayout(VStackLayout(alignment:.leading,spacing:18))
            ScrollView {
                layout {
                    lead.frame(maxWidth:.infinity,alignment:.topLeading)
                    rest.frame(maxWidth:.infinity,alignment:.topLeading)
                }
                .frame(maxWidth:wide ? 1120:650).frame(maxWidth:.infinity)
                .padding(.horizontal,wide ? 22:16).padding(.top,8).padding(.bottom,24)
            }
        }
        .campusBackdrop()
        .navigationTitle(screen["title"]).navigationBarTitleDisplayMode(.large)
        .campusBars()
        .toolbar { ScreenToolbar(screen:screen) }
    }
}

private struct ProfilePage:View {
    let screen:Entry
    let profile:ProfileContent
    var body:some View {
        let groups=profile.groups
        let split=groups.firstIndex { ["profile-settings","profile-links","profile-brand"].contains($0["rowKey"]) }
            ?? groups.firstIndex { $0["type"]=="tiles" } ?? groups.count
        CenterColumns(screen:screen) {
            VStack(alignment:.leading,spacing:16) {
                ProfileIdentity(account:profile.account).privacySensitive()
                SemesterCard(term:profile.term,stats:profile.stats)
                if let report=profile.report { SemesterReportLink(item:report) }
                ProfileGroups(rows:Array(groups.prefix(split)))
            }
        } rest: {
            ProfileGroups(rows:Array(groups.dropFirst(split)))
        }
    }
}

// Vector version of the app's open book and rising sun. All customization
// stays in the display model; the native view never reads the photo library.
private struct CampusAvatar:View {
    let account:Entry
    private var book:some View {
        Canvas { context,size in
            context.scaleBy(x:size.width/180,y:size.height/180)
            var page=Path()
            page.move(to:CGPoint(x:26,y:58))
            page.addQuadCurve(to:CGPoint(x:96,y:85),control:CGPoint(x:65,y:52))
            page.addLine(to:CGPoint(x:52,y:70))
            page.addLine(to:CGPoint(x:90,y:94))
            page.addLine(to:CGPoint(x:96,y:85))
            page.addLine(to:CGPoint(x:144,y:69))
            page.addQuadCurve(to:CGPoint(x:146,y:74),control:CGPoint(x:151,y:68))
            page.addLine(to:CGPoint(x:90,y:115))
            page.addQuadCurve(to:CGPoint(x:26,y:91),control:CGPoint(x:56,y:87))
            page.closeSubpath()
            context.fill(page,with:.color(.white))
            var cover=Path()
            cover.move(to:CGPoint(x:29,y:104))
            cover.addQuadCurve(to:CGPoint(x:90,y:120),control:CGPoint(x:60,y:100))
            cover.addQuadCurve(to:CGPoint(x:151,y:104),control:CGPoint(x:120,y:100))
            cover.addLine(to:CGPoint(x:151,y:123))
            cover.addQuadCurve(to:CGPoint(x:90,y:143),control:CGPoint(x:120,y:120))
            cover.addQuadCurve(to:CGPoint(x:29,y:123),control:CGPoint(x:60,y:120))
            cover.closeSubpath()
            context.fill(cover,with:.color(Color(red:0.47,green:0.87,blue:1)))
            let sun=Path(ellipseIn:CGRect(x:100,y:39,width:30,height:30))
            context.fill(sun,with:.color(Color(red:1,green:0.87,blue:0.53)))
        }
        .background(LinearGradient(colors:[Color(red:0.06,green:0.57,blue:0.92),
                                           Color(red:0.08,green:0.28,blue:0.8)],
                                   startPoint:.topLeading,endPoint:.bottomTrailing))
    }
    var body:some View {
        Group {
            if account.flag("customAvatar") {
                Image(systemName:account.icon).font(.system(size:33,weight:.medium))
                    .symbolRenderingMode(.hierarchical).foregroundStyle(account.accent)
                    .frame(width:66,height:66).background(account.accent.opacity(0.14))
            } else { book }
        }
        .frame(width:66,height:66).clipShape(RoundedRectangle(cornerRadius:21,style:.continuous))
        .accessibilityHidden(true)
    }
}

// Keep the same field identifiers as the underlying form. Local state lets
// the preview repaint immediately while the bridge updates the draft.
private struct AvatarEditor:View {
    @EnvironmentObject private var app:Campus
    @Environment(\.dynamicTypeSize) private var type
    @Environment(\.campusReducedMotion) private var reduced
    @State private var iconID:String
    @State private var toneID:String
    let icon:Entry
    let tone:Entry
    init(icon:Entry,tone:Entry) {
        self.icon=icon
        self.tone=tone
        _iconID=State(initialValue:icon["value"])
        _toneID=State(initialValue:tone["value"])
    }
    private var preview:Entry {
        let symbol=icon.items("choices").first(where:{ $0["value"]==iconID })
        let color=tone.items("choices").first(where:{ $0["value"]==toneID })
        var avatar=symbol ?? Entry()
        avatar.raw["tone"]=color?.int("tone") ?? 0
        avatar.raw["customAvatar"]=iconID != "0" || toneID != "0"
        return avatar
    }
    var body:some View {
        VStack(alignment:.leading,spacing:12) {
            CampusAvatar(account:preview).frame(maxWidth:.infinity)
                .contentTransition(reduced ? .identity:.opacity)
                .animation(reduced ? nil:.easeOut(duration:0.14),value:iconID+"-"+toneID)
            Text(icon["title"]).font(.subheadline.weight(.medium))
            choices(icon,colors:false,columns:type.isAccessibilitySize ? 2:4)
            Text(tone["title"]).font(.subheadline.weight(.medium))
            if type.isAccessibilitySize { choices(tone,colors:true,columns:2) }
            else {
                ViewThatFits(in:.horizontal) {
                    choices(tone,colors:true,columns:6).frame(minWidth:294)
                    choices(tone,colors:true,columns:3)
                }
            }
        }.padding(14).surface(20)
    }
    private func choices(_ field:Entry,colors:Bool,columns:Int) -> some View {
        let values=field.items("choices")
        let grid=Array(repeating:GridItem(.flexible(minimum:44),spacing:6),count:columns)
        return LazyVGrid(columns:grid,spacing:8) {
            ForEach(values.indices,id:\.self) { index in
                let choice=values[index]
                let selected=choice["value"]==(colors ? toneID:iconID)
                Button {
                    if colors { toneID=choice["value"] }
                    else { iconID=choice["value"] }
                    app.input(field,choice["value"])
                } label: {
                    option(choice,colors:colors,selected:selected)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(choice["title"])
                .accessibilityAddTraits(selected ? .isSelected:[])
            }
        }.glassPanel(14)
    }
    private func option(_ choice:Entry,colors:Bool,selected:Bool) -> some View {
        VStack(spacing:5) {
            ZStack(alignment:.bottomTrailing) {
                if colors {
                    Circle().fill(choice.accent).frame(width:31,height:31)
                } else {
                    Image(systemName:choice.icon).font(.title2.weight(.medium))
                        .foregroundStyle(selected ? Color.accentColor:Color.primary)
                        .frame(width:36,height:36)
                }
                if selected {
                    Image(systemName:"checkmark.circle.fill").font(.footnote.bold())
                        .foregroundStyle(Color.primary)
                        .background(Color(uiColor:.secondarySystemGroupedBackground),in:Circle())
                }
            }
            if type.isAccessibilitySize {
                Text(choice["title"]).font(.caption).multilineTextAlignment(.center)
            }
        }
        .frame(minWidth:44,maxWidth:.infinity,minHeight:44)
        .background(Color.accentColor.opacity(selected ? 0.11:0),in:RoundedRectangle(cornerRadius:14))
        .cardContour(14)
    }
}

private struct ProfileIdentity:View {
    @EnvironmentObject private var app:Campus
    @Environment(\.dynamicTypeSize) private var type
    let account:Entry
    private var hasDetails:Bool {
        !account["college"].isEmpty || !account["major"].isEmpty ||
        !account["yearLabel"].isEmpty || !account["classLabel"].isEmpty
    }
    @ViewBuilder private var avatar:some View {
        if account["editAction"].isEmpty {
            CampusAvatar(account:account)
        } else {
            Button { app.tap(account["editAction"]) } label: {
                CampusAvatar(account:account)
                    .overlay(alignment:.bottomTrailing) {
                        Image(systemName:"pencil.circle.fill")
                            .font(.system(size:23,weight:.semibold)).foregroundStyle(Color.accentColor)
                            .bubble().accessibilityHidden(true)
                            .offset(x:3,y:3)
                    }
                    .cardContour(21)
            }
            .buttonStyle(.plain).accessibilityLabel(account.flag("guest") ? "自定义头像":"编辑个人资料和头像")
        }
    }
    private var identity:some View {
        let id=account["studentNumber"]
        let showID = !account.flag("guest") && (8...13).contains(id.count) && id.allSatisfy { $0.isASCII && $0.isNumber }
        let status=account["status"],tail=showID ? "学号 "+id : account["accountTail"],stamp=account["stamp"]
        let state=Text(status).foregroundStyle(.secondary)
        let number=Text(tail).monospacedDigit().privacySensitive().accessibilityLabel("教务账号，"+tail)
        return VStack(alignment:.leading,spacing:4) {
            Text(account["title"]).font(.title2.bold())
            if !status.isEmpty && !tail.isEmpty {
                ViewThatFits(in:.horizontal) {
                    HStack(alignment:.firstTextBaseline,spacing:10) { state; number }
                    VStack(alignment:.leading,spacing:3) { state; number }
                }
            } else if !status.isEmpty { state }
            else if !tail.isEmpty { number }
            if !stamp.isEmpty && !status.contains(stamp) {
                Text(stamp).font(.caption).foregroundStyle(.secondary)
            }
            if !hasDetails && !account["sub"].isEmpty {
                Text(account["sub"]).foregroundStyle(.secondary)
            }
        }
        .font(.footnote).fixedSize(horizontal:false,vertical:true)
        .frame(maxWidth:.infinity,alignment:.leading)
        .accessibilityElement(children:.combine)
    }
    private func detail(_ label:String,_ value:String)->some View {
        let line=type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment:.leading,spacing:2)):
            AnyLayout(HStackLayout(alignment:.firstTextBaseline,spacing:12))
        return line {
            Text(label).font(.footnote).foregroundStyle(.secondary).layoutPriority(1)
            Text(value).font(.subheadline).fixedSize(horizontal:false,vertical:true)
        }
        .accessibilityElement(children:.combine)
    }
    private var details:some View {
        let year=account["yearLabel"],group=account["classLabel"]
        return VStack(alignment:.leading,spacing:6) {
            if !account["college"].isEmpty { detail("学院",account["college"]) }
            if !account["major"].isEmpty { detail("专业",account["major"]) }
            if !year.isEmpty && !group.isEmpty {
                ViewThatFits(in:.horizontal) {
                    if !type.isAccessibilitySize {
                        HStack(alignment:.firstTextBaseline,spacing:24) {
                            detail("年级",year)
                            detail("班级",group)
                        }
                    }
                    VStack(alignment:.leading,spacing:6) {
                        detail("年级",year)
                        detail("班级",group)
                    }
                }
            } else if !year.isEmpty { detail("年级",year) }
            else if !group.isEmpty { detail("班级",group) }
        }
    }
    @ViewBuilder private var manage:some View {
        if !account["action"].isEmpty {
            Button { app.tap(account["action"]) } label: {
                Text(account["value"]).font(.subheadline.weight(.semibold))
                    .fixedSize(horizontal:false,vertical:true).frame(minHeight:32)
            }
            .actionMaterial(prominent:account.flag("guest"))
        }
    }
    var body:some View {
        VStack(alignment:.leading,spacing:10) {
            ViewThatFits(in:.horizontal) {
                if !type.isAccessibilitySize {
                    HStack(spacing:12) { avatar; identity; manage }
                }
                VStack(alignment:.leading,spacing:10) {
                    if type.isAccessibilitySize { avatar; identity }
                    else { HStack(spacing:12) { avatar; identity } }
                    manage
                }
            }
            if hasDetails {
                Divider()
                details
            }
        }
        .lineLimit(nil).multilineTextAlignment(.leading)
        .padding(.horizontal,16).padding(.vertical,14)
        .frame(maxWidth:.infinity,alignment:.leading)
        .surface(24)
    }
}

private struct SemesterCard:View {
    @EnvironmentObject private var app:Campus
    @Environment(\.dynamicTypeSize) private var type
    @Environment(\.campusReducedMotion) private var reduced
    let term:Entry
    let stats:[Entry]
    private var title:some View {
        let stack=type.isAccessibilitySize
        let layout=stack ? AnyLayout(VStackLayout(alignment:.leading,spacing:8)):
            AnyLayout(HStackLayout(alignment:.center,spacing:8))
        return layout {
            VStack(alignment:.leading,spacing:5) {
                Text(term["title"]).font(.headline).accessibilityAddTraits(.isHeader)
                if !term["sub"].isEmpty {
                    Text(term["sub"]).font(.footnote).monospacedDigit().foregroundStyle(.secondary)
                }
            }.fixedSize(horizontal:false,vertical:true).frame(maxWidth:.infinity,alignment:.leading)
            if !term["action"].isEmpty {
                Button { app.tap(term["action"]) } label: {
                    HStack(spacing:4) {
                        Text(term["value"]).font(.footnote.weight(.semibold))
                        Image(systemName:"chevron.down").font(.caption.bold()).accessibilityHidden(true)
                    }
                    .foregroundStyle(Color.accentColor).padding(.horizontal,10)
                    .fixedSize(horizontal:!stack,vertical:true).frame(minHeight:44).interactionContour(Capsule())
                }
                .buttonStyle(.plain).bubble().accessibilityLabel(term["value"]+"学期")
            }
        }
    }
    private var schedule:some View {
        let amount=term.number("progress")
        let layout=type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment:.leading,spacing:5)):
            AnyLayout(HStackLayout(alignment:.firstTextBaseline,spacing:8))
        return VStack(alignment:.leading,spacing:9) {
            layout {
                Text(term["week"]).font(.subheadline.weight(.semibold))
                    .frame(maxWidth:.infinity,alignment:.leading)
                Text(term["remaining"]).font(.subheadline.weight(.semibold)).foregroundStyle(.secondary)
            }.monospacedDigit()
            if amount>=0 && amount<=1 {
                ProgressView(value:amount).progressViewStyle(.linear)
                    .tint(Color.accentColor).accessibilityLabel("学期进度")
                    .animation(reduced ? nil:.easeOut(duration:0.18),value:amount)
            }
        }
    }
    var body:some View {
        VStack(alignment:.leading,spacing:13) {
            title
            if !term["week"].isEmpty || !term["remaining"].isEmpty || term.number("progress")>=0 { schedule }
            if !stats.isEmpty {
                Divider()
                CenterMetrics(entries:stats,interactive:false)
                if term["rowKey"] != "report-summary" {
                    Text("按课表计划统计，不代表实际出勤。")
                        .font(.caption).foregroundStyle(.secondary).fixedSize(horizontal:false,vertical:true)
                }
            }
        }
        .padding(16).frame(maxWidth:.infinity,alignment:.leading).surface(22)
    }
}

private struct CenterMetrics:View {
    @EnvironmentObject private var app:Campus
    @Environment(\.dynamicTypeSize) private var type
    let entries:[Entry]
    var interactive=true
    var emphasizeFirst=false
    private var count:Int {
        if type.isAccessibilitySize { return 1 }
        if entries.count==3 { return 3 }
        if type > .large || entries.count>4 { return min(2,max(1,entries.count)) }
        return max(1,entries.count)
    }
    var body:some View {
        MetricGrid(columns:count,gap:8) {
            ForEach(entries.indices,id:\.self) { index in
                let metric=entries[index]
                let key=metric["action"]
                if !interactive || key.isEmpty { label(metric,accent:emphasizeFirst && index==0) }
                else {
                    Button { app.tap(key) } label: { label(metric,accent:emphasizeFirst && index==0) }
                        .buttonStyle(.plain).glassCard(12).accessibilityHint("查看详情")
                }
            }
        }
    }
    private func label(_ metric:Entry,accent:Bool) -> some View {
        let ink:Color=accent ? .accentColor:(metric.signal ?? .primary)
        return VStack(spacing:4) {
            Text(metric["value"]).font(.campusMetric)
                .monospacedDigit().foregroundStyle(ink)
            Text(metric["title"]).font(.campusMetricLabel).foregroundStyle(.secondary)
        }
        .lineLimit(nil).multilineTextAlignment(.center).fixedSize(horizontal:false,vertical:true)
        .frame(maxWidth:.infinity,minHeight:44,alignment:.top).cardContour(12)
        .accessibilityElement(children:.ignore).accessibilityLabel(metric["title"]+"，"+metric["value"])
    }
}

private struct ProfileGroups:View {
    let rows:[Entry]
    var body:some View {
        VStack(alignment:.leading,spacing:16) {
            ForEach(rows.indices,id:\.self) { index in
                let row=rows[index]
                switch row["rowKey"] {
                case "profile-tools": CenterShortcuts(group:row)
                case "profile-settings","profile-links": CenterList(group:row)
                case "profile-brand":
                    VStack(spacing:4) {
                        Text(row["title"]).font(.footnote.weight(.medium))
                        if !row["sub"].isEmpty { Text(row["sub"]).font(.caption) }
                    }
                    .multilineTextAlignment(.center).foregroundStyle(.secondary)
                    .frame(maxWidth:.infinity).padding(.vertical,6)
                default: ListRows(rows:[row])
                }
            }
        }
    }
}

private struct SemesterReportLink:View {
    @EnvironmentObject private var app:Campus
    let item:Entry
    var body:some View {
        Button { app.tap(item["action"]) } label: {
            HStack(spacing:12) {
                Image(systemName:"chart.bar.xaxis").font(.title2.bold()).foregroundStyle(Color.indigo)
                    .frame(width:44,height:44).background(Color.indigo.opacity(0.11),in:Circle())
                    .accessibilityHidden(true)
                VStack(alignment:.leading,spacing:4) {
                    Text(item["title"]).font(.headline)
                    if !item["sub"].isEmpty {
                        Text(item["sub"]).font(.footnote).foregroundStyle(.secondary)
                    }
                }.frame(maxWidth:.infinity,alignment:.leading)
                Image(systemName:"chevron.right").font(.footnote.bold()).foregroundStyle(.secondary)
                    .accessibilityHidden(true)
            }.multilineTextAlignment(.leading).padding(15).cardContour(20)
        }.buttonStyle(.plain).glassCard(20)
    }
}

private struct CenterHeading:View {
    let title:String
    var body:some View {
        if !title.isEmpty {
            Text(title).font(.headline).padding(.leading,4).accessibilityAddTraits(.isHeader)
        }
    }
}

private struct CenterShortcuts:View {
    @EnvironmentObject private var app:Campus
    @Environment(\.dynamicTypeSize) private var type
    let group:Entry
    private var columns:Int {
        if type.isAccessibilitySize { return 1 }
        return type > .large ? 2:4
    }
    var body:some View {
        let entries=group.items("choices")
        let grid=Array(repeating:GridItem(.flexible(minimum:1),spacing:8,alignment:.top),count:columns)
        let sync=entries.first(where:{ $0["action"]=="syncPanel" })
        let heading=type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment:.leading,spacing:4)):
            AnyLayout(HStackLayout(alignment:.firstTextBaseline,spacing:12))
        VStack(alignment:.leading,spacing:10) {
            heading {
                CenterHeading(title:group["title"])
                if let sync, !sync["sub"].isEmpty {
                    Text(sync["sub"]).font(.footnote).foregroundStyle(.secondary)
                        .frame(maxWidth:.infinity,alignment:type.isAccessibilitySize ? .leading:.trailing)
                        .fixedSize(horizontal:false,vertical:true).accessibilityHidden(true)
                }
            }
            LazyVGrid(columns:grid,spacing:8) {
                ForEach(entries.indices,id:\.self) { index in
                    shortcut(entries[index])
                }
            }
        }
    }
    private func shortcut(_ entry:Entry) -> some View {
        let compact=columns==4
        let layout=compact ? AnyLayout(VStackLayout(spacing:8)):AnyLayout(HStackLayout(spacing:9))
        let state=entry["value"].isEmpty ? entry["sub"]:entry["value"]
        let showState=entry["action"]=="syncPanel" && !state.isEmpty
        let title=entry.actionTitle
        let spoken=showState ? title+"，"+state:title
        return Button { app.tap(entry["action"]) } label: {
            layout {
                Image(systemName:entry.icon)
                    .font(.title3.weight(.semibold)).symbolRenderingMode(.hierarchical)
                    .foregroundStyle(entry.accent).accessibilityHidden(true)
                Text(title).font(compact ? .caption.weight(.semibold):.subheadline.weight(.medium))
                    .multilineTextAlignment(.center).fixedSize(horizontal:false,vertical:true)
            }
            .padding(.horizontal,compact ? 2:8).padding(.vertical,9)
            .frame(maxWidth:.infinity,minHeight:compact ? 78:54,maxHeight:.infinity)
            .cardContour(18)
        }
        .buttonStyle(.plain).glassCard(18).accessibilityLabel(spoken)
        .accessibilityHint(showState ? "":entry["sub"])
    }
}

private struct CenterList:View {
    let group:Entry
    var body:some View {
        let rows=group.items("choices")
        VStack(alignment:.leading,spacing:10) {
            CenterHeading(title:group["title"])
            VStack(spacing:0) {
                if rows.isEmpty {
                    CenterListLine(item:group,empty:true)
                } else {
                    ForEach(rows.indices,id:\.self) { index in
                        if index>0 { Divider().padding(.leading,54) }
                        CenterListLine(item:rows[index])
                    }
                }
            }.glassPanel(21,controlsOnly:!rows.isEmpty && rows.allSatisfy { !$0["action"].isEmpty })
        }
    }
}

private struct CenterListLine:View {
    @EnvironmentObject private var app:Campus
    @Environment(\.dynamicTypeSize) private var type
    let item:Entry
    var empty=false
    private var content:some View {
        let layout=type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment:.leading,spacing:5)):
            AnyLayout(HStackLayout(alignment:.center,spacing:8))
        let color=item.signal ?? item.accent
        return HStack(spacing:10) {
            Image(systemName:empty ? "calendar.badge.clock":item.icon)
                .font(.body.weight(.medium)).foregroundStyle(color)
                .frame(width:31,height:31).background(color.opacity(0.11),in:RoundedRectangle(cornerRadius:10))
                .accessibilityHidden(true)
            layout {
                VStack(alignment:.leading,spacing:4) {
                    if !empty { Text(item.actionTitle).font(.body.weight(.medium)) }
                    if !item["sub"].isEmpty {
                        Text(item["sub"]).font(empty ? .subheadline:.footnote).foregroundStyle(.secondary)
                    }
                }.frame(maxWidth:.infinity,alignment:.leading)
                if !item["value"].isEmpty {
                    Text(item["value"]).font(.footnote.weight(.medium)).monospacedDigit()
                        .foregroundStyle(item.signal ?? Color.secondary)
                }
            }.fixedSize(horizontal:false,vertical:true)
            if !item["action"].isEmpty {
                Image(systemName:"chevron.right").font(.caption.bold())
                    .foregroundStyle(.secondary).accessibilityHidden(true)
            }
        }
        .multilineTextAlignment(.leading).padding(.horizontal,13).padding(.vertical,9)
        .frame(maxWidth:.infinity,minHeight:49,alignment:.leading).cardContour(16)
    }
    var body:some View {
        if item["action"].isEmpty { content.accessibilityElement(children:.combine) }
        else {
            Button { app.tap(item["action"]) } label: { content }
                .buttonStyle(.plain)
        }
    }
}

private struct SchoolContent {
    let overview:Entry
    let trend:Entry?
    let major:Entry
    let services:Entry?
    let tasks:Entry?
    let notices:[Entry]
    init?(screen:Entry) {
        let rows=screen.items("rows")
        guard let overview=rows.first(where:{ $0["rowKey"]=="school-overview" }),
              let major=rows.first(where:{ $0["rowKey"]=="school-major" }) else { return nil }
        self.overview=overview
        self.major=major
        trend=rows.first { $0["rowKey"]=="school-trend" && $0.items("choices").count>=2 }
        services=rows.first { $0["rowKey"]=="school-services" && !$0.items("choices").isEmpty }
        tasks=rows.first { $0["rowKey"]=="school-tasks" && !$0.items("choices").isEmpty }
        // Preserve recovery and sync warnings supplied outside the school model.
        notices=rows.filter { !$0["rowKey"].hasPrefix("school-") }
    }
}

private struct SchoolPage:View {
    let screen:Entry
    let school:SchoolContent
    var body:some View {
        CenterColumns(screen:screen) {
            VStack(alignment:.leading,spacing:14) {
                if !school.notices.isEmpty { ListRows(rows:school.notices) }
                SchoolOverview(data:school.overview,school:screen["sub"]).privacySensitive()
                if let trend=school.trend {
                    SchoolTrend(data:trend).privacySensitive()
                }
            }
        } rest: {
            VStack(alignment:.leading,spacing:14) {
                CenterShortcuts(group:school.major)
                if let services=school.services {
                    CenterShortcuts(group:services)
                        .accessibilityIdentifier("gk-school-services")
                }
                if let tasks=school.tasks {
                    CenterList(group:tasks).privacySensitive()
                }
            }
        }
    }
}

private struct SchoolOverview:View {
    @EnvironmentObject private var app:Campus
    @Environment(\.dynamicTypeSize) private var type
    @Environment(\.campusReducedMotion) private var reduced
    let data:Entry
    let school:String
    private var heading:some View {
        let title=Label(data["title"],systemImage:"graduationcap.fill")
            .font(.headline).accessibilityAddTraits(.isHeader)
        let subtitle=Text(school).font(.footnote).foregroundStyle(.secondary)
        return ViewThatFits(in:.horizontal) {
            HStack(alignment:.firstTextBaseline,spacing:8) {
                title
                Spacer(minLength:0)
                if !school.isEmpty { subtitle }
            }
            VStack(alignment:.leading,spacing:5) {
                title
                if !school.isEmpty { subtitle }
            }.fixedSize(horizontal:false,vertical:true)
        }
    }
    var body:some View {
        let values=data.items("choices")
        VStack(alignment:.leading,spacing:12) {
            heading
            MetricGrid(columns:type.isAccessibilitySize ? 1:3,gap:8) {
                ForEach(values.indices,id:\.self) { index in
                    entry(values[index])
                }
            }
            if values.count>2 { creditProgress(values[2]) }
            if !data["sub"].isEmpty {
                Text(data["sub"]).font(.caption).foregroundStyle(.secondary)
                    .fixedSize(horizontal:false,vertical:true)
            }
        }
        .padding(17).frame(maxWidth:.infinity,alignment:.leading)
        .background(LinearGradient(colors:[Color.indigo.opacity(0.10),Color.blue.opacity(0.04),.clear],
                                   startPoint:.topLeading,endPoint:.bottomTrailing),
                    in:RoundedRectangle(cornerRadius:23,style:.continuous))
        .surface(23)
    }
    @ViewBuilder private func entry(_ item:Entry) -> some View {
        let empty=item["value"].isEmpty || item["value"]=="—"
        let value=empty ? "—":item["value"]
        let spoken=item["title"]+"，"+(empty ? "暂无数据":value)
        let content=VStack(spacing:5) {
            academicValue(value).font(.system(.title3,design:.rounded,weight:.bold))
                .monospacedDigit().foregroundStyle(Color.indigo)
            Text(item["title"]).font(.footnote.weight(.medium)).foregroundStyle(.secondary)
        }
        .lineLimit(nil).multilineTextAlignment(.center).fixedSize(horizontal:false,vertical:true)
        .frame(maxWidth:.infinity,minHeight:52).interactionContour(Rectangle())
        if item["action"].isEmpty { content.accessibilityElement(children:.combine) }
        else {
            Button { app.tap(item["action"]) } label: { content }
                .buttonStyle(.plain).accessibilityLabel(spoken)
        }
    }
    @ViewBuilder private func academicValue(_ value:String) -> some View {
        if #available(iOS 17, *), !reduced {
            Text(value).contentTransition(.numericText())
                .animation(.easeOut(duration:0.18),value:value)
        } else { Text(value) }
    }
    @ViewBuilder private func creditProgress(_ item:Entry) -> some View {
        let amount=data.number("progress")
        let required=item["required"].trimmingCharacters(in:.whitespacesAndNewlines)
        let showTarget = !required.isEmpty && required != "—"
        let layout=type >= .xxLarge ? AnyLayout(VStackLayout(alignment:.leading,spacing:6)):
            AnyLayout(HStackLayout(spacing:10))
        if (amount>=0 && amount<=1) || showTarget {
            layout {
                if amount>=0 && amount<=1 {
                    ProgressView(value:amount).progressViewStyle(.linear).tint(.teal)
                        .accessibilityLabel("已修学分进度")
                        .animation(reduced ? nil:.easeOut(duration:0.18),value:amount)
                }
                if showTarget {
                    Text("毕业要求 "+required+" 学分").font(.caption).foregroundStyle(.secondary)
                        .monospacedDigit().lineLimit(nil).fixedSize(horizontal:false,vertical:true)
                        .layoutPriority(1)
                }
            }
        }
    }
}

private struct SchoolTrend:View {
    @EnvironmentObject private var app:Campus
    @ScaledMetric(relativeTo:.caption) private var slot:CGFloat=64
    @ScaledMetric(relativeTo:.caption) private var plotHeight:CGFloat=108
    let data:Entry
    var body:some View {
        let terms=data.items("choices")
        let scores=terms.compactMap { Double($0["value"]) }.filter { $0.isFinite }
        if scores.count>=2 && scores.count==terms.count {
            Button { app.tap(data["action"]) } label: {
                VStack(alignment:.leading,spacing:6) {
                    HStack {
                        Text(data["title"]).font(.headline)
                        Spacer()
                        Image(systemName:"chevron.right").font(.caption).foregroundStyle(.secondary)
                    }
                    GeometryReader { bounds in
                        ScrollView(.horizontal,showsIndicators:false) {
                            chart(terms,scores:scores)
                                .frame(width:max(bounds.size.width,slot*CGFloat(terms.count)),height:plotHeight)
                        }
                    }.frame(height:plotHeight)
                }.padding(14).cardContour(20)
            }
            .buttonStyle(.plain).glassCard(20)
            .accessibilityLabel(data["title"])
            .accessibilityValue(terms.map { $0["title"]+" "+$0["value"] }.joined(separator:"，"))
        }
    }
    private func chart(_ terms:[Entry],scores:[Double]) -> some View {
        let low=scores.min() ?? 0
        let high=scores.max() ?? low
        return VStack(spacing:4) {
            labels(terms,values:true)
            Canvas { context,size in
                let step=size.width/CGFloat(scores.count)
                var line=Path()
                var dots=Path()
                for index in scores.indices {
                    let ratio=high>low ? CGFloat((scores[index]-low)/(high-low)):0.5
                    let point=CGPoint(x:(CGFloat(index)+0.5)*step,y:5+(1-ratio)*max(0,size.height-10))
                    if index==0 {line.move(to:point)} else {line.addLine(to:point)}
                    dots.addEllipse(in:CGRect(x:point.x-3.5,y:point.y-3.5,width:7,height:7))
                }
                context.stroke(line,with:.color(.indigo),lineWidth:2)
                context.fill(dots,with:.color(.indigo))
            }
            labels(terms,values:false)
        }
    }
    private func labels(_ terms:[Entry],values:Bool) -> some View {
        HStack(spacing:0) {
            ForEach(terms.indices,id:\.self) { index in
                let term=terms[index]
                Text(values ? term["value"]:(term["sub"].isEmpty ? term["title"]:term["sub"]))
                    .font(values ? .caption.bold():.caption2).monospacedDigit()
                    .foregroundStyle(values ? Color.primary:Color.secondary)
                    .multilineTextAlignment(.center).lineLimit(nil).fixedSize(horizontal:false,vertical:true)
                    .frame(maxWidth:.infinity)
            }
        }
    }
}

private struct Landing: View {
    @Environment(\.campusReducedMotion) var reduced
    @Environment(\.dynamicTypeSize) private var type
    @EnvironmentObject var app: Campus
    @Environment(\.horizontalSizeClass) var size
    let screen: Entry
    var body: some View {
        let week = screen.group("week")
        let boards = week.items("boards")
        let style=week.group("style")
        let wallpaper=screen["tab"]=="table" && style.hasGridWall
        GeometryReader { geo in
            let regular = size == .regular && geo.size.width >= 690
            let split = regular && !type.isAccessibilitySize && geo.size.width >= 810 && geo.size.height >= 455 &&
                        geo.size.width>geo.size.height && boards.count==3 && !week.flag("daily")
            let margin:CGFloat = regular ? 19:7
            let inspectorWidth=min(max(262,geo.size.width*0.29),382)
            let gridWidth=geo.size.width-2*margin-(split ? inspectorWidth+18:0)
            HStack(alignment:.top,spacing:18) {
                ScrollView {
                    VStack(alignment:.leading,spacing:regular ? 12:8) {
                        if !week.empty {
                            WeekBanner(week:week,boards:boards,split:split)
                            SwipeWeek(week:week,boards:boards,split:split,availableWidth:gridWidth,availableHeight:geo.size.height)
                        } else if !screen["sub"].isEmpty {
                            Text(screen["sub"]).font(.subheadline).foregroundStyle(.secondary)
                                .padding(.horizontal,5).padding(.bottom,4)
                        }
                        ListRows(rows:screen.items("rows"))
                            .id(week.flag("daily") ? "daily-"+(boards.count>1 ? boards[1]["action"]:""):"normal")
                            .transition(reduced ? .identity:.opacity.combined(with:.offset(y:8)))
                    }
                    .padding(.top,week.empty ? 12:4).padding(.bottom,18)
                    .frame(maxWidth:week.empty ? 910:.infinity)
                    .frame(maxWidth:.infinity)
                }
                .animation(reduced ? nil:.easeInOut(duration:0.24),value:week.flag("daily"))
                .animation(reduced ? nil:.easeInOut(duration:0.22),value:week.flag("welcome"))
                .animation(reduced ? nil:.easeInOut(duration:0.22),value:week.flag("overview"))
                .animation(reduced ? nil:.easeOut(duration:0.22),value:week.flag("daily") && boards.count>1 ? boards[1]["action"]:"")
                .scrollIndicators(.hidden)
                if split {
                    DayInspector(board:boards[1],term:week["term"],demo:week.flag("demo"),wallpaper:wallpaper)
                        .id(boards[1]["week"])
                        .modifier(Arrival())
                        .frame(width:inspectorWidth)
                        .padding(.top,4)
                }
            }
            .padding(.horizontal,week.empty ? max(16,margin):margin)
            .frame(maxWidth:.infinity,maxHeight:.infinity)
            .toolbar { ScreenToolbar(screen:screen,split:split) }
        }
        // One fixed backdrop for the whole tab, outside both scroll views
        // and the three reusable week hosts. Only the backdrop crosses insets.
        .background {
            if wallpaper {
                GridBackdrop(style:style).ignoresSafeArea(.container,edges:.all)
            } else {
                Color(uiColor:.systemGroupedBackground).ignoresSafeArea()
            }
        }
        .toolbarBackground(wallpaper ? Visibility.hidden : Visibility.automatic,for:.navigationBar,.tabBar)
        .campusBars()
        .navigationTitle(week.empty ? screen["title"] : "")
        .navigationBarTitleDisplayMode(week.empty ? .large:.inline)
    }
}

private extension Entry {
    var hasChangeBanner:Bool {
        let boards=items("boards")
        return boards.count==3 && !boards[1]["change"].isEmpty
    }
    func showsWeekStatus(split:Bool)->Bool {
        (flag("demo") && !split) || flag("busy") || flag("problem")
    }
    func showsWeekLogin(split:Bool)->Bool {
        flag("welcome") || (flag("demo") && showsWeekStatus(split:split))
    }
}

private struct ScreenToolbar: ToolbarContent {
    @EnvironmentObject var app: Campus
    let screen: Entry
    var split = false
    var week: Entry { screen.group("week") }
    private var daily: Bool { week.flag("daily") }
    private var perspective: Binding<Bool> {
        Binding(get:{ daily }, set:{ if daily != $0 { app.tap($0 ? "view:day":"view:week") } })
    }
    var body: some ToolbarContent {
        if !week.empty {
            ToolbarItem(placement:.navigationBarLeading) {
                Button { app.tap("weeks") } label: {
                    VStack(alignment:.leading,spacing:1) {
                        Text(screen["title"]).font(.headline)
                        Text(screen["sub"]).font(.caption2).foregroundStyle(.secondary).monospacedDigit()
                    }
                    .lineLimit(1).minimumScaleFactor(0.74)
                    .frame(minWidth:44,minHeight:44,alignment:.leading)
                    .interactionContour(RoundedRectangle(cornerRadius:12,style:.continuous))
                }.accessibilityLabel("选择教学周，当前"+screen["title"])
            }
            ToolbarItemGroup(placement:.navigationBarTrailing) {
                Button { perspective.wrappedValue = !daily } label: {
                    Image(systemName:daily ? "list.bullet":"calendar.day.timeline.leading")
                        .frame(minWidth:36,minHeight:36)
                }
                .accessibilityLabel("切换课表视图")
                .accessibilityValue(daily ? "日课表":"周课表")
                if !week.showsWeekLogin(split:split) && !week.flag("busy") {
                    Button { app.tap("syncMain") } label: {
                        if week.flag("demo") { Label("登录教务",systemImage:"person.crop.circle") }
                        else { Label("同步",systemImage:"arrow.triangle.2.circlepath") }
                    }.accessibilityLabel(week.flag("demo") ? "登录教务":"手动同步课表和调停课")
                }
                Menu {
                    if !split { item("添加安排","calendar.badge.plus","add") }
                    item("查空闲","cup.and.saucer","free")
                    if !week.hasChangeBanner { item("调停课","arrow.left.arrow.right","changes") }
                    item("分享课表","square.and.arrow.up","weekImage")
                    item("课表样式","paintpalette","grid:open")
                } label: { Label("更多课表操作",systemImage:"slider.horizontal.3").font(.body.weight(.semibold)) }
                    .accessibilityLabel("更多课表操作")
            }
        } else if !screen["action"].isEmpty {
            ToolbarItem(placement:.navigationBarTrailing) {
                let key = screen["tab"]
                let title = screen["actionLabel"].isEmpty ? (key=="school" ? "教务系统":key=="agenda" ? "添加安排":"设置"):screen["actionLabel"]
                Button { app.tap(screen["action"]) } label: {
                    Label(title,systemImage:key=="school" ? "magnifyingglass":key=="agenda" ? "plus":"gearshape")
                }
            }
        }
    }
    private func item(_ label:String,_ icon:String,_ key:String) -> some View {
        Button { app.tap(key) } label: { Label(label,systemImage:icon) }
    }
}

private extension View {
    func gridLabelContrast(_ enabled:Bool) -> some View {
        shadow(color:Color(uiColor:.systemBackground).opacity(enabled ? 0.88:0),radius:0.95,x:0,y:0)
    }
    func timetablePanel(_ wallpaper:Bool,radius:CGFloat = 19) -> some View {
        modifier(CampusControl(shape:RoundedRectangle(cornerRadius:radius,style:.continuous),interactive:false))
    }
}

private struct DayInspector: View {
    @EnvironmentObject var app: Campus
    let board: Entry
    let term: String
    let demo: Bool
    let wallpaper:Bool
    @Environment(\.campusReducedMotion) private var reduced
    @Environment(\.dynamicTypeSize) private var type
    private var weekday: Binding<Int> {
        Binding(get:{ board.int("day") },set:{ day in
            if (1...7).contains(day) && day != board.int("day") {
                app.tap("sideDay:"+String(day))
            }
        })
    }
    @ViewBuilder private var dayPicker: some View {
        let days = ["一","二","三","四","五","六","日"]
        let menu = type > .xLarge
        let picker = Picker("选择星期",selection:weekday) {
            ForEach(1...7,id:\.self) { index in
                let title = "星期"+days[index-1]
                Text(menu ? title:days[index-1]).accessibilityLabel(title).tag(index)
            }
        }.labelsHidden()
        if menu { picker.pickerStyle(.menu).actionMaterial() }
        else { picker.pickerStyle(.segmented) }
    }
    var body: some View {
        let day = board.int("day")
        let items = board.items("timeline")
        let free = board.raw["available"] as? [Int] ?? []
        ScrollView(showsIndicators:false) {
            VStack(alignment:.leading,spacing:16) {
                HStack(alignment:.center) {
                    VStack(alignment:.leading,spacing:5) {
                        Text(board["dayStamp"]).font(.title2.bold())
                        Text(demo ? "示例课表" : term).font(.caption).foregroundStyle(.secondary)
                    }
                    Spacer(minLength:4)
                    Button { app.tap("add") } label: {
                        Image(systemName:"plus").font(.headline).frame(width:44,height:44)
                            .interactionContour(Circle())
                    }.buttonStyle(.plain).foregroundStyle(Color.accentColor).bubble().accessibilityLabel("添加安排")
                }
                dayPicker
                Text("当日安排 · \(items.count)").font(.subheadline.weight(.semibold)).foregroundStyle(.secondary)
                    .contentTransition(reduced ? .identity:.opacity)
                    .animation(reduced ? nil:.easeOut(duration:0.16),value:day)
                if items.isEmpty {
                    Label("这一天没有安排",systemImage:"sun.max").font(.subheadline).padding(.vertical,18)
                } else {
                    ForEach(items.indices,id:\.self) { i in
                        let item = items[i]
                        HStack(spacing:6) {
                          Button { app.tap(item["action"]) } label: {
                            HStack(alignment:.top,spacing:12) {
                                RoundedRectangle(cornerRadius:3).fill(item.accent).frame(width:4)
                                VStack(alignment:.leading,spacing:6) {
                                    Text(item["sub"]).font(.system(.subheadline,design:.rounded,weight:.bold))
                                        .foregroundStyle(.primary).monospacedDigit()
                                        .multilineTextAlignment(.leading).fixedSize(horizontal:false,vertical:true)
                                    Text(item["title"]).font(.headline).multilineTextAlignment(.leading)
                                    if !item["place"].isEmpty {
                                        Label(item["place"],systemImage:"mappin").font(.subheadline)
                                    }
                                    if !item["teacher"].isEmpty {
                                        Text(item["teacher"]).font(.caption).foregroundStyle(.secondary)
                                    }
                                }.frame(maxWidth:.infinity,alignment:.leading)
                            }.padding(11).cardContour(19)
                          }.buttonStyle(.plain).glassCard(19)
                          EditEventButton(item:item)
                        }
                    }
                }
                Divider()
                Text("空闲节次").font(.subheadline.bold())
                LazyVGrid(columns:Array(repeating:GridItem(.flexible(),spacing:5),count:6),spacing:6) {
                    ForEach(1...11,id:\.self) { i in
                        Text(String(i)).font(.system(size:14,weight:.semibold,design:.rounded))
                            .foregroundStyle(free.contains(i) ? Color.teal:Color.secondary)
                            .frame(maxWidth:.infinity,minHeight:34)
                            .background((free.contains(i) ? Color.teal:Color.secondary).opacity(free.contains(i) ? 0.14:0.06),
                                        in:RoundedRectangle(cornerRadius:10))
                        .accessibilityLabel("第 \(i) 节，"+(free.contains(i) ? "空闲":"已有安排"))
                    }
                }.animation(reduced ? nil:.easeOut(duration:0.16),value:day)
                Button { app.tap("study:classroom") } label: {
                    Label("找空闲教室",systemImage:"building.2")
                        .font(.subheadline.bold()).foregroundStyle(.blue)
                        .frame(maxWidth:.infinity,minHeight:46)
                        .interactionContour(Capsule())
                }.buttonStyle(.plain).bubble()
            }.padding(18).timetablePanel(wallpaper,radius:25)
            VStack(alignment:.leading,spacing:16) {
                Text("本周课量").font(.headline)
                CourseLoad(counts:board.raw["load"] as? [Int] ?? [],compact:false)
            }.padding(18).timetablePanel(wallpaper,radius:25).padding(.top,6).padding(.bottom,18)
        }
    }
}

private struct WeekBanner: View {
    @EnvironmentObject var app: Campus
    @Environment(\.dynamicTypeSize) private var type
    let week: Entry
    let boards: [Entry]
    let split: Bool
    var body: some View {
        let demo = week.flag("demo")
        let busy = week.flag("busy")
        let next = week.group("next")
        let stacked = type > .xLarge
        let wallpaper=week.group("style").hasGridWall
        let layout = stacked ? AnyLayout(VStackLayout(alignment:.leading,spacing:8)):
            AnyLayout(HStackLayout(spacing:6))
        if week.flag("welcome") {
            layout {
                VStack(alignment:.leading,spacing:3) {
                    Text("登录后查看你的课表").font(.subheadline.weight(.semibold))
                    Text("下方是示例 · 使用学校统一认证").font(.caption).foregroundStyle(.secondary)
                }
                .fixedSize(horizontal:false,vertical:true)
                .frame(maxWidth:.infinity,alignment:.leading)
                HStack(spacing:6) {
                    Button { app.tap("syncMain") } label: {
                        Label("登录教务",systemImage:"person.crop.circle")
                            .font(.subheadline.bold()).foregroundStyle(.blue)
                            .lineLimit(nil).fixedSize(horizontal:false,vertical:true)
                            .frame(minHeight:32)
                    }.actionMaterial()
                    Button { app.tap("dismissWelcome") } label: {
                        Image(systemName:"xmark").font(.footnote.bold()).frame(width:44,height:44)
                            .interactionContour(Circle())
                    }.buttonStyle(.plain).foregroundStyle(.secondary).bubble().accessibilityLabel("先看示例")
                }.fixedSize(horizontal:!stacked,vertical:true)
            }.padding(.leading,14).padding(.trailing,4).padding(.vertical,7).timetablePanel(wallpaper)
        } else if week.showsWeekStatus(split:split) {
            layout {
                VStack(alignment:.leading,spacing:4) {
                    Text(busy ? "正在同步" : demo ? "示例课表" : "查看同步状态")
                        .font(.subheadline.weight(.semibold))
                    if (!demo || busy) && !week["stamp"].isEmpty {
                        Text(week["stamp"]).font(.caption).foregroundStyle(.secondary).monospacedDigit()
                    }
                }.fixedSize(horizontal:false,vertical:true).frame(maxWidth:.infinity,alignment:.leading)
                Button { app.tap(demo ? "syncMain" : "syncPanel") } label: {
                    HStack(spacing:6) {
                        if busy {
                            ProgressView().controlSize(.small)
                            Text("查看")
                        } else {
                            Label(demo ? "登录教务" : "查看",systemImage:demo ? "person.crop.circle" : "info.circle")
                        }
                    }
                    .font(.subheadline.bold()).foregroundStyle(.blue)
                    .lineLimit(nil).fixedSize(horizontal:false,vertical:true)
                    .frame(minHeight:32)
                }.actionMaterial().fixedSize(horizontal:!stacked,vertical:true)
                    .accessibilityLabel(busy ? "查看同步进度":demo ? "登录教务":"查看同步状态")
            }.padding(.leading,14).padding(.trailing,7).padding(.vertical,stacked ? 8:1).timetablePanel(wallpaper)
        }
        if !next.empty && week.flag("overview") {
            VStack(alignment:.leading,spacing:5) {
                if !next["action"].isEmpty {
                    Label("接下来的安排",systemImage:"clock").font(.subheadline.weight(.medium))
                        .foregroundStyle(.secondary).padding(.leading,6)
                }
                LineItem(item:next)
            }
        }
        if week.hasChangeBanner {
            Button { app.tap("changes") } label: {
                HStack {
                    Image(systemName:"calendar.badge.clock")
                    Text(boards[1]["change"]).multilineTextAlignment(.leading).fixedSize(horizontal:false,vertical:true)
                    Spacer()
                    Image(systemName:"chevron.right")
                }
                .font(.subheadline.weight(.medium)).padding(11)
                .foregroundStyle(boards[1].signal ?? .orange)
                .cardContour(16)
            }
            .buttonStyle(.plain).glassCard(16)
        }
    }
}

// Keep sizing identical for the three pages so crossing into a week with a single-period class cannot clip it.
private struct SwipeWeek: View {
    @EnvironmentObject var app: Campus
    @Environment(\.horizontalSizeClass) private var size
    let week: Entry
    let boards: [Entry]
    let split: Bool
    let availableWidth,availableHeight: CGFloat
    private var tall: Bool { size == .regular }
    static func rowHeight(week:Entry,boards:[Entry],split:Bool,tall:Bool,
                          availableWidth:CGFloat,availableHeight:CGFloat) -> CGFloat {
        let reserved:CGFloat = (tall ? 91:82) + (week.flag("demo") && !split ? 50:0)
        let ideal = (availableHeight-reserved) / 11
        let base:CGFloat = week.flag("short") ? max(42,min(ideal,tall ? 59:49)) :
            max(tall ? 49:46,min(ideal,tall ? 92:68))
        let style = week.group("style")
        let spacing=CGFloat(style.int("vertical"))
        var required=base
        for board in boards {
            let columns=max(1,board.int("cols"))
            let thin = !tall && columns==7
            let gap=min(CGFloat(style.int("gap")),thin ? 8:12)
            let cell=(availableWidth-(tall ? 52:39)-3)/CGFloat(columns)
            let width=max(1,cell-gap)
            for row in board.items("courses") where !row.includesEvent {
                let span=row.periodSpan
                let text=CourseText(row:row,style:style,span:span,width:width,height:0,
                                    thin:thin,wide:tall,short:week.flag("short"))
                required=max(required,(text.minimumHeight+spacing)/CGFloat(span))
            }
        }
        return required*style.rowScale
    }
    var body: some View {
        let daily = week.flag("daily")
        let header:CGFloat = tall ? 60:52
        let rowHeight = daily ? 0 : Self.rowHeight(week:week,boards:boards,split:split,tall:tall,
                                                  availableWidth:availableWidth,availableHeight:availableHeight)
        // Each page keeps its own row coordinates before and after settlement.
        // Don't charge the other 10 periods (or adjacent weeks) for one event.
        let plans=boards.map { board in
            BoardPlan(board:board,style:week.group("style"),width:availableWidth,
                      step:rowHeight,wide:tall,short:week.flag("short"),daily:daily)
        }
        let bodyHeight=plans.indices.contains(1) ? plans[1].height:11*rowHeight
        WeekPages(app:app,week:week,boards:boards,plans:plans,split:split,wide:tall,step:rowHeight,header:header)
            .frame(maxWidth:.infinity)
            .frame(height:header+(daily ? 0:bodyHeight+4))
    }
}

// The outer SwiftUI scroll view owns vertical motion. UIKit handles horizontal
// tracking and deceleration in one continuous scroll view. Only the visible
// board is exposed to VoiceOver. A drag never changes the page collection.
private final class WeekScroll: UIScrollView {
    override func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
        if gestureRecognizer === panGestureRecognizer {
            let vector = panGestureRecognizer.velocity(in:self)
            if abs(vector.y)>abs(vector.x) || contentSize.width<=bounds.width { return false }
        }
        return super.gestureRecognizerShouldBegin(gestureRecognizer)
    }
}

private struct WeekPages: UIViewControllerRepresentable {
    let app: Campus
    let week: Entry
    let boards: [Entry]
    let plans: [BoardPlan]
    let split,wide: Bool
    let step,header: CGFloat
    // In week mode the selected weekday is content, not the page's identity.
    func pageID(_ board: Entry) -> String {
        guard !board["action"].isEmpty else {return ""}
        return week.flag("daily") ? board["action"]:"week:"+board["week"]
    }
    var center: String {
        return boards.count==3 ? pageID(boards[1]):""
    }
    func makeUIViewController(context:Context) -> WeekController {
        WeekController()
    }
    func updateUIViewController(_ controller:WeekController,context:Context) {
        controller.receive(self)
    }
    static func dismantleUIViewController(_ controller:WeekController,coordinator:()) {
        controller.stop()
    }
}

private final class WeekController: UIViewController, UIScrollViewDelegate {
    private let pager=WeekScroll()
    private typealias Host = UIHostingController<AnyView>
    private var hosts: [String:Host]=[:]
    private var order:[String]=[]
    private var current:WeekPages?
    private var deferred:WeekPages?
    private var layoutSize=CGSize.zero
    private var waiting:String?
    private var tracking=false
    private var settling=false
    private var generation=0
    private var selectionTask:DispatchWorkItem?

    override func loadView() {
        let frame=UIView()
        frame.backgroundColor = .clear
        frame.isOpaque=false
        view=frame
        pager.delegate=self
        pager.isPagingEnabled=true
        pager.isDirectionalLockEnabled=true
        pager.delaysContentTouches=false
        pager.canCancelContentTouches=true
        pager.showsHorizontalScrollIndicator=false
        pager.showsVerticalScrollIndicator=false
        pager.contentInsetAdjustmentBehavior = .never
        pager.scrollsToTop=false
        pager.backgroundColor = .clear
        pager.isOpaque=false
        pager.clipsToBounds=true
        pager.panGestureRecognizer.addTarget(self,action:#selector(panState(_:)))
        frame.addSubview(pager)
        NotificationCenter.default.addObserver(self,selector:#selector(returnToPage),
                                               name:UIApplication.didBecomeActiveNotification,object:nil)
    }
    func stop() {
        generation+=1;tracking=false
        selectionTask?.cancel()
        pager.delegate=nil
        NotificationCenter.default.removeObserver(self)
        current=nil;deferred=nil
    }
    func receive(_ model:WeekPages) {
        guard !model.center.isEmpty else {return}
        loadViewIfNeeded()
        if tracking && model.center==current?.center && model.week.flag("daily")==current?.week.flag("daily") {
            deferred=model
            return
        }
        // Unrelated updates (the clock, a toast) may arrive before a page
        // selection is acknowledged by the local model.
        if waiting != nil && model.center==current?.center && model.week.flag("daily")==current?.week.flag("daily") {
            deferred=model
            return
        }
        let old=current
        let skip=old?.center==model.center && old?.step==model.step && old?.header==model.header &&
            old?.split==model.split && old?.wide==model.wide &&
            (old.map { NSDictionary(dictionary:$0.week.raw).isEqual(to:model.week.raw) } ?? false)
        if skip && !tracking && waiting==nil && layoutSize==view.bounds.size { return }
        tracking=false;deferred=nil;current=model
        align()
    }
    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        if view.bounds.size != layoutSize { returnToPage() }
    }
    @objc private func returnToPage() {
        if let updated=deferred { current=updated }
        deferred=nil;tracking=false
        align()
    }
    private func align() {
        guard let model=current,!settling else {return}
        let size=view.bounds.size
        guard size.width>1,size.height>1 else {return}
        let indices=model.boards.indices.filter{ !model.boards[$0].empty }
        let boards=indices.map{model.boards[$0]}
        let keys=boards.map{model.pageID($0)}
        guard let center=keys.firstIndex(of:model.center) else {return}
        settling=true;generation+=1
        selectionTask?.cancel();selectionTask=nil;waiting=nil
        layoutSize=size
        UIView.performWithoutAnimation {
            if pager.isDragging || pager.isDecelerating {
                pager.isScrollEnabled=false
            }
            pager.frame=CGRect(origin:.zero,size:size)
            for key in Array(hosts.keys) where !keys.contains(key) {
                if let old=hosts.removeValue(forKey:key) {
                    old.willMove(toParent:nil)
                    old.view.removeFromSuperview()
                    old.removeFromParent()
                }
            }
            order=keys
            pager.contentSize=CGSize(width:size.width*CGFloat(keys.count),height:size.height)
            let times=model.week.raw["times"] as? [[String]] ?? []
            let style=model.week.group("style")
            let daily=model.week.flag("daily")
            for (index,board) in boards.enumerated() {
                let id=keys[index]
                let plan=model.plans[indices[index]]
                let body=AnyView(Board(app:model.app,data:board,cards:plan.cards,plan:plan,style:style,times:times,split:model.split,
                    daily:daily,short:model.week.flag("short"),wide:model.wide,
                    width:size.width,head:model.header)
                    .frame(width:size.width,height:size.height,alignment:.topLeading)
                    .ignoresSafeArea())
                let host:Host
                if let existing=hosts[id] {
                    host=existing
                    host.rootView=body
                } else {
                    host=Host(rootView:body)
                    if #available(iOS 16.4, *) { host.safeAreaRegions=[] }
                    hosts[id]=host
                    addChild(host)
                    host.view.backgroundColor = .clear
                    host.view.isOpaque=false
                    pager.addSubview(host.view)
                    host.didMove(toParent:self)
                }
                host.view.frame=CGRect(x:CGFloat(index)*size.width,y:0,width:size.width,height:size.height)
                host.view.accessibilityElementsHidden = index != center
            }
            pager.setContentOffset(CGPoint(x:CGFloat(center)*size.width,y:0),animated:false)
            pager.isScrollEnabled=keys.count>1
            if let active=hosts[model.center] {active.view.layoutIfNeeded()}
        }
        settling=false
    }
    func scrollViewWillBeginDragging(_ scrollView:UIScrollView) {
        guard !settling else {return}
        tracking=true;generation+=1
    }
    // Touching a decelerating page can stop it without a new drag or a
    // didEndDecelerating callback. Never interrupt an active gesture or a
    // newer layout. Normal delegate completion invalidates this check.
    private func checkForIdle(_ token:Int) {
        DispatchQueue.main.asyncAfter(deadline:.now()+0.18) { [weak self] in
            guard let self, self.generation==token, self.tracking,
                  !self.settling, self.waiting==nil, self.current != nil else {return}
            guard self.viewIfLoaded?.window != nil else {self.returnToPage();return}
            if self.pager.isTracking || self.pager.isDragging || self.pager.isDecelerating {
                self.checkForIdle(token)
            } else { self.finish() }
        }
    }
    @objc private func panState(_ recognizer:UIPanGestureRecognizer) {
        if recognizer.state == .cancelled || recognizer.state == .failed {
            let token=generation
            DispatchQueue.main.async { [weak self] in
                guard let self,token==self.generation,self.tracking else {return}
                self.returnToPage()
            }
        }
    }
    func scrollViewDidEndDragging(_ scrollView:UIScrollView,willDecelerate decelerate:Bool) {
        if decelerate { checkForIdle(generation) }
        else { finish() }
    }
    func scrollViewDidEndDecelerating(_ scrollView:UIScrollView) {finish()}
    func scrollViewDidEndScrollingAnimation(_ scrollView:UIScrollView) {finish()}
    private func finish() {
        guard !settling,waiting==nil,!order.isEmpty,layoutSize.width>1,let current else {return}
        if pager.panGestureRecognizer.state == .cancelled {returnToPage();return}
        tracking=false
        let index=max(0,min(order.count-1,Int((pager.contentOffset.x/layoutSize.width).rounded())))
        let key=order[index]
        pager.setContentOffset(CGPoint(x:CGFloat(index)*layoutSize.width,y:0),animated:false)
        guard key != current.center,current.app.selected=="table",current.app.scene.group("modal").empty else {
            if deferred != nil || key != current.center {returnToPage()}
            return
        }
        // A weekday tap may have arrived during tracking. Send its latest slot
        // action while retaining the visible week's existing hosting controller.
        let source=deferred ?? current
        guard let destination=source.boards.first(where:{source.pageID($0)==key}),
              !destination["action"].isEmpty else {returnToPage();return}
        waiting=key
        // Keep the already visible whole page in place until the new neighbors
        // arrive. An interrupted bridge request always unlocks the scroller.
        pager.isScrollEnabled=false
        let task=DispatchWorkItem { [weak self] in
            guard let self,self.waiting==key else {return}
            self.returnToPage()
        }
        selectionTask=task
        DispatchQueue.main.asyncAfter(deadline:.now()+1.0,execute:task)
        source.app.tap(destination["action"])
    }
}

private extension Entry {
    var includesEvent:Bool {flag("event") || flag("hasEvent")}
    var timetableFlag:String {
        let count=int("count")
        return count>1 && self["flag"].contains("冲突") ? String(count)+"项冲突":self["flag"]
    }
    var hasGridWall:Bool {(1...5).contains(int("wall"))}
    var periodSpan:Int {
        let first=int("first"),last=int("last")
        guard (1...11).contains(first),last>=first,last<=11 else {return 2}
        return last-first+1
    }
    var rowScale:CGFloat {
        switch int("stretch") { case 1:return 1.12; case 2:return 1.25; default:return 1 }
    }
    var detailDelta:CGFloat { CGFloat(max(-1,min(1,int("meta")))) }
    var courseOpacity:Double { raw["fill"] == nil ? 1:Double(max(60,min(100,int("fill"))))/100 }
    var horizontalRules:Bool { flag("frame") && int("axis") != 2 }
    var verticalRules:Bool { flag("frame") && int("axis") != 1 }
    func swatch(_ index:Int) -> Color? {
        guard let colors=raw["colors"] as? [String],colors.count==8,colors.indices.contains(index),
              colors[index].utf8.count==6,colors[index].allSatisfy({$0.isHexDigit}),
              let rgb=Int(colors[index],radix:16) else {return nil}
        return Color(.sRGB,red:Double(rgb >> 16)/255,green:Double((rgb >> 8)&255)/255,blue:Double(rgb&255)/255)
    }
    func courseColor(_ item:Entry) -> Color {
        if self["palette"]=="custom",let value=swatch(item.int("tone")) { return value }
        return item.accent
    }
}

private struct GridBackdrop:View {
    let style:Entry
    var preview=false
    @Environment(\.colorScheme) private var scheme
    // Shared by the editor, the settings card and the timetable. Never
    // promote a bundled preset into the user's private photo file.
    private static let lake:UIImage? = {
        guard let url=Bundle.main.url(forResource:"lake",withExtension:"jpg",subdirectory:"web") else {return nil}
        return UIImage(contentsOfFile:url.path)
    }()
    private var sky:[Color] {
        switch style.int("wall") {
        case 1:return [.blue,.cyan,.indigo]
        case 2:return [.teal,.mint,.green]
        case 3:return [.orange,.pink,.purple]
        case 5:return [.cyan,.blue,.teal] // Fallback if the app bundle is incomplete.
        default:return []
        }
    }
    private var cover:Double {
        let veil=style.raw["veil"] == nil ? 50:max(0,min(100,style.int("veil")))
        // Low settings keep the photo visible. Labels have local protection.
        let base=scheme == .dark ? 0.24:0.14
        return base+(1-base)*Double(veil)/100
    }
    var body:some View {
        let base=Color(uiColor:.secondarySystemGroupedBackground)
        let wash:Color=scheme == .dark ? .black:.white
        ZStack {
            if style.int("wall")==5,let image=Self.lake {
                WallpaperRaster(image:image)
                wash.opacity(cover)
            } else if style.int("wall")==4 {
                PrivateWallpaper(preview:preview,wash:wash.opacity(cover))
            } else if !sky.isEmpty {
                LinearGradient(colors:sky,startPoint:.topLeading,endPoint:.bottomTrailing)
                wash.opacity(cover)
            } else {
                base.opacity(0.54)
            }
        }
        .allowsHitTesting(false).accessibilityHidden(true)
    }
}

private struct PrivateWallpaper:View {
    let preview:Bool
    let wash:Color
    @ObservedObject private var photo=WallpaperStore.shared
    var body:some View {
        if let image=(preview ? photo.previewImage:photo.image) {
            WallpaperRaster(image:image).overlay(wash).privacySensitive()
        } else {
            Color(uiColor:.secondarySystemGroupedBackground).opacity(0.54)
        }
    }
}

private struct WallpaperRaster:View {
    let image:UIImage
    var body:some View {
        GeometryReader { bounds in
            Image(uiImage:image).resizable().scaledToFill()
                .frame(width:bounds.size.width,height:bounds.size.height).clipped()
        }
    }
}

private struct CourseSurface: ViewModifier {
    @Environment(\.campusOpaque) private var opaque
    let item:Entry
    let style:Entry
    let thin:Bool
    func body(content:Content) -> some View {
        let radius=min(style.int("radius"),thin ? 16:20)
        let shape=RoundedRectangle(cornerRadius:CGFloat(radius),style:.continuous)
        content.clipShape(shape).modifier(CampusControl(shape:shape,interactive:true,colored:opaque)).background {
            CourseFill(item:item,style:style,shape:shape)
        }
        .interactionContour(shape)
    }
}

// Course details use the same palette, background and depth as the grid.
// The read-only header needs no second interactive layer.
private struct CourseFill:View {
    @Environment(\.colorScheme) private var scheme
    @Environment(\.campusOpaque) private var opaque
    let item:Entry
    let style:Entry
    let shape:RoundedRectangle
    var body:some View {
        let muted = style.int("past")==1 && item.flag("past")
        let color = muted ? Color.gray:style.courseColor(item)
        let live = item.flag("live")
        let depth=style.raw["depth"] == nil ? 1:style.int("depth")
        let tint = [0.075,0.155,0.28][max(0,min(2,depth))]
        let dark=scheme == .dark
        let maxTint:Double=dark ? 0.28:0.37
        let limit=style.hasGridWall ? maxTint-(1-style.courseOpacity)*0.48:maxTint
        let strength=muted ? 0.085:min(limit,tint+(live ? 0.09:0))
        let neutral:Color=dark ? .black:.white
        let base=style.hasGridWall ? neutral:Color(uiColor:.secondarySystemGroupedBackground)
        base.opacity(opaque ? 1:0.38)
            .overlay(color.opacity(strength))
            .compositingGroup().clipShape(shape).opacity(opaque ? 1:style.courseOpacity)
    }
}

// A clock on an event always describes the user's actual times. Unlike a
// course it can't be inferred from the lesson numbers on the left.
private struct EventMetrics {
    let width:CGFloat
    let wide:Bool
    let row:Entry
    var grouped:Bool {row.int("count")>1}
    var clockSize:CGFloat {wide ? 12:10}
    var split:Bool {width-2*inset<clockSize*6.8}
    var clockHeight:CGFloat {(wide ? 16:13)*(split ? 2:1)}
    var titleHeight:CGFloat {wide ? 19:15}
    var inset:CGFloat {width<48 ? 2:5}
    var lines:Int {
        if grouped {return 2}
        let capacity=max(1,Int((width-2*inset)/(wide ? 14:11)))
        return row["title"].count>capacity ? 2:1
    }
    var reserved:CGFloat {clockHeight+(grouped ? 16:0)+10}
    var minimumHeight:CGFloat {max(44,reserved+titleHeight*CGFloat(lines))}
}

private struct EventText:View {
    let row,style:Entry
    let width,height:CGFloat
    let wide:Bool
    private var begin:String {row["begin"].isEmpty ? String(row["time"].prefix(5)):row["begin"]}
    private var end:String {row["end"].isEmpty ? String(row["time"].suffix(5)):row["end"]}
    var body:some View {
        let metrics=EventMetrics(width:width,wide:wide,row:row)
        let conflict=row["flag"].contains("冲突")
        let color=style.int("past")==1 && row.flag("past") ? Color.secondary:style.courseColor(row)
        let mark=metrics.grouped && conflict ? Color.red:color
        let clock=begin+(metrics.split ? "\n":"–")+end
        let extra=height-metrics.minimumHeight
        let place=style.int("room")==1 && !row["sub"].isEmpty && extra>=18
        let titleBudget=height-metrics.reserved-(place ? 16:0)
        let lines=max(metrics.lines,min(5,Int(titleBudget/metrics.titleHeight)))
        VStack(alignment:.center,spacing:1) {
            if metrics.grouped {
                Text(row.timetableFlag)
                    .font(.system(size:10,weight:.bold)).lineLimit(1).minimumScaleFactor(0.74)
                    .foregroundStyle(conflict ? Color.red:Color.primary)
                    .frame(height:14)
            }
            Text(row["title"]).font(.system(size:wide ? 14:11,weight:.semibold))
                .lineLimit(lines).minimumScaleFactor(0.86)
            if place {
                Text(row["sub"]).font(.system(size:11)).lineLimit(1).minimumScaleFactor(0.85)
            }
            Text(clock).font(.system(size:metrics.clockSize,weight:.medium,design:.rounded))
                .monospacedDigit().lineLimit(metrics.split ? 2:1).minimumScaleFactor(0.72)
                .layoutPriority(1)
        }
        .multilineTextAlignment(.center).foregroundStyle(.primary)
        .padding(.horizontal,metrics.inset).padding(.top,6).padding(.bottom,2)
        .frame(width:width,height:height)
        .overlay(alignment:.top) {
            Capsule().fill(mark).frame(width:min(width*0.55,28),height:3).padding(.top,2)
        }
        .clipped()
    }
}

// Lesson numbers are one-based. A break belongs to its preceding lesson,
// including 0 before school and 11 after the final bell. Several days may
// use the same break; they share its height, never a single tap destination.
private struct BoardPlan {
    struct Part {
        let row:Entry
        let first,last:Int
        var span:Int {last-first+1}
        var continuation:Bool {first != row.int("first")}
    }
    let cards:[Entry]
    let pieces:[Part]
    let gaps:[Entry]
    let timed,summaries:[Entry]
    let starts,ends,breakHeights:[CGFloat]
    let height,gridHeight:CGFloat
    @MainActor init(board:Entry,style:Entry,width:CGFloat,step:CGFloat,wide:Bool,short:Bool,daily:Bool=false) {
        let columns=max(1,board.int("cols"))
        let thin = !wide && columns==7
        let cell=max(1,(width-(wide ? 52:39)-3)/CGFloat(columns))
        let cardWidth=max(1,cell-min(CGFloat(style.int("gap")),thin ? 8:12))
        let spacing=CGFloat(style.int("vertical"))
        let lessons=daily ? []:board.items("courses")
        let breaks=daily ? []:board.items("gaps").filter {
            (0...11).contains($0.int("after")) && (1...columns).contains($0.int("day"))
        }
        var inserts=[CGFloat](repeating:0,count:12)
        var occupied=[Set<Int>](repeating:[],count:12)
        var sizes=[CGFloat](repeating:step,count:12)
        if !daily {
            for band in board.items("minuteBands") where (0...11).contains(band.int("after")) {
                inserts[band.int("after")]=step*CGFloat(band.number("scale"))
            }
        }
        let plainBreaks=breaks.filter { $0.group("minute").empty }
        for row in plainBreaks {
            let after=row.int("after")
            let metrics=EventMetrics(width:cardWidth,wide:wide,row:row)
            inserts[after]=max(inserts[after],metrics.minimumHeight+4)
            occupied[after].insert(row.int("day"))
        }
        var parts:[Part]=[]
        for row in lessons where row.group("minute").empty {
            let first=row.int("first"),last=row.int("last"),day=row.int("day")
            guard (1...11).contains(first),last>=first,last<=11,(1...columns).contains(day) else {continue}
            var start=first
            // Only cut a spanning card where a break is occupied in its own
            // column. Both fragments keep the same original bridge action.
            for lastPart in first...last where lastPart==last || occupied[lastPart].contains(day) {
                let part=Part(row:row,first:start,last:lastPart)
                parts.append(part)
                if row.includesEvent || part.span != row.periodSpan {
                    let needed:CGFloat
                    if row.includesEvent {
                        needed=EventMetrics(width:cardWidth,wide:wide,row:row).minimumHeight
                    } else {
                        needed=CourseText(row:row,style:style,span:part.span,width:cardWidth,height:0,
                                          thin:thin,wide:wide,short:short).minimumHeight
                    }
                    let minimum=(needed+spacing)/CGFloat(part.span)
                    for period in start...lastPart {sizes[period]=max(sizes[period],minimum)}
                }
                start=lastPart+1
            }
        }
        var top=[CGFloat](repeating:0,count:12),bottom=top
        for period in 1...11 {
            top[period]=bottom[period-1]+inserts[period-1]
            bottom[period]=top[period]+sizes[period]
        }
        let clockRows=(lessons+breaks).filter { !$0.group("minute").empty }
        let extra=clockRows.filter { $0.group("minute").flag("summary") }.sorted {
            $0.int("day")==$1.int("day") ? $0["begin"]<$1["begin"] : $0.int("day")<$1.int("day")
        }
        timed=clockRows;summaries=extra
        cards=lessons;pieces=parts;gaps=plainBreaks
        starts=top;ends=bottom;breakHeights=inserts
        gridHeight=bottom[11]+inserts[11]
        height=bottom[11]+inserts[11]+CGFloat(extra.count)*52
    }
    func position(_ edge:Double)->CGFloat {
        if edge<=0 {return 0}
        if edge>=23 {return gridHeight}
        let track=Int(edge),index=track/2
        let fraction=CGFloat(edge-Double(track))
        if track.isMultiple(of:2) {return ends[index]+fraction*breakHeights[index]}
        return starts[index+1]+fraction*(ends[index+1]-starts[index+1])
    }
    // A break used solely to position an exam is a time interval, not a
    // second lesson. Put a single rule between the actual lesson edges.
    func fixedBreak(_ index:Int) -> Bool {
        gaps.contains { $0.int("after")==index }
    }
    func separator(after index:Int) -> CGFloat {
        if timed.isEmpty || fixedBreak(index) { return starts[index+1] }
        return (ends[index]+starts[index+1])/2
    }
    func crossingDays(at y:CGFloat) -> Set<Int> {
        guard !timed.isEmpty else {return []}
        var days=Set<Int>()
        for part in pieces where starts[part.first]<y && y<ends[part.last] {
            days.insert(part.row.int("day"))
        }
        for row in timed {
            let minute=row.group("minute")
            if position(minute.number("from"))<y && y<position(minute.number("to")) {
                days.insert(row.int("day"))
            }
        }
        return days
    }
    func period(at y:CGFloat)->Int? {
        (1...11).first { y>=starts[$0] && y<ends[$0] }
    }
}

private struct CalendarGrid: View {
    let data,style:Entry
    let side,head,cell:CGFloat
    let plan:BoardPlan
    let split:Bool
    var body:some View {
        let days=data.items("days")
        // Date highlights span the column. Only the 11 lesson rows have grid lines.
        Canvas { context,_ in
            for i in days.indices {
                let value=days[i],x=side+CGFloat(i)*cell
                let today=value.flag("today")
                let selected=split && i+1==data.int("day")
                let rest=value.flag("off") || value["campus"].hasSuffix("假")
                let hue:Color=rest ? Color.gray.opacity(0.21):today ? Color.blue.opacity(0.14):selected ? Color.blue.opacity(0.045):.clear
                let start:CGFloat=style.hasGridWall ? head:4
                let band=CGRect(x:x+0.8,y:start,width:max(1,cell-1.6),height:head+plan.gridHeight-start)
                context.fill(Path(roundedRect:band,cornerRadius:14),with:.color(hue))
            }
            if style.verticalRules {
                for i in days.indices.dropFirst() {
                    let x=side+CGFloat(i)*cell
                    context.fill(Path(CGRect(x:x,y:head,width:0.55,height:plan.gridHeight)),with:.color(Color.secondary.opacity(style.flag("lines") ? 0.31:0.18)))
                }
            }
            for after in 0...11 where plan.breakHeights[after]>0 && plan.fixedBreak(after) {
                let rect=CGRect(x:side,y:head+plan.ends[after],width:CGFloat(days.count)*cell,height:plan.breakHeights[after])
                context.fill(Path(rect),with:.color(Color.secondary.opacity(0.065)))
            }
            if style.horizontalRules {
                for i in 1..<11 {
                    let key=i==4 || i==8
                    let y=plan.separator(after:i)
                    let covered=plan.crossingDays(at:y)
                    let alpha=style.flag("lines") ? (key ? 0.39:0.26):(key ? 0.23:0.14)
                    for day in days.indices where !covered.contains(day+1) {
                        let line=CGRect(x:side+CGFloat(day)*cell,y:head+y,width:cell,height:key ? 0.8:0.55)
                        context.fill(Path(line),with:.color(Color.secondary.opacity(alpha)))
                    }
                }
            }
        }
    }
}

// One recognizer behind the course cards. Scrolling cancels a pending press.
private struct EmptySlotPress: UIViewRepresentable {
    var activate: (CGPoint) -> Void
    final class Surface: UIView {
        var activate: ((CGPoint) -> Void)?
        @objc func held(_ recognizer: UILongPressGestureRecognizer) {
            guard recognizer.state == .began, let activate else { return }
            let point=recognizer.location(in:self)
            if bounds.contains(point) { activate(point) }
        }
    }
    func makeUIView(context:Context) -> Surface {
        let surface=Surface()
        surface.backgroundColor = .clear
        surface.isOpaque=false
        surface.isAccessibilityElement=false
        let recognizer=UILongPressGestureRecognizer(target:surface,action:#selector(Surface.held(_:)))
        recognizer.minimumPressDuration=0.48
        recognizer.allowableMovement=9
        surface.addGestureRecognizer(recognizer)
        return surface
    }
    func updateUIView(_ surface:Surface,context:Context) { surface.activate=activate }
}

private struct Board: View {
    // Only button actions use Campus. The pager supplies fresh board snapshots.
    let app: Campus
    let data: Entry
    let cards: [Entry]
    let plan: BoardPlan
    let style: Entry
    let times: [[String]]
    let split, daily, short, wide: Bool
    let width, head: CGFloat
    var side: CGFloat { wide ? 52 : 39 }
    var cell: CGFloat { max(1,(width-side-3)/CGFloat(max(1,data.int("cols")))) }
    private func openCell(_ day:Int,_ period:Int) -> Bool {
        guard !daily,day > 0,day <= data.int("cols"),(1...11).contains(period) else {return false}
        return !cards.contains {
            $0.int("day")==day && $0.int("first")<=period && $0.int("last")>=period
        }
    }
    private func addSlot(_ day:Int,_ period:Int) {
        guard openCell(day,period) else {return}
        UIImpactFeedbackGenerator(style:.light).impactOccurred()
        app.tap("addSlot:\(data.int("week")):\(day):\(period)")
    }
    var body: some View {
        let days = data.items("days")
        ZStack(alignment:.topLeading) {
            if !daily {
                CalendarGrid(data:data,style:style,side:side,head:head,cell:cell,plan:plan,split:split)
                    .frame(width:width,height:head+plan.height+4)
                    .allowsHitTesting(false).accessibilityHidden(true)
                EmptySlotPress { point in
                    if let period=plan.period(at:point.y) {
                        addSlot(Int(point.x/cell)+1,period)
                    }
                }
                .frame(width:cell*CGFloat(data.int("cols")),height:plan.gridHeight)
                .offset(x:side,y:head)
                .accessibilityHidden(true)
            }
            Text(data["month"])
                .font(.system(size:wide ? 13:11,weight:.semibold,design:.rounded))
                .foregroundStyle(Color.primary.opacity(style.hasGridWall ? 1:0.66))
                .gridLabelContrast(style.hasGridWall)
                .frame(width:side,height:head)
            ForEach(days.indices,id:\.self) { i in
                dayLabel(days[i],i+1).offset(x:side+CGFloat(i)*cell)
            }
            if !daily {
                Group {
                    ForEach(times.indices.prefix(11),id:\.self) { i in
                        axis(i).offset(y:head+plan.starts[i+1])
                    }
                    ForEach(0...11,id:\.self) { after in
                        if plan.breakHeights[after]>=14 {
                            breakLabel(after).offset(y:head+plan.ends[after])
                        }
                    }
                }.gridLabelContrast(style.hasGridWall)
                ForEach(plan.pieces.indices,id:\.self) { i in
                    let part=plan.pieces[i]
                    let top=plan.starts[part.first]
                    course(part.row,top:top,height:plan.ends[part.last]-top,span:part.span,isGap:false)
                        .accessibilityHidden(part.continuation)
                }
                ForEach(plan.gaps.indices,id:\.self) { i in
                    let row=plan.gaps[i]
                    let after=row.int("after")
                    course(row,top:plan.ends[after],height:plan.breakHeights[after],span:1,isGap:true)
                }
                ForEach(plan.timed.indices,id:\.self) { i in
                    minuteCard(plan.timed[i],summary:nil)
                }
                ForEach(plan.summaries.indices,id:\.self) { i in
                    minuteCard(plan.summaries[i],summary:i)
                }
            }
        }
        .frame(width:width,height:head+(daily ? 0:plan.height+4),alignment:.topLeading)
        .background {
            if !style.hasGridWall {
                RoundedRectangle(cornerRadius:22,style:.continuous)
                    .fill(Color(uiColor:.secondarySystemGroupedBackground).opacity(0.54))
            }
        }
    }
    private func minuteCard(_ row:Entry,summary:Int?) -> some View {
        let m=row.group("minute")
        let thin = !wide && data.int("cols")==7
        let gap=min(CGFloat(style.int("gap")),thin ? 8:12)
        // The shared model chooses one representative and its actual times.
        // Keep its full day column; the action opens every conflicting entry.
        let left=side+CGFloat(row.int("day")-1)*cell+gap/2
        let top=plan.position(m.number("from"))
        let w=summary == nil ? max(1,cell-gap):max(1,width-6)
        let h:CGFloat=summary == nil ? max(1,plan.position(m.number("to"))-top):48
        let y=summary.map {plan.gridHeight+CGFloat($0)*52+4} ?? top
        let weekday=data.items("days").dropFirst(max(0,row.int("day")-1)).first?["title"] ?? ""
        let clock=row["begin"]+(w<65 ? "\n":"–")+row["end"]
        let clash=row["flag"].contains("冲突")
        let grouped=row.int("count")>1
        let small=grouped && h<52
        return Button { app.tap(row["action"]) } label: {
            VStack(spacing:1) {
                if summary != nil {
                    Text(weekday+"  "+row["time"]+(grouped ? "  "+row.timetableFlag:""))
                        .font(.system(size:12,weight:.semibold)).monospacedDigit()
                        .foregroundStyle(clash ? Color.red:Color.primary)
                    Text(row["title"]).font(.system(size:13)).lineLimit(1)
                } else {
                    if grouped && h>=12 {
                        Text(row.timetableFlag).font(.system(size:small ? 9:10,weight:.bold))
                            .foregroundStyle(clash ? Color.red:Color.primary)
                            .lineLimit(1).minimumScaleFactor(0.72).layoutPriority(2)
                    }
                    if (grouped ? h>=24 : (h>=40 || (h>=14 && h<26))) {
                        Text(row["title"]).font(.system(size:small ? 10:11,weight:.semibold))
                            .lineLimit(h>=(grouped ? 70:58) ? 2:1).minimumScaleFactor(0.78)
                    }
                    if h>=(grouped ? 42:26) && w>=19 {
                        Text(clock).font(.system(size:small ? 8:10,weight:.semibold,design:.rounded))
                            .monospacedDigit().lineLimit(w<65 ? 2:1).minimumScaleFactor(0.65)
                            .layoutPriority(1)
                    }
                    if h>=(grouped ? 86:76) && style.int("room")==1 && !row["sub"].isEmpty {
                        Text(row["sub"]).font(.system(size:10)).lineLimit(1)
                    }
                    if !grouped && h>=92 && !row["flag"].isEmpty {
                        Text(row["flag"]).font(.system(size:10,weight:.semibold)).lineLimit(1)
                    }
                }
            }
            .multilineTextAlignment(.center)
            .frame(width:w,height:h).clipped()
            .modifier(CourseSurface(item:row,style:style,thin:thin))
            .cardContour(CGFloat(min(style.int("radius"),thin ? 16:20)))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(description(row,isGap:false))
        .accessibilityHint(grouped ? "展开查看同一时段的各项安排":"查看详情")
        .accessibilityHidden(summary == nil && m.flag("summary"))
        .offset(x:summary == nil ? left:3,y:head+y)
    }
    func dayLabel(_ day: Entry,_ index: Int) -> some View {
        let today=day.flag("today")
        let selected=day.flag("selected") || (split && index==data.int("day"))
        let rest=day.flag("off") || day["campus"].hasSuffix("假")
        // Every date in a week shares a center and type size. A holiday or
        // make-up indicator occupies the trailing margin, never the date lane.
        let slot=max(1,cell-4)
        let numberSize:CGFloat=min(wide ? 21:17,max(12,(slot-16)/1.38))
        let badgeSize:CGFloat=min(wide ? 12:10,max(7,(slot-numberSize*1.38)/2-1))
        let fill:Color=today ? Color(red:0.07,green:0.34,blue:0.76) : selected ? Color.blue.opacity(0.17) : rest ? Color.secondary.opacity(0.12) : Color.clear
        let ink:Color=style.hasGridWall ? .primary:(today ? .white:selected ? .blue:.primary)
        let labelInk:Color=style.hasGridWall ? .primary:(today ? .white:Color.primary.opacity(0.74))
        let shape=RoundedRectangle(cornerRadius:14,style:.continuous)
        return Button { app.tap(split ? "sideDay:"+String(index):day["action"]) } label: {
            VStack(spacing:1) {
                Text(today ? "今天":day["title"])
                    .font(.system(size:wide ? 13:11,weight:today ? .semibold:.medium))
                    .foregroundStyle(labelInk)
                Text(day["date"]).underline(style.hasGridWall && (today || selected))
                    .font(.system(size:numberSize,weight:.bold,design:.rounded))
                    .monospacedDigit().foregroundStyle(ink).lineLimit(1)
                    .frame(width:slot)
                    .overlay(alignment:.trailing) {
                        if !day["badge"].isEmpty {
                            Text(day["badge"]).font(.system(size:badgeSize,weight:.bold))
                                .foregroundStyle(style.hasGridWall ? Color.primary:(today ? Color.white : day.flag("work") ? Color.orange : Color.secondary))
                                .padding(.trailing,1).accessibilityHidden(true)
                        }
                    }
            }
            .frame(width:slot,height:head-9)
            .gridLabelContrast(style.hasGridWall)
            .colorControl(shape)
            .background(style.hasGridWall ? Color.clear:fill,in:shape)
            .frame(width:cell,height:head)
            .cardContour(14)
        }
        .buttonStyle(.plain).accessibilityIdentifier("gk-day-"+String(index))
        .accessibilityLabel((today ? "今天，":"")+day["title"]+"，"+day["date"]+"日 "+day["caption"])
        .accessibilityAddTraits(selected || (today && !daily && !split) ? .isSelected : [])
        .accessibilityActions {
            ForEach(1...11,id:\.self) { period in
                if openCell(index,period) {
                    Button("第 \(period) 节添加安排") { addSlot(index,period) }
                }
            }
        }
    }
    func axis(_ i:Int) -> some View {
        let pair = times[i]
        return VStack(spacing:1.5) {
            Text(String(i+1)).font(.system(size:wide ? 14:12,weight:.semibold,design:.rounded)).padding(.bottom,1)
            if pair.count == 2 {
                Text(pair[0])
                Text(pair[1])
            }
        }
        .font(.system(size:wide ? 11:9.3,design:.rounded))
        .foregroundStyle(Color.primary.opacity(style.hasGridWall ? 1:0.66))
        .monospacedDigit().lineLimit(1).minimumScaleFactor(0.92)
        .frame(width:side,height:plan.ends[i+1]-plan.starts[i+1])
        .accessibilityElement(children:.combine)
    }
    private func breakLabel(_ after:Int)->some View {
        let text=after==0 ? "课前":after==11 ? "课后":after==4 ? "午间":after==8 ? "傍晚":"课间"
        return Text(text)
            .font(.system(size:wide ? 12:11,weight:.medium))
            .foregroundStyle(Color.primary.opacity(style.hasGridWall ? 1:0.7))
            .frame(width:side,height:plan.breakHeights[after])
            .accessibilityLabel(after==0 ? "第一节课前":"第 \(after) 节后")
    }
    private func description(_ row:Entry,isGap:Bool)->String {
        let days=data.items("days")
        let day=row.int("day")-1
        let weekday=days.indices.contains(day) ? days[day]["title"]:""
        let event=row.includesEvent || isGap
        let category=event ? (row["kind"].isEmpty ? "日程":row["kind"]):""
        let location=row["place"].isEmpty ? row["sub"]:row["place"]
        let parts=[weekday,category,row["title"],row["time"],location,row["teacher"],row["flag"]]
        return parts.filter{!$0.isEmpty}.joined(separator:"，")
    }
    private func course(_ row:Entry,top:CGFloat,height:CGFloat,span:Int,isGap:Bool) -> some View {
        let thin = !wide && data.int("cols")==7
        let spacing:CGFloat = isGap ? 4:CGFloat(style.int("vertical"))
        let gap = min(CGFloat(style.int("gap")),thin ? 8:12)
        let w = max(1,cell-gap), h = max(1,height-spacing)
        let grouped=row.int("count")>1
        let event=row.includesEvent || isGap
        return Button { app.tap(row["action"]) } label: {
            Group {
                if event {
                    EventText(row:row,style:style,width:w,height:h,wide:wide)
                } else {
                    CourseText(row:row,style:style,span:span,width:w,height:h,thin:thin,wide:wide,short:short)
                }
            }
            .frame(width:w,height:h,alignment:.topLeading)
            .modifier(CourseSurface(item:row,style:style,thin:thin))
        }
        .buttonStyle(.plain)
        .contextMenu {
            if event && !row["action"].isEmpty {
                Button {app.tap(row["action"])} label:{
                    Label(grouped ? "查看同一时段的安排":"查看日程详情",systemImage:"calendar")
                }
            }
        }
        .accessibilityLabel(description(row,isGap:isGap))
        .accessibilityHint(grouped ? "展开查看同一时段的各项安排":"查看详情")
        .offset(x:side+CGFloat(row.int("day")-1)*cell+gap/2,y:head+top+spacing/2)
    }
}

private struct CourseText: View {
    let row:Entry
    let style:Entry
    let span:Int
    let width:CGFloat, height:CGFloat
    let thin:Bool, wide:Bool, short:Bool
    private var single:Bool {span==1}
    private var showTeacher:Bool {
        let pref=style.int("teacher")
        return !row["teacher"].isEmpty && (pref==1 || (pref==0 && (span>2 || wide && span>1 && !short)))
    }
    private var showTime:Bool {style.int("time")>0 && !row["time"].isEmpty}
    private var rangeTime:Bool {style.int("time")==2 && row["time"].count>=11}
    private var splitTime:Bool {rangeTime && width-2*padX < caption*6.6}
    private var clock:String {
        let first=String(row["time"].prefix(5))
        guard rangeTime else {return first}
        return first+(splitTime ? "\n":"–")+String(row["time"].suffix(5))
    }
    private var showRoom:Bool {style.int("room")==1 && !row["sub"].isEmpty}
    private var inset:CGFloat { CGFloat(style.int("inset")) }
    private var padX:CGFloat { max(0,min(inset * (wide ? 1.6:thin ? 0.65:1),max(0,(width-23)/2))) }
    private var padY:CGFloat { single ? min(2,inset):min(wide ? 13:10,inset+(wide ? 4:2)) }
    private var font:CGFloat { (wide ? 15:thin ? 11.6:12.8)+CGFloat(style.int("font")) }
    private var caption:CGFloat { (single ? 10:wide ? 12:thin ? 10:10.8)+style.detailDelta }
    private var align:HorizontalAlignment {
        style.int("align")==1 ? .center : style.int("align")==2 ? .trailing : .leading
    }
    private var anchor:VerticalAlignment {
        style.int("anchor")==2 ? .center : style.int("anchor")==3 ? .bottom : .top
    }
    private var name:String {
        let capacity=Int(max(0,(width-2*padX)/font))
        let names=row.raw["balanced"] as? [String] ?? []
        return !wide && names.indices.contains(capacity-2) ? names[capacity-2]:row["title"]
    }
    // Use the same width-dependent clock and automatic teacher decision for
    // measurement and rendering. Only the title may give up additional lines.
    private var reservedHeight:CGFloat {
        let count=[showTeacher,showTime,splitTime,showRoom].filter { $0 }.count
        let details=CGFloat(count)*(ceil(caption*1.3)+(single ? 0:2))
        let badge:CGFloat = !row["flag"].isEmpty && (!single || row.int("count")>1) ? 20:0
        return 2*padY+details+badge
    }
    private var titleHeight:CGFloat {ceil(font*1.25+1)}
    var minimumHeight:CGFloat {reservedHeight+titleHeight+2}
    private var lines:Int {
        min(6,max(1,Int((height-reservedHeight)/titleHeight)))
    }
    var body:some View {
        VStack(alignment:align,spacing:single ? 0:2) {
            if !row["flag"].isEmpty && (!single || row.int("count")>1) {
                Text(row.timetableFlag).font(.system(size:wide ? 11:10,weight:.bold))
                    .foregroundStyle(row.signal ?? .primary).lineLimit(1).minimumScaleFactor(0.76)
                    .padding(.vertical,1.5)
            }
            Text(single && row.int("count")<=1 && !row["flag"].isEmpty ? row["flag"]+" · "+name:name).font(.system(size:font,weight:style.int("bold")==1 ? .semibold:.regular))
                .lineLimit(lines).minimumScaleFactor(0.86).lineSpacing(0.7)
            if style.int("anchor")==0 { Spacer(minLength:0) }
            if showTime {
                Text(clock).font(.system(size:caption,design:.rounded))
                    .lineLimit(splitTime ? 2:1).monospacedDigit().minimumScaleFactor(0.62).layoutPriority(1)
                    .frame(maxWidth:.infinity,alignment:Alignment(horizontal:align,vertical:.center))
            }
            if showTeacher {
                Text(row["teacher"]).font(.system(size:caption)).foregroundStyle(.primary.opacity(style.hasGridWall ? 0.96:0.78))
                    .lineLimit(1).minimumScaleFactor(0.79)
            }
            if showRoom {
                HStack(spacing:3) {
                    if wide && !single && width>90 && style.int("align")==0 {
                        Image(systemName:"mappin").font(.system(size:11,weight:.semibold))
                    }
                    Text(row["sub"]).font(.system(size:caption,weight:.medium))
                        .lineLimit(1).minimumScaleFactor(0.80)
                }.foregroundStyle(.primary.opacity(style.hasGridWall ? 0.96:0.84))
            }
        }
        .multilineTextAlignment(style.int("align")==1 ? .center:style.int("align")==2 ? .trailing:.leading)
        .foregroundStyle(.primary)
        .padding(.horizontal,padX).padding(.vertical,padY)
        .frame(width:width,height:height,alignment:Alignment(horizontal:align,vertical:anchor))
        .clipped()
    }
}

private struct CourseLoad: View {
    let counts:[Int]
    let compact:Bool
    var selected=false
    let days=["一","二","三","四","五","六","日"]
    func tint(_ amount:Int)->Color {
        if selected { return Color.white.opacity(amount>0 ? 0.99:0.36) }
        if amount==0 { return Color.secondary.opacity(0.26) }
        return Color.blue.opacity(min(1.0,0.54+0.055*Double(amount)))
    }
    var body: some View {
        HStack(alignment:.bottom,spacing:compact ? 3:6) {
            ForEach(0..<min(7,counts.count),id:\.self) { i in
                let n = counts[i]
                VStack(spacing:compact ? 0:7) {
                    if !compact { Text(String(n)).font(.caption.weight(.semibold)).monospacedDigit() }
                    Capsule().fill(tint(n))
                        .frame(maxWidth:compact ? .infinity:18)
                        .frame(height:compact ? 2+CGFloat(min(9,n)):4+CGFloat(min(11,n))*4)
                        .frame(height:compact ? 13:48,alignment:.bottom)
                    if !compact { Text(days[i]).font(.caption).foregroundStyle(.secondary) }
                }.frame(maxWidth:.infinity)
                .accessibilityElement(children:.ignore)
                .accessibilityLabel("周"+days[i]+"，"+String(n)+" 节")
            }
        }
    }
}

// The engine owns grading rules and precision. This view only formats its
// published strings, including missing marks and a genuine zero GPA.
private struct GradeOverview: View {
    let data:Entry
    var body:some View {
        let values=data.items("choices")
        if !values.isEmpty {
            VStack(alignment:.leading,spacing:12) {
                CenterMetrics(entries:values,interactive:false,emphasizeFirst:true)
                if !data["meta"].isEmpty {
                    Divider()
                    ViewThatFits(in:.horizontal) {
                        Text(data["meta"]).fixedSize()
                        Text(data["meta"].replacingOccurrences(of:"　",with:"\n"))
                            .fixedSize(horizontal:false,vertical:true)
                    }
                    .font(.footnote).foregroundStyle(.secondary).monospacedDigit()
                }
            }
            .padding(16)
            .background(LinearGradient(colors:[Color.accentColor.opacity(0.12),.clear],
                                       startPoint:.topLeading,endPoint:.bottomTrailing),
                        in:RoundedRectangle(cornerRadius:21,style:.continuous))
            .surface(21).privacySensitive()
        }
    }
}

private struct GradeAttribute: View {
    @Environment(\.colorScheme) private var scheme
    @Environment(\.colorSchemeContrast) private var contrast
    let item:Entry
    // Keep the school's full label and the grade signal independent.
    private var ink:Color {
        let dark=scheme == .dark
        switch item["gradeKind"] {
        case "required": return dark ? Color(red:0.58,green:0.80,blue:1):Color(red:0.04,green:0.29,blue:0.66)
        case "major": return dark ? Color(red:0.83,green:0.72,blue:1):Color(red:0.40,green:0.17,blue:0.67)
        case "general": return dark ? Color(red:0.40,green:0.91,blue:0.79):Color(red:0,green:0.38,blue:0.32)
        case "limited": return dark ? Color(red:1,green:0.69,blue:0.45):Color(red:0.63,green:0.24,blue:0.02)
        case "elective": return dark ? Color(red:1,green:0.68,blue:0.84):Color(red:0.62,green:0.10,blue:0.34)
        default: return Color(white:dark ? 0.84:0.30)
        }
    }
    var body:some View {
        Text(item["attribute"]).font(.caption.weight(.semibold))
            .lineLimit(nil).multilineTextAlignment(.leading).fixedSize(horizontal:false,vertical:true)
            .foregroundStyle(ink).padding(.vertical,4).padding(.horizontal,8)
            .background(ink.opacity(contrast == .increased ? 0.05:0.11),
                        in:RoundedRectangle(cornerRadius:8,style:.continuous))
    }
}

private struct GradeDetailHeading:View {
    @Environment(\.dynamicTypeSize) private var type
    let item:Entry
    var body:some View {
        let layout=type > .xLarge ? AnyLayout(VStackLayout(alignment:.leading,spacing:9)):
            AnyLayout(HStackLayout(alignment:.center,spacing:10))
        layout {
            HStack(alignment:.firstTextBaseline,spacing:10) {
                Image(systemName:item.icon).font(.body.weight(.medium))
                    .foregroundStyle(item.signal ?? item.accent).accessibilityHidden(true)
                VStack(alignment:.leading,spacing:7) {
                    Text(item["title"]).font(.headline)
                    if !item["gradeKind"].isEmpty && !item["attribute"].isEmpty {
                        GradeAttribute(item:item)
                    }
                    if !item["sub"].isEmpty {
                        Text(item["sub"]).font(.footnote).foregroundStyle(.secondary)
                    }
                }
            }
            .frame(maxWidth:.infinity,alignment:.leading)
            if !item["value"].isEmpty {
                Text(item["value"]).font(.campusMetric)
                    .monospacedDigit().foregroundStyle(item.signal ?? .blue)
                    .layoutPriority(1)
            }
        }
        .fixedSize(horizontal:false,vertical:true).padding(.horizontal,15).padding(.vertical,12)
        .surface(16).accessibilityElement(children:.combine).privacySensitive()
    }
}

private struct GradePart: View {
    @Environment(\.dynamicTypeSize) private var type
    let item:Entry
    var body:some View {
        let stacked=type > .xLarge
        let score=stacked ? AnyLayout(VStackLayout(alignment:.leading,spacing:5)):
            AnyLayout(HStackLayout(alignment:.firstTextBaseline,spacing:10))
        let weight=stacked ? AnyLayout(VStackLayout(alignment:.leading,spacing:6)):
            AnyLayout(HStackLayout(alignment:.center,spacing:12))
        VStack(alignment:.leading,spacing:10) {
            score {
                Text(item["title"]).font(.body.weight(.semibold)).frame(maxWidth:.infinity,alignment:.leading)
                Text(item["value"]).font(.campusMetric)
                    .monospacedDigit().foregroundStyle(item.signal ?? Color.primary).layoutPriority(1)
            }
            weight {
                Text(item["sub"]).font(.footnote).foregroundStyle(.secondary)
                if item.number("progress")>=0 {
                    ProgressView(value:min(1,item.number("progress")))
                        .progressViewStyle(.linear).tint(.indigo).accessibilityHidden(true)
                }
            }
        }
        .fixedSize(horizontal:false,vertical:true).padding(15).surface(17).privacySensitive()
        .accessibilityElement(children:.combine)
    }
}

private struct ReportHeading:View {
    let data:Entry
    var body:some View {
        VStack(alignment:.leading,spacing:5) {
            Text(data["title"]).font(.headline).accessibilityAddTraits(.isHeader)
            if !data["sub"].isEmpty {
                Text(data["sub"]).font(.footnote).foregroundStyle(.secondary)
                    .fixedSize(horizontal:false,vertical:true)
            }
        }.frame(maxWidth:.infinity,alignment:.leading)
    }
}

// One width decision for all rows keeps labels and values in the same
// reading order even when only one of the items has a long title.
private struct MetricRows<Rows:View>:View {
    @Environment(\.dynamicTypeSize) private var type
    let rows:(Bool)->Rows
    var body:some View {
        if type.isAccessibilitySize { rows(true) }
        else {
            ViewThatFits(in:.horizontal) {
                rows(false)
                rows(true)
            }
        }
    }
}

private struct ReportFacts:View {
    let data:Entry
    var body:some View {
        let values=data.items("choices")
        VStack(alignment:.leading,spacing:11) {
            if !data["title"].isEmpty { ReportHeading(data:data) }
            MetricRows { stacked in
                VStack(alignment:.leading,spacing:11) {
                    ForEach(values.indices,id:\.self) { index in
                        let item=values[index]
                        let layout=stacked ? AnyLayout(VStackLayout(alignment:.leading,spacing:4)):
                            AnyLayout(HStackLayout(alignment:.firstTextBaseline,spacing:10))
                        if index>0 { Divider() }
                        layout {
                            Text(item["title"]).font(.subheadline).foregroundStyle(.secondary)
                                .fixedSize(horizontal:!stacked,vertical:true)
                            if !stacked { Spacer(minLength:0) }
                            Text(item["value"]).font(.subheadline.weight(.medium)).monospacedDigit()
                                .multilineTextAlignment(stacked ? .leading:.trailing)
                                .fixedSize(horizontal:!stacked,vertical:true)
                        }
                        .accessibilityElement(children:.combine)
                    }
                }
            }
        }
        .padding(16).frame(maxWidth:.infinity,alignment:.leading).surface(20)
    }
}

private struct ReportChart:View {
    @Environment(\.dynamicTypeSize) private var type
    @Environment(\.campusReducedMotion) private var reduced
    let data:Entry
    private var vertical:Bool {
        !type.isAccessibilitySize && ["report-weeks","report-days"].contains(data["rowKey"])
    }
    var body:some View {
        let values=data.items("choices")
        VStack(alignment:.leading,spacing:14) {
            ReportHeading(data:data)
            if vertical && !values.isEmpty {
                ViewThatFits(in:.horizontal) {
                    plot(values)
                    ScrollView(.horizontal) { plot(values).fixedSize(horizontal:true,vertical:false) }
                }
            } else {
                MetricRows { stacked in
                    VStack(alignment:.leading,spacing:14) {
                        ForEach(values.indices,id:\.self) { index in
                            bar(values[index],stacked:stacked)
                        }
                    }
                }
            }
        }.padding(15).surface(20).privacySensitive()
    }
    private func plot(_ values:[Entry]) -> some View {
        let subtitle=values.contains { !$0["sub"].isEmpty }
        return HStack(alignment:.bottom,spacing:6) {
            ForEach(values.indices,id:\.self) { index in
                column(values[index],reserveSubtitle:subtitle)
            }
        }
    }
    private func column(_ metric:Entry,reserveSubtitle:Bool) -> some View {
        let factor=CGFloat(max(0,min(1,metric.number("progress"))))
        return VStack(spacing:6) {
            Text(metric["value"]).font(.caption.weight(.semibold)).monospacedDigit()
            RoundedRectangle(cornerRadius:6,style:.continuous)
                .fill(metric.accent.gradient)
                .frame(width:22,height:92*factor)
                .frame(height:92,alignment:.bottom)
                .animation(reduced ? nil:.easeOut(duration:0.20),value:factor)
            Text(metric["title"]).font(.campusMetricLabel).foregroundStyle(.secondary)
            if reserveSubtitle {
                Text(metric["sub"].isEmpty ? " ":metric["sub"]).font(.caption2).foregroundStyle(.secondary)
            }
        }
        .fixedSize(horizontal:true,vertical:true)
        .frame(minWidth:data["rowKey"]=="report-weeks" ? 56:34,maxWidth:.infinity)
        .accessibilityElement(children:.ignore)
        .accessibilityLabel([metric["title"],metric["value"],metric["sub"]].filter { !$0.isEmpty }.joined(separator:"，"))
    }
    private func bar(_ metric:Entry,stacked:Bool) -> some View {
        let layout=stacked ? AnyLayout(VStackLayout(alignment:.leading,spacing:4)):
            AnyLayout(HStackLayout(alignment:.firstTextBaseline,spacing:10))
        let level=metric.number("progress")
        return VStack(alignment:.leading,spacing:6) {
            layout {
                Text(metric["title"]).font(.subheadline.weight(.medium))
                    .fixedSize(horizontal:!stacked,vertical:true)
                if !stacked { Spacer(minLength:0) }
                Text(metric["value"]).font(.subheadline.bold()).monospacedDigit()
                    .fixedSize(horizontal:!stacked,vertical:true)
            }
            if level>=0 && level<=1 {
                ProgressView(value:level).progressViewStyle(.linear)
                    .tint(metric.accent).accessibilityHidden(true)
                    .animation(reduced ? nil:.easeOut(duration:0.18),value:level)
            }
            if !metric["sub"].isEmpty {
                Text(metric["sub"]).font(.caption).foregroundStyle(.secondary)
            }
        }.fixedSize(horizontal:false,vertical:true).accessibilityElement(children:.combine)
    }
}

private struct ReportHeatmap:View {
    @Environment(\.dynamicTypeSize) private var type
    @ScaledMetric(relativeTo:.caption) private var side:CGFloat=24
    let data:Entry
    private let days=["一","二","三","四","五","六","日"]
    private var hue:Color { data["rowKey"]=="report-free" ? .teal:.indigo }
    var body:some View {
        let rows=data.items("choices")
        let loads=rows.map { $0.raw["load"] as? [Int] ?? [] }
        let peak=max(1,loads.flatMap { $0 }.max() ?? 0)
        VStack(alignment:.leading,spacing:12) {
            ReportHeading(data:data)
            if type.isAccessibilitySize {
                ForEach(rows.indices,id:\.self) { index in
                    Text(description(rows[index],loads[index])).font(.body).monospacedDigit()
                    if index+1<rows.count { Divider() }
                }
            } else {
                ViewThatFits(in:.horizontal) {
                    matrix(rows,loads,peak)
                    ScrollView(.horizontal) { matrix(rows,loads,peak).fixedSize(horizontal:true,vertical:false) }
                }
            }
        }
        .padding(14).frame(maxWidth:.infinity,alignment:.leading).surface(20).privacySensitive()
    }
    private func description(_ row:Entry,_ counts:[Int]) -> String {
        var parts=[row["title"]]
        for index in days.indices where counts.indices.contains(index) {
            parts.append("周"+days[index]+" "+String(counts[index]))
        }
        if counts.isEmpty && !row["value"].isEmpty { parts.append(row["value"]) }
        return parts.joined(separator:"，")
    }
    private func matrix(_ rows:[Entry],_ loads:[[Int]],_ peak:Int) -> some View {
        Grid(alignment:.center,horizontalSpacing:4,verticalSpacing:4) {
            GridRow {
                Color.clear.frame(width:1,height:1)
                ForEach(days.indices,id:\.self) { day in
                    Text(days[day]).font(.caption.weight(.medium)).foregroundStyle(.secondary)
                }
            }.accessibilityHidden(true)
            ForEach(rows.indices,id:\.self) { index in
                let row=rows[index]
                let counts=loads[index]
                GridRow {
                    Text(row["title"]).font(.caption).foregroundStyle(.secondary)
                        .fixedSize(horizontal:true,vertical:true).gridColumnAlignment(.leading)
                    ForEach(days.indices,id:\.self) { day in
                        tile(counts.indices.contains(day) ? counts[day]:nil,peak:peak)
                    }
                }
                .accessibilityElement(children:.ignore).accessibilityLabel(description(row,counts))
            }
        }
    }
    private func tile(_ count:Int?,peak:Int) -> some View {
        let intensity=Double(max(0,count ?? 0))/Double(peak)
        let label=count.map { String($0) } ?? "—"
        return Text(label).font(.caption.monospacedDigit())
            .foregroundStyle(count==0 ? Color.secondary:Color.primary)
            .frame(minWidth:side,maxWidth:.infinity,minHeight:side)
            .background(hue.opacity(0.045+0.32*intensity),in:RoundedRectangle(cornerRadius:6))
    }
}

private struct StudyFigure: View {
    let data:Entry
    var body:some View {
        let values=data.items("choices")
        VStack(alignment:.leading,spacing:15) {
            HStack(spacing:9) {
                Image(systemName:data.icon).foregroundStyle(Color.accentColor).accessibilityHidden(true)
                Caption(title:data["title"],sub:data["sub"],size:16)
            }
            MetricRows { stacked in
                VStack(alignment:.leading,spacing:15) {
                    ForEach(values.indices,id:\.self) { i in
                        let metric=values[i]
                        let layout=stacked ? AnyLayout(VStackLayout(alignment:.leading,spacing:4)):
                            AnyLayout(HStackLayout(alignment:.firstTextBaseline,spacing:6))
                        VStack(alignment:.leading,spacing:5) {
                            layout {
                                Text(metric["title"]).font(.subheadline.weight(.medium))
                                    .fixedSize(horizontal:!stacked,vertical:true)
                                if !stacked { Spacer(minLength:0) }
                                Text(metric["value"]).font(.system(.subheadline,design:.rounded,weight:.semibold))
                                    .monospacedDigit().fixedSize(horizontal:!stacked,vertical:true)
                            }
                            ProgressView(value:max(0,min(1,metric.number("progress"))))
                                .progressViewStyle(.linear).tint(metric.accent)
                                .accessibilityHidden(true)
                            if !metric["sub"].isEmpty {
                                Text(metric["sub"]).font(.caption).foregroundStyle(.secondary)
                            }
                        }.accessibilityElement(children:.combine)
                    }
                }
            }
        }.padding(17).surface()
    }
}

private struct TermCalendar: View {
    @EnvironmentObject var app: Campus
    @Environment(\.horizontalSizeClass) private var size
    @Environment(\.dynamicTypeSize) private var textSize
    @Environment(\.colorScheme) private var scheme
    let data: Entry
    private var accent: Color { scheme == .dark ? Color(red:0.60,green:0.79,blue:1) : Color(red:0.02,green:0.30,blue:0.68) }
    var body: some View {
        let weeks = data.items("choices")
        let regular=size == .regular
        let count=textSize.isAccessibilitySize ? 1:(textSize > .large ? (regular ? 3:2):(regular ? 4:3))
        let heading=textSize > .xLarge ? AnyLayout(VStackLayout(alignment:.leading,spacing:9)):
            AnyLayout(HStackLayout(alignment:.center,spacing:7))
        let longest=weeks.map { $0["value"] }.max { $0.count < $1.count } ?? ""
        VStack(alignment:.leading,spacing:15) {
            heading {
                Button { app.tap("terms") } label: {
                    VStack(alignment:.leading,spacing:3) {
                        Text(data["title"]).font(.subheadline.weight(.semibold))
                        Label(data["sub"]+" · 切换学期",systemImage:"calendar").font(.caption).foregroundStyle(.secondary)
                    }.fixedSize(horizontal:false,vertical:true).multilineTextAlignment(.leading)
                        .padding(.horizontal,10).padding(.vertical,5).frame(minHeight:44)
                }.buttonStyle(.plain).glassCard(16).accessibilityLabel("切换学期，"+data["title"])
                if textSize <= .xLarge { Spacer(minLength:0) }
                if data.int("current")>0 {
                    Button { app.tap("today") } label: {
                        Label(app.scene.group("week").flag("daily") ? "回到今天":"回到本周",systemImage:"calendar.badge.clock")
                            .font(.subheadline.weight(.medium)).foregroundStyle(accent)
                            .padding(.horizontal,12).frame(minHeight:44).interactionContour(Capsule())
                    }.buttonStyle(.plain).bubble()
                }
            }.padding(.horizontal,3)
            MetricGrid(columns:count,gap:9) {
                ForEach(weeks.indices,id:\.self) { i in
                    cell(weeks[i],longest:longest)
                }
            }
        }
    }
    func cell(_ week: Entry,longest:String) -> some View {
        let on = week.flag("on")
        let current = week.flag("today")
        let fill = Color(red:0.09,green:0.38,blue:0.82)
        let ink = on ? Color.white : current ? accent : Color.primary
        let shape = RoundedRectangle(cornerRadius:17,style:.continuous)
        return Button { app.tap(week["action"]) } label: {
            VStack(alignment:.leading,spacing:6) {
                HStack(spacing:2) {
                    Text(week["title"]).font(.system(.callout,design:.rounded,weight:.semibold)).monospacedDigit()
                    if current {
                        Spacer(minLength:0)
                        Text("本周").font(.caption2.bold()).foregroundStyle(on ? Color.white:accent)
                    }
                }.foregroundStyle(ink)
                Text(week["sub"]).font(.system(.caption,design:.rounded)).monospacedDigit()
                    .foregroundStyle(on ? Color.white:Color.primary.opacity(0.76))
                HStack(alignment:.center,spacing:7) {
                    Text(longest).hidden()
                        .overlay(alignment:.leading) { Text(week["value"]) }
                        .font(.caption2.weight(.medium)).monospacedDigit()
                        .foregroundStyle(on ? Color.white : week.int("count")>0 ? accent : Color.secondary)
                        .layoutPriority(1)
                    CourseLoad(counts:week.raw["load"] as? [Int] ?? [],compact:true,selected:on).frame(height:13)
                        .accessibilityHidden(true)
                }
            }
            .lineLimit(nil).fixedSize(horizontal:false,vertical:true)
            .padding(.horizontal,size == .regular ? 13:9).padding(.vertical,11)
            .frame(maxWidth:.infinity,minHeight:81,alignment:.leading)
            .background(!on && current ? accent.opacity(0.09):Color.clear,in:shape)
            .overlay(shape.strokeBorder(!on && current ? accent:Color.clear,lineWidth:1.25))
            .interactionContour(shape)
        }
        .buttonStyle(.plain).glassCard(17,tint:on ? fill:nil)
        .accessibilityLabel(week["title"]+"，"+week["sub"]+"，"+week["value"]+(current ? "，本周":""))
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

private struct ClassHero: View {
    @Environment(\.dynamicTypeSize) private var type
    let data: Entry
    private var time:some View {
        Text(data["title"]).font(.system(.title,design:.rounded,weight:.bold))
            .monospacedDigit().fixedSize(horizontal:false,vertical:true)
    }
    @ViewBuilder private var period:some View {
        if !data["period"].isEmpty {
            Text(data["period"]).font(.subheadline.weight(.medium))
                .monospacedDigit().fixedSize(horizontal:false,vertical:true)
        }
    }
    private var location:some View {
        Label {
            Text(data["place"]).font(.subheadline.weight(.semibold))
                .fixedSize(horizontal:false,vertical:true).textSelection(.enabled)
        } icon: {
            Image(systemName:"mappin.and.ellipse")
        }.labelStyle(.titleAndIcon)
    }
    var body: some View {
        let style=data.group("style")
        let stacked=type > .xLarge
        let header=stacked ? AnyLayout(VStackLayout(alignment:.leading,spacing:7)):
            AnyLayout(HStackLayout(alignment:.center,spacing:6))
        VStack(alignment:.leading,spacing:9) {
            header {
                Text(data["sub"]).font(.subheadline.weight(.medium))
                    .monospacedDigit().fixedSize(horizontal:false,vertical:true)
                if !stacked { Spacer(minLength:0) }
                Text(data["value"]).font(.caption.weight(.semibold)).foregroundStyle(data.signal ?? .primary)
            }
            time
            ViewThatFits(in:.horizontal) {
                HStack(alignment:.firstTextBaseline,spacing:12) { period; location }.fixedSize()
                VStack(alignment:.leading,spacing:5) { period; location }
            }
        }
        .foregroundStyle(.primary).lineLimit(nil)
        .fixedSize(horizontal:false,vertical:true)
        .padding(.horizontal,19).padding(.vertical,17)
        .frame(maxWidth:.infinity,alignment:.leading)
        .background {
            CourseFill(item:data,style:style,shape:RoundedRectangle(cornerRadius:22,style:.continuous))
        }
    }
}
private struct FactList: View {
    @EnvironmentObject private var app:Campus
    @Environment(\.dynamicTypeSize) private var type
    @ScaledMetric(relativeTo:.subheadline) private var labelWidth:CGFloat=100
    let entry: Entry
    // A comparison step emits facts followed by their indexed edit commands.
    // Require a complete, ordered match. Other facts stay selectable text.
    static func matches(_ facts:Entry,_ strip:Entry)->Bool {
        guard facts["type"]=="facts", strip["type"]=="strip" else { return false }
        let fields=facts.items("choices")
        let edits=strip.items("choices")
        guard (1...3).contains(fields.count), fields.count==edits.count else { return false }
        return fields.indices.allSatisfy { index in
            !fields[index]["title"].isEmpty && !fields[index]["value"].isEmpty &&
            !edits[index]["title"].isEmpty && !edits[index].flag("disabled") &&
            edits[index]["action"]=="compareEdit:"+String(index)
        }
    }
    var body: some View {
        let details = entry.items("choices")
        let edits = entry.items("comparisonEdits")
        let stacked=type > .xLarge
        let line=stacked ? AnyLayout(VStackLayout(alignment:.leading,spacing:5)):
            AnyLayout(HStackLayout(alignment:.firstTextBaseline,spacing:13))
        VStack(spacing:edits.isEmpty ? 0:8) {
            ForEach(details.indices,id:\.self) { index in
                let field = details[index]
                if edits.indices.contains(index) {
                    let edit=edits[index]
                    Button { app.tap(edit["action"]) } label: {
                        HStack(spacing:10) {
                            line {
                                Label(field["title"],systemImage:edit.icon).font(.subheadline).foregroundStyle(.secondary)
                                Text(field["value"]).font(.body.weight(.medium)).monospacedDigit()
                                    .frame(maxWidth:.infinity,alignment:.leading)
                            }
                            Image(systemName:"chevron.down").font(.footnote.bold())
                                .foregroundStyle(Color.accentColor).accessibilityHidden(true)
                        }.lineLimit(nil).multilineTextAlignment(.leading)
                            .fixedSize(horizontal:false,vertical:true).padding(12)
                            .frame(maxWidth:.infinity,minHeight:48).cardContour(16)
                    }
                    .buttonStyle(.plain).glassCard(16)
                    .accessibilityLabel(edit["title"]).accessibilityValue(field["value"])
                } else {
                    line {
                        Label(field["title"],systemImage:field.icon).font(.subheadline).foregroundStyle(.secondary)
                            .frame(width:stacked ? nil:labelWidth,alignment:.leading)
                            .fixedSize(horizontal:false,vertical:true)
                        Text(field["value"]).font(.body).monospacedDigit().lineSpacing(4).textSelection(.enabled)
                            .fixedSize(horizontal:false,vertical:true)
                            .frame(maxWidth:.infinity,alignment:.leading)
                    }.padding(.vertical,14)
                    if index<details.count-1 { Divider() }
                }
            }
        }.padding(.horizontal,edits.isEmpty ? 17:0)
            .background {
                if edits.isEmpty { ReadingSurface(radius:19) }
            }
    }
}

private struct Caption: View {
    let title: String
    let sub: String
    let size: CGFloat
    var titleColor: Color = .primary
    var body: some View {
        VStack(alignment:.leading,spacing:4) {
            if !title.isEmpty {
                Text(title).font(.system(size:size,weight:.semibold)).foregroundStyle(titleColor)
                    .multilineTextAlignment(.leading).fixedSize(horizontal:false,vertical:true)
            }
            if !sub.isEmpty {
                Text(sub).font(.system(size:12.5)).foregroundStyle(.secondary)
                    .multilineTextAlignment(.leading).fixedSize(horizontal:false,vertical:true)
            }
        }.frame(maxWidth:.infinity,alignment:.leading)
    }
}

// Read only the file granted by the system picker. Bound the transfer before
// copying the bytes, then let ImageIO rotate and downsample off the main actor.
private struct WallpaperFile:Transferable {
    let data:Data
    static func read(_ url:URL) throws -> Data {
        let info=try url.resourceValues(forKeys:[.fileSizeKey,.isRegularFileKey])
        guard info.isRegularFile==true,let size=info.fileSize,(1...33_554_432).contains(size)
        else {throw CocoaError(.fileReadTooLarge)}
        let data=try Data(contentsOf:url)
        guard data.count==size else {throw CocoaError(.fileReadCorruptFile)}
        return data
    }
    static var transferRepresentation:some TransferRepresentation {
        FileRepresentation(importedContentType:.image) { received in
            WallpaperFile(data:try read(received.file))
        }
    }
    static func decode(_ data:Data) throws -> UIImage {
        let options:[CFString:Any]=[kCGImageSourceShouldCache:false]
        guard let src=CGImageSourceCreateWithData(data as CFData,options as CFDictionary),
              CGImageSourceGetStatus(src) == .statusComplete,
              let properties=CGImageSourceCopyPropertiesAtIndex(src,0,nil) as? [String:Any],
              let width=properties[kCGImagePropertyPixelWidth as String] as? Int,
              let height=properties[kCGImagePropertyPixelHeight as String] as? Int,
              (1...20000).contains(width),(1...20000).contains(height),width*height<=100_000_000
        else { throw CocoaError(.fileReadCorruptFile) }
        let settings:[CFString:Any]=[kCGImageSourceCreateThumbnailFromImageAlways:true,
                                     kCGImageSourceCreateThumbnailWithTransform:true,
                                     kCGImageSourceShouldCacheImmediately:true,
                                     kCGImageSourceThumbnailMaxPixelSize:2048]
        guard let pixels=CGImageSourceCreateThumbnailAtIndex(src,0,settings as CFDictionary)
        else {throw CocoaError(.fileReadCorruptFile)}
        return UIImage(cgImage:pixels)
    }
    static func location() throws -> URL {
        let fm=FileManager.default
        let base=try fm.url(for:.applicationSupportDirectory,in:.userDomainMask,appropriateFor:nil,create:true)
        var folder=base.appendingPathComponent("GridBackground",isDirectory:true)
        try fm.createDirectory(at:folder,withIntermediateDirectories:true)
        var flags=URLResourceValues()
        flags.isExcludedFromBackup=true
        try folder.setResourceValues(flags)
        return folder.appendingPathComponent("wall.jpg")
    }
    static func previousBytes() throws -> Data? {
        let url=try location()
        guard FileManager.default.fileExists(atPath:url.path) else {return nil}
        return try read(url)
    }
    static func restore() throws -> UIImage? {
        let url=try location()
        guard FileManager.default.fileExists(atPath:url.path) else {return nil}
        return try decode(read(url))
    }
    static func save(_ image:UIImage) throws {
        // Encode a fresh raster without copying source EXIF or location tags.
        guard let jpeg=image.jpegData(compressionQuality:0.86) else {throw CocoaError(.fileWriteUnknown)}
        do {try jpeg.write(to:Self.location(),options:[.atomic,.completeFileProtection])}
        catch {throw CocoaError(.fileWriteUnknown)}
    }
    static func remove() throws {
        let url=try location()
        if FileManager.default.fileExists(atPath:url.path) {try FileManager.default.removeItem(at:url)}
    }
}

// One decoded raster shared by the preview and all three week hosting controllers.
@MainActor private final class WallpaperStore:ObservableObject {
    static let shared=WallpaperStore()
    @Published private(set) var image:UIImage?
    @Published private(set) var busy=true
    @Published private var draft:UIImage?
    @Published private var removed=false
    @Published private(set) var message=""
    private var selectionTask:Task<Void,Never>?
    private var fileChanged=false
    private var writing=false
    private var restoring=false
    @Published private(set) var expectedWall:Int?
    func expect(_ wall:Int) {
        expectedWall=wall
        if wall != 4 {stopPicking()}
    }
    private var previous:Data?
    var previewImage:UIImage? {removed ? nil:(draft ?? image)}
    private init() {
        Task {
            defer {busy=false}
            do { image=try await Task.detached {try WallpaperFile.restore()}.value }
            catch {message="本机壁纸暂时无法读取，可重新选择。"}
        }
    }
    func stopPicking() {
        guard let task=selectionTask else {return}
        task.cancel()
        selectionTask=nil
        busy=false
    }
    func leave(in app:Campus,applied:Bool) {
        // A sheet can disappear because of a scene replacement or an error.
        // Only a positive acknowledgement can promote a pending raster.
        if writing || restoring {return}
        if fileChanged && !applied {rollback(in:app);return}
        if applied && fileChanged {image=removed ? nil:draft}
        app.applyingPaper=false
        clearDraft()
    }
    private func clearDraft() {
        expectedWall=nil
        previous=nil
        fileChanged=false
        stopPicking()
        draft=nil
        removed=false
        message=""
    }
    func rollback(in app:Campus) {
        message="设置保存失败，请稍后再试。"
        guard fileChanged else {app.applyingPaper=false;app.show(message);return}
        guard !restoring else {return}
        restoring=true
        let bytes=previous
        Task {
            do {
                try await Task.detached(priority:.userInitiated) {
                    if let bytes {
                        try bytes.write(to:WallpaperFile.location(),options:[.atomic,.completeFileProtection])
                    } else {
                        try WallpaperFile.remove()
                    }
                }.value
            } catch {
                image=removed ? nil:draft
                message="未能恢复原照片，请检查可用空间并重新选择壁纸。"
            }
            previous=nil
            fileChanged=false
            restoring=false
            app.applyingPaper=false
            app.show(message)
            if !app.scene.group("modal")["key"].hasPrefix("gridPaper|") {clearDraft()}
        }
    }
    func change(_ picked:PhotosPickerItem?,app:Campus) {
        guard !busy,!app.applyingPaper else {return}
        message=""
        guard let picked else {
            draft=nil
            removed=true
            app.tap("grid:wall:0")
            return
        }
        busy=true
        selectionTask=Task {
            defer {
                if !Task.isCancelled {busy=false;selectionTask=nil}
            }
            do {
                guard let file=try await picked.loadTransferable(type:WallpaperFile.self) else {
                    throw CocoaError(.fileReadCorruptFile)
                }
                try Task.checkCancellation()
                let decoded=try await Task.detached(priority:.userInitiated) {try WallpaperFile.decode(file.data)}.value
                try Task.checkCancellation()
                guard app.scene.group("modal")["key"].hasPrefix("gridPaper|") else {return}
                draft=decoded
                removed=false
                app.tap("grid:wall:4")
            } catch is CancellationError {
                return
            } catch {
                if !Task.isCancelled {message="原设置已保留，请选择 32 MB 以内的有效照片。"}
            }
        }
    }
    func apply(to app:Campus) {
        if selectionTask != nil {app.show("照片仍在读取，请稍后再应用。");return}
        let modal=app.scene.group("modal")
        let preview=modal.items("rows").first(where:{$0["type"]=="paperPreview"})
        guard let preview,modal["key"].hasPrefix("gridPaper|"),!app.applyingPaper else {return}
        // A tap can arrive before the previous wall choice returns through WebKit.
        let usePhoto=(expectedWall ?? preview.group("style").int("wall"))==4
        if usePhoto && previewImage == nil {app.show("请先选择本机照片。");return}
        let replacement=usePhoto ? draft:nil
        let deleting=removed
        app.applyingPaper=true
        if replacement == nil && !deleting {
            app.dispatch("do","grid:paperApply")
            return
        }
        writing=true
        Task {
            do {
                previous=try await Task.detached(priority:.userInitiated) {
                    let bytes=try WallpaperFile.previousBytes()
                    if let replacement {try WallpaperFile.save(replacement)}
                    else if deleting {try WallpaperFile.remove()}
                    return bytes
                }.value
                writing=false
                fileChanged=true
                guard app.scene.group("modal")["key"]==modal["key"] else {rollback(in:app);return}
                app.dispatch("do","grid:paperApply")
            } catch {
                writing=false
                if app.scene.group("modal")["key"] != modal["key"] {clearDraft()}
                app.applyingPaper=false
                message=deleting ? "无法移除壁纸，请稍后重试。":"壁纸保存失败，原设置已保留。请检查可用空间后重试。"
                app.show(message)
            }
        }
    }
}

private struct WallpaperRow:View {
    let style:Entry
    @EnvironmentObject private var app:Campus
    @ObservedObject private var store=WallpaperStore.shared
    @State private var selection:PhotosPickerItem?
    @State private var confirm=false
    @Environment(\.dynamicTypeSize) private var type
    var body:some View {
        let layout=type >= .xxLarge ? AnyLayout(VStackLayout(spacing:4)):AnyLayout(HStackLayout(spacing:16))
        VStack(spacing:4) {
            layout {
                let photoAction=store.previewImage == nil ? "选择照片":"更换照片"
                PhotosPicker(selection:$selection,matching:.images) {
                    Text(photoAction).frame(minHeight:44)
                }
                .accessibilityHint("仅保存在本机，分享课表和小组件不显示照片。")
                if store.busy {ProgressView()}
                if store.previewImage != nil || style.int("wall")==4 {
                    if store.previewImage != nil && style.int("wall") != 4 {
                        Button("使用照片") {app.tap("grid:wall:4")}.frame(minWidth:44,minHeight:44)
                    }
                    Button("移除",role:.destructive) {confirm=true}
                        .frame(minWidth:44,minHeight:44).accessibilityLabel("移除本机壁纸")
                        .confirmationDialog("应用后将移除本机壁纸并恢复默认背景，确定移除？",isPresented:$confirm,titleVisibility:.visible) {
                            Button("移除壁纸",role:.destructive) {store.change(nil,app:app)}
                            Button("取消",role:.cancel) {}
                        }
                }
            }.font(.subheadline.weight(.medium)).disabled(store.busy)
            if !store.message.isEmpty {
                Text(store.message).font(.footnote).fixedSize(horizontal:false,vertical:true)
            } else if !store.busy && store.previewImage == nil && style.int("wall")==4 {
                Text("本机没有这张壁纸，请重新选择照片。").font(.footnote)
            }
        }
        .onChange(of:selection) { item in
            guard let item else {return}
            selection=nil
            store.change(item,app:app)
        }
    }
}

private struct TonePicker:View {
    let index:Int
    let initial:Color
    @EnvironmentObject private var app:Campus
    @State private var picker:UIColorPickerViewController?
    @State private var presented=false

    private func rgb(_ color:UIColor) -> String? {
        var red:CGFloat=0, green:CGFloat=0, blue:CGFloat=0, alpha:CGFloat=0
        guard color.getRed(&red,green:&green,blue:&blue,alpha:&alpha) else {return nil}
        func byte(_ c:CGFloat) -> Int {Int((255*max(0,min(1,c))).rounded())}
        return String(format:"%02X%02X%02X",byte(red),byte(green),byte(blue))
    }
    // The sheet covers the settings controls until the selected colour is
    // final. A swipe and the system close button share a single commit.
    private func commit() {
        defer {picker=nil}
        guard let selected=picker?.selectedColor,let code=rgb(selected),
              rgb(UIColor(initial)) != code,
              app.scene.group("modal")["key"].hasPrefix("gridStyle|") else {return}
        app.tap("grid:color:\(index):\(code)")
    }
    var body:some View {
        let activePicker=picker
        Button {
            let controller=UIColorPickerViewController()
            controller.supportsAlpha=false
            controller.selectedColor=UIColor(initial)
            picker=controller
            presented=true
        } label:{
            Circle().fill(initial)
                .overlay(Circle().strokeBorder(Color.primary.opacity(0.2),lineWidth:1))
                .frame(width:30,height:30)
                .frame(width:44,height:44)
                .interactionContour(Circle())
                .frame(maxWidth:.infinity)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("课程颜色 \(index+1)")
        .accessibilityValue(rgb(UIColor(initial)) ?? "")
        .sheet(isPresented:$presented,onDismiss:commit) {
            if let activePicker { NativeToneSheet(controller:activePicker,presented:$presented) }
        }
    }
}

private struct NativeToneSheet:UIViewControllerRepresentable {
    let controller:UIColorPickerViewController
    @Binding var presented:Bool
    @MainActor final class Coordinator:NSObject,UIColorPickerViewControllerDelegate {
        let presented:Binding<Bool>
        init(_ presented:Binding<Bool>) {self.presented=presented}
        func colorPickerViewControllerDidFinish(_ viewController:UIColorPickerViewController) {
            presented.wrappedValue=false
        }
    }
    func makeCoordinator() -> Coordinator {Coordinator($presented)}
    func makeUIViewController(context:Context) -> UIColorPickerViewController {
        controller.delegate=context.coordinator
        return controller
    }
    func updateUIViewController(_ viewController:UIColorPickerViewController,context:Context) {}
}

private struct CourseColors:View {
    let style:Entry
    private func palette(_ count:Int) -> some View {
        LazyVGrid(columns:Array(repeating:GridItem(.flexible(minimum:44),spacing:2),count:count),spacing:2) {
            ForEach(0..<8,id:\.self) { index in
                TonePicker(index:index,initial:style.swatch(index) ?? .blue)
            }
        }.glassPanel(16)
    }
    var body:some View {
        VStack(alignment:.leading,spacing:4) {
            Text("自定义课程颜色").font(.subheadline.weight(.medium))
            ViewThatFits(in:.horizontal) {
                palette(8).frame(minWidth:366)
                palette(4)
            }
        }.padding(12).surface()
    }
}

private struct PaperRoute:Identifiable {
    let id:String
    let rows:[Entry]
    init?(_ panel:Entry) {
        guard panel["key"].hasPrefix("gridPaper|") else {return nil}
        id=panel["key"]
        rows=panel.items("rows")
    }
}

private struct PaperEditor:View {
    let route:PaperRoute
    @EnvironmentObject private var app:Campus
    @Environment(\.horizontalSizeClass) private var size
    @Environment(\.dynamicTypeSize) private var type
    @Environment(\.campusReducedMotion) private var reduced
    @ObservedObject private var store=WallpaperStore.shared
    @State private var expanded=true
    @State private var values:[String:Int]=[:]
    @State private var measured:CGFloat=176
    @State private var actionHeight:CGFloat=44

    // Keep the current route alive while the cover dismisses. Changing
    // a setting or presenting Photos must never create a second editor.
    private var rows:[Entry] {
        let modal=app.scene.group("modal")
        return modal["key"]==route.id ? modal.items("rows"):route.rows
    }
    private func draft(_ source:Entry)->Entry {
        var style=source
        if let wall=store.expectedWall {style.raw["wall"]=wall}
        for (key,value) in values {style.raw[key]=value}
        return style
    }
    private func cancel() {
        guard !app.applyingPaper else {return}
        store.stopPicking()
        app.tap("grid:paperCancel")
    }
    private func apply() {
        // A slider writes directly to SwiftUI on every tick. Only send
        // the final integers, in order, before committing the draft.
        for key in ["veil","fill"] {
            if let value=values[key] {app.tap("grid:\(key):\(value)")}
        }
        app.tap("grid:paperApply")
    }
    private func toggle() {
        withAnimation(reduced ? nil:.easeInOut(duration:0.2)) {expanded.toggle()}
    }
    private func presets(_ choices:[Entry],wall:Int)->some View {
        let count=type.isAccessibilitySize ? 2:(type >= .xxLarge ? 3:max(1,choices.count))
        let columns=Array(repeating:GridItem(.flexible(),spacing:4),count:count)
        return LazyVGrid(columns:columns,spacing:4) {
            ForEach(choices.indices,id:\.self) { index in
                let choice=choices[index]
                let selected=choice["action"]=="grid:wall:\(wall)"
                let lake=choice["action"]=="grid:wall:5"
                Button {app.tap(choice["action"])} label:{
                    Text(choice["title"]).font(.subheadline.weight(selected ? .bold:.regular))
                        .frame(maxWidth:.infinity,minHeight:44)
                        .background(Color.primary.opacity(selected ? 0.14:0),in:Capsule())
                        .interactionContour(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(selected ? .isSelected:[])
                .accessibilityIdentifier(lake ? "gk-wall-lake":choice["action"]=="grid:wall:3" ? "gk-wall-sunset":"")
            }
        }
    }
    private func slider(_ row:Entry,style:Entry)->some View {
        let key=row["action"]=="grid:veil:" ? "veil":"fill"
        let binding=Binding<Double>(get:{Double(values[key] ?? style.int(key))},
                                    set:{values[key]=Int($0.rounded())})
        let layout=type.isAccessibilitySize || type >= .xxLarge
            ? AnyLayout(VStackLayout(alignment:.leading,spacing:0)):AnyLayout(HStackLayout(spacing:8))
        return layout {
            Text(row["title"]).frame(minWidth:94,alignment:.leading)
            HStack(spacing:6) {
                Slider(value:binding,in:Double(row.int("min"))...Double(row.int("max")),step:1)
                    .accessibilityLabel(row["title"])
                    .accessibilityValue("\(style.int(key))%")
                Text("\(style.int(key))%").monospacedDigit().fixedSize().frame(minWidth:44,alignment:.trailing)
                    .accessibilityHidden(true)
            }
        }.font(.subheadline).frame(minHeight:42)
    }
    private var actions:some View {
        HStack {
            Button("取消",action:cancel).actionMaterial().frame(minHeight:44)
            Spacer()
            Button(action:toggle) {
                Image(systemName:"chevron.down").frame(width:48,height:44).interactionContour(Capsule())
            }.buttonStyle(.plain).bubble().accessibilityLabel("收起调节面板")
            Spacer()
            if app.applyingPaper {
                ProgressView().accessibilityLabel("正在应用")
            } else {
                Button("应用",action:apply).fontWeight(.semibold).actionMaterial(prominent:true).frame(minHeight:44)
                    .disabled(store.busy)
            }
        }.font(.body).modifier(PanelGlassGroup()).padding(.horizontal,6)
    }
    private func controls(_ rows:[Entry],style:Entry,height:CGFloat)->some View {
        let choices=rows.first(where:{$0["type"]=="strip" && $0["rowKey"] != "paper-actions"})?.items("choices") ?? []
        let sliders=rows.filter {$0["type"]=="slider"}
        return VStack(spacing:8) {
            actions.fixedSize(horizontal:false,vertical:true).modifier(PanelHeight(value:$actionHeight))
            ScrollView {
                VStack(spacing:0) {
                    presets(choices,wall:style.int("wall"))
                    WallpaperRow(style:style)
                    ForEach(sliders.indices,id:\.self) { i in slider(sliders[i],style:style) }
                }
                .modifier(PanelHeight(value:$measured))
            }
            // Keep the action bar above the scrollable controls. Only the
            // 8 pt gap and the panel's 10 pt top and bottom insets are fixed.
            .frame(height:min(measured,max(44,height-actionHeight-28)))
            .padding(.horizontal,16).padding(.vertical,10)
            .modifier(PaperGlass())
        }
    }
    var body:some View {
        let entries=rows
        let preview=entries.first(where:{$0["type"]=="paperPreview"}) ?? Entry()
        let style=draft(preview.group("style"))
        GeometryReader { proxy in
            let wide=size == .regular && proxy.size.width>=690
            let side=proxy.size.width>proxy.size.height && proxy.size.width>=540
            let inset:CGFloat=proxy.size.height>570 && !wide ? 74:8
            let height=proxy.size.height-inset-8
            PaperCanvas(data:preview,style:style,wide:wide)
                .overlay(alignment:side ? .bottomTrailing:.bottom) {
                    controls(entries,style:style,height:height)
                        .frame(maxWidth:side ? 350:460)
                        .padding(.horizontal,12).padding(.bottom,inset)
                        .opacity(expanded ? 1:0)
                        .allowsHitTesting(expanded).accessibilityHidden(!expanded)
                }
                .overlay(alignment:.topTrailing) {
                    Button(action:toggle) {
                        Image(systemName:"slider.horizontal.3").frame(minWidth:26,minHeight:32)
                    }.actionMaterial().accessibilityLabel(expanded ? "收起调节面板":"展开调节面板")
                    .padding(.trailing,12).padding(.top,8)
                }
        }
        .disabled(app.applyingPaper)
        .overlay(alignment:.top) {Announcement()}
        .interactiveDismissDisabled()
        .accessibilityAction(.escape) {cancel()}
    }
}

private struct PaperGlass:ViewModifier {
    func body(content:Content)->some View {
        let shape=RoundedRectangle(cornerRadius:30,style:.continuous)
        content.modifier(CampusControl(shape:shape,interactive:false))
    }
}

private struct PaperCapsule:ViewModifier {
    func body(content:Content)->some View {
        content.modifier(CampusControl(shape:Capsule(),interactive:false))
    }
}

private struct PaperCanvas:View {
    @EnvironmentObject private var app:Campus
    let data:Entry
    let style:Entry
    let wide:Bool
    private let symbols=["house.fill","calendar","graduationcap.fill","person.crop.circle"]
    private let names=["首页","课表","教务","我的"]
    private var topTabs:Bool {
        if #available(iOS 18.0, *) {return wide}
        return false
    }
    // Keep the preview decorative. A second live TabView would navigate away
    // from the draft and could intercept the sheet's gestures.
    private var tabLabels:some View {
        HStack(spacing:0) {
            if topTabs {
                Image(systemName:"sidebar.left").font(.body).frame(width:48)
            }
            ForEach(names.indices,id:\.self) { index in
                let selected=index==1
                VStack(spacing:3) {
                    if !topTabs {Image(systemName:symbols[index]).font(.title3)}
                    Text(names[index]).font(topTabs ? .body:.caption2)
                        .fontWeight(selected ? .semibold:.medium)
                        .lineLimit(1).minimumScaleFactor(0.8)
                }
                .foregroundStyle(selected ? Color.accentColor:Color.primary)
                .frame(maxWidth:.infinity,minHeight:topTabs ? 36:50)
                .background(Color.primary.opacity(selected ? 0.11:0),in:Capsule())
            }
        }
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .padding(topTabs ? 4:5)
    }
    @ViewBuilder private var tabs:some View {
        tabLabels.modifier(PaperCapsule())
    }
    @ViewBuilder private func header(_ board:Entry) -> some View {
        HStack(spacing:8) {
            HStack(spacing:6) {
                Image(systemName:"calendar")
                VStack(alignment:.leading,spacing:1) {
                    Text(board["title"]).font(.headline)
                    Text(board["sub"]).font(.caption2).foregroundStyle(.secondary).monospacedDigit()
                }.lineLimit(1).minimumScaleFactor(0.74)
            }.padding(.horizontal,12).frame(maxWidth:topTabs ? 154:nil,minHeight:44,alignment:.leading)
            .gridLabelContrast(style.hasGridWall)
            Spacer(minLength:0)
            HStack(spacing:16) {
                Image(systemName:"calendar.day.timeline.leading")
                Image(systemName:"arrow.triangle.2.circlepath")
            }.padding(.horizontal,14).frame(height:44).modifier(PaperCapsule())
            .accessibilityHidden(true)
            Color.clear.frame(width:48,height:36)
        }.padding(.horizontal,16).frame(minHeight:54).dynamicTypeSize(...DynamicTypeSize.xLarge)
    }
    var body:some View {
        let week=data.group("week")
        let boards=week.items("boards")
        let board=boards.count>1 ? boards[1]:Entry()
        let times=week.raw["times"] as? [[String]] ?? []
        GeometryReader { proxy in
            let width=max(1,proxy.size.width-(wide ? 38:14))
            let step=SwipeWeek.rowHeight(week:week,boards:boards,split:false,tall:wide,
                                         availableWidth:width,availableHeight:proxy.size.height-(topTabs ? 38:98))
            VStack(spacing:0) {
                header(board)
                    .overlay {
                        if topTabs {
                            tabs.frame(width:328).allowsHitTesting(false).accessibilityHidden(true)
                        }
                    }
                ScrollView {
                    Board(app:app,data:board,cards:board.items("courses"),
                          plan:BoardPlan(board:board,style:style,width:width,step:step,wide:wide,short:week.flag("short")),
                          style:style,times:times,split:false,daily:false,short:week.flag("short"),wide:wide,width:width,head:wide ? 60:52)
                        .allowsHitTesting(false).accessibilityHidden(true)
                        .frame(maxWidth:.infinity)
                }
                .scrollIndicators(.hidden)
                if !topTabs {
                    tabs.padding(.horizontal,20).frame(maxWidth:510)
                        .allowsHitTesting(false).accessibilityHidden(true)
                }
            }
            .padding(.vertical,4)
            .frame(maxWidth:.infinity,maxHeight:.infinity)
        }
        .background {
            GridBackdrop(style:style,preview:true)
                .ignoresSafeArea(.container,edges:.all)
        }
        .privacySensitive()
    }
}

private struct StylePreview: View {
    @Environment(\.horizontalSizeClass) private var size
    let data: Entry
    private func cardHeight(_ items:[Entry],style:Entry,compact:Bool,wide:Bool) -> CGFloat {
        // The preview uses a common row height. Reserve two lines for a clock
        // when the sheet is narrow, without scaling a long course to 11 rows.
        let spacing=CGFloat(style.int("vertical"))
        var height:CGFloat=0
        for item in items {
            if item.includesEvent {
                height=max(height,EventMetrics(width:40,wide:wide,row:item).minimumHeight)
                continue
            }
            let span=item.periodSpan
            let text=CourseText(row:item,style:style,span:span,width:40,height:0,
                                thin:false,wide:wide,short:compact)
            let base:CGFloat=span==1 ? 58:(span==2 ? 100:121)
            let ideal=base-(compact ? 12:0)-spacing/2
            height=max(height,max(ideal,text.minimumHeight))
        }
        return max(44,height)*style.rowScale
    }
    var body: some View {
        let items = data.items("choices")
        let style = data.group("style")
        let x = CGFloat(style.int("gap"))
        let y = CGFloat(style.int("vertical"))
        let compact=style.int("stretch") == -1
        let wide=size == .regular
        let h=cardHeight(items,style:style,compact:compact,wide:wide)
        GeometryReader { proxy in
            let n = CGFloat(max(1,items.count))
            let w = max(1,(proxy.size.width-(n-1)*x)/n)
            HStack(alignment:.top,spacing:x) {
                ForEach(items.indices,id:\.self) { index in
                    let c=items[index]
                    VStack(spacing:y) {
                        Group {
                            if c.includesEvent { EventText(row:c,style:style,width:w,height:h,wide:wide) }
                            else { CourseText(row:c,style:style,span:c.periodSpan,width:w,height:h,thin:false,wide:wide,short:compact) }
                        }.modifier(CourseSurface(item:c,style:style,thin:false))
                        RoundedRectangle(cornerRadius:4).fill(style.courseColor(c).opacity(0.19*style.courseOpacity))
                            .frame(width:w,height:9)
                    }
                }
            }
        }
        .frame(height:h+y+9)
        .background {
            Canvas { context,size in
                let ink=Color.secondary.opacity(style.flag("lines") ? 0.39:0.22)
                if style.horizontalRules {
                    context.fill(Path(CGRect(x:0,y:h+y/2,width:size.width,height:0.8)),with:.color(ink))
                }
                if style.verticalRules && items.count>1 {
                    let pitch=(size.width+x)/CGFloat(items.count)
                    for i in 1..<items.count {
                        let rule=CGRect(x:CGFloat(i)*pitch-x/2,y:0,width:0.8,height:size.height)
                        context.fill(Path(rule),with:.color(ink))
                    }
                }
            }
        }
        .padding(9)
        .background {GridBackdrop(style:style).clipShape(RoundedRectangle(cornerRadius:19,style:.continuous))}
        .accessibilityElement(children:.combine).accessibilityLabel("课表格子预览")
    }
}

private struct SpacingControl: View {
    @Environment(\.dynamicTypeSize) private var type
    @EnvironmentObject var app:Campus
    @State private var number:Double
    @State private var editing=false
    let data:Entry
    init(data:Entry){
        self.data=data
        _number=State(initialValue:Double(data.int("value")))
    }
    var body:some View {
        let layout=type.isAccessibilitySize || data["title"].count>5 ?
            AnyLayout(VStackLayout(alignment:.leading,spacing:2)):AnyLayout(HStackLayout(spacing:10))
        layout {
            Label(data["title"],systemImage:data.icon)
                .font(.subheadline.weight(.medium)).frame(minWidth:90,alignment:.leading)
            slider
        }.frame(minHeight:44).padding(.horizontal,6)
        .onChange(of:data["value"]) { _ in if !editing { number=Double(data.int("value")) } }
    }
    private var slider:some View {
        HStack(spacing:8) {
            Slider(value:$number,in:Double(data.int("min"))...Double(data.int("max")),step:1) { dragging in
                editing=dragging
                if !dragging && Int(number) != data.int("value") { app.tap(data["action"]+String(Int(number))) }
            }
            .accessibilityLabel(data["title"])
            .accessibilityAdjustableAction { direction in
                let n=Int(number)+(direction == .increment ? 1:-1)
                app.tap(data["action"]+String(max(data.int("min"),min(data.int("max"),n))))
            }
            Text("\(Int(number))").font(.subheadline.monospacedDigit()).fixedSize().frame(minWidth:34)
        }
    }
}

// Measure the actual menu labels, including Dynamic Type and the selected
// Chinese text. A four-item time filter wraps into two pairs when possible.
private struct QueryMenuLayout:Layout {
    let gap:CGFloat=6
    private func layout(width requested:CGFloat?,children:Subviews)->(CGSize,[CGRect]) {
        let sizes=children.map { max(48,ceil($0.sizeThatFits(.unspecified).width)) }
        let ideal=sizes.reduce(0,+)+gap*CGFloat(max(0,sizes.count-1))
        let width=max(1,requested?.isFinite == true ? (requested ?? ideal):ideal)
        var frames:[CGRect]=[]
        var first=0,y:CGFloat=0
        while first<sizes.count {
            var next=first,used:CGFloat=0
            while next<sizes.count {
                let need=min(width,sizes[next])+(next>first ? gap:0)
                if next>first && used+need>width { break }
                used+=need
                next+=1
            }
            if first==0 && sizes.count==4 && next==3 && sizes[2]+sizes[3]+gap<=width {
                next=2
                used=sizes[0]+gap+sizes[1]
            }
            let extra=max(0,width-used)/CGFloat(next-first)
            var x:CGFloat=0,line:CGFloat=48
            for index in first..<next {
                let w=min(width,sizes[index]+extra)
                let size=children[index].sizeThatFits(ProposedViewSize(width:w,height:nil))
                line=max(line,ceil(size.height))
                frames.append(CGRect(x:x,y:y,width:w,height:size.height))
                x+=w+gap
            }
            for index in first..<next { frames[index].size.height=line }
            y+=line+(next==sizes.count ? 0:gap)
            first=next
        }
        return (CGSize(width:width,height:y),frames)
    }
    func sizeThatFits(proposal:ProposedViewSize,subviews:Subviews,cache:inout ())->CGSize {
        layout(width:proposal.width,children:subviews).0
    }
    func placeSubviews(in bounds:CGRect,proposal:ProposedViewSize,subviews:Subviews,cache:inout ()) {
        let frames=layout(width:bounds.width,children:subviews).1
        for i in frames.indices {
            let box=frames[i]
            subviews[i].place(at:CGPoint(x:bounds.minX+box.minX,y:bounds.minY+box.minY),
                              anchor:.topLeading,proposal:ProposedViewSize(box.size))
        }
    }
}

// A separate container per control group keeps morphs local. Changing the
// results below a menu never replaces its namespace or the editor above it.
private struct PanelGlassGroup:ViewModifier {
    func body(content:Content) -> some View {
        if #available(iOS 26.0, *) {
            GlassEffectContainer(spacing:4) { content }
        } else {content}
    }
}

// A bridge delivery can reorder fields while a list is open. Resolve the
// current field again by its semantic key, never commit a stale array index.
private struct FieldRoute:Hashable {
    let key:String
    let rowKey:String
    let name:String
    let title:String
    let id:String
    init(_ field:Entry) {
        key=field["key"]
        rowKey=field["rowKey"]
        name=field["name"]
        title=field["title"]
        id=field["id"]
    }
    func resolve(_ panel:Entry)->Entry? {
        for row in panel.items("rows") {
            let entries=row["type"]=="filters" ? row.items("choices"):[row]
            for entry in entries where entry["input"]=="select" {
                if !key.isEmpty {
                    if entry["key"]==key {return entry}
                } else if !rowKey.isEmpty {
                    if entry["rowKey"]==rowKey {return entry}
                } else if entry["title"]==title && entry["name"]==name &&
                            (!name.isEmpty || entry["id"]==id) {
                    return entry
                }
            }
        }
        return nil
    }
}

private struct FieldChoices:View {
    @EnvironmentObject private var app:Campus
    @Environment(\.dismiss) private var dismiss
    @State private var query=""
    let route:FieldRoute
    @Binding var height:CGFloat

    private func choose(_ option:Entry) {
        guard let field=route.resolve(app.scene.group("modal")),
              let current=field.items("choices").first(where:{
                  $0["value"]==option["value"] && $0["title"]==option["title"]
              }) else {
            dismiss()
            app.show("选项已更新，请重新选择。")
            return
        }
        dismiss()
        if !current.flag("on") {app.input(field,current["value"])}
    }

    var body:some View {
        let field=route.resolve(app.scene.group("modal"))
        let options=field?.items("choices") ?? []
        let term=query.trimmingCharacters(in:.whitespacesAndNewlines)
        let indices=options.indices.filter { term.isEmpty || options[$0]["title"].localizedStandardContains(term) }
        let searchable=options.count>10 || !query.isEmpty
        let list=ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(spacing:8) {
                    if indices.isEmpty {
                        Text(options.isEmpty ? "暂无可选项":"没有匹配的选项，试试其他关键词。")
                            .foregroundStyle(.secondary).padding()
                    }
                    ForEach(indices,id:\.self) { index in
                        let option=options[index]
                        Button {choose(option)} label:{
                            HStack(spacing:12) {
                                Text(option["title"]).font(.body).foregroundStyle(.primary)
                                    .multilineTextAlignment(.leading).lineLimit(nil)
                                    .fixedSize(horizontal:false,vertical:true)
                                    .frame(maxWidth:.infinity,alignment:.leading)
                                if option.flag("on") {
                                    Image(systemName:"checkmark").font(.body.bold())
                                        .foregroundStyle(.tint).accessibilityHidden(true)
                                }
                            }
                            .padding(.vertical,12).padding(.horizontal,16)
                            .frame(maxWidth:.infinity,minHeight:50).cardContour(16)
                        }.buttonStyle(.plain).glassCard(16)
                        .accessibilityAddTraits(option.flag("on") ? .isSelected:[])
                        .id(index)
                    }
                }
                .padding(16)
                .modifier(PanelHeight(value:searchable ? .constant(0):$height))
            }
            .scrollDismissesKeyboard(.interactively)
            .onAppear {
                if let selected=options.firstIndex(where:{ $0.flag("on") }) {
                    proxy.scrollTo(selected,anchor:.center)
                }
            }
        }
        Group {
            if searchable {
                list.searchable(text:$query,placement:.navigationBarDrawer(displayMode:.always),prompt:"搜索选项")
                    .onAppear {height=0}
            } else {list}
        }
        .navigationTitle(route.title.isEmpty ? "选择":route.title)
        .navigationBarTitleDisplayMode(.inline)
        .campusBars()
        .accessibilityAction(.escape) { dismiss() }
    }
}

private struct FieldControl<Content:View>:View {
    @EnvironmentObject private var app:Campus
    @Environment(\.dynamicTypeSize) private var type
    let field:Entry
    let label:()->Content
    var body:some View {
        let options=field.items("choices")
        let value=options.first(where:{ $0.flag("on") })?["title"] ?? field["value"]
        let expanded=field["rowKey"]=="report-select" || type >= .xxxLarge ||
            options.count>8 || options.contains { $0["title"].count>8 }
        Group {
            if expanded && field["input"]=="select" {
                NavigationLink(value:FieldRoute(field)) { label() }
            } else {
                Menu {
                    ForEach(options.indices,id:\.self) { index in
                        let option=options[index]
                        Button {
                            if !option.flag("on") {
                                if option["action"].isEmpty {app.input(field,option["value"])}
                                else {app.tap(option["action"])}
                            }
                        } label:{
                            Label(option["title"],systemImage:option.flag("on") ? "checkmark":option.icon)
                        }
                    }
                } label:{label()}
                .menuIndicator(.hidden)
            }
        }
        .buttonStyle(.plain).glassCard(16)
        .disabled(options.isEmpty)
        .accessibilityLabel(field["title"].isEmpty ? "选择":field["title"])
        .accessibilityValue(value)
    }
}

private struct QueryMenus:View {
    let fields:[Entry]
    var body:some View {
        QueryMenuLayout {
            ForEach(fields.indices,id:\.self) { index in
                menu(fields[index])
            }
        }
        .modifier(PanelGlassGroup())
    }
    private func menu(_ field:Entry)->some View {
        let options=field.items("choices")
        let value=options.first(where:{ $0.flag("on") })?["title"] ?? field["value"]
        return FieldControl(field:field) {
            VStack(spacing:3) {
                HStack(spacing:3) {
                    Image(systemName:field.icon).accessibilityHidden(true)
                    Text(field["caption"].isEmpty ? field["title"]:field["caption"])
                }.font(.caption).foregroundStyle(.secondary)
                Text(field["display"].isEmpty ? value:field["display"])
                    .font(.footnote.weight(.semibold)).monospacedDigit()
                    .foregroundStyle(field.flag("applied") ? Color.accentColor:Color.primary)
            }
            .lineLimit(nil).multilineTextAlignment(.center)
            .fixedSize(horizontal:false,vertical:true)
            .padding(.horizontal,6).padding(.vertical,6)
            .frame(minWidth:48,maxWidth:.infinity,minHeight:48,maxHeight:.infinity)
            .cardContour(16)
        }
    }
}

private struct CompactMenus: View {
    let data: Entry
    var body: some View {
        let fields = data.items("choices")
        QueryMenuLayout {
            ForEach(fields.indices,id:\.self) { index in
                control(fields[index])
            }
        }
        .modifier(PanelGlassGroup())
    }
    private func control(_ field:Entry) -> some View {
        let choices = field.items("choices")
        let selected = choices.first(where: { $0.flag("on") })?["title"] ?? field["value"]
        return FieldControl(field:field) {
            VStack(spacing:4) {
                Label(field["title"],systemImage:field.icon).font(.caption).foregroundStyle(.secondary)
                Text(selected).font(.footnote.weight(.semibold)).foregroundStyle(.primary)
            }.lineLimit(nil).multilineTextAlignment(.center)
                .fixedSize(horizontal:false,vertical:true).padding(9)
                .frame(minWidth:48,maxWidth:.infinity,minHeight:48,maxHeight:.infinity)
                .cardContour(16)
        }
    }
}

private struct SmallAction: View {
    @EnvironmentObject var app: Campus
    let item: Entry
    var body:some View {
        let style = item["action"]=="grid:open"
        let disclosure = item["action"].hasPrefix("nativeExpand:")
        Button { app.tap(item["action"]) } label: {
            HStack(spacing:10) {
                Image(systemName:item.icon)
                    .font(style ? .title2:.body).foregroundStyle(item.accent)
                    .frame(width:style ? 40:30,height:style ? 40:30)
                    .background(item.accent.opacity(0.11),in:RoundedRectangle(cornerRadius:10))
                Text(item["title"]).font(style ? .headline:.subheadline.weight(.medium))
                    .multilineTextAlignment(.leading).fixedSize(horizontal:false,vertical:true)
                Spacer(minLength:2)
                if !item["value"].isEmpty && !disclosure {
                    Text(item["value"]).font(.subheadline.weight(.medium))
                        .foregroundStyle(Color.accentColor).lineLimit(2).minimumScaleFactor(0.82)
                }
                Image(systemName:disclosure ? (item.flag("open") ? "chevron.up":"chevron.down"):"chevron.right")
                    .font(.caption.bold()).foregroundStyle(.secondary)
            }
            .padding(.horizontal,12).frame(minHeight:style ? 64:48)
            .cardContour(17)
        }
        .buttonStyle(.plain).glassCard(17)
        .accessibilityLabel(item["title"])
        .accessibilityValue(disclosure ? (item.flag("open") ? "已展开":"已收起"):item["value"])
        .accessibilityIdentifier(item["action"]=="remind:preview" ? "gk-notification-preview":"")
    }
}

private struct Marks: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var contentWidth:CGFloat=0
    @Environment(\.campusReducedMotion) private var reduced
    let grades:[Entry]
    private var columns:Int {
        // One unusually long mark must not collapse the entire result list.
        // Measure the sheet after its insets, including on iPad split view.
        let minimum:CGFloat=typeSize >= .accessibility2 ? 320:(typeSize >= .xxxLarge ? 240:234)
        if typeSize >= .accessibility3 || (contentWidth>0 && contentWidth<minimum) { return 1 }
        return 2
    }
    var body:some View {
        cards(count:columns)
            .frame(maxWidth:.infinity)
            .onGeometryChange(for:CGFloat.self) { $0.size.width.rounded(.down) } action: { contentWidth=$0 }
            .animation(reduced ? nil:.easeOut(duration:0.18),value:grades.first?.flag("placeholder"))
    }
    private func cards(count:Int) -> some View {
        let columns=Array(repeating:GridItem(.flexible(minimum:1),spacing:10,alignment:.top),count:count)
        return LazyVGrid(columns:columns,spacing:10) {
            ForEach(grades.indices,id:\.self) { index in
                if grades[index].flag("placeholder") { placeholder }
                else {
                    let peer=count==1 ? index:(index ^ 1)
                    let adjacent=grades.indices.contains(peer) ? grades[peer]:Entry()
                    GradeCard(item:grades[index],adjacent:adjacent)
                }
            }
        }
    }
    private var placeholder:some View {
        VStack(alignment:.leading,spacing:10) {
            RoundedRectangle(cornerRadius:7).frame(width:50,height:26)
            RoundedRectangle(cornerRadius:5).frame(height:13).padding(.trailing,8)
            RoundedRectangle(cornerRadius:5).frame(height:13).padding(.trailing,32)
            Capsule().frame(width:54,height:14).opacity(0.75)
            RoundedRectangle(cornerRadius:5).frame(height:11).padding(.trailing,13).opacity(0.75)
        }
        .foregroundStyle(Color.secondary.opacity(0.21))
        .frame(maxWidth:.infinity,minHeight:125,alignment:.leading)
        .padding(13).surface(20).accessibilityHidden(true).allowsHitTesting(false)
    }
}

private struct GradeCard:View {
    @EnvironmentObject private var app:Campus
    @Environment(\.dynamicTypeSize) private var type
    let item:Entry
    let adjacent:Entry
    private var preview:Bool { item.flag("preview") || item["action"].isEmpty }
    private var selectable:Bool { !preview && item.flag("selectable") && item.raw["id"] != nil }
    private var selected:Bool { item.flag("on") }
    private var details:String {
        let credit=item["credit"], point=item["point"]
        return [credit.isEmpty ? "":credit+" 学分",point.isEmpty ? "":"绩点 "+point]
            .filter { !$0.isEmpty }.joined(separator:" · ")
    }
    private var flag:String {
        let mark=item["flag"]
        return mark==item["value"] || mark==item["attribute"] ||
            item["termHint"].components(separatedBy:" · ").contains(mark) ? "":mark
    }
    private var context:String {
        let hint=item["termHint"], term=item["term"]
        if term.isEmpty { return hint }
        if !hint.isEmpty && hint != term && !hint.hasSuffix("学期") &&
            hint.contains(" · "), let attempt=hint.components(separatedBy:" · ").last {
            return term+"，"+attempt
        }
        return term
    }
    private var spoken:String {
        let product=item["creditPoint"].isEmpty ? "":"学分绩点 "+item["creditPoint"]
        return [item["title"],item["value"],flag,item["attribute"],details,product,context]
            .filter { !$0.isEmpty }.joined(separator:"，")
    }
    private var score:some View {
        Text(item["value"]).font(.system(type >= .xxxLarge ? .title3:.title,design:.rounded,weight:.bold))
            .foregroundStyle(item.signal ?? Color.primary).monospacedDigit()
            .lineLimit(nil).fixedSize(horizontal:false,vertical:true)
    }
    var body:some View {
        VStack(alignment:.leading,spacing:0) {
            if preview {
                caption.accessibilityElement(children:.combine)
            } else {
                Button { app.tap(item["action"]) } label: { caption }
                    .buttonStyle(.plain).glassCard(20)
                    .accessibilityLabel(spoken)
                    .accessibilityHint("查看分项得分")
            }
            if selectable {
                Spacer(minLength:0)
                Divider().padding(.horizontal,12)
                Button { app.input(item,selected ? "0":"1") } label: {
                    HStack(spacing:6) {
                        Image(systemName:selected ? "checkmark.circle.fill":"circle").font(.body)
                        Text("计入试算").font(.footnote.weight(.medium))
                            .lineLimit(nil).fixedSize(horizontal:false,vertical:true)
                    }
                    .foregroundStyle(selected ? Color.accentColor:Color.secondary)
                    .padding(.horizontal,6).padding(.vertical,4)
                    .frame(maxWidth:.infinity,minHeight:44).interactionContour(Capsule())
                }
                .buttonStyle(.plain).bubble().padding(6)
                .accessibilityLabel("绩点试算计入"+item["title"]+(context.isEmpty ? "":"，"+context))
                .accessibilityValue(selected ? "是":"否")
                .accessibilityAddTraits(selected ? .isSelected:[])
            }
        }
        .frame(maxWidth:.infinity,maxHeight:.infinity,alignment:.topLeading)
        .surface(20).privacySensitive()
    }
    private var caption:some View {
        VStack(alignment:.leading,spacing:7) {
            ZStack(alignment:.topLeading) {
                Text(item["title"]).font(type.isAccessibilitySize ? .headline:.subheadline.weight(.semibold))
                    .lineLimit(nil).fixedSize(horizontal:false,vertical:true)
                if !adjacent["title"].isEmpty && adjacent["title"] != item["title"] {
                    Text(adjacent["title"]).font(type.isAccessibilitySize ? .headline:.subheadline.weight(.semibold))
                        .lineLimit(nil).fixedSize(horizontal:false,vertical:true)
                        .hidden().accessibilityHidden(true)
                }
            }
            HStack(alignment:.firstTextBaseline,spacing:4) {
                score.frame(maxWidth:.infinity,alignment:.leading)
                Image(systemName:preview ? "hourglass":"chevron.right")
                    .font(.caption.weight(.semibold)).foregroundStyle(.secondary).accessibilityHidden(true)
            }
            if !details.isEmpty || (selectable && !item["creditPoint"].isEmpty) {
                VStack(alignment:.leading,spacing:3) {
                    if !item["credit"].isEmpty { Text(item["credit"]+" 学分") }
                    if !item["point"].isEmpty { Text("绩点 "+item["point"]) }
                    if selectable && !item["creditPoint"].isEmpty { Text("学分绩点 "+item["creditPoint"]) }
                }
                .font(.caption).monospacedDigit().foregroundStyle(.secondary)
                .lineLimit(nil).fixedSize(horizontal:false,vertical:true)
            }
            if !item["attribute"].isEmpty {
                GradeAttribute(item:item)
            }
            if !flag.isEmpty {
                Text(flag).font(.caption.bold()).foregroundStyle(item.signal ?? Color.secondary)
            }
            if !item["termHint"].isEmpty || !adjacent["termHint"].isEmpty {
                let visible = !item["termHint"].isEmpty
                Text(visible ? item["termHint"]:adjacent["termHint"])
                    .font(.caption).monospacedDigit().foregroundStyle(.secondary)
                    .fixedSize(horizontal:false,vertical:true)
                    .opacity(visible ? 1:0).accessibilityHidden(!visible)
            }
            if preview {
                Text("正在核对").font(.caption.weight(.medium)).foregroundStyle(.secondary)
            }
        }
        .multilineTextAlignment(.leading).fixedSize(horizontal:false,vertical:true)
        .padding(.horizontal,10).padding(.vertical,13)
        .frame(maxWidth:.infinity,minHeight:151,alignment:.topLeading).cardContour(20)
    }
}

private struct SettingSwitch: View {
    @EnvironmentObject var app:Campus
    let row:Entry
    var body:some View {
        Toggle(isOn:Binding(get:{ row.flag("on") },set:{ now in
            if now != row.flag("on") { app.tap(row["action"]) }
        })) {
            Label(row["title"],systemImage:row.icon).font(.body.weight(.medium))
        }
        .padding(.horizontal,14).padding(.vertical,9).glassPanel(18)
    }
}

private struct Availability: View {
    @EnvironmentObject var app: Campus
    @Environment(\.campusReducedMotion) private var reduced
    @ScaledMetric(relativeTo:.subheadline) private var dayWidth:CGFloat=44
    @ScaledMetric(relativeTo:.subheadline) private var countWidth:CGFloat=24
    @ScaledMetric(relativeTo:.caption2) private var periodWidth:CGFloat=15
    let data: Entry
    private func move(_ next: Bool) -> some View {
        let action = data[next ? "next":"prev"]
        return Button { if !action.isEmpty { app.tap(action) } } label: {
            Image(systemName:next ? "chevron.right":"chevron.left")
                .font(.callout.weight(.semibold)).frame(minWidth:28,minHeight:30)
        }
        .actionMaterial()
        .disabled(action.isEmpty)
        .accessibilityLabel(next ? "下一周":"上一周")
    }
    private func periods(_ cells: [Bool], active: Bool) -> some View {
        HStack(spacing:3) {
            ForEach(0..<11,id:\.self) { index in
                let free = cells.indices.contains(index) && cells[index]
                let shade:Color = free ? (active ? .teal:Color.teal.opacity(0.70)) : Color(uiColor:.tertiarySystemFill)
                RoundedRectangle(cornerRadius:4,style:.continuous)
                    .fill(shade).frame(maxWidth:.infinity).frame(height:free ? 19:11)
                    .padding(.leading,index==4 || index==8 ? 4:0)
                    .accessibilityHidden(true)
            }
        }
    }
    private func dayRow(_ day: Entry, active: Bool) -> some View {
        let cells: [Bool] = day.raw["cells"] as? [Bool] ?? []
        let titleColor: Color = day.flag("today") ? Color.accentColor : Color.primary
        let shade: Color = Color.accentColor.opacity(active ? 0.11 : 0)
        return HStack(spacing:8) {
            VStack(spacing:1) {
                Text(day["title"]).font(.subheadline.weight(.semibold)).foregroundStyle(titleColor)
                Text(day["sub"]).font(.caption2.monospacedDigit()).foregroundStyle(.secondary)
            }.fixedSize(horizontal:false,vertical:true).frame(width:dayWidth)
            periods(cells,active:active)
            Text(day["count"]).font(.subheadline.monospacedDigit().bold())
                .foregroundStyle(Color.primary).fixedSize().frame(width:countWidth)
        }
        .frame(minHeight:44).padding(.horizontal,6).cardContour(13)
        .background(shade,in:RoundedRectangle(cornerRadius:13))
    }
    private func dayButton(_ day: Entry) -> some View {
        let active: Bool = day.flag("on")
        let action: String = day["action"]
        let summary = "\(day["title"]) \(day["sub"])，空闲 \(day["count"]) 节"
        let traits: AccessibilityTraits = active ? .isSelected : []
        let motion: Animation? = reduced ? nil : .easeOut(duration:0.19)
        return Button(action:{ app.tap(action) }) {
            dayRow(day,active:active)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(summary))
        .accessibilityAddTraits(traits)
        .animation(motion,value:active)
    }
    var body: some View {
        let days = data.items("choices")
        VStack(spacing:8) {
            HStack {
                move(false)
                Spacer()
                VStack(spacing:3) {
                    Text(data["title"]).font(.headline)
                    Text(data["sub"]).font(.caption.monospacedDigit()).foregroundStyle(.secondary)
                }
                Spacer()
                move(true)
            }.padding(.bottom,6)
            let grid=VStack(spacing:8) {
                HStack(spacing:8) {
                    Text("节次").frame(width:dayWidth)
                    HStack(spacing:3) {
                        ForEach(1...11,id:\.self) { index in
                            Text(String(index)).fixedSize()
                                .frame(maxWidth:.infinity).padding(.leading,index==5 || index==9 ? 4:0)
                        }
                    }
                    Text("空").frame(width:countWidth)
                }.font(.caption2.monospacedDigit()).foregroundStyle(.secondary).padding(.horizontal,6)
                VStack(spacing:2) {
                    ForEach(days.indices,id:\.self) { i in
                        dayButton(days[i])
                    }
                }.glassPanel(13)
            }.frame(minWidth:dayWidth+countWidth+11*periodWidth+66)
            ViewThatFits(in:.horizontal) {
                grid
                ScrollView(.horizontal) { grid }
            }
            HStack(spacing:6) {
                RoundedRectangle(cornerRadius:3).fill(.teal).frame(width:12,height:14)
                Text("空闲")
                RoundedRectangle(cornerRadius:3).fill(Color(uiColor:.tertiarySystemFill)).frame(width:12,height:8)
                Text("已占用")
                Spacer()
                Text("含课程和日程")
            }.font(.caption).foregroundStyle(.secondary).padding(.horizontal,8)
        }
        .padding(12).surface(22)
        .animation(reduced ? nil:.easeInOut(duration:0.20),value:data["title"])
    }
}

private struct AvailableTimes: View {
    @EnvironmentObject var app: Campus
    @Environment(\.campusReducedMotion) var reduced
    let data: Entry
    var body: some View {
        let choices = data.items("choices")
        LazyVGrid(columns:[GridItem(.adaptive(minimum:100,maximum:170),spacing:8)],alignment:.leading,spacing:8) {
            ForEach(choices.indices,id:\.self) { i in
                let slot = choices[i]
                Button { app.tap(slot["action"]) } label: {
                    VStack(spacing:4) {
                        Label(slot["title"],systemImage:"clock").font(.subheadline.weight(.semibold))
                        Text(slot["sub"]).font(.caption.monospacedDigit())
                    }.lineLimit(1).minimumScaleFactor(0.72).padding(.vertical,4).frame(maxWidth:.infinity)
                }
                .actionMaterial(prominent:slot.flag("on"))
                .accessibilityAddTraits(slot.flag("on") ? .isSelected:[])
                .animation(reduced ? nil:.easeOut(duration:0.2),value:slot.flag("on"))
            }
        }
    }
}

private struct PreviewScroll: UIViewRepresentable {
    @Environment(\.campusReducedMotion) private var reduced
    let image: UIImage
    final class ZoomView: UIScrollView, UIScrollViewDelegate {
        var reduced=false
        let picture = UIImageView()
        var measured = CGSize.zero
        init(_ image: UIImage) {
            super.init(frame:.zero)
            delegate = self
            showsHorizontalScrollIndicator=false
            showsVerticalScrollIndicator=false
            contentInsetAdjustmentBehavior = .never
            minimumZoomScale=1
            maximumZoomScale=5
            picture.image=image
            picture.contentMode = .scaleAspectFit
            addSubview(picture)
            let gesture=UITapGestureRecognizer(target:self,action:#selector(toggle(_:)))
            gesture.numberOfTapsRequired=2
            addGestureRecognizer(gesture)
        }
        required init?(coder:NSCoder) { nil }
        override func layoutSubviews() {
            super.layoutSubviews()
            guard bounds.width>0, bounds.height>0, let image=picture.image else { return }
            if measured != bounds.size {
                measured=bounds.size
                setZoomScale(1,animated:false)
                let scale=min(measured.width/image.size.width,measured.height/image.size.height)
                picture.frame=CGRect(origin:.zero,size:CGSize(width:image.size.width*scale,height:image.size.height*scale))
                contentSize=picture.bounds.size
            }
            picture.center=CGPoint(x:max(contentSize.width,measured.width)/2,y:max(contentSize.height,measured.height)/2)
        }
        func viewForZooming(in scrollView:UIScrollView) -> UIView? { picture }
        @objc private func toggle(_ sender:UITapGestureRecognizer) {
            if zoomScale>1.05 { setZoomScale(1,animated:!reduced);return }
            let point=sender.location(in:picture)
            let w=bounds.width/2.7,h=bounds.height/2.7
            zoom(to:CGRect(x:point.x-w/2,y:point.y-h/2,width:w,height:h),animated:!reduced)
        }
    }
    func makeUIView(context:Context) -> ZoomView { ZoomView(image) }
    func updateUIView(_ view:ZoomView,context:Context) { view.reduced=reduced }
}

private struct WeekImagePreview: View {
    let row: Entry
    @State private var image: UIImage?
    @State private var failed=false
    @State private var open=false
    var body: some View {
        Group {
            if let image {
                Button { open=true } label: {
                    Image(uiImage:image).resizable().scaledToFit()
                        .frame(maxWidth:.infinity,maxHeight:440)
                        .clipShape(RoundedRectangle(cornerRadius:15,style:.continuous))
                        .overlay(alignment:.bottomTrailing) {
                            Image(systemName:"arrow.up.left.and.arrow.down.right").padding(11)
                                .bubble().padding(10)
                        }
                        .cardContour(15)
                }.buttonStyle(.plain).accessibilityLabel("放大"+row["title"])
                .fullScreenCover(isPresented:$open) {
                    NavigationStack {
                        PreviewScroll(image:image)
                            .navigationTitle(row["title"]).navigationBarTitleDisplayMode(.inline)
                            .campusBars()
                            .toolbar { ToolbarItem(placement:.confirmationAction) { Button("完成") { open=false } } }
                    }
                }
            } else if failed {
                Label("无法显示预览，请关闭后重试。",systemImage:"exclamationmark.triangle")
                    .foregroundStyle(.secondary).frame(maxWidth:.infinity,minHeight:120)
            } else {
                ProgressView("正在生成"+row["title"]).frame(maxWidth:.infinity,minHeight:180)
            }
        }
        .onAppear {
            guard image==nil else { return }
            guard row["png"].utf8.count<=810000,let bytes=Data(base64Encoded:row["png"]),
                  let preview=UIImage(data:bytes),preview.size.width>0,preview.size.height>0 else {
                failed=true
                return
            }
            image=preview
        }
    }
}

// The header owns its credit bar. Disclosing a course never changes the
// identity of a neighbour, even with duplicate course names in different plans.
private struct CreditRow:View {
    @EnvironmentObject private var app:Campus
    let item:Entry
    private var course:Bool { item.flag("course") }
    private var open:Bool { item.flag("open") }
    private var expandable:Bool { !course && !item["action"].isEmpty }
    private func field(_ key:String,_ label:String) -> String {
        if item.raw[key] != nil { return item[key] }
        return item.items("choices").first(where:{ $0["title"]==label })?["value"] ?? ""
    }
    private var taking:String { field("taking","修读中") }
    private var left:String { field("left","未修") }
    private var amount:String {
        if course { return item["value"] }
        let earned=field("got","已修"), target=item["need"]
        if !earned.isEmpty && !target.isEmpty { return "已修 "+earned+" / "+target+" 学分" }
        if !earned.isEmpty { return "已修 "+earned+" 学分" }
        if !target.isEmpty { return "要求 "+target+" 学分" }
        return ""
    }
    private var caption:String {
        if course {return item["sub"]}
        let repeats=item["value"]=="修读中" && (Double(taking) ?? 0)>0
        var parts:[String]=repeats ? []:[item["value"]]
        if !item["count"].isEmpty {
            parts.append(item["count"]+(item["sub"].contains("匹配") ? " 门匹配课程":" 门课程"))
        } else if item["need"].isEmpty {
            parts.append(item["sub"])
        }
        return parts.filter { !$0.isEmpty }.joined(separator:" · ")
    }
    var body:some View {
        if expandable {
            Button { app.tap(item["action"]) } label: {
                content.frame(maxWidth:.infinity,minHeight:44,alignment:.leading)
                    .interactionContour(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityValue(open ? "已展开":"已收起")
            .accessibilityHint(open ? "收起课程明细":"展开课程明细")
        } else {
            content.accessibilityElement(children:.combine)
        }
    }
    private var heading:some View {
        let title=Text(item["title"]).font(course ? .subheadline.weight(.medium):.headline)
        let value=Text(amount).font(.subheadline.weight(.medium)).monospacedDigit()
            .foregroundStyle(course ? (item.signal ?? .secondary):Color.primary)
        return HStack(alignment:.firstTextBaseline,spacing:8) {
            ViewThatFits(in:.horizontal) {
                HStack(alignment:.firstTextBaseline,spacing:8) {
                    title.fixedSize()
                    Spacer(minLength:0)
                    if !amount.isEmpty { value.fixedSize() }
                }
                VStack(alignment:.leading,spacing:5) {
                    title
                    if !amount.isEmpty { value }
                }
            }.frame(maxWidth:.infinity,alignment:.leading)
            if expandable {
                Image(systemName:open ? "chevron.up":"chevron.down")
                    .font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                    .accessibilityHidden(true)
            }
        }
    }
    private var content:some View {
        VStack(alignment:.leading,spacing:7) {
            if !course { Divider().padding(.bottom,5) }
            heading
            if !course && item.number("progress")>=0 {
                ProgressView(value:min(1,item.number("progress"))).tint(.teal)
                    .progressViewStyle(.linear).accessibilityHidden(true)
            }
            if !course && (!taking.isEmpty || !left.isEmpty) {
                MetricGrid(columns:2,gap:12) {
                    if !taking.isEmpty {
                        Text("修读中 "+taking+" 学分").foregroundStyle(.secondary)
                    }
                    if !left.isEmpty {
                        Text("未修 "+left+" 学分").foregroundStyle(.secondary)
                    }
                }.font(.subheadline).monospacedDigit()
            }
            if !caption.isEmpty {
                Text(caption).font(.footnote).foregroundStyle(.secondary).lineSpacing(2)
            }
        }
        .lineLimit(nil).multilineTextAlignment(.leading).fixedSize(horizontal:false,vertical:true)
        .padding(.leading,course ? 12:0).padding(.vertical,course ? 3:5)
        .frame(maxWidth:.infinity,alignment:.leading)
    }
}

private struct CreditOverview:View {
    @Environment(\.dynamicTypeSize) private var type
    let values:[Entry]
    var body:some View {
        let credits=values.contains { $0["title"]=="已修" || $0["title"]=="要求" }
        let columns=type.isAccessibilitySize ? 1:min(4,max(1,values.count))
        VStack(alignment:.leading,spacing:12) {
            Text(credits ? "学分概览":"体系概览").font(.headline).accessibilityAddTraits(.isHeader)
            MetricGrid(columns:columns,gap:6) {
                ForEach(values.indices,id:\.self) { i in
                    let item=values[i]
                    VStack(spacing:4) {
                        Text(item["value"]).font(.campusMetric).monospacedDigit()
                            .foregroundStyle(item.signal ?? Color.primary)
                        Text(item["title"]=="正修读" ? "修读中":item["title"])
                            .font(.campusMetricLabel).foregroundStyle(.secondary)
                    }
                    .lineLimit(nil).multilineTextAlignment(.center).fixedSize(horizontal:false,vertical:true)
                    .frame(maxWidth:.infinity,alignment:.top)
                    .accessibilityElement(children:.combine)
                }
            }
        }.padding(.vertical,8)
    }
}

private struct AboutBrand:View {
    let row:Entry
    @Environment(\.dynamicTypeSize) private var type
    var body:some View {
        let layout=type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment:.leading,spacing:12)):
            AnyLayout(HStackLayout(spacing:16))
        layout {
            CampusAvatar(account:Entry())
            VStack(alignment:.leading,spacing:5) {
                Text(row["title"]).font(.title2.bold()).accessibilityAddTraits(.isHeader)
                if !row["value"].isEmpty {
                    Text("版本 \(row["value"])").font(.subheadline.monospacedDigit())
                        .foregroundStyle(.tint).textSelection(.enabled)
                }
                if !row["sub"].isEmpty {
                    Text(row["sub"]).font(.footnote).foregroundStyle(.secondary)
                }
            }.fixedSize(horizontal:false,vertical:true)
        }
        .frame(maxWidth:.infinity,alignment:.leading).padding(18)
        .background(LinearGradient(colors:[Color.blue.opacity(0.13),Color.teal.opacity(0.06)],
                                   startPoint:.topLeading,endPoint:.bottomTrailing),
                    in:RoundedRectangle(cornerRadius:24,style:.continuous))
    }
}

private struct ConflictSlot:View {
    @EnvironmentObject private var app:Campus
    let row:Entry
    var body:some View {
        let style=app.scene.group("week").group("style")
        Button { app.tap(row["action"]) } label: {
            HStack(alignment:.center,spacing:12) {
                VStack(alignment:.trailing,spacing:4) {
                    Text(row["begin"])
                    Text(row["end"]).foregroundStyle(.secondary)
                }
                .font(.subheadline.monospacedDigit()).fixedSize()
                Rectangle().fill(style.courseColor(row)).frame(width:2)
                VStack(alignment:.leading,spacing:4) {
                    Text(row["title"]).font(.body.weight(.medium))
                    if !row["meta"].isEmpty {
                        Text(row["meta"]).font(.subheadline).foregroundStyle(.secondary)
                    }
                }
                .lineLimit(nil).multilineTextAlignment(.leading)
                .frame(maxWidth:.infinity,alignment:.leading)
            }
            .fixedSize(horizontal:false,vertical:true)
            .frame(maxWidth:.infinity,minHeight:44,alignment:.leading)
            .padding(.vertical,4).interactionContour(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(row["title"]+"，"+row["sub"])
    }
}

private struct ListRows: View {
    let rows: [Entry]
    var academic=false
    var gradePage=false
    private var cells:[Entry] {
        var merged:[Entry]=[], marks:[[String:Any]]=[]
        for row in rows {
            if row["rowKey"]=="avatar-tone", let last=merged.indices.last,
               merged[last]["rowKey"]=="avatar-icon", !merged[last].items("choices").isEmpty,
               !row.items("choices").isEmpty {
                let symbol=merged[last].raw
                merged[last]=Entry(["type":"avatarEditor","rowKey":"avatar-editor","iconField":symbol,"toneField":row.raw] as [String:Any])
                continue
            }
            if row["rowKey"]=="report-stats", let last=merged.indices.last,
               merged[last]["rowKey"]=="report-summary" {
                merged[last].raw["stats"]=row.items("choices").map { $0.raw }
                continue
            }
            if row["rowKey"]=="analysis-meta", let last=merged.indices.last,
               merged[last]["rowKey"]=="analysis-summary", merged[last].flag("emphasis"),
               !row["title"].isEmpty && row["sub"].isEmpty {
                merged[last].raw["meta"]=row["title"]
                continue
            }
            if row["type"]=="grade" { marks.append(row.raw);continue }
            if !marks.isEmpty { merged.append(Entry(["type":"grades","choices":marks] as [String:Any]));marks=[] }
            if let last=merged.indices.last, FactList.matches(merged[last],row) {
                merged[last].raw["comparisonEdits"]=row.items("choices").map { $0.raw }
                continue
            }
            if row["type"]=="field", !row["pair"].isEmpty, let left=merged.last,
               left["type"]=="field", left["pair"]==row["pair"] {
                merged[merged.count-1]=Entry(["type":"fieldPair","choices":[left.raw,row.raw]] as [String:Any])
            } else if let left=merged.last,
                      (row["type"]=="danger" && left["type"]=="primary") ||
                      (left["action"]=="close" && row["action"].hasPrefix("remove:")) {
                merged[merged.count-1]=Entry(["type":"actions","choices":[left.raw,row.raw]] as [String:Any])
            } else { merged.append(row) }
        }
        if !marks.isEmpty { merged.append(Entry(["type":"grades","choices":marks] as [String:Any])) }
        return merged
    }
    private struct Cell:Identifiable {
        let id:String
        let item:Entry
        init(_ index:Int,_ entry:Entry) {
            item=entry
            let key=entry["rowKey"]
            id=key.isEmpty ? (entry["type"]=="grades" ? "grades":"row-\(index)"):key
        }
    }
    var body: some View {
        let entries=cells.enumerated().map { Cell($0.offset,$0.element) }
        LazyVStack(alignment:.leading,spacing:9) {
            ForEach(entries) { cell in
                let row=cell.item
                switch row["type"] {
                case "conflictSlot":
                    ConflictSlot(row:row)
                    if cell.id != entries.last?.id { Divider() }
                case "aboutBrand": AboutBrand(row:row)
                case "stats" where row["rowKey"]=="credit-overview":
                    CreditOverview(values:row.items("choices"))
                case "commands" where ["about-services","about-project"].contains(row["rowKey"]):
                    CenterList(group:row).padding(.top,8)
                case "avatarEditor": AvatarEditor(icon:row.group("iconField"),tone:row.group("toneField"))
                case "metric" where gradePage && row["action"].isEmpty && !row.flag("course"):
                    GradeDetailHeading(item:row)
                case "item" where gradePage && row["action"].isEmpty && row["editAction"].isEmpty:
                    GradeDetailHeading(item:row)
                case "figure" where gradePage: ReportChart(data:row)
                case "figure" where ["academic-gpa","academic-average"].contains(row["rowKey"]):
                    ReportChart(data:row)
                case "stats" where (academic || gradePage) && !row.flag("emphasis"):
                    CenterMetrics(entries:row.items("choices")).padding(14).surface(19)
                case "item" where academic && row["editAction"].isEmpty && !row["action"].hasPrefix("nativeExpand:"):
                    if row["action"].isEmpty { CenterListLine(item:row).surface(18) }
                    else { CenterListLine(item:row).glassCard(18) }
                case "item" where row["rowKey"]=="report-summary":
                    SemesterCard(term:row,stats:row.items("stats"))
                case "facts" where row["rowKey"]=="report-facts":
                    ReportFacts(data:row)
                case "figure" where ["report-heat","report-free"].contains(row["rowKey"]):
                    ReportHeatmap(data:row)
                case "figure" where row["rowKey"].hasPrefix("report-"):
                    ReportChart(data:row)
                case "grades":Marks(grades:row.items("choices"))
                case "part":GradePart(item:row)
                case "stats" where row.flag("emphasis"):GradeOverview(data:row)
                case "actions":ActionRow(entries:row.items("choices"))
                case "inline":SmallAction(item:row)
                case "item" where row["rowKey"].hasPrefix("analysis-") && row["action"].hasPrefix("nativeExpand:"):
                    SmallAction(item:row)
                case "item" where row["action"].hasPrefix("studyWeek:"):
                    TeachingWeekLink(item:row)
                case "filters":
                    if row.flag("queryTools") { QueryMenus(fields:row.items("choices")) }
                    else { CompactMenus(data:row) }
                case "preferenceGroup":PreferenceGroup(entries:row.items("choices"))
                case "styleSwitch":SettingSwitch(row:row)
                case "slider":SpacingControl(data:row).id(row["action"])
                case "preview":StylePreview(data:row)
                case "courseColors": CourseColors(style:row.group("style"))
                case "figure":
                    StudyFigure(data:row)
                case "weekPreview":WeekImagePreview(row:row)
                case "freeChart":Availability(data:row)
                case "freeRanges":AvailableTimes(data:row)
                case "weekPicker":
                    TermCalendar(data:row)
                case "classHero":
                    ClassHero(data:row)
                case "facts":
                    FactList(entry:row)
                case "strip","tiles","tools","stats","picks","commands":
                    Options(data:row)
                case "fieldPair":
                    PairedInputs(fields:row.items("choices"))
                case "field":
                    if row.flag("catalogue") { CatalogueFind(field:row) }
                    else { FormInput(data:row).id(row["id"]+"-"+row["input"]+"-"+row["name"]) }
                case "heading":
                    Label(row["title"],systemImage:row.icon).font(.headline).padding(.horizontal,5).padding(.top,10)
                        .accessibilityAddTraits(.isHeader)
                case "warning","note":
                    Note(item:row)
                case "meter":
                    if row.flag("credit") { CreditRow(item:row) }
                    else {
                        ProgressView(value:min(1,max(0,row.number("progress"))))
                            .tint(row.accent).padding(.horizontal,12)
                    }
                case "metric" where row.flag("course"):
                    CreditRow(item:row)
                case "loading":
                    HStack(spacing:12) {
                        ProgressView()
                        Text(row["title"]).font(.subheadline)
                    }.padding(14)
                default:
                    LineItem(item:row)
                }
            }
        }
    }
}

private struct Note: View {
    let item: Entry
    var body: some View {
        let warning = item["type"] == "warning"
        let color = item.signal ?? (warning ? Color.orange:Color.accentColor)
        let symbol = item["symbol"].isEmpty ? (warning ? "exclamationmark.triangle.fill":"info.circle"):item.icon
        HStack(alignment:.firstTextBaseline,spacing:9) {
            Image(systemName:symbol).font(.subheadline.weight(.semibold))
                .foregroundStyle(color).accessibilityHidden(true)
            VStack(alignment:.leading,spacing:5) {
                Text(item["title"]).font(item["sub"].isEmpty ? .footnote:.subheadline.weight(.medium))
                    .foregroundStyle(warning || !item["sub"].isEmpty ? Color.primary:Color.secondary)
                if !item["sub"].isEmpty { Text(item["sub"]).font(.footnote).foregroundStyle(.secondary) }
            }
            .lineSpacing(3).textSelection(.enabled)
            .fixedSize(horizontal:false,vertical:true).frame(maxWidth:.infinity,alignment:.leading)
        }
        .padding(.horizontal,13).padding(.vertical,11)
        .background(color.opacity(warning ? 0.13:0.065),in:RoundedRectangle(cornerRadius:16,style:.continuous))
    }
}

private struct ActionRow: View {
    @EnvironmentObject private var app:Campus
    @Environment(\.dynamicTypeSize) private var type
    let entries:[Entry]
    var body:some View {
        let single = entries.count == 1
        let count=type.isAccessibilitySize ? 1:min(2,max(1,entries.count))
        let columns = Array(repeating:GridItem(.flexible(minimum:1),spacing:10),count:count)
        LazyVGrid(columns:columns,spacing:9) {
            ForEach(entries.indices,id:\.self) { index in
                let entry=entries[index]
                let action=entry["action"]
                let cancel=action=="cancelDelete" || ((action=="close" || action=="centerPrivacy") && entry["title"]=="取消")
                let danger=entry["type"]=="danger" || action.hasPrefix("remove:")
                let role:ButtonRole? = cancel ? .cancel:danger ? .destructive:nil
                Button(role:role) { app.tap(action) } label: {
                    Group {
                        if cancel { Text("取消") }
                        else { Label(entry.actionTitle,systemImage:entry.icon) }
                    }
                    .font(.body.weight(.semibold)).lineLimit(type > .large ? nil:2).minimumScaleFactor(0.8)
                    .multilineTextAlignment(.center).fixedSize(horizontal:false,vertical:true)
                    .frame(minWidth:single ? 106:0,maxWidth:single ? nil:.infinity,minHeight:34)
                    .interactionContour(Capsule())
                }
                .actionMaterial(prominent:!danger && entry["type"]=="primary")
                .accessibilityLabel(entry.actionTitle)
            }
        }
        .modifier(PanelGlassGroup())
        .frame(maxWidth:520).frame(maxWidth:.infinity)
    }
}

// Only the bridge knows if this teaching week matches the active timetable.
// A week without an action stays a read-only entry in the calendar.
private struct TeachingWeekLink:View {
    @EnvironmentObject private var app:Campus
    @Environment(\.dynamicTypeSize) private var type
    let item:Entry
    var body:some View {
        let layout=type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment:.leading,spacing:8)):
            AnyLayout(HStackLayout(alignment:.center,spacing:10))
        Button { app.tap(item["action"]) } label: {
            layout {
                VStack(alignment:.leading,spacing:4) {
                    Text(item["title"]).font(.body.weight(.semibold)).monospacedDigit()
                    if !item["sub"].isEmpty {
                        Text(item["sub"]).font(.footnote).foregroundStyle(.secondary)
                            .fixedSize(horizontal:false,vertical:true)
                    }
                }.frame(maxWidth:.infinity,alignment:.leading)
                Label(item["value"],systemImage:item.icon)
                    .font(.footnote.weight(.semibold)).foregroundStyle(Color.accentColor)
                    .fixedSize(horizontal:!type.isAccessibilitySize,vertical:true)
                    .padding(.horizontal,12).frame(minHeight:44).bubble()
            }
            .multilineTextAlignment(.leading)
            .padding(.leading,15).padding(.trailing,10).padding(.vertical,9)
            .frame(maxWidth:.infinity,alignment:.leading).surface(19).cardContour(19)
        }
        .buttonStyle(.plain)
        .accessibilityLabel([item["title"],item["sub"],item["value"]].filter { !$0.isEmpty }.joined(separator:"，"))
    }
}

private struct LineItem: View {
    @EnvironmentObject var app: Campus
    let item: Entry
    var action: String { item["action"] }
    var kind: String { item["type"] }
    private var destructive: Bool { item.flag("destructive") }
    private var rowColor: Color { destructive ? (item.signal ?? .red) : item.accent }
    var body: some View {
        if kind=="primary" || kind=="danger" {
            ActionRow(entries:[item])
        } else {
            if action.isEmpty { inner.padding(.horizontal,15).padding(.vertical,12).surface(16) }
            else {
                HStack(spacing:6) {
                    Button(role:destructive ? .destructive : nil) { app.tap(action) } label: {
                        inner.padding(.horizontal,4).padding(.vertical,6).cardContour(19)
                    }.actionMaterial().buttonBorderShape(.roundedRectangle(radius:19))
                    EditEventButton(item:item)
                }
            }
        }
    }
    var inner: some View {
        VStack(spacing:10) {
            HStack(spacing:10) {
                if action.isEmpty && kind=="metric" {
                    Image(systemName:item.icon).font(.body.weight(.medium))
                        .foregroundStyle(item.signal ?? Color.accentColor).accessibilityHidden(true)
                } else if !action.isEmpty {
                    Image(systemName:item.icon).font(.body.weight(.medium))
                        .symbolRenderingMode(.hierarchical).foregroundStyle(rowColor)
                        .frame(width:33,height:33)
                        .background(rowColor.opacity(0.11),in:RoundedRectangle(cornerRadius:10))
                        .accessibilityHidden(true)
                }
                Caption(title:item.actionTitle,sub:item["sub"],size:kind=="metric" ? 17:15.5,titleColor:destructive ? rowColor : .primary)
                if !item["value"].isEmpty {
                    if kind=="metric" {
                        Text(item["value"]).font(.campusMetric).monospacedDigit()
                            .lineLimit(nil).fixedSize(horizontal:false,vertical:true)
                            .foregroundStyle(item.signal ?? .blue)
                            .multilineTextAlignment(.trailing).layoutPriority(0.3)
                    } else {
                        Text(item["value"]).font(.system(size:kind=="item" ? 13:19,weight:.semibold,design:.rounded))
                            .lineLimit(2).minimumScaleFactor(0.80).foregroundStyle(item.signal ?? .blue)
                            .multilineTextAlignment(.trailing).layoutPriority(0.3)
                    }
                }
                if !action.isEmpty {
                    Image(systemName:action.hasPrefix("nativeExpand:") ? (item.flag("open") ? "chevron.up":"chevron.down"):"chevron.right")
                        .font(.caption.bold()).foregroundStyle(.tertiary).accessibilityHidden(true)
                }
            }.frame(maxWidth:.infinity,minHeight:24)
        }
    }
}

// One system selector owns the track and the moving selection. Adding glass
// to each label would give the filter four independent surfaces again.
private struct CreditFilter:View {
    @EnvironmentObject private var app:Campus
    @ScaledMetric(relativeTo:.subheadline) private var segmentWidth:CGFloat=58
    let entries:[Entry]
    let active:String
    var body:some View {
        let selection=Binding<String>(get:{ active },set:{ action in
            guard action != active,entries.contains(where:{ $0["action"]==action }) else {return}
            app.tap(action)
        })
        let selector=Picker("学业进度筛选",selection:selection) {
            ForEach(entries.indices,id:\.self) { index in
                Text(entries[index]["title"]).tag(entries[index]["action"])
            }
        }
        .labelsHidden().pickerStyle(.segmented)
        .frame(minWidth:segmentWidth*CGFloat(entries.count),maxWidth:.infinity,minHeight:44)
        ViewThatFits(in:.horizontal) {
            selector
            ScrollView(.horizontal,showsIndicators:false) { selector }
        }
    }
}

private struct Options: View {
    @Namespace private var selectionGlass
    @Environment(\.campusOpaque) private var opaque
    @Environment(\.campusReducedMotion) var reduced
    @EnvironmentObject var app: Campus
    @Environment(\.horizontalSizeClass) var size
    let data: Entry
    @Environment(\.dynamicTypeSize) var typeSize
    var kind: String { data["type"] }
    var wide: Bool { size == .regular }
    private var compactTools:Bool {
        kind=="tiles" && ["sync-actions","about-links"].contains(data["rowKey"])
    }
    var columns: Int {
        let count=max(1,data.items("choices").count)
        if compactTools { return typeSize.isAccessibilitySize ? 1:min(count,2) }
        if typeSize.isAccessibilitySize { return 1 }
        switch kind {
        case "commands": return min(count,wide && count>=6 ? 3:2)
        case "tiles": return min(count,wide ? 4:2)
        case "tools":
            if count == 6 { return wide ? 6:3 }
            return min(count,wide && count>=8 ? 8:4)
        case "picks": return count==8 ? (wide ? 8:4):min(5,count)
        default:
            if count==6 { return 3 }
            return min(4,count)
        }
    }
    var body: some View {
        let entries = data.items("choices")
        let margin: CGFloat = kind=="tiles" ? 11:6
        let selected=entries.indices.filter {entries[$0].flag("on")}
        let grid = Array(repeating:GridItem(.flexible(minimum:1),spacing:margin),count:columns)
        let contents = LazyVGrid(columns:grid,spacing:margin) {
            ForEach(entries.indices,id:\.self) { i in
                let entry = entries[i]
                if compactTools {
                    compactTool(entry)
                } else if kind=="tiles" || kind=="tools" || kind=="commands" {
                    Button { app.tap(entry["action"]) } label: { tool(entry) }
                        .buttonStyle(.plain).glassCard(kind=="tools" ? 17:22)
                } else {
                    option(entry,index:i,single:selected.count==1)
                        .accessibilityAddTraits(entry.flag("on") ? .isSelected:[])
                        .accessibilityIdentifier(entry["action"]=="grid:wall:3" ? "gk-wall-sunset":"")
                }
            }
        }
        if kind=="strip",data["rowKey"]=="credit-filter",selected.count==1,
           let index=selected.first,entries.allSatisfy({$0["action"].hasPrefix("studyStatus:")}) {
            CreditFilter(entries:entries,active:entries[index]["action"])
        } else if (kind=="commands" || kind=="tools"), !entries.isEmpty,
           entries.allSatisfy({$0["action"].hasPrefix("comparePick:")}) {
            // College, year and programme names share the school's original
            // action index, even when results were filtered or paginated.
            QueryMenuLayout {
                ForEach(entries.indices,id:\.self) { index in
                    let entry=entries[index]
                    Button {app.tap(entry["action"])} label:{
                        HStack(spacing:9) {
                            Image(systemName:entry.icon).font(.body).foregroundStyle(entry.accent)
                                .accessibilityHidden(true)
                            Text(entry.actionTitle).font(.body.weight(.medium))
                                .lineLimit(nil).multilineTextAlignment(.leading)
                                .fixedSize(horizontal:false,vertical:true)
                                .frame(maxWidth:.infinity,alignment:.leading)
                            Image(systemName:"chevron.right").font(.caption.weight(.semibold))
                                .foregroundStyle(.secondary).accessibilityHidden(true)
                        }
                        .padding(12).frame(maxWidth:.infinity,minHeight:50,maxHeight:.infinity)
                        .cardContour(17)
                    }
                    .buttonStyle(.plain).glassCard(17).accessibilityLabel(entry.actionTitle)
                }
            }
            .modifier(PanelGlassGroup())
        }
        else if kind=="stats" {
            MetricGrid(columns:columns,gap:8) {
                ForEach(entries.indices,id:\.self) { index in
                    let entry=entries[index]
                    VStack(spacing:4) {
                        Text(entry["value"]).font(.campusMetric).monospacedDigit()
                            .foregroundStyle(entry.signal ?? Color.blue)
                        Label(entry["title"],systemImage:entry.icon).font(.campusMetricLabel)
                            .foregroundStyle(entry.signal ?? Color.secondary)
                    }.lineLimit(nil).multilineTextAlignment(.center).fixedSize(horizontal:false,vertical:true)
                        .frame(maxWidth:.infinity,alignment:.top).padding(.vertical,8)
                        .accessibilityElement(children:.ignore)
                        .accessibilityLabel(entry["title"]+"，"+entry["value"])
                }
            }.padding(8).surface(20)
        }
        else if entries.count==1 {
            contents.modifier(PanelGlassGroup()).frame(maxWidth:520)
                .frame(maxWidth:.infinity)
        } else if kind=="strip" || kind=="picks" {
            contents.modifier(PanelGlassGroup())
                .animation(reduced ? nil:.easeInOut(duration:0.23),value:selected)
        } else { contents }
    }
    @ViewBuilder private func option(_ entry:Entry,index:Int,single:Bool) -> some View {
        let on=entry.flag("on")
        if #available(iOS 26.0, *), !opaque {
            // Only a unique selection travels. Multiple course colours or
            // checkboxes retain per-index IDs, never duplicate glass sources.
            let slot="option-\(index)"
            let control=Button { app.tap(entry["action"]) } label: {
                chip(entry).padding(.horizontal,4).padding(.vertical,6)
                    .frame(maxWidth:.infinity,minHeight:44).interactionContour(Capsule())
            }.buttonStyle(.plain)
            if on {
                control.glassEffect(.regular.tint(Color.accentColor.opacity(0.34)).interactive(),in:.capsule)
                    .glassEffectID(single && !reduced ? "active":slot,in:selectionGlass)
            } else {
                control.glassEffect(.regular.interactive(),in:.capsule)
                    .glassEffectID(slot,in:selectionGlass)
            }
        } else {
            Button { app.tap(entry["action"]) } label: { chip(entry) }.actionMaterial(prominent:on)
        }
    }
    private func compactTool(_ entry:Entry) -> some View {
        let action=entry["action"]
        let danger=action=="syncOff" || action=="syncStop"
        return Button { app.tap(action) } label: {
            HStack(spacing:7) {
                Image(systemName:entry.icon).font(.body.weight(.semibold))
                    .foregroundStyle(danger ? Color.red:entry.accent).accessibilityHidden(true)
                VStack(alignment:.leading,spacing:3) {
                    Text(entry.actionTitle).font(.subheadline.weight(.semibold))
                        .foregroundStyle(danger ? Color.red:Color.primary)
                    if !entry["sub"].isEmpty {
                        Text(entry["sub"]).font(.caption).foregroundStyle(.secondary)
                    }
                }
                .multilineTextAlignment(.leading).fixedSize(horizontal:false,vertical:true)
            }
            .padding(.horizontal,9).padding(.vertical,8)
            .frame(maxWidth:.infinity,minHeight:50).cardContour(17)
        }
        .buttonStyle(.plain).glassCard(17)
    }
    func tool(_ entry: Entry) -> some View {
        let large = kind=="tiles"
        let command = kind=="commands"
        let box = VStack(alignment:large || command ? .leading:.center,spacing:large ? 8:5) {
            Image(systemName:entry.icon)
                .font(.system(size:large ? 19:16,weight:.semibold)).foregroundStyle(entry.accent)
                .frame(width:large ? 37:32,height:large ? 37:32)
                .background(entry.accent.opacity(0.145),in:RoundedRectangle(cornerRadius:13))
            Text(entry.actionTitle).font(large ? .headline:command ? .subheadline.weight(.semibold):.footnote.weight(.medium))
                .lineLimit(nil)
                .fixedSize(horizontal:false,vertical:true)
            if (large || command) && !entry["sub"].isEmpty {
                Text(entry["sub"]).font(.caption).foregroundStyle(.secondary)
                    .lineLimit(nil)
                    .fixedSize(horizontal:false,vertical:true)
            }
        }.frame(maxWidth:.infinity,alignment:large || command ? .leading:.center)
            .multilineTextAlignment(large || command ? .leading:.center)
        return Group {
            if large || command { box.padding(large ? 13:10) }
            else { box.padding(.vertical,10).padding(.horizontal,3) }
        }.cardContour(kind=="tools" ? 17:22)
    }
    func chip(_ entry: Entry) -> some View {
        let selected = entry.flag("on")
        let color = entry["action"].hasPrefix("color:")
        return Group {
            if color {
                Image(systemName:selected ? "checkmark.circle.fill":"circle.fill")
                    .font(.title2).foregroundStyle(entry.accent)
            } else {
                VStack(spacing:4) {
                    if !selected, let tint=entry.signal {
                        Image(systemName:entry.icon).font(.body.weight(.medium)).foregroundStyle(tint)
                    } else {
                        Image(systemName:entry.icon).font(.body.weight(.medium))
                    }
                    Text(entry.actionTitle).font(.caption.weight(.medium))
                        .lineLimit(nil)
                        .fixedSize(horizontal:false,vertical:true)
                }
            }
        }.frame(maxWidth:.infinity,minHeight:38)
    }
}

// Preserve the field IDs assigned by the local engine. Only move the visual
// controls, so switching between a course and an event keeps both drafts.
private struct PreferenceGroup:View {
    let entries:[Entry]
    var body:some View {
        VStack(spacing:0) {
            ForEach(entries.indices,id:\.self) { index in
                let row=entries[index]
                if index>0 { Divider().padding(.leading,row["type"]=="slider" ? 14:54) }
                if row["type"]=="slider" {
                    SpacingControl(data:row).id(row["action"]).padding(.horizontal,9).padding(.vertical,4)
                } else {
                    PreferenceLine(row:row)
                }
            }
        }.glassPanel(18)
    }
}

private struct PreferenceLine:View {
    @EnvironmentObject private var app:Campus
    @Environment(\.dynamicTypeSize) private var type
    let row:Entry
    private var options:[Entry] {row.items("choices")}
    private var value:String {options.first(where:{$0.flag("on")})?["title"] ?? row["value"]}
    private var tint:Color {
        let token=row["action"]+row["rowKey"]+(options.first?["action"] ?? "")
        if token.contains("wall") || token.contains("motion") {return .teal}
        if token.contains("bulletin") || token.contains("paint") {return .pink}
        if token.contains("theme") || token.contains("content") || token.contains("text") {return .indigo}
        if token.contains("startAt") || token.contains("layout") {return .orange}
        if token.contains("grid:open") || token.contains("palette") {return .purple}
        return .blue
    }
    private var label:some View {
        HStack(spacing:11) {
            Image(systemName:row.icon).font(.system(size:15,weight:.semibold))
                .foregroundStyle(.white).frame(width:29,height:29)
                .background(tint,in:RoundedRectangle(cornerRadius:8,style:.continuous))
                .accessibilityHidden(true)
            VStack(alignment:.leading,spacing:3) {
                Text(row["title"]).font(.body).foregroundStyle(.primary)
                if !row["sub"].isEmpty {
                    Text(row["sub"]).font(.footnote).foregroundStyle(.secondary)
                        .fixedSize(horizontal:false,vertical:true)
                }
            }.multilineTextAlignment(.leading)
        }
    }
    private func line(_ menu:Bool) -> some View {
        let detail=HStack(spacing:6) {
            if !value.isEmpty {Text(value).font(.subheadline).fixedSize(horizontal:false,vertical:true)}
            Image(systemName:menu ? "chevron.up.chevron.down":"chevron.right").font(.caption.weight(.semibold))
                .accessibilityHidden(true)
        }.foregroundStyle(.secondary)
        return ViewThatFits(in:.horizontal) {
            if !type.isAccessibilitySize {
                HStack(spacing:8) {
                    label.fixedSize(horizontal:true,vertical:true)
                    Spacer(minLength:0)
                    detail.fixedSize(horizontal:true,vertical:true)
                }
            }
            VStack(alignment:.leading,spacing:6) {
                label
                detail.padding(.leading,40)
            }.multilineTextAlignment(.leading).frame(maxWidth:.infinity,alignment:.leading)
        }
        .lineLimit(nil).fixedSize(horizontal:false,vertical:true)
        .padding(.vertical,9).frame(maxWidth:.infinity,minHeight:50,alignment:.leading)
        .interactionContour(RoundedRectangle(cornerRadius:10))
    }
    var body:some View {
        Group {
            if row["type"]=="styleSwitch" {
                Toggle(isOn:Binding(get:{ row.flag("on") },set:{ on in
                    if on != row.flag("on") {app.tap(row["action"])}
                })) {label}
                .padding(.vertical,8).frame(minHeight:50)
            } else if !options.isEmpty {
                Menu {
                    ForEach(options.indices,id:\.self) { i in
                        let option=options[i]
                        Button {
                            if !option.flag("on") {app.tap(option["action"])}
                        } label:{
                            if option.flag("on") {Label(option["title"],systemImage:"checkmark")}
                            else {Text(option["title"])}
                        }
                    }
                } label:{line(true)}
                .menuIndicator(.hidden).buttonStyle(.plain)
                .accessibilityLabel(row["title"]).accessibilityValue(value)
            } else {
                Button {app.tap(row["action"])} label:{line(false)}
                    .buttonStyle(.plain).accessibilityLabel(row["title"])
                    .accessibilityValue([row["sub"],value].filter{!$0.isEmpty}.joined(separator:"，"))
            }
        }.padding(.horizontal,14)
    }
}

private struct PanelLayout {
    var rows:[Entry]
    var actions:[Entry] = []
    let arrangement:Bool
    // The system presents the sheet before the first ScrollView measurement.
    // Seed its detent from the rows already in memory, without building a
    // second, hidden form or temporarily selecting the largest detent.
    var initialContentHeight:CGFloat {
        var height:CGFloat=40+(actions.isEmpty ? 0:64)
        for row in rows.prefix(12) {
            switch row["type"] {
            case "classHero": height+=165
            case "facts": height+=CGFloat(row.items("choices").count)*50
            case "preferenceGroup": height+=CGFloat(row.items("choices").count)*58
            case "heading","note","warning","loading": height+=48
            case "grade","metric","stats","meter": height+=88
            default: height+=64
            }
        }
        return height
    }
    var hasDismissButton:Bool {
        if actions.contains(where: {["close","grid:paperCancel","grid:section:main"].contains($0["action"])}) {return true}
        return rows.contains { row in
            ["actions","tools","strip"].contains(row["type"]) &&
            row.items("choices").contains { ["close","cancelDelete"].contains($0["action"]) }
        }
    }
    init(_ panel:Entry) {
        rows=panel.items("rows")
        arrangement=panel["key"].hasPrefix("arrangement|")
        if panel.flag("back") {
            // The back destination is owned by the bridge. A toolbar arrow
            // replaces equivalent inline links, never other commands.
            var redundant:Set<String> = ["partsBack","nativeBack"]
            if panel["key"].hasPrefix("noticeArticle|") {redundant.insert("noticeList")}
            rows=rows.compactMap { source -> Entry? in
                if redundant.contains(source["action"]) {return nil}
                guard ["actions","strip","commands","tools"].contains(source["type"]) else {return source}
                let original=source.items("choices")
                let choices=original.filter { !redundant.contains($0["action"]) }
                guard choices.count != original.count else {return source}
                var row=source
                row.raw["choices"]=choices.map { $0.raw }
                return choices.isEmpty ? nil:row
            }
        }
        if panel["key"].hasPrefix("outline|"),
           let index=rows.firstIndex(where:{ $0["input"]=="search" }) {
            rows[index].raw["submitAction"]="outlineResults"
        }
        if ["globalSettings|","gridStyle|","gridPaper|"].contains(where:{panel["key"].hasPrefix($0)}) {
            groupPreferences()
            return
        }
        guard arrangement else { return }
        if let index=rows.firstIndex(where:{ $0["type"]=="field" && $0["name"]=="name" }) {
            let title=rows.remove(at:index)
            rows.insert(title,at:0)
        }
        var body:[Entry]=[]
        for row in rows {
            if row["type"]=="actions" && row.items("choices").contains(where:{ $0["action"]=="nativeSubmit" }) {
                actions.append(contentsOf:row.items("choices"))
            } else if row["action"]=="nativeSubmit" || row["action"].hasPrefix("delCourse:") || row["action"].hasPrefix("delEvent:") {
                actions.append(row)
            } else { body.append(row) }
        }
        rows=body
    }
    private mutating func groupPreferences() {
        var output:[Entry]=[], group:[Entry]=[]
        func flush() {
            guard !group.isEmpty else {return}
            output.append(Entry(["type":"preferenceGroup","choices":group.map{$0.raw}] as [String:Any]))
            group=[]
        }
        for var row in rows {
            let choices=row.items("choices")
            switch row["type"] {
            case "primary" where row["action"]=="grid:section:main":
                flush()
                actions=[row]
            case "inline","styleSwitch","slider":group.append(row)
            case "filters":group.append(contentsOf:choices)
            case "strip" where ["prefs-theme","prefs-startAt"].contains(row["rowKey"]):
                let theme=row["rowKey"]=="prefs-theme"
                row.raw["title"]=theme ? "外观":"默认页面"
                row.raw["symbol"]=theme ? "circle.lefthalf.filled":"house.fill"
                group.append(row)
            case "strip" where choices.contains(where:{["grid:reset","grid:paperApply","grid:section:main"].contains($0["action"])}):
                flush()
                actions=choices.map { item in
                    var button=item
                    if ["close","grid:paperApply","grid:section:main"].contains(item["action"]) {
                        button.raw["type"]="primary"
                    }
                    return button
                }
            default:flush();output.append(row)
            }
        }
        flush()
        rows=output
    }
}

// The engine appends a delivery serial for late-dismissal protection. It is
// not navigation state. Keep the current form and scroll position on refresh.
private struct PanelDestination {
    let route:String
    let section:String
    init(_ data:Entry) {
        let key=data["key"]
        let end=key.lastIndex(of:"|") ?? key.endIndex
        let path=String(key[..<end])
        let name=String(path.prefix { $0 != "|" })
        switch name {
        case "study","outline","schoolGroup","gridStyle":
            route=path
        case "itemDetail":
            route=name+"|"+data["occurrence"]
        default:
            route=name
        }
        switch name {
        case "semesterReport":
            section=data.items("rows").first(where:{ $0["rowKey"]=="report-select" })?["value"] ?? ""
        default:
            section=""
        }
    }
}

// The sheet's viewport is deliberately not its content measurement.
// Measuring the unconstrained stack inside the scroll view also catches
// line wrapping, disclosures, asynchronous results and Dynamic Type.
private struct PanelHeight:ViewModifier {
    @Binding var value:CGFloat
    func body(content:Content)->some View {
        content.background {
            GeometryReader { proxy in
                Color.clear.onAppear {value=ceil(proxy.size.height)}
                    .onChange(of:proxy.size.height) { height in
                        let next=ceil(height)
                        if next != value {value=next}
                    }
            }
        }
    }
}

private struct PanelSizing:ViewModifier {
    let window:CGSize
    let measured:CGFloat
    @State private var expanded=false
    @Environment(\.verticalSizeClass) private var vertical
    @Environment(\.dynamicTypeSize) private var type
    private var height:CGFloat {
        // Keep space for the inline navigation bar and drag handle. UIKit
        // accounts for the bottom safe area outside a custom detent.
        let available=window.height>0 ? max(1,window.height-24):CGFloat(640)
        let bodyHeight=measured>0 ? measured:min(available*0.45,320)
        let wanted=bodyHeight+(vertical == .compact ? 52:72)
        return min(available,max(130,wanted))
    }
    @ViewBuilder func body(content:Content)->some View {
        if #available(iOS 18.0, *), UIDevice.current.userInterfaceIdiom == .pad {
            // Keep the width independent of the text's ideal line length.
            // Fitted sizing follows the measured height in a floating sheet.
            let target:CGFloat=type.isAccessibilitySize ? 820:680
            let width=window.width>0 ? min(target,max(1,window.width-32)):target
            content.frame(idealWidth:width,idealHeight:height)
                .presentationSizing(.fitted)
        } else {
            let fits=height<(window.height>0 ? window.height-24:640) && vertical != .compact
            let selected=Binding<PresentationDetent>(get:{
                fits && !expanded ? .height(height):.large
            },set:{ next in
                if fits {expanded=next == .large}
            })
            content.presentationDetents(fits ? [.height(height),.large]:[.large],selection:selected)
        }
    }
}

// Sheet-local. Only offsets survive a drill-down, never fields or a copy of
// the query results. Read the actual inset-adjusted viewport on iOS 16+.
private final class PanelOffsets:ObservableObject {
    var values:[String:CGFloat]=[:]
    var order:[String]=[]
    func enter(_ route:String,returning:Bool)->CGFloat {
        order.removeAll { $0==route }
        order.append(route)
        if order.count>18 { values.removeValue(forKey:order.removeFirst()) }
        if !returning { values.removeValue(forKey:route) }
        return values[route] ?? 0
    }
}

private struct PanelScrollAnchor:UIViewRepresentable {
    let offsets:PanelOffsets
    let route:String
    let returning:Bool

    final class Anchor:UIView {
        var attach:((UIScrollView)->Void)?
        var attached=false
        var observation:NSKeyValueObservation?
        override func didMoveToWindow() {
            super.didMoveToWindow()
            guard window != nil else { observation=nil;return }
            var parent=superview
            while let current=parent {
                if let scroll=current as? UIScrollView {
                    attach?(scroll)
                    return
                }
                parent=current.superview
            }
        }
    }
    func makeUIView(context:Context)->Anchor {
        let view=Anchor()
        view.isUserInteractionEnabled=false
        view.attach={ [weak view] scroll in
            DispatchQueue.main.async { [weak scroll,weak view] in
                guard let scroll,let view,view.window != nil else {return}
                let y=offsets.enter(route,returning:returning || view.attached)
                view.attached=true
                if y>0 && !scroll.isDragging {
                    scroll.layoutIfNeeded()
                    let top = -scroll.adjustedContentInset.top
                    let end=scroll.contentSize.height-scroll.bounds.height+scroll.adjustedContentInset.bottom
                    scroll.setContentOffset(CGPoint(x:scroll.contentOffset.x,y:max(top,min(end,top+y))),animated:false)
                }
                view.observation=scroll.observe(\.contentOffset,options:[.new]) { scroll,_ in
                    offsets.values[route]=max(0,scroll.contentOffset.y+scroll.adjustedContentInset.top)
                }
            }
        }
        return view
    }
    func updateUIView(_ view:Anchor,context:Context) {}
}

private struct PanelTravel:ViewModifier {
    @Environment(\.campusReducedMotion) private var reduced
    @GestureState(resetTransaction:Transaction(animation:.interactiveSpring(response:0.22,dampingFraction:0.94)))
    private var pull:CGFloat=0
    let route:String
    let returning:Bool
    let canSwipe:Bool
    let back:()->Void
    func body(content:Content)->some View {
        let side:CGFloat=returning ? -1:1
        let slide=AnyTransition.asymmetric(
            insertion:.opacity.combined(with:.offset(x:side*26)),
            removal:.opacity)
        ZStack {
            content.id(route)
                .transition(reduced ? .identity:slide)
        }
        .animation(reduced ? nil:.timingCurve(0.22,0.74,0.25,1,duration:returning ? 0.21:0.24),value:route)
        .offset(x:reduced ? 0:pull)
        .simultaneousGesture(DragGesture(minimumDistance:15)
            .updating($pull) { drag,state,_ in
                let dx=drag.translation.width
                if canSwipe && drag.startLocation.x<=24 && dx>abs(drag.translation.height)*1.5 {
                    state=min(42,dx*0.45)
                }
            }
            .onEnded { drag in
                let dx=drag.translation.width
                if canSwipe && drag.startLocation.x<=24 && dx>68 && dx>abs(drag.translation.height)*1.5 {
                    back()
                }
            },including:canSwipe ? .all:.subviews)
    }
}

private struct FormPanel: View {
    @Binding var window:CGSize
    @StateObject private var offsets=PanelOffsets()
    @State private var bodyHeight:CGFloat=0
    @State private var footer:CGFloat=0
    @State private var choices:[FieldRoute]=[]
    @State private var choiceHeight:CGFloat=0
    @Environment(\.verticalSizeClass) private var vertical
    @Environment(\.campusReducedMotion) var reduced
    @Environment(\.dynamicTypeSize) private var type
    @EnvironmentObject var app: Campus
    var body: some View {
        let modal=app.scene.group("modal")
        let data=app.paperParent ?? modal
        let paper=Binding<PaperRoute?>(get:{PaperRoute(app.scene.group("modal"))},set:{ route in
            if route == nil && app.scene.group("modal")["key"]==modal["key"] && modal["key"].hasPrefix("gridPaper|") {
                app.tap("grid:paperCancel")
            }
        })
        let panel = PanelLayout(data)
        let academic=data["key"].hasPrefix("academic")
        let gradePage=data.flag("query") && ["课程成绩","成绩明细","成绩分析"].contains(data["title"])
        let preferences=["globalSettings|","gridStyle|","gridPaper|"].contains {data["key"].hasPrefix($0)}
        let destination=PanelDestination(data)
        let returning=data.int("direction")<0
        let scrollActions=type.isAccessibilitySize || vertical == .compact ||
            (window.height>0 && window.height<480)
        let pinned=scrollActions || panel.actions.isEmpty ? 0:footer
        let parentHeight=bodyHeight>0 ? bodyHeight+pinned:panel.initialContentHeight
        let searchable=(choices.last?.resolve(data)?.items("choices").count ?? 0)>10
        // Short option lists inherit the current detent while being measured.
        // Long, searchable lists deliberately use the large detent.
        let panelHeight=choices.isEmpty ? parentHeight:
            (searchable ? max(640,window.height):(choiceHeight>0 ? choiceHeight:parentHeight))
        NavigationStack(path:$choices) {
            ScrollView {
                VStack(spacing:0) {
                    ListRows(rows:panel.rows,academic:academic,gradePage:gradePage)
                        .frame(maxWidth:panel.arrangement || preferences ? 570:790)
                        .frame(maxWidth:.infinity)
                        .padding(.horizontal,16).padding(.top,12).padding(.bottom,28)
                        .animation(reduced ? nil:.easeInOut(duration:0.21),value:destination.section)
                    // A stack of large controls must not cover the entire form
                    // when a landscape keyboard leaves very little vertical space.
                    if scrollActions && !panel.actions.isEmpty {
                        ActionRow(entries:panel.actions).padding(.horizontal,16).padding(.bottom,16)
                    }
                }
                .modifier(PanelHeight(value:$bodyHeight))
                .background(PanelScrollAnchor(offsets:offsets,route:destination.route,returning:returning))
            }
            .modifier(PanelTravel(route:destination.route,returning:returning,
                canSwipe:data.flag("back") && !modal.flag("form") && choices.isEmpty && !app.applyingPaper,
                back:{ if app.scene.group("modal")["key"]==data["key"] {app.back()} }))
            .safeAreaInset(edge:.bottom,spacing:0) {
                if !scrollActions && !panel.actions.isEmpty {
                    ActionRow(entries:panel.actions)
                        .padding(.horizontal,16).padding(.vertical,10)
                        .sheetActionBar()
                        .modifier(PanelHeight(value:$footer))
                }
            }
            .scrollDismissesKeyboard(.interactively)
            .clipped()
            .navigationTitle(data["title"])
            .navigationBarTitleDisplayMode(.inline)
            .campusBars()
            .navigationDestination(for:FieldRoute.self) { route in
                FieldChoices(route:route,height:$choiceHeight)
            }
            .accessibilityAction(.escape) { app.back() }
            .toolbar {
                if data.flag("back") {
                    ToolbarItem(placement:.cancellationAction) {
                        Button { app.back() } label: { Label("返回",systemImage:"chevron.backward") }
                    }
                }
                if !data.flag("back") && !panel.hasDismissButton {
                    ToolbarItem(placement:.confirmationAction) {
                        Button { app.tap("close") } label: { Label("关闭",systemImage:"xmark") }
                            .accessibilityLabel("关闭")
                    }
                }
            }
        }
        .disabled(app.applyingPaper)
        .overlay(alignment:.top) { Announcement() }
        .interactiveDismissDisabled(app.applyingPaper || modal.flag("form") || modal.flag("back") || !choices.isEmpty)
        .onChange(of:data["key"]) { _ in choices.removeAll() }
        .onChange(of:choices) { path in if path.isEmpty {choiceHeight=0} }
        .modifier(PanelSizing(window:window,measured:panelHeight))
        .fullScreenCover(item:paper) { route in
            PaperEditor(route:route).environmentObject(app)
        }
    }
}

private struct PairedInputs: View {
    @Environment(\.dynamicTypeSize) private var textSize
    @ScaledMetric(relativeTo:.body) private var minimum: CGFloat = 113
    let fields:[Entry]
    @ViewBuilder private var controls: some View {
        ForEach(fields.indices,id:\.self) { i in
            let field=fields[i]
            FormInput(data:field)
                .frame(maxWidth:.infinity,alignment:.leading)
                .id(field["id"]+"-"+field["input"]+"-"+field["name"])
        }
    }
    var body: some View {
        ViewThatFits(in:.horizontal) {
            if !textSize.isAccessibilitySize {
                HStack(alignment:.top,spacing:12) { controls }
                    .frame(minWidth:minimum*2+12)
            }
            VStack(alignment:.leading,spacing:9) { controls }
        }
    }
}

private struct CatalogueFind:View {
    @EnvironmentObject var app:Campus
    @State private var text:String
    @FocusState private var editing:Bool
    let field:Entry
    init(field:Entry){
        self.field=field
        self._text=State(initialValue:field["value"])
    }
    private func lookup(){
        guard field["action"]=="studyLookup" else { return }
        editing=false
        app.tap("studyLookup")
    }
    var body:some View {
        HStack(spacing:8) {
            TextField(field["sub"],text:Binding(get:{ text },set:{ value in
                text=String(value.prefix(max(1,field.int("limit"))))
                app.input(field,text)
            }))
            .textFieldStyle(.plain).font(.subheadline).focused($editing)
            .submitLabel(.search).onSubmit { lookup() }.accessibilityLabel(field["title"])
            .onChange(of:field["value"]) { newText in if !editing { text=newText } }
            .padding(.horizontal,12).frame(minHeight:46).glassPanel(16)
            if !field["action"].isEmpty {
                Button { lookup() } label: {
                    Label(field["actionLabel"],systemImage:"magnifyingglass")
                        .font(.subheadline.weight(.semibold)).frame(minWidth:44,minHeight:44)
                }.actionMaterial(prominent:true).accessibilityLabel("查询学校课程")
            }
        }
    }
}

private struct FormInput: View {
    @EnvironmentObject var app: Campus
    @State private var text: String
    @FocusState private var focused: Bool
    let data: Entry
    init(data:Entry) {
        self.data = data
        self._text = State(initialValue:data["value"])
    }
    var kind: String { data["input"] }
    private static let dayFormat = formatter("yyyy-MM-dd")
    private static let timeFormat = formatter("HH:mm")
    private static func formatter(_ pattern:String) -> DateFormatter {
        let f = DateFormatter()
        f.locale = Locale(identifier:"en_US_POSIX")
        f.timeZone = .autoupdatingCurrent
        f.dateFormat = pattern
        return f
    }
    var body: some View {
        let name = data["title"]
        VStack(alignment:.leading,spacing:5) {
            if kind != "checkbox" && kind != "search" && !name.isEmpty {
                Label(name,systemImage:data.icon).font(.subheadline.weight(.medium)).foregroundStyle(.secondary)
            }
            switch kind {
            case "select":
                let opts = data.items("choices")
                let selected=opts.first(where:{$0.flag("on")})?["title"] ?? data["value"]
                FieldControl(field:data) {
                    HStack(spacing:10) {
                        Text(selected.isEmpty ? (opts.isEmpty ? "暂无可选项":"请选择"):selected)
                            .font(.body.weight(.medium)).foregroundStyle(.primary)
                            .multilineTextAlignment(.leading).lineLimit(nil)
                            .fixedSize(horizontal:false,vertical:true)
                            .frame(maxWidth:.infinity,alignment:.leading)
                        Image(systemName:"chevron.up.chevron.down").font(.footnote.bold())
                            .foregroundStyle(.secondary).accessibilityHidden(true)
                    }
                    .padding(.horizontal,14).padding(.vertical,12)
                    .frame(maxWidth:.infinity,minHeight:50).cardContour(16)
                }
                .accessibilityIdentifier(data["rowKey"]=="report-select" ? "gk-report-term":"")
            case "checkbox":
                Toggle(isOn:Binding(get:{ data.flag("on") },set:{ app.input(data,$0 ? "1":"0") })) { Label(name,systemImage:data.icon) }
                    .font(.subheadline).padding(.vertical,6)
            case "date","time":
                let dateFormatter = kind=="time" ? Self.timeFormat:Self.dayFormat
                let date = Binding<Date>(get:{ dateFormatter.date(from:data["value"]) ?? Date() },
                                         set:{ app.input(data,dateFormatter.string(from:$0)) })
                Group {
                    if kind=="date",let start=dateFormatter.date(from:data["min"]),
                       let end=dateFormatter.date(from:data["max"]),start<=end {
                        DatePicker(name,selection:date,in:start...end,displayedComponents:.date)
                    } else {
                        DatePicker(name,selection:date,displayedComponents:kind=="date" ? .date:.hourAndMinute)
                    }
                }
                .datePickerStyle(.compact).labelsHidden().environment(\.locale,Locale(identifier:"zh_CN"))
                .fixedSize(horizontal:true,vertical:false).frame(minHeight:44)
                .accessibilityLabel(name)
            default:
                let binding = Binding<String>(get:{ text },set:{ value in
                    text = String(value.prefix(max(1,data.int("limit"))))
                    app.input(data,text)
                })
                let search=kind=="search"
                let clearable=search && !text.isEmpty
                HStack(alignment:search ? .center:.firstTextBaseline) {
                    if search { Image(systemName:"magnifyingglass").foregroundStyle(.secondary) }
                    TextField(data["sub"].isEmpty ? name:data["sub"],text:binding,
                              axis:kind=="textarea" ? .vertical:.horizontal)
                        .font(data["name"]=="name" ? .headline:.body)
                        .lineLimit(1...(kind=="textarea" ? 9:1))
                        .focused($focused).textFieldStyle(.plain)
                        .accessibilityLabel(name)
                        .submitLabel(kind=="search" ? .search:kind=="textarea" ? .return:.done)
                        .onSubmit {
                            if data["submitAction"]=="outlineResults" {
                                focused=false
                                app.tap("outlineResults")
                            }
                        }
                        .keyboardType(kind=="number" ? .decimalPad:.default)
                        .onChange(of:data["value"]) { v in if !focused && text != v { text = v } }
                    if clearable {
                        Button { binding.wrappedValue = "" } label: {
                            Image(systemName:"xmark.circle.fill").foregroundStyle(.secondary)
                                .frame(minWidth:44,minHeight:44).interactionContour(Circle())
                        }.buttonStyle(.plain).accessibilityLabel("清除搜索")
                    }
                }
                .frame(minHeight:search ? 44:nil)
                .padding(.leading,14).padding(.trailing,clearable ? 3:14)
                .padding(.vertical,search ? 2:14).glassPanel(15)
            }
        }.padding(.vertical,3)
    }
}
