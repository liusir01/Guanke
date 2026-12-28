import SwiftUI
import UIKit
import Foundation
import UniformTypeIdentifiers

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
    var icon: String {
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
        pages[tab] = Entry(plain)
        if selected != tab { selected = tab }
        scene = next
    }
    func page(_ key:String) -> Entry { pages[key] ?? Entry() }
    @Published var toast = ""
    @Published var picking = false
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
                guard let bytes = try reader.read(upToCount:4_194_305),
                      !bytes.isEmpty && bytes.count <= 4_194_304 else { throw CocoaError(.fileReadTooLarge) }
                let body = bytes.base64EncodedString()
                DispatchQueue.main.async { self?.dispatch("restore","",body) }
            } catch {
                DispatchQueue.main.async { self?.show("请选用不超过 4 MB 的课表备份或 Excel 文件。") }
            }
        }
    }
    func back() { dispatch("back","") }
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
    @objc public var panelKind: String { campus.scene.group("modal").items("rows").first?["type"] ?? "" }
    @objc public var panelTitle: String { campus.scene.group("modal")["title"] }
    @objc public func smoke(_ key: String) {
        if key.hasPrefix("tab:") { campus.choose(String(key.dropFirst(4))) }
        else { campus.tap(key) }
    }
    #endif
}

private extension View {
    @ViewBuilder func actionMaterial(prominent: Bool = false) -> some View {
        if #available(iOS 26.0, *) {
            if prominent { self.buttonStyle(.glassProminent) }
            else { self.buttonStyle(.glass) }
        } else {
            if prominent { self.buttonStyle(.borderedProminent) }
            else { self.buttonStyle(.bordered) }
        }
    }
    @ViewBuilder func glassCard(_ radius:CGFloat = 18) -> some View {
        let shape = RoundedRectangle(cornerRadius:radius,style:.continuous)
        if #available(iOS 26.0, *) {
            self.glassEffect(.regular.interactive(),in:shape)
        } else { self.background(.regularMaterial,in:shape) }
    }
    @ViewBuilder func bubble() -> some View {
        if #available(iOS 26.0, *) { self.glassEffect(.regular.interactive(),in:.capsule) }
        else { self.background(.regularMaterial,in:Capsule()) }
    }
    func surface(_ radius: CGFloat = 19) -> some View {
        self.background(Color(uiColor:.secondarySystemGroupedBackground),
                        in:RoundedRectangle(cornerRadius:radius,style:.continuous))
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
    @Environment(\.accessibilityReduceMotion) var reduced
    @EnvironmentObject var app: Campus
    var body: some View {
        Group { if !app.toast.isEmpty {
            Text(app.toast).font(.subheadline.weight(.medium))
                .multilineTextAlignment(.center)
                .padding(.vertical,12).padding(.horizontal,18)
                .background(.regularMaterial,in:RoundedRectangle(cornerRadius:22))
                .frame(maxWidth:500).padding(.horizontal,18).padding(.top,8)
                .allowsHitTesting(false)
                .transition(reduced ? .identity:.opacity.combined(with:.move(edge:.top)))
        }}.animation(reduced ? nil:.easeOut(duration:0.235),value:app.toast)
    }
}

private struct Home: View {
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
        .modifier(LocalImport(sheet:false))
        .overlay(alignment:.top) { Announcement() }
        .sheet(isPresented:$app.widgetGuide) { WidgetGuide() }
        .sheet(isPresented:presenting) {
            FormPanel()
                .environmentObject(app)
                .modifier(LocalImport(sheet:true))
                .presentationDragIndicator(.visible)
                .interactiveDismissDisabled(app.scene.group("modal").flag("form"))
        }
        .environment(\.locale,Locale(identifier:"zh-Hans"))
        .preferredColorScheme(app.scene["theme"]=="dark" ? .dark : app.scene["theme"]=="light" ? .light:nil)
    }
}

// WidgetKit installation is initiated from the system widget gallery.
// A re-signed IPA can retain the extension but lose its shared container.
private struct WidgetGuide: View {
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
                        Label("莞课 · 今日安排",systemImage:"calendar")
                            .font(.title3.bold()).foregroundStyle(.tint)
                        if !installed {
                            Text("当前安装包没有小组件。请安装包含小组件的版本，再到主屏幕添加。")
                        } else if shared {
                            Text("添加后就能在主屏幕查看今天的安排。课表有变化时，打开莞课同步，系统会在稍后刷新小组件。")
                        } else {
                            Text("当前安装方式未开启课表共享。小组件可以显示日期和作息，轻点就能打开莞课查看课表。")
                        }
                    }
                    .fixedSize(horizontal:false,vertical:true).frame(maxWidth:.infinity,alignment:.leading)
                    .padding(18).surface(22)
                    if installed {
                        Text("添加到主屏幕").font(.headline)
                        step(1,"长按主屏幕上的空白处，直到图标开始抖动。")
                        step(2,"轻点左上角的「编辑」，选择「添加小组件」。如果看到的是加号，直接轻点加号。")
                        step(3,"搜索「莞课」，左右轻扫选择尺寸，轻点「添加小组件」，再轻点「完成」。")
                        Text("搜不到莞课时，请先打开一次应用。自行签名安装时，请保留小组件扩展并为它签名。")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                }
                .lineSpacing(4).padding(20).frame(maxWidth:600)
            }
            .frame(maxWidth:.infinity).background(Color(uiColor:.systemGroupedBackground))
            .navigationTitle("桌面小组件").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement:.confirmationAction) { Button("完成") { dismiss() } }
            }
        }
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
            else { Landing(screen:data).modifier(Arrival()) }
        }
    }
}

// Keep the filters in place while changing a timeline. IDs survive a
// pagination append. System controls still provide their own press feedback.
private struct Arrival: ViewModifier {
    @Environment(\.accessibilityReduceMotion) var reduced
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
            let split=size == .regular && geo.size.width>=790 && !type.isAccessibilitySize
            if split {
                HStack(alignment:.top,spacing:24) {
                    ScrollView {
                        TodaySummary(home:home).padding(.vertical,16)
                    }.frame(width:min(510,(geo.size.width-68)*0.47))
                    ScrollView {
                        TodaySchedule(home:home,screen:screen).padding(.vertical,16)
                    }
                }.padding(.horizontal,22).frame(maxWidth:1200).frame(maxWidth:.infinity)
            } else {
                ScrollView {
                    LazyVStack(alignment:.leading,spacing:18) {
                        TodaySummary(home:home)
                        TodaySchedule(home:home,screen:screen)
                    }.padding(.horizontal,16).padding(.top,10).padding(.bottom,24)
                        .frame(maxWidth:680).frame(maxWidth:.infinity)
                }
            }
        }
        .background(Color(uiColor:.systemGroupedBackground))
        .navigationTitle("首页").toolbar(.hidden,for:.navigationBar)
    }
}

private struct TodayNotice: View {
    @EnvironmentObject private var app:Campus
    @Environment(\.dynamicTypeSize) private var type
    @Environment(\.accessibilityReduceMotion) private var reduced
    let notice:Entry
    var body:some View {
        let title=notice["title"]
        let source=notice["source"]
        let date=notice["date"]
        let large=type.isAccessibilitySize
        let layout=large ? AnyLayout(VStackLayout(alignment:.leading,spacing:4)) :
            AnyLayout(HStackLayout(alignment:.center,spacing:10))
        Button { app.tap(notice["action"]) } label: {
            HStack(spacing:8) {
                layout {
                    HStack(spacing:5) {
                        Image(systemName:"megaphone.fill")
                        Text(source)
                    }.font(.footnote.weight(.semibold)).foregroundStyle(Color.accentColor)
                        .fixedSize(horizontal:true,vertical:true)
                    ViewThatFits(in:.horizontal) {
                        if !large && !date.isEmpty {
                            HStack(spacing:8) {
                                Text(title).fixedSize()
                                Spacer(minLength:0)
                                Text(date).font(.caption).monospacedDigit().foregroundStyle(.secondary).fixedSize()
                            }
                        }
                        Text(title).lineLimit(large ? 2:1).truncationMode(.tail)
                            .frame(maxWidth:.infinity,alignment:.leading)
                    }.font(.subheadline).foregroundStyle(.primary)
                }.frame(maxWidth:.infinity,alignment:.leading)
                Image(systemName:"chevron.right").font(.caption.bold()).foregroundStyle(.tertiary)
            }.multilineTextAlignment(.leading).padding(.horizontal,13).padding(.vertical,6)
                .frame(maxWidth:.infinity,minHeight:44).surface(15).contentShape(Rectangle())
                .contentTransition(reduced ? .identity:.opacity)
                .animation(reduced ? nil:.easeOut(duration:0.18),value:title)
        }.buttonStyle(.plain)
            .accessibilityLabel([source+"通知",title,date].filter{ !$0.isEmpty }.joined(separator:"，"))
            .accessibilityHint("查看学校和教务通知列表")
    }
}

private struct TodaySummary: View {
    @EnvironmentObject private var app:Campus
    @Environment(\.dynamicTypeSize) private var type
    let home:Entry
    var body:some View {
        let actions=type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment:.leading,spacing:8)) :
            AnyLayout(HStackLayout(alignment:.center,spacing:8))
        let term=[home["term"],home["weekLabel"]].filter{ !$0.isEmpty }.joined(separator:" · ")
        let date=[home["dateLabel"],term].filter{ !$0.isEmpty }.joined(separator:" · ")
        let metrics=home.items("metrics")
        VStack(alignment:.leading,spacing:14) {
            VStack(alignment:.leading,spacing:3) {
                actions {
                    Text(home["greeting"]).font(.title2.bold()).accessibilityAddTraits(.isHeader)
                        .frame(maxWidth:.infinity,alignment:.leading)
                    HStack(spacing:8) {
                        if !home["syncAction"].isEmpty {
                            let sync=home["sync"].isEmpty ? "同步":home["sync"]
                            Button { app.tap(home["syncAction"]) } label: {
                                HStack(spacing:5) {
                                    if home.flag("busy") { ProgressView().controlSize(.small) }
                                    else { Image(systemName:"arrow.triangle.2.circlepath") }
                                    Text(sync).lineLimit(2).fixedSize(horizontal:false,vertical:true)
                                }.font(.subheadline.weight(.medium)).padding(.horizontal,12)
                                    .frame(minWidth:44,minHeight:44)
                            }.buttonStyle(.plain).bubble().accessibilityLabel(sync)
                        }
                        Button { app.tap("settings") } label: {
                            Image(systemName:"gearshape").font(.headline).frame(width:44,height:44)
                        }.buttonStyle(.plain).bubble().accessibilityLabel("设置")
                    }.foregroundStyle(Color.accentColor)
                }
                if !date.isEmpty {
                    ViewThatFits(in:.horizontal) {
                        Text(date).fixedSize(horizontal:true,vertical:true)
                        VStack(alignment:.leading,spacing:2) {
                            Text(home["dateLabel"])
                            if !term.isEmpty { Text(term) }
                        }
                    }.font(.subheadline).foregroundStyle(.secondary)
                }
                let notice=home.group("notice")
                if notice["action"]=="noticeList", !notice["source"].isEmpty,
                   !notice["title"].trimmingCharacters(in:.whitespacesAndNewlines).isEmpty {
                    TodayNotice(notice:notice).padding(.top,7).modifier(Arrival())
                }
            }
            let hero=home.group("hero")
            if !hero.empty { TodayFocus(hero:hero) }
            if !metrics.isEmpty {
                let count=type.isAccessibilitySize ? 1:2
                LazyVGrid(columns:Array(repeating:GridItem(.flexible(minimum:1),spacing:10),count:count),spacing:10) {
                    ForEach(metrics.indices,id:\.self) { index in
                        TodayMetric(metric:metrics[index])
                    }
                }
            }
        }
    }
}

private struct TodayFocus: View {
    @EnvironmentObject private var app:Campus
    @Environment(\.accessibilityReduceMotion) private var reduced
    @Environment(\.dynamicTypeSize) private var type
    let hero:Entry
    private var card:some View {
        let stack=type >= .xxLarge
        let line=stack ? AnyLayout(VStackLayout(alignment:.leading,spacing:6)) :
            AnyLayout(HStackLayout(alignment:.center,spacing:8))
        let place=[hero["room"],hero["campus"]].filter { !$0.isEmpty }.joined(separator:" · ")
        let login=hero["state"]=="login"
        let icon=login ? "building.columns" : "clock"
        return VStack(alignment:.leading,spacing:10) {
            line {
                if !hero["label"].isEmpty {
                    Label(hero["label"],systemImage:icon).font(.subheadline.bold())
                        .padding(.horizontal,10).padding(.vertical,5)
                        .background(Color.white.opacity(0.16),in:Capsule())
                }
                if !stack { Spacer(minLength:0) }
                if !hero["countdown"].isEmpty {
                    Text(hero["countdown"]).font(.subheadline.weight(.semibold)).monospacedDigit()
                        .contentTransition(reduced ? .identity:.opacity)
                        .animation(reduced ? nil:.easeOut(duration:0.18),value:hero["countdown"])
                }
                if !hero["action"].isEmpty && !stack {
                    Image(systemName:"chevron.right").font(.footnote.bold()).accessibilityHidden(true)
                }
            }
            if !hero["name"].isEmpty {
                Text(hero["name"]).font(.title2.bold()).fixedSize(horizontal:false,vertical:true)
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
                        .font(.subheadline.weight(.semibold)).padding(.horizontal,12).padding(.vertical,8)
                        .background(Color.white.opacity(0.16),in:Capsule())
                } else { Text(hero["hint"]).font(.subheadline).lineSpacing(3) }
            }
        }.font(.subheadline).foregroundStyle(Color.white).multilineTextAlignment(.leading)
            .padding(18).frame(maxWidth:.infinity,alignment:.leading)
            .background(alignment:.bottomTrailing) {
                Image(systemName:login ? "building.columns":"clock")
                    .font(.system(size:132,weight:.ultraLight)).foregroundStyle(Color.white.opacity(0.11))
                    .offset(x:24,y:29).accessibilityHidden(true)
            }
            .background(LinearGradient(colors:[Color(red:0.06,green:0.35,blue:0.76),
                                               Color(red:0.25,green:0.20,blue:0.65)],
                                       startPoint:.topLeading,endPoint:.bottomTrailing))
            .clipShape(RoundedRectangle(cornerRadius:24,style:.continuous))
            .accessibilityElement(children:.combine)
    }
    var body:some View {
        if hero["action"].isEmpty { card }
        else {
            Button { app.tap(hero["action"]) } label: { card }.buttonStyle(.plain)
        }
    }
}

private struct TodayMetric: View {
    @EnvironmentObject private var app:Campus
    @Environment(\.accessibilityReduceMotion) private var reduced
    @ScaledMetric(relativeTo:.subheadline) private var diameter:CGFloat=30
    let metric:Entry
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
        return VStack(alignment:.leading,spacing:5) {
            HStack(spacing:6) {
                Image(systemName:symbol).foregroundStyle(accent).font(.subheadline.weight(.semibold))
                    .frame(width:diameter,height:diameter).background(accent.opacity(0.12),in:Circle())
                Text(metric["title"]).font(.subheadline.weight(.medium))
            }
            Text(metric["value"]).font(.title3.bold()).monospacedDigit()
                .contentTransition(reduced ? .identity:.opacity)
                .animation(reduced ? nil:.easeOut(duration:0.17),value:metric["value"])
            if !metric["detail"].isEmpty { Text(metric["detail"]).font(.caption).foregroundStyle(.secondary) }
            if progress>=0 { ProgressView(value:min(1,progress)).tint(accent).controlSize(.small) }
        }.multilineTextAlignment(.leading).padding(13)
            .frame(maxWidth:.infinity,maxHeight:.infinity,alignment:.topLeading)
            .surface(18).accessibilityElement(children:.combine)
    }
    var body:some View {
        if metric["action"].isEmpty { tile }
        else { Button { app.tap(metric["action"]) } label: { tile }.buttonStyle(.plain) }
    }
}

private struct TodaySchedule: View {
    @EnvironmentObject private var app:Campus
    @Environment(\.accessibilityReduceMotion) private var reduced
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
        }.multilineTextAlignment(.leading).padding(16).surface()
    }
    var body:some View {
        let timeline=home.items("timeline")
        let expanded=home.flag("expanded")
        let add=expanded && !screen["action"].isEmpty ? screen["action"]:"homeAdd"
        let title=expanded && !screen["actionLabel"].isEmpty ? screen["actionLabel"]:"添加安排"
        let line=type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment:.leading,spacing:6)) :
            AnyLayout(HStackLayout(alignment:.center,spacing:10))
        LazyVStack(alignment:.leading,spacing:12) {
            line {
                Text("课程时间轴").font(.headline).accessibilityAddTraits(.isHeader)
                    .frame(maxWidth:.infinity,alignment:.leading)
                Button { app.tap("homeTable") } label: {
                    HStack(spacing:4) {
                        Text("完整课表")
                        Image(systemName:"chevron.right").font(.caption.bold())
                    }.font(.subheadline.weight(.medium)).frame(minHeight:44)
                }
            }
            if timeline.isEmpty {
                if home["emptyAction"].isEmpty { emptyState }
                else {
                    Button { app.tap(home["emptyAction"]) } label: { emptyState }
                        .buttonStyle(.plain)
                }
            } else {
                VStack(spacing:0) {
                    ForEach(timeline.indices,id:\.self) { i in
                        TodayLesson(item:timeline[i],first:i==0,last:i==timeline.count-1)
                    }
                }.padding(.horizontal,15).padding(.vertical,5).surface()
            }
            line {
                Button { app.tap("homePlans") } label: {
                    Label(expanded ? "收起安排":"全部安排",systemImage:expanded ? "chevron.up":"chevron.down")
                        .frame(maxWidth:.infinity,minHeight:34)
                }.actionMaterial().accessibilityValue(expanded ? "已展开":"已收起")
                Button { app.tap(add) } label: {
                    Label(title,systemImage:"plus").frame(maxWidth:.infinity,minHeight:34)
                }.actionMaterial(prominent:true)
            }.font(.subheadline.weight(.semibold))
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
        return VStack(alignment:.leading,spacing:5) {
            line {
                Text([item["begin"],item["end"]].filter{ !$0.isEmpty }.joined(separator:" – "))
                    .font(.subheadline.weight(.semibold)).monospacedDigit()
                if !type.isAccessibilitySize { Spacer(minLength:0) }
                if item.flag("changed") && !item["label"].contains("调") && !item["label"].contains("补") {
                    Text("变动").font(.caption.bold()).foregroundStyle(.orange)
                }
                if !item["label"].isEmpty {
                    Text(item["label"]).font(.caption.weight(.semibold)).foregroundStyle(tint)
                        .padding(.horizontal,7).padding(.vertical,3).background(tint.opacity(0.11),in:Capsule())
                }
            }
            Text(item["name"]).font(.headline).foregroundStyle(item["state"]=="ended" ? Color.secondary:Color.primary)
            if !place.isEmpty { Text(place).font(.subheadline).foregroundStyle(.secondary) }
        }.frame(maxWidth:.infinity,alignment:.leading).multilineTextAlignment(.leading)
            .padding(.vertical,12).padding(.leading,23)
            .background(alignment:.topLeading) {
                ZStack(alignment:.top) {
                    if !(first && last) {
                        Rectangle().fill(Color.secondary.opacity(0.21)).frame(width:1,height:last ? 23:nil)
                            .padding(.top,first ? 23:0)
                    }
                    Circle().fill(tint).frame(width:9,height:9)
                        .background(Circle().fill(Color(uiColor:.secondarySystemGroupedBackground)).padding(-3))
                        .padding(.top,18)
                }.accessibilityHidden(true)
            }.contentShape(Rectangle()).accessibilityElement(children:.combine)
    }
    var body:some View {
        if item["action"].isEmpty { content }
        else { Button { app.tap(item["action"]) } label: { content }.buttonStyle(.plain) }
    }
}

private struct AgendaPage: View {
    @Environment(\.accessibilityReduceMotion) var reduced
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
    @Environment(\.accessibilityReduceMotion) var reduced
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
                        .padding(.horizontal,7).padding(.vertical,4)
                        .background(color.opacity(0.10),in:Capsule())
                }
            }.padding(.vertical,8).padding(.horizontal,2).multilineTextAlignment(.leading)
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
                    .frame(width:44,height:44).contentShape(Circle())
            }
            .buttonStyle(.plain).foregroundStyle(Color.accentColor).bubble()
            .accessibilityLabel("编辑日程，"+item["title"])
        }
    }
}

private struct Landing: View {
    @Environment(\.accessibilityReduceMotion) var reduced
    @EnvironmentObject var app: Campus
    @Environment(\.horizontalSizeClass) var size
    let screen: Entry
    var body: some View {
        let week = screen.group("week")
        let boards = week.items("boards")
        GeometryReader { geo in
            let regular = size == .regular && geo.size.width >= 690
            let split = regular && geo.size.width >= 810 && geo.size.height >= 455 &&
                        geo.size.width>geo.size.height && boards.count==3 && !week.flag("daily")
            let margin:CGFloat = regular ? 19:7
            HStack(alignment:.top,spacing:18) {
                ScrollView {
                    VStack(alignment:.leading,spacing:regular ? 12:8) {
                        if !week.empty {
                            WeekBanner(week:week,boards:boards,split:split)
                            SwipeWeek(week:week,boards:boards,split:split,availableHeight:geo.size.height)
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
                    DayInspector(board:boards[1],term:week["term"],demo:week.flag("demo"))
                        .id(boards[1]["week"])
                        .modifier(Arrival())
                        .frame(width:min(max(262,geo.size.width*0.29),382))
                        .padding(.top,4)
                }
            }
            .padding(.horizontal,week.empty ? max(16,margin):margin)
            .frame(maxWidth:.infinity,maxHeight:.infinity)
            .toolbar { ScreenToolbar(screen:screen,split:split) }
        }
        .background(Color(uiColor:.systemGroupedBackground))
        .navigationTitle(week.empty ? screen["title"] : "")
        .navigationBarTitleDisplayMode(week.empty ? .large:.inline)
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
                    HStack(spacing:6) {
                        Image(systemName:"calendar").font(.body)
                        VStack(alignment:.leading,spacing:1) {
                            Text(screen["title"]).font(.headline)
                            Text(screen["sub"]).font(.caption2).foregroundStyle(.secondary).monospacedDigit()
                        }.lineLimit(1).minimumScaleFactor(0.74)
                    }
                }.accessibilityLabel("选择教学周，当前"+screen["title"])
            }
            ToolbarItemGroup(placement:.navigationBarTrailing) {
                Menu {
                    Picker("课表视图",selection:perspective) {
                        Label("周课表",systemImage:"calendar").tag(false)
                        Label("日课表",systemImage:"list.bullet").tag(true)
                    }.pickerStyle(.inline)
                } label: {
                    Label(daily ? "日课表":"周课表",systemImage:daily ? "list.bullet":"calendar.day.timeline.leading")
                }
                .accessibilityLabel("切换课表视图")
                .accessibilityValue(daily ? "日课表":"周课表")
                Button { app.tap("syncMain") } label: {
                    if week.flag("busy") { ProgressView() }
                    else { Label("同步",systemImage:"arrow.triangle.2.circlepath") }
                }.accessibilityLabel(week.flag("busy") ? "查看同步进度":"手动同步课表和调停课")
                Menu {
                    if !split { item("添加安排","calendar.badge.plus","add") }
                    item("查空闲","cup.and.saucer","free")
                    item("调停课","arrow.left.arrow.right","changes")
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

private struct DayInspector: View {
    @EnvironmentObject var app: Campus
    let board: Entry
    let term: String
    let demo: Bool
    @Environment(\.accessibilityReduceMotion) private var reduced
    var body: some View {
        let day = board.int("day")
        let items = board.items("timeline")
        let free = board.raw["available"] as? [Int] ?? []
        let days = ["一","二","三","四","五","六","日"]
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
                    }.bubble().accessibilityLabel("添加安排")
                }
                HStack(spacing:2) {
                    ForEach(1...7,id:\.self) { index in
                        Button { app.tap("sideDay:"+String(index)) } label: {
                            Text(days[index-1]).font(.subheadline.weight(.semibold))
                                .frame(maxWidth:.infinity,minHeight:38)
                                .foregroundStyle(day==index ? Color.white:Color.primary.opacity(0.74))
                                .background(day==index ? Color(red:0.09,green:0.38,blue:0.82):Color.clear,in:Capsule())
                        }.accessibilityLabel("星期"+days[index-1])
                    }
                }.padding(3).background(Color.blue.opacity(0.06),in:Capsule())
                .animation(reduced ? nil:.easeInOut(duration:0.17),value:day)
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
                                    Text(item["sub"]).font(.system(size:15,weight:.bold,design:.rounded))
                                        .foregroundStyle(.primary).monospacedDigit().minimumScaleFactor(0.80).lineLimit(1)
                                    Text(item["title"]).font(.headline).multilineTextAlignment(.leading)
                                    if !item["place"].isEmpty {
                                        Label(item["place"],systemImage:"mappin").font(.subheadline)
                                    }
                                    if !item["teacher"].isEmpty {
                                        Text(item["teacher"]).font(.caption).foregroundStyle(.secondary)
                                    }
                                }.frame(maxWidth:.infinity,alignment:.leading)
                            }.padding(11).background(item.accent.opacity(0.085),in:RoundedRectangle(cornerRadius:19))
                          }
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
                            .accessibilityLabel("第 \(i) 节，"+(free.contains(i) ? "空闲":"有课"))
                    }
                }.animation(reduced ? nil:.easeOut(duration:0.16),value:day)
                Button { app.tap("study:classroom") } label: {
                    Label("找空闲教室",systemImage:"building.2")
                        .font(.subheadline.bold()).foregroundStyle(.blue)
                        .frame(maxWidth:.infinity,minHeight:46)
                }.bubble()
            }.padding(18).surface(25)
            VStack(alignment:.leading,spacing:16) {
                Text("本周课量").font(.headline)
                CourseLoad(counts:board.raw["load"] as? [Int] ?? [],compact:false)
            }.padding(18).surface(25).padding(.top,6).padding(.bottom,18)
        }
    }
}

private struct WeekBanner: View {
    @EnvironmentObject var app: Campus
    let week: Entry
    let boards: [Entry]
    let split: Bool
    var body: some View {
        let demo = week.flag("demo")
        let busy = week.flag("busy")
        let next = week.group("next")
        if week.flag("welcome") {
            HStack(spacing:6) {
                VStack(alignment:.leading,spacing:3) {
                    Text("登录后查看你的课表").font(.subheadline.weight(.semibold))
                    Text("下方是示例 · 使用学校统一认证").font(.caption).foregroundStyle(.secondary)
                }
                .fixedSize(horizontal:false,vertical:true)
                Spacer(minLength:0)
                Button { app.tap("syncMain") } label: {
                    Label("登录教务",systemImage:"person.crop.circle")
                        .font(.subheadline.bold()).foregroundStyle(.blue)
                        .frame(minHeight:32)
                }.actionMaterial().fixedSize()
                Button { app.tap("dismissWelcome") } label: {
                    Image(systemName:"xmark").font(.footnote.bold()).frame(width:36,height:44)
                }.buttonStyle(.plain).foregroundStyle(.secondary).accessibilityLabel("先看示例")
            }.padding(.leading,14).padding(.trailing,4).padding(.vertical,7).surface()
        } else if demo && !split || busy || week.flag("problem") {
            HStack {
                Caption(title:busy ? "正在同步" : demo ? "示例课表" : "查看同步状态",
                    sub:demo && !busy ? "" : week["stamp"],size:14)
                Spacer(minLength:5)
                Button { app.tap(demo ? "syncMain" : "syncPanel") } label: {
                    Label(demo && !busy ? "登录教务" : "查看",systemImage:demo && !busy ? "person.crop.circle" : "info.circle")
                        .font(.subheadline.bold()).foregroundStyle(.blue)
                        .frame(minHeight:26)
                }.actionMaterial()
            }.padding(.leading,14).padding(.trailing,7).padding(.vertical,1).surface()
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
        if boards.count == 3 && !boards[1]["change"].isEmpty {
            Button { app.tap("changes") } label: {
                HStack {
                    Image(systemName:"calendar.badge.clock")
                    Text(boards[1]["change"]).lineLimit(1)
                    Spacer()
                    Image(systemName:"chevron.right")
                }
                .font(.subheadline.weight(.medium)).padding(11)
                .foregroundStyle(boards[1].signal ?? .orange)
                .background((boards[1].signal ?? .orange).opacity(0.10),in:RoundedRectangle(cornerRadius:16))
            }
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
    let availableHeight: CGFloat
    private var tall: Bool { size == .regular }
    private var step: CGFloat {
        let reserved:CGFloat = (tall ? 91:82) + (week.flag("demo") && !split ? 50:0)
        let ideal = (availableHeight-reserved) / 11
        let base:CGFloat = week.flag("short") ? max(42,min(ideal,tall ? 59:49)) :
            max(tall ? 49:46,min(ideal,tall ? 92:68))
        let style = week.group("style")
        let single = boards.contains { b in
            b.items("courses").contains { c in c.int("first")==c.int("last") }
        }
        let hasTeacher = style.int("teacher")==1 ? 1:0
        let count = hasTeacher + style.int("time") + style.int("room")
        let needed = CGFloat(single ? 25+14*count:(46+14*count)/2)
        return max(base,needed+CGFloat(style.int("vertical")))
    }
    var body: some View {
        let daily = week.flag("daily")
        let header:CGFloat = tall ? 60:52
        let rowHeight = daily ? 0 : step
        WeekPages(app:app,week:week,boards:boards,split:split,wide:tall,step:rowHeight,header:header)
            .frame(maxWidth:.infinity)
            .frame(height:header+(daily ? 0:11*rowHeight+4))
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
        pager.clipsToBounds=true
        pager.panGestureRecognizer.addTarget(self,action:#selector(panState(_:)))
        frame.addSubview(pager)
        NotificationCenter.default.addObserver(self,selector:#selector(returnToPage),
                                               name:UIApplication.didBecomeActiveNotification,object:nil)
    }
    func stop() {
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
        let boards=model.boards.filter{ !$0.empty }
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
                let body=AnyView(Board(app:model.app,data:board,cards:daily ? [] : board.items("courses"),style:style,times:times,split:model.split,
                    daily:daily,short:model.week.flag("short"),wide:model.wide,
                    width:size.width,step:model.step,head:model.header)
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
        if !decelerate { finish() }
    }
    func scrollViewDidEndDecelerating(_ scrollView:UIScrollView) {finish()}
    func scrollViewDidEndScrollingAnimation(_ scrollView:UIScrollView) {finish()}
    private func finish() {
        guard !settling,waiting==nil,!order.isEmpty,layoutSize.width>1,let current else {return}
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

private struct CourseSurface: ViewModifier {
    let item: Entry
    let style: Entry
    let thin: Bool
    func body(content:Content) -> some View {
        let color = item.accent
        let live = item.flag("live")
        let radius = min(style.int("radius"),thin ? 16:20)
        let shape = RoundedRectangle(cornerRadius:CGFloat(radius),style:.continuous)
        let tint = [0.075,0.155,0.28][max(0,min(2,style.int("depth")))]
        content.background(color.opacity(tint + (live ? 0.09:0)),in:shape)
            .background(Color(uiColor:.secondarySystemGroupedBackground),in:shape)
            .clipShape(shape).contentShape(shape)
    }
}

private struct CalendarGrid: View {
    let data,style:Entry
    let side,head,cell,step:CGFloat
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
                let band=CGRect(x:x+0.8,y:4,width:max(1,cell-1.6),height:head+11*step-4)
                context.fill(Path(roundedRect:band,cornerRadius:14),with:.color(hue))
            }
            if style.flag("frame") {
                for i in days.indices.dropFirst() {
                    let x=side+CGFloat(i)*cell
                    context.fill(Path(CGRect(x:x,y:head,width:0.55,height:11*step)),with:.color(Color.secondary.opacity(0.18)))
                }
                for i in 1..<11 {
                    let key=i==4 || i==8
                    let line=CGRect(x:side,y:head+CGFloat(i)*step,width:CGFloat(days.count)*cell,height:key ? 0.8:0.55)
                    let alpha=style.flag("lines") ? (key ? 0.39:0.26):(key ? 0.23:0.14)
                    context.fill(Path(line),with:.color(Color.secondary.opacity(alpha)))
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
    let style: Entry
    let times: [[String]]
    let split, daily, short, wide: Bool
    let width, step, head: CGFloat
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
                CalendarGrid(data:data,style:style,side:side,head:head,cell:cell,step:step,split:split)
                    .frame(width:width,height:head+11*step+4)
                    .allowsHitTesting(false).accessibilityHidden(true)
                EmptySlotPress { point in
                    addSlot(Int(point.x/cell)+1,Int(point.y/step)+1)
                }
                .frame(width:cell*CGFloat(data.int("cols")),height:step*11)
                .offset(x:side,y:head)
                .accessibilityHidden(true)
            }
            Text(data["month"])
                .font(.system(size:wide ? 13:11,weight:.semibold,design:.rounded)).foregroundStyle(.secondary)
                .frame(width:side,height:head)
            ForEach(days.indices,id:\.self) { i in
                dayLabel(days[i],i+1).offset(x:side+CGFloat(i)*cell)
            }
            if !daily {
                ForEach(times.indices,id:\.self) { i in
                    axis(i).offset(y:head+CGFloat(i)*step)
                }
                ForEach(cards.indices,id:\.self) { i in course(cards[i]) }
            }
        }
        .frame(width:width,height:head+(daily ? 0:11*step+4),alignment:.topLeading)
        .background(Color(uiColor:.secondarySystemGroupedBackground).opacity(0.54),
                    in:RoundedRectangle(cornerRadius:22,style:.continuous))
    }
    func dayLabel(_ day: Entry,_ index: Int) -> some View {
        let today=day.flag("today")
        let selected=day.flag("selected") || (split && index==data.int("day"))
        let rest=day.flag("off") || day["campus"].hasSuffix("假")
        let fill:Color=today ? Color(red:0.07,green:0.34,blue:0.76) : selected ? Color.blue.opacity(0.17) : rest ? Color.secondary.opacity(0.12) : Color.clear
        let ink:Color=today ? .white : selected ? .blue : .primary
        return Button { app.tap(split ? "sideDay:"+String(index):day["action"]) } label: {
            VStack(spacing:1) {
                Text(today ? "今天":day["title"])
                    .font(.system(size:wide ? 13:11,weight:today ? .semibold:.medium))
                    .foregroundStyle(today ? Color.white : Color.primary.opacity(0.74))
                HStack(spacing:1) {
                    Text(day["date"]).font(.system(size:wide ? 21:17,weight:.bold,design:.rounded)).foregroundStyle(ink)
                    if !day["badge"].isEmpty {
                        Text(day["badge"]).font(.system(size:wide ? 12:10,weight:.bold))
                            .foregroundStyle(today ? Color.white : day.flag("work") ? Color.orange : Color.secondary)
                    }
                }.lineLimit(1).minimumScaleFactor(0.70)
            }
            .frame(width:max(1,cell-4),height:head-9)
            .background(fill,in:RoundedRectangle(cornerRadius:14,style:.continuous))
            .frame(width:cell,height:head)
        }
        .accessibilityIdentifier("gk-day-"+String(index))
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
        .font(.system(size:wide ? 11:9.3,design:.rounded)).foregroundStyle(.primary.opacity(0.66))
        .monospacedDigit().lineLimit(1).minimumScaleFactor(0.92)
        .frame(width:side,height:step)
        .accessibilityElement(children:.combine)
    }

    func course(_ row: Entry) -> some View {
        let start = row.int("first")
        let span = max(1,row.int("last")-start+1)
        let thin = !wide && data.int("cols")==7
        let spacing = CGFloat(style.int("vertical"))
        let gap = min(CGFloat(style.int("gap")),thin ? 8:12)
        let w = max(1,cell-gap), h = max(1,step*CGFloat(span)-spacing)
        return Button { app.tap(row["action"]) } label: {
            CourseText(row:row,style:style,span:span,width:w,height:h,thin:thin,wide:wide,short:short)
                .frame(width:w,height:h,alignment:.topLeading)
                .modifier(CourseSurface(item:row,style:style,thin:thin))
        }
        .buttonStyle(.plain)
        .accessibilityLabel([row["title"],row["flag"],row["time"],row["sub"],row["teacher"]].joined(separator:" "))
        .offset(x:side+CGFloat(row.int("day")-1)*cell+gap/2,y:head+CGFloat(start-1)*step+spacing/2)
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
    private var showTime:Bool {style.int("time")==1 && !row["time"].isEmpty}
    private var showRoom:Bool {style.int("room")==1 && !row["sub"].isEmpty}
    private var inset:CGFloat { CGFloat(style.int("inset")) }
    private var padX:CGFloat { max(0,min(inset * (wide ? 1.6:thin ? 0.65:1),max(0,(width-23)/2))) }
    private var padY:CGFloat { single ? min(2,inset):min(wide ? 13:10,inset+(wide ? 4:2)) }
    private var font:CGFloat { (wide ? 15:thin ? 11.6:12.8)+CGFloat(style.int("font")) }
    private var caption:CGFloat { single ? 10:wide ? 12:thin ? 10:10.8 }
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
    private var lines:Int {
        let count = [showTeacher,showTime,showRoom].filter { $0 }.count
        let reserved = CGFloat(count) * (caption*1.3 + (single ? 0:2))
        let flag = !row["flag"].isEmpty && !single ? CGFloat(17):0
        return min(6,max(1,Int((height-2*padY-reserved-flag)/(font*1.23+1))))
    }
    var body:some View {
        VStack(alignment:align,spacing:single ? 0:2) {
            if !row["flag"].isEmpty && !single {
                Text(row["flag"]).font(.system(size:wide ? 11:10,weight:.bold))
                    .foregroundStyle(row.signal ?? .primary).lineLimit(1).minimumScaleFactor(0.76)
                    .padding(.horizontal,4).padding(.vertical,1.5)
                    .background(Color(uiColor:.secondarySystemGroupedBackground).opacity(0.9),in:Capsule())
            }
            Text(single && !row["flag"].isEmpty ? row["flag"]+" · "+name:name).font(.system(size:font,weight:style.int("bold")==1 ? .semibold:.regular))
                .lineLimit(lines).minimumScaleFactor(0.86).lineSpacing(0.7)
            if style.int("anchor")==0 { Spacer(minLength:0) }
            if showTime {
                Text(String(row["time"].prefix(5))).font(.system(size:caption,design:.rounded))
                    .lineLimit(1).monospacedDigit().minimumScaleFactor(0.78)
            }
            if showTeacher {
                Text(row["teacher"]).font(.system(size:caption)).foregroundStyle(.primary.opacity(0.78))
                    .lineLimit(1).minimumScaleFactor(0.79)
            }
            if showRoom {
                HStack(spacing:3) {
                    if wide && !single && width>90 && style.int("align")==0 {
                        Image(systemName:"mappin").font(.system(size:11,weight:.semibold))
                    }
                    Text(row["sub"]).font(.system(size:caption,weight:.medium))
                        .lineLimit(1).minimumScaleFactor(0.80)
                }.foregroundStyle(.primary.opacity(0.84))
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
    @Environment(\.dynamicTypeSize) private var typeSize
    let data:Entry
    var body:some View {
        let values=data.items("choices")
        let analysis=data["rowKey"]=="analysis-summary"
        let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment:.leading,spacing:14)):
            AnyLayout(HStackLayout(alignment:.center,spacing:12))
        if let main=values.first {
            layout {
                VStack(alignment:.leading,spacing:5) {
                    Label(main["title"],systemImage:"graduationcap.fill")
                        .font(.footnote.weight(.medium)).fixedSize(horizontal:false,vertical:true)
                    Text(main["value"])
                        .font(.system(analysis ? .largeTitle:.title,design:.rounded,weight:.bold))
                        .monospacedDigit().foregroundStyle(.tint)
                        .lineLimit(1).minimumScaleFactor(0.7)
                }
                .frame(maxWidth:.infinity,alignment:.leading)
                .accessibilityElement(children:.ignore)
                .accessibilityLabel(main["title"]+"，"+main["value"])
                VStack(alignment:.leading,spacing:8) {
                    ForEach(values.indices.dropFirst(),id:\.self) { i in
                        let metric=values[i]
                        HStack(alignment:.firstTextBaseline,spacing:6) {
                            Text(metric["title"]).font(.caption).foregroundStyle(.secondary)
                                .fixedSize(horizontal:false,vertical:true)
                            Spacer(minLength:0)
                            Text(metric["value"]).font(.system(.subheadline,design:.rounded,weight:.semibold))
                                .monospacedDigit().lineLimit(1).minimumScaleFactor(0.75).layoutPriority(1)
                        }.accessibilityElement(children:.combine)
                    }
                }
                .frame(maxWidth:.infinity,alignment:.leading)
            }
            .padding(16)
            .background(Color.accentColor.opacity(0.075),in:RoundedRectangle(cornerRadius:21,style:.continuous))
            .surface(21)
        }
    }
}

private struct GradePart: View {
    let item:Entry
    var body:some View {
        VStack(alignment:.leading,spacing:10) {
            HStack(alignment:.firstTextBaseline,spacing:10) {
                Text(item["title"]).font(.body.weight(.semibold))
                Spacer(minLength:0)
                Text(item["value"]).font(.system(.title3,design:.rounded,weight:.bold))
                    .monospacedDigit().foregroundStyle(item.signal ?? Color.primary)
            }
            HStack(spacing:12) {
                Text(item["sub"]).font(.footnote).foregroundStyle(.secondary)
                if item.number("progress")>=0 {
                    ProgressView(value:min(1,item.number("progress")))
                        .progressViewStyle(.linear).tint(.indigo).accessibilityHidden(true)
                }
            }
        }
        .padding(15).surface(17)
        .accessibilityElement(children:.combine)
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
            ForEach(values.indices,id:\.self) { i in
                let metric=values[i]
                VStack(alignment:.leading,spacing:5) {
                    HStack(alignment:.firstTextBaseline) {
                        Text(metric["title"]).font(.subheadline.weight(.medium))
                            .fixedSize(horizontal:false,vertical:true)
                        Spacer(minLength:6)
                        Text(metric["value"]).font(.system(size:15,weight:.semibold,design:.rounded))
                            .monospacedDigit()
                    }
                    ProgressView(value:max(0,min(1,metric.number("progress"))))
                        .progressViewStyle(.linear).tint(metric.accent)
                        .accessibilityHidden(true)
                    if !metric["sub"].isEmpty {
                        Text(metric["sub"]).font(.caption).foregroundStyle(.secondary)
                    }
                }.accessibilityElement(children:.combine)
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
        let columns = Array(repeating: GridItem(.flexible(minimum:68),spacing:9), count: textSize.isAccessibilitySize ? 2 : size == .regular ? 4 : 3)
        VStack(alignment:.leading,spacing:15) {
            HStack {
                Button { app.tap("terms") } label: {
                    VStack(alignment:.leading,spacing:3) {
                        Text(data["title"]).font(.subheadline.weight(.semibold))
                        Label(data["sub"]+" · 切换学期",systemImage:"calendar").font(.caption).foregroundStyle(.secondary)
                    }.lineLimit(2)
                }.accessibilityLabel("切换学期，"+data["title"])
                Spacer(minLength:7)
                if data.int("current")>0 {
                    Button { app.tap("today") } label: {
                        Label("回到本周",systemImage:"calendar.badge.clock")
                            .font(.subheadline.weight(.medium)).foregroundStyle(accent)
                            .padding(.horizontal,12).frame(height:41)
                    }.bubble()
                }
            }.padding(.horizontal,3)
            LazyVGrid(columns:columns,alignment:.leading,spacing:10) {
                ForEach(weeks.indices,id:\.self) { i in
                    cell(weeks[i])
                }
            }
        }
    }
    func cell(_ week: Entry) -> some View {
        let on = week.flag("on")
        let current = week.flag("today")
        let fill = Color(red:0.09,green:0.38,blue:0.82)
        let ink = on ? Color.white : current ? accent : Color.primary
        let bg = Color(uiColor:.secondarySystemGroupedBackground).opacity(0.85)
        let shape = RoundedRectangle(cornerRadius:17,style:.continuous)
        return Button { app.tap(week["action"]) } label: {
            VStack(alignment:.leading,spacing:6) {
                HStack(spacing:2) {
                    Text(week["title"]).font(.system(size:16,weight:.semibold,design:.rounded))
                    if current {
                        Spacer(minLength:0)
                        Text("本周").font(.system(size:9,weight:.bold))
                            .foregroundStyle(on ? fill:Color.white).frame(width:27,height:17)
                            .background(on ? Color.white:fill,in:Capsule())
                    }
                }.foregroundStyle(ink)
                Text(week["sub"]).font(.system(size:12,weight:.regular,design:.rounded)).monospacedDigit()
                    .foregroundStyle(on ? Color.white:Color.primary.opacity(0.76))
                HStack(alignment:.center,spacing:7) {
                    Text(week["value"]).font(.system(size:11,weight:.medium))
                        .foregroundStyle(on ? Color.white : week.int("count")>0 ? accent : Color.secondary)
                        .layoutPriority(1)
                    CourseLoad(counts:week.raw["load"] as? [Int] ?? [],compact:true,selected:on).frame(height:13)
                        .accessibilityHidden(true)
                }
            }
            .lineLimit(1).minimumScaleFactor(0.73)
            .padding(.horizontal,size == .regular ? 13:9).padding(.vertical,11)
            .frame(maxWidth:.infinity,minHeight:81,alignment:.leading)
            .background(on ? fill : current ? accent.opacity(0.09):bg,in:shape)
            .overlay(shape.strokeBorder(!on && current ? accent:Color.clear,lineWidth:1.25))
        }
        .accessibilityLabel(week["title"]+"，"+week["sub"]+"，"+week["value"]+(current ? "，本周":""))
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

private struct ClassHero: View {
    let data: Entry
    var body: some View {
        let color = data.signal ?? data.accent
        VStack(alignment:.leading,spacing:13) {
            HStack(alignment:.center) {
                Text(data["sub"]).font(.subheadline.weight(.medium)).foregroundStyle(.secondary)
                Spacer(minLength:6)
                Text(data["value"]).font(.caption.weight(.semibold)).foregroundStyle(color)
                    .padding(.horizontal,10).padding(.vertical,6).background(color.opacity(0.13),in:Capsule())
            }
            HStack(alignment:.firstTextBaseline,spacing:10) {
                Text(data["title"]).font(.system(size:26,weight:.bold,design:.rounded))
                    .monospacedDigit().lineLimit(1).minimumScaleFactor(0.79)
                if !data["period"].isEmpty {
                    Text(data["period"]).font(.subheadline.weight(.medium)).foregroundStyle(.secondary)
                }
            }
            Divider()
            Label {
                Text(data["place"]).font(.body.weight(.semibold)).textSelection(.enabled)
            } icon: {
                Image(systemName:"mappin.and.ellipse").foregroundStyle(color)
            }
        }.padding(.horizontal,19).padding(.vertical,17)
        .background(color.opacity(0.09),in:RoundedRectangle(cornerRadius:22,style:.continuous))
    }
}
private struct FactList: View {
    let entry: Entry
    var body: some View {
        let details = entry.items("choices")
        VStack(spacing:0) {
            ForEach(details.indices,id:\.self) { index in
                let field = details[index]
                HStack(alignment:.firstTextBaseline,spacing:13) {
                    Label(field["title"],systemImage:field.icon).font(.subheadline).foregroundStyle(.secondary)
                        .frame(width:100,alignment:.leading)
                    Text(field["value"]).font(.body).lineSpacing(4).textSelection(.enabled)
                        .frame(maxWidth:.infinity,alignment:.leading)
                }.padding(.vertical,14)
                if index<details.count-1 { Divider() }
            }
        }.padding(.horizontal,17).surface()
    }
}

private struct Caption: View {
    let title: String
    let sub: String
    let size: CGFloat
    var body: some View {
        VStack(alignment:.leading,spacing:4) {
            if !title.isEmpty {
                Text(title).font(.system(size:size,weight:.semibold)).foregroundStyle(.primary)
                    .multilineTextAlignment(.leading).fixedSize(horizontal:false,vertical:true)
            }
            if !sub.isEmpty {
                Text(sub).font(.system(size:12.5)).foregroundStyle(.secondary)
                    .multilineTextAlignment(.leading).fixedSize(horizontal:false,vertical:true)
            }
        }.frame(maxWidth:.infinity,alignment:.leading)
    }
}

private struct StylePreview: View {
    let data: Entry
    var body: some View {
        let items = data.items("choices")
        let style = data.group("style")
        let x = CGFloat(style.int("gap"))
        let y = CGFloat(style.int("vertical"))
        GeometryReader { proxy in
            let w = max(1,(proxy.size.width-3*x)/4)
            let h = 99-y/2
            HStack(alignment:.top,spacing:x) {
                ForEach(items.indices,id:\.self) { index in
                    let c=items[index]
                    VStack(spacing:y) {
                        CourseText(row:c,style:style,span:2,width:w,height:h,thin:false,wide:false,short:false)
                            .modifier(CourseSurface(item:c,style:style,thin:false))
                        RoundedRectangle(cornerRadius:4).fill(items[(index+2)%items.count].accent.opacity(0.19))
                            .frame(width:w,height:9)
                    }
                }
            }
        }
        .frame(height:108+y/2)
        .padding(9).surface()
        .overlay {
            if style.flag("frame") {
                RoundedRectangle(cornerRadius:19,style:.continuous).strokeBorder(Color.secondary.opacity(0.27),lineWidth:0.8)
            }
        }
        .accessibilityElement(children:.combine).accessibilityLabel("课表格子预览")
    }
}

private struct SpacingControl: View {
    @EnvironmentObject var app:Campus
    @State private var number:Double
    @State private var editing=false
    let data:Entry
    init(data:Entry){
        self.data=data
        _number=State(initialValue:Double(data.int("value")))
    }
    var body:some View {
        HStack(spacing:10) {
            Label(data["title"],systemImage:data.icon)
                .font(.subheadline.weight(.medium)).frame(minWidth:90,alignment:.leading)
            Slider(value:$number,in:Double(data.int("min"))...Double(data.int("max")),step:1) { dragging in
                editing=dragging
                if !dragging && Int(number) != data.int("value") { app.tap(data["action"]+String(Int(number))) }
            }
            .accessibilityLabel(data["title"])
            .accessibilityAdjustableAction { direction in
                let n=Int(number)+(direction == .increment ? 1:-1)
                app.tap(data["action"]+String(max(data.int("min"),min(data.int("max"),n))))
            }
            Text("\(Int(number))").font(.subheadline.monospacedDigit()).frame(width:26)
        }.frame(minHeight:44).padding(.horizontal,6)
        .onChange(of:data["value"]) { _ in if !editing { number=Double(data.int("value")) } }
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

private struct QueryMenus:View {
    @EnvironmentObject var app:Campus
    let fields:[Entry]
    var body:some View {
        QueryMenuLayout {
            ForEach(fields.indices,id:\.self) { index in
                menu(fields[index])
            }
        }
    }
    private func menu(_ field:Entry)->some View {
        let options=field.items("choices")
        let value=options.first(where:{ $0.flag("on") })?["title"] ?? field["value"]
        return Menu {
            ForEach(options.indices,id:\.self) { index in
                let option=options[index]
                Button {
                    if !option.flag("on") { app.input(field,option["value"]) }
                } label: {
                    Label(option["title"],systemImage:option.flag("on") ? "checkmark":option.icon)
                }
            }
        } label: {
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
            .contentShape(Rectangle())
        }
        .menuIndicator(.hidden).buttonStyle(.plain).glassCard(16)
        .accessibilityLabel(field["title"]).accessibilityValue(value)
    }
}

private struct CompactMenus: View {
    @EnvironmentObject var app: Campus
    @Environment(\.dynamicTypeSize) private var textSize
    let data: Entry
    var body: some View {
        let fields = data.items("choices")
        let count = textSize.isAccessibilitySize ? 1:max(1,fields.count)
        LazyVGrid(columns:Array(repeating:GridItem(.flexible(minimum:1),spacing:8),count:count),spacing:8) {
            ForEach(fields.indices,id:\.self) { index in
                control(fields[index])
            }
        }
    }
    private func control(_ field:Entry) -> some View {
        let choices = field.items("choices")
        let selected = choices.first(where: { $0.flag("on") })?["title"] ?? field["value"]
        return Menu {
            ForEach(choices.indices,id:\.self) { i in
                let option = choices[i]
                Button {
                    if option["action"].isEmpty { app.input(field,option["value"]) }
                    else { app.tap(option["action"]) }
                } label: {
                    Label(option["title"],systemImage:option.flag("on") ? "checkmark":option.icon)
                }
            }
        } label: {
            VStack(spacing:4) {
                Label(field["title"],systemImage:field.icon).font(.caption).foregroundStyle(.secondary)
                Text(selected).font(.footnote.weight(.semibold)).foregroundStyle(.primary)
            }.frame(maxWidth:.infinity,minHeight:42).lineLimit(1).minimumScaleFactor(0.68)
        }
        .actionMaterial().buttonBorderShape(.roundedRectangle(radius:17))
        .accessibilityLabel(field["title"]+"，"+selected)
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
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain).glassCard(17)
        .accessibilityLabel(item["title"]).accessibilityValue(item["value"])
    }
}

private struct Marks: View {
    @EnvironmentObject var app: Campus
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.accessibilityReduceMotion) private var reduced
    let grades:[Entry]
    var body: some View {
        let layout = typeSize.isAccessibilitySize ? GridItem(.flexible(),spacing:10):GridItem(.adaptive(minimum:138,maximum:248),spacing:10)
        LazyVGrid(columns:[layout],spacing:10) {
            ForEach(grades.indices,id:\.self) { i in
                if grades[i].flag("placeholder") { placeholder }
                else { card(grades[i]) }
            }
        }
        .animation(reduced ? nil:.easeOut(duration:0.18),value:grades.first?.flag("placeholder"))
    }
    private var placeholder: some View {
        VStack(alignment:.leading,spacing:9) {
            RoundedRectangle(cornerRadius:6).frame(width:46,height:24)
            RoundedRectangle(cornerRadius:5).frame(height:13).padding(.trailing,9)
            RoundedRectangle(cornerRadius:5).frame(height:13).padding(.trailing,38)
            RoundedRectangle(cornerRadius:5).frame(height:11).padding(.trailing,20).opacity(0.75)
            Capsule().frame(height:16).padding(.trailing,34).opacity(0.75)
        }
        .foregroundStyle(Color.secondary.opacity(0.21))
        .frame(maxWidth:.infinity,minHeight:123,alignment:.leading)
        .padding(13).glassCard(22).accessibilityHidden(true).allowsHitTesting(false)
    }
    private func card(_ item:Entry) -> some View {
        let credit=item["credit"], point=item["point"]
        let details=[credit.isEmpty ? "":credit+" 学分",point.isEmpty ? "":"绩点 "+point]
            .filter { !$0.isEmpty }.joined(separator:"   ")
        let selected=item.flag("on")
        return ZStack(alignment:.topTrailing) {
            if item.flag("preview") {
                caption(item,details).accessibilityElement(children:.combine)
            } else {
                Button { app.tap(item["action"]) } label: {
                    caption(item,details)
                }.buttonStyle(.plain).accessibilityHint("查看分项得分")
            }
            if item.flag("selectable") && item.raw["id"] != nil {
                Button { app.input(item,selected ? "0":"1") } label: {
                    Image(systemName:selected ? "checkmark.circle.fill":"circle")
                        .font(.title2).frame(width:44,height:44).contentShape(Circle())
                }.buttonStyle(.plain).foregroundStyle(Color.accentColor)
                    .accessibilityLabel("绩点试算计入"+item["title"])
                    .accessibilityValue(selected ? "是":"否")
                    .accessibilityAddTraits(selected ? .isSelected:[])
            }
        }.padding(13).glassCard(22)
    }
    private func caption(_ item:Entry,_ details:String) -> some View {
        VStack(alignment:.leading,spacing:5) {
            Text(item["value"]).font(.system(.title2,design:.rounded,weight:.bold))
                .foregroundStyle(item.signal ?? .primary).monospacedDigit()
                .lineLimit(2).minimumScaleFactor(0.78)
                .padding(.trailing,item.flag("selectable") ? 44:0)
                .frame(maxWidth:.infinity,minHeight:item.flag("selectable") ? 44:28,alignment:.leading)
            Text(item["title"]).font(.subheadline.weight(.semibold))
                .lineLimit(2,reservesSpace:true).multilineTextAlignment(.leading)
            if !item["flag"].isEmpty && item["flag"] != item["value"] {
                Text(item["flag"]).font(.caption.bold()).foregroundStyle(item.signal ?? .secondary).lineLimit(1)
            }
            if !item["attribute"].isEmpty {
                Text(item["attribute"]).font(.caption.weight(.medium)).foregroundStyle(.indigo)
                    .fixedSize(horizontal:false,vertical:true)
            }
            if !details.isEmpty {
                Text(details).font(.caption).monospacedDigit().foregroundStyle(.secondary)
            }
            if !item["creditPoint"].isEmpty {
                Text("学分绩点 "+item["creditPoint"]).font(.caption).monospacedDigit()
                    .foregroundStyle(.secondary)
            }
            if item.flag("preview") {
                Label("正在核对",systemImage:"hourglass").font(.caption.weight(.medium))
                    .foregroundStyle(.secondary).padding(.top,4)
            } else {
                Label("分项得分",systemImage:"chart.bar").font(.caption.weight(.medium))
                    .foregroundStyle(.blue).padding(.top,4)
            }
        }.multilineTextAlignment(.leading).frame(maxWidth:.infinity,alignment:.leading).contentShape(Rectangle())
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
        .padding(.horizontal,14).padding(.vertical,9).surface(18)
    }
}

private struct Availability: View {
    @EnvironmentObject var app: Campus
    @Environment(\.accessibilityReduceMotion) private var reduced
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
            }.lineLimit(1).minimumScaleFactor(0.72).frame(width:43)
            periods(cells,active:active)
            Text(day["count"]).font(.subheadline.monospacedDigit().bold())
                .foregroundStyle(Color.primary).lineLimit(1).minimumScaleFactor(0.65).frame(width:23)
        }
        .frame(minHeight:44).padding(.horizontal,6).contentShape(Rectangle())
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
            HStack(spacing:8) {
                Text("节次").frame(width:43)
                HStack(spacing:3) {
                    ForEach(1...11,id:\.self) { index in
                        Text(String(index)).minimumScaleFactor(0.6).lineLimit(1)
                            .frame(maxWidth:.infinity).padding(.leading,index==5 || index==9 ? 4:0)
                    }
                }
                Text("空").frame(width:23)
            }.font(.caption2.monospacedDigit()).foregroundStyle(.secondary).padding(.horizontal,6)
            VStack(spacing:2) {
                ForEach(days.indices,id:\.self) { i in
                    dayButton(days[i])
                }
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
    @Environment(\.accessibilityReduceMotion) var reduced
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
    let image: UIImage
    final class ZoomView: UIScrollView, UIScrollViewDelegate {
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
            if zoomScale>1.05 { setZoomScale(1,animated:true);return }
            let point=sender.location(in:picture)
            let w=bounds.width/2.7,h=bounds.height/2.7
            zoom(to:CGRect(x:point.x-w/2,y:point.y-h/2,width:w,height:h),animated:true)
        }
    }
    func makeUIView(context:Context) -> ZoomView { ZoomView(image) }
    func updateUIView(_ view:ZoomView,context:Context) {}
}

private struct WeekImagePreview: View {
    let row: Entry
    @State private var image: UIImage?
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
                                .background(.regularMaterial,in:Circle()).padding(10)
                        }
                }.buttonStyle(.plain).accessibilityLabel("放大"+row["title"])
                .fullScreenCover(isPresented:$open) {
                    NavigationStack {
                        PreviewScroll(image:image)
                            .navigationTitle(row["title"]).navigationBarTitleDisplayMode(.inline)
                            .toolbar { ToolbarItem(placement:.confirmationAction) { Button("完成") { open=false } } }
                    }
                }
            } else {
                ProgressView("生成课表预览").frame(maxWidth:.infinity,minHeight:180)
            }
        }
        .onAppear {
            guard image==nil,row["png"].utf8.count<=810000,let bytes=Data(base64Encoded:row["png"]) else { return }
            image=UIImage(data:bytes)
        }
    }
}

// The header owns its credit bar. Disclosing a course never changes the
// identity of a neighbour, even with duplicate course names in different plans.
private struct CreditRow: View {
    @EnvironmentObject var app: Campus
    @Environment(\.accessibilityReduceMotion) private var reduced
    @Environment(\.dynamicTypeSize) private var textSize
    @State private var visible=false
    let item:Entry
    private var tint:Color { item.signal ?? .secondary }
    private var course:Bool { item.flag("course") }
    private var open:Bool { item.flag("open") }
    var body:some View {
        if course {
            content.padding(12)
                .background(tint.opacity(0.065),in:RoundedRectangle(cornerRadius:16,style:.continuous))
                .accessibilityElement(children:.combine)
                .opacity(visible || reduced ? 1:0.42)
                .onAppear {
                    if !visible { withAnimation(reduced ? nil:.easeOut(duration:0.16)) { visible=true } }
                }
        } else if item["action"].isEmpty {
            content.padding(15).surface(20).accessibilityElement(children:.combine)
        } else {
            Button { app.tap(item["action"]) } label: {
                content.padding(15).contentShape(Rectangle())
            }
            .buttonStyle(.plain).glassCard(20)
            .accessibilityValue(open ? "已展开":"已收起")
            .accessibilityHint(open ? "收起课程明细":"展开课程明细")
        }
    }
    private var content:some View {
        VStack(alignment:.leading,spacing:9) {
            HStack(alignment:.firstTextBaseline,spacing:8) {
                Image(systemName:item.icon).font(.body.weight(.medium))
                    .foregroundStyle(course ? tint:Color.accentColor).accessibilityHidden(true)
                Text(item["title"]).font(course ? .subheadline.weight(.semibold):.headline)
                    .foregroundStyle(.primary).multilineTextAlignment(.leading)
                    .frame(maxWidth:.infinity,alignment:.leading)
                    .fixedSize(horizontal:false,vertical:true)
                if !item["value"].isEmpty {
                    Text(item["value"]).font(.caption.weight(.semibold)).foregroundStyle(tint)
                        .multilineTextAlignment(.center).fixedSize(horizontal:false,vertical:true)
                        .padding(.horizontal,8).padding(.vertical,5)
                        .background(tint.opacity(0.1),in:Capsule())
                }
            }
            if !item["sub"].isEmpty || !item["action"].isEmpty {
                HStack(spacing:6) {
                    Text(item["sub"]).font(.footnote).foregroundStyle(.secondary)
                        .multilineTextAlignment(.leading).lineSpacing(2)
                        .fixedSize(horizontal:false,vertical:true)
                        .frame(maxWidth:.infinity,alignment:.leading)
                    if !item["action"].isEmpty {
                        HStack(spacing:4) {
                            Text(open ? "收起":"明细")
                            Image(systemName:"chevron.down")
                                .rotationEffect(.degrees(open ? 180:0))
                                .animation(reduced ? nil:.easeOut(duration:0.18),value:open)
                        }
                        .font(.caption.weight(.semibold)).foregroundStyle(Color.accentColor)
                        .accessibilityHidden(true)
                    }
                }
            }
            if item.number("progress")>=0 {
                ProgressView(value:min(1,item.number("progress"))).tint(.teal)
                    .progressViewStyle(.linear).accessibilityHidden(true)
            }
            if !item.items("choices").isEmpty { credits }
        }.frame(maxWidth:.infinity,alignment:.leading)
    }
    private var credits:some View {
        let values=item.items("choices")
        let layout:AnyLayout=textSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment:.leading,spacing:8)):AnyLayout(HStackLayout(spacing:6))
        return layout {
            ForEach(values.indices,id:\.self) { i in
                let value=values[i]
                VStack(spacing:4) {
                    Label(value["title"],systemImage:value.icon).font(.caption)
                    Text(value["value"]).font(.system(.headline,design:.rounded))
                        .monospacedDigit().minimumScaleFactor(0.8)
                }
                .foregroundStyle(value.signal ?? Color.primary)
                .frame(maxWidth:.infinity)
                .accessibilityElement(children:.ignore)
                .accessibilityLabel(value["title"]+value["value"]+" 学分")
            }
        }
    }
}

private struct ListRows: View {
    let rows: [Entry]
    private var cells:[Entry] {
        var merged:[Entry]=[], marks:[[String:Any]]=[]
        for row in rows {
            if row["type"]=="grade" { marks.append(row.raw);continue }
            if !marks.isEmpty { merged.append(Entry(["type":"grades","choices":marks] as [String:Any]));marks=[] }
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
                case "grades":Marks(grades:row.items("choices"))
                case "part":GradePart(item:row)
                case "stats" where row.flag("emphasis"):GradeOverview(data:row)
                case "actions":ActionRow(entries:row.items("choices"))
                case "inline":SmallAction(item:row)
                case "filters":
                    if row.flag("queryTools") { QueryMenus(fields:row.items("choices")) }
                    else { CompactMenus(data:row) }
                case "styleSwitch":SettingSwitch(row:row)
                case "slider":SpacingControl(data:row).id(row["action"])
                case "preview":StylePreview(data:row)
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
    let entries:[Entry]
    var body:some View {
        let single = entries.count == 1
        let columns = Array(repeating:GridItem(.flexible(minimum:1),spacing:10),count:min(2,max(1,entries.count)))
        LazyVGrid(columns:columns,spacing:9) {
            ForEach(entries.indices,id:\.self) { index in
                let entry=entries[index]
                let action=entry["action"]
                let cancel=action=="cancelDelete" || (action=="close" && entry["title"]=="取消")
                let danger=entry["type"]=="danger" || action.hasPrefix("remove:")
                let role:ButtonRole? = cancel ? .cancel:danger ? .destructive:nil
                Button(role:role) { app.tap(action) } label: {
                    Group {
                        if cancel { Text("取消") }
                        else { Label(entry["title"],systemImage:entry.icon) }
                    }
                    .font(.body.weight(.semibold)).lineLimit(2).minimumScaleFactor(0.8)
                    .frame(minWidth:single ? 106:0,maxWidth:single ? nil:.infinity,minHeight:34)
                    .contentShape(Rectangle())
                }
                .actionMaterial(prominent:!danger && entry["type"]=="primary")
                .accessibilityLabel(entry["title"])
            }
        }
        .frame(maxWidth:520).frame(maxWidth:.infinity)
    }
}

private struct LineItem: View {
    @EnvironmentObject var app: Campus
    let item: Entry
    var action: String { item["action"] }
    var kind: String { item["type"] }
    var body: some View {
        if kind=="primary" || kind=="danger" {
            ActionRow(entries:[item])
        } else {
            if action.isEmpty { inner.padding(.horizontal,15).padding(.vertical,12).surface(16) }
            else {
                HStack(spacing:6) {
                    Button { app.tap(action) } label: {
                        inner.padding(.horizontal,4).padding(.vertical,6)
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
                        .symbolRenderingMode(.hierarchical).foregroundStyle(item.accent)
                        .frame(width:33,height:33)
                        .background(item.accent.opacity(0.11),in:RoundedRectangle(cornerRadius:10))
                        .accessibilityHidden(true)
                }
                Caption(title:item["title"],sub:item["sub"],size:kind=="metric" ? 17:15.5)
                if !item["value"].isEmpty {
                    Text(item["value"]).font(.system(size:kind=="item" ? 13:19,weight:.semibold,design:.rounded))
                        .lineLimit(2).minimumScaleFactor(0.80).foregroundStyle(item.signal ?? .blue)
                        .multilineTextAlignment(.trailing).layoutPriority(0.3)
                        .padding(.horizontal,item.signal == nil ? 0:7).padding(.vertical,item.signal == nil ? 0:4)
                        .background((item.signal ?? .clear).opacity(0.1),in:Capsule())
                }
                if !action.isEmpty {
                    Image(systemName:action.hasPrefix("nativeExpand:") ? (item.flag("open") ? "chevron.up":"chevron.down"):"chevron.right")
                        .font(.caption.bold()).foregroundStyle(.tertiary).accessibilityHidden(true)
                }
            }.frame(maxWidth:.infinity,minHeight:24)
        }.contentShape(Rectangle())
    }
}

private struct Options: View {
    @Environment(\.accessibilityReduceMotion) var reduced
    @EnvironmentObject var app: Campus
    @Environment(\.horizontalSizeClass) var size
    let data: Entry
    @Environment(\.dynamicTypeSize) var typeSize
    var kind: String { data["type"] }
    var wide: Bool { size == .regular }
    var columns: Int {
        let count=max(1,data.items("choices").count)
        if typeSize.isAccessibilitySize { return min(count,kind=="commands" || kind=="tiles" ? 1:2) }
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
        let grid = Array(repeating:GridItem(.flexible(minimum:1),spacing:margin),count:columns)
        let contents = LazyVGrid(columns:grid,spacing:margin) {
            ForEach(entries.indices,id:\.self) { i in
                let entry = entries[i]
                if kind=="stats" {
                    VStack(spacing:4) {
                        Text(entry["value"]).font(.system(size:20,weight:.bold,design:.rounded))
                            .foregroundStyle(entry.signal ?? Color.blue).minimumScaleFactor(0.74).lineLimit(1)
                        Label(entry["title"],systemImage:entry.icon).font(.caption)
                            .foregroundStyle(entry.signal ?? Color.secondary).multilineTextAlignment(.center)
                            .lineLimit(2).minimumScaleFactor(0.76)
                    }.padding(.vertical,8)
                        .accessibilityElement(children:.ignore)
                        .accessibilityLabel(entry["title"]+"，"+entry["value"])
                } else {
                    if kind=="tiles" || kind=="tools" || kind=="commands" {
                        Button { app.tap(entry["action"]) } label: { tool(entry) }
                            .buttonStyle(.plain).glassCard(kind=="tools" ? 17:22)
                    } else {
                        Button { app.tap(entry["action"]) } label: { chip(entry) }
                            .actionMaterial(prominent:entry.flag("on"))
                            .animation(reduced ? nil:.easeOut(duration:0.19),value:entry.flag("on"))
                            .accessibilityAddTraits(entry.flag("on") ? .isSelected:[])
                    }
                }
            }
        }
        if kind=="stats" { contents.padding(4).surface(20) }
        else if entries.count==1 {
            contents.frame(maxWidth:kind=="commands" ? 260:190)
                .frame(maxWidth:.infinity)
        } else { contents }
    }
    func tool(_ entry: Entry) -> some View {
        let large = kind=="tiles"
        let command = kind=="commands"
        let box = VStack(alignment:large || command ? .leading:.center,spacing:large ? 8:5) {
            Image(systemName:entry.icon)
                .font(.system(size:large ? 19:16,weight:.semibold)).foregroundStyle(entry.accent)
                .frame(width:large ? 37:32,height:large ? 37:32)
                .background(entry.accent.opacity(0.145),in:RoundedRectangle(cornerRadius:13))
            Text(entry["title"]).font(large ? .headline:command ? .subheadline.weight(.semibold):.footnote.weight(.medium))
                .lineLimit(command ? 3:2).minimumScaleFactor(0.82)
            if (large || command) && !entry["sub"].isEmpty {
                Text(entry["sub"]).font(.caption).foregroundStyle(.secondary)
                    .lineLimit(command ? 2:1).minimumScaleFactor(0.82)
            }
        }.frame(maxWidth:.infinity,alignment:large || command ? .leading:.center)
            .multilineTextAlignment(large || command ? .leading:.center)
        return Group {
            if large || command { box.padding(large ? 13:10) }
            else { box.padding(.vertical,10).padding(.horizontal,3) }
        }.contentShape(Rectangle())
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
                    Text(entry["title"]).font(.caption.weight(.medium))
                        .lineLimit(2).minimumScaleFactor(0.72)
                }
            }
        }.frame(maxWidth:.infinity,minHeight:38)
    }
}

// Preserve the field IDs assigned by the local engine. Only move the visual
// controls, so switching between a course and an event keeps both drafts.
private struct PanelLayout {
    var rows:[Entry]
    var actions:[Entry] = []
    let arrangement:Bool
    var hasDismissButton:Bool {
        rows.contains { row in
            ["actions","tools","strip"].contains(row["type"]) &&
            row.items("choices").contains { ["close","cancelDelete"].contains($0["action"]) }
        }
    }
    init(_ panel:Entry) {
        rows=panel.items("rows")
        arrangement=panel["key"].hasPrefix("arrangement|")
        if panel.flag("back") {
            rows.removeAll { $0["action"]=="partsBack" && $0["title"].isEmpty }
        }
        if panel["key"].hasPrefix("outline|"),
           let index=rows.firstIndex(where:{ $0["input"]=="search" }) {
            rows[index].raw["submitAction"]="outlineResults"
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
}

private struct FormPanel: View {
    @Environment(\.accessibilityReduceMotion) var reduced
    @EnvironmentObject var app: Campus
    var body: some View {
        let data = app.scene.group("modal")
        let panel = PanelLayout(data)
        // Query controls animate locally. A result count, disclosure or filter
        // must not animate the entire sheet or displace the current editor.
        let layout = data.flag("query") ? ["query"] : panel.rows.map { $0["type"] }
        NavigationStack {
            ScrollView {
                ListRows(rows:panel.rows)
                    .frame(maxWidth:panel.arrangement ? 570:790)
                    .frame(maxWidth:.infinity)
                    .padding(.horizontal,16).padding(.top,12).padding(.bottom,28)
                    .transition(reduced ? .identity:.asymmetric(insertion:.opacity.combined(with:.offset(x:14,y:5)),removal:.opacity))
            }
            .id(data["key"])
            .safeAreaInset(edge:.bottom,spacing:0) {
                if !panel.actions.isEmpty {
                    ActionRow(entries:panel.actions)
                        .padding(.horizontal,16).padding(.vertical,10)
                        .background(.bar)
                }
            }
            .animation(reduced ? nil:.easeInOut(duration:0.25),value:data["key"])
            .animation(reduced ? nil:.easeInOut(duration:0.21),value:layout)
            .scrollDismissesKeyboard(.interactively)
            .clipped()
            .navigationTitle(data["title"])
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if data.flag("back") {
                    ToolbarItem(placement:.cancellationAction) {
                        Button { app.back() } label: { Label("返回",systemImage:"chevron.backward") }
                    }
                }
                if !panel.hasDismissButton {
                    ToolbarItem(placement:.confirmationAction) {
                        Button { app.tap("close") } label: { Label("关闭",systemImage:"xmark") }
                            .accessibilityLabel("关闭")
                    }
                }
            }
        }
        .overlay(alignment:.top) { Announcement() }
        .accessibilityAction(.escape) { app.back() }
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
            .padding(.horizontal,12).frame(minHeight:46).surface(16)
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
                let selected = Binding<String>(get:{ data["value"] },set:{ app.input(data,$0) })
                Picker(selection:selected) {
                    ForEach(opts.indices,id:\.self) { i in
                        Label(opts[i]["title"],systemImage:opts[i].icon).tag(opts[i]["value"])
                    }
                } label: {
                    Label(name.isEmpty ? "选择":name,systemImage:data.icon)
                }.pickerStyle(.menu).controlSize(.large).actionMaterial()
                .frame(minHeight:44)
                .accessibilityLabel(name)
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
                HStack(alignment:.firstTextBaseline) {
                    if kind=="search" { Image(systemName:"magnifyingglass").foregroundStyle(.secondary) }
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
                    if kind=="search" && !text.isEmpty {
                        Button { binding.wrappedValue = "" } label: {
                            Image(systemName:"xmark.circle.fill").foregroundStyle(.secondary)
                        }
                    }
                }.padding(14).surface(15)
            }
        }.padding(.vertical,3)
    }
}
