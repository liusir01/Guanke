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
    var icon: String {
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
        default: return "bell"
        }
    }
}

@MainActor final class Campus: ObservableObject {
    @Published var scene = Entry()
    @Published var toast = ""
    @Published var picking = false
    var handler: (String) -> Void
    var dismissTask: DispatchWorkItem?
    init(handler: @escaping (String) -> Void) { self.handler = handler }
    func dispatch(_ action: String, _ key: String, _ value: String = "") {
        guard let bytes = try? JSONSerialization.data(withJSONObject:[action,key,value]),
              let command = String(data:bytes,encoding:.utf8) else { return }
        handler(command)
    }
    func tap(_ key: String) {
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
        campus.scene = next
        campus.show(next["toast"])
    }
    @objc public var followsSystem: Bool { campus.scene["theme"] == "auto" }
    @objc public var prefersNight: Bool { campus.scene.flag("dark") }
    @objc public var ready: Bool { !campus.scene.empty && !campus.scene.flag("fault") }
    #if targetEnvironment(simulator)
    @objc public var currentTab: String { campus.scene["tab"] }
    @objc public var weekNumber: Int {
        let wk = campus.scene.group("week")
        let b = wk.items("boards")
        guard b.count == 3, let times = wk.raw["times"] as? [[String]], times.count == 11,
              times.allSatisfy({ $0.count == 2 && $0.allSatisfy({ $0.count == 5 }) }) else { return 0 }
        return b[1].int("week")
    }
    @objc public var toolsAvailable: Bool {
        let actions = campus.scene.items("rows").flatMap { $0.items("choices") }.map { $0["action"] }
        return actions.contains("study:grade") && actions.contains("study:classroom")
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
    @objc public func smoke(_ key: String) { campus.tap(key) }
    #endif
}

private struct Press: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) var quiet
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .contentShape(Rectangle())
            .scaleEffect(configuration.isPressed && !quiet ? 0.964 : 1)
            .opacity(configuration.isPressed ? 0.84 : 1)
            .animation(quiet ? nil : .spring(response:0.28,dampingFraction:0.72),value:configuration.isPressed)
    }
}
private extension View {
    @ViewBuilder func bubble() -> some View {
        if #available(iOS 26.0, *) {
            self.glassEffect(.regular.interactive(),in:.capsule)
        } else {
            self.background(.regularMaterial,in:Capsule())
        }
    }
    @ViewBuilder func panelGlass() -> some View {
        if #available(iOS 26.0, *) {
            self.glassEffect(.regular,in:.rect(cornerRadius:30))
        } else {
            self.background(.regularMaterial,in:RoundedRectangle(cornerRadius:30,style:.continuous))
        }
    }
    func surface(_ radius: CGFloat = 19) -> some View {
        self.background(Color(uiColor:.secondarySystemGroupedBackground).opacity(0.82),
                        in:RoundedRectangle(cornerRadius:radius,style:.continuous))
            .overlay(RoundedRectangle(cornerRadius:radius,style:.continuous)
                .strokeBorder(.white.opacity(0.23),lineWidth:0.65))
    }
}

private struct Home: View {
    @EnvironmentObject var app: Campus
    @Environment(\.accessibilityReduceMotion) var quiet
    @Environment(\.colorScheme) var scheme
    var body: some View {
        let data = app.scene
        let panel = data.group("modal")
        let dark = scheme == .dark
        let tint: [Color] = dark ?
          [Color(red:0.055,green:0.12,blue:0.21),Color(red:0.10,green:0.09,blue:0.19),Color(red:0.045,green:0.15,blue:0.20)] :
          [Color(red:0.934,green:0.961,blue:1),Color(red:0.970,green:0.978,blue:0.998),Color(red:0.942,green:0.971,blue:0.989)]
        ZStack {
            LinearGradient(colors:tint,startPoint:.topLeading,endPoint:.bottomTrailing).ignoresSafeArea()
            if !data.empty {
                Landing(screen:data)
                    .frame(maxWidth:1460)
                    .id(data["tab"])
                    .transition(.opacity.combined(with:.scale(scale:0.979)))
                    .allowsHitTesting(panel.empty)
                    .accessibilityHidden(!panel.empty)
            }
            if !panel.empty {
                Color.black.opacity(dark ? 0.40 : 0.22).ignoresSafeArea()
                    .onTapGesture { if !panel.flag("form") { app.back() } }
                    .transition(.opacity).zIndex(2)
                FormPanel(data:panel)
                    .id(panel["key"])
                    .transition(.asymmetric(
                        insertion:.move(edge:.bottom).combined(with:.opacity),
                        removal:.scale(scale:0.97,anchor:.bottom).combined(with:.opacity)))
                    .zIndex(3)
            }
            if !app.toast.isEmpty {
                Text(app.toast)
                    .font(.subheadline.weight(.medium)).multilineTextAlignment(.center)
                    .foregroundStyle(.white).padding(.vertical,13).padding(.horizontal,20)
                    .background(.black.opacity(0.84),in:Capsule()).padding(.horizontal,20)
                    .frame(maxWidth:500,maxHeight:.infinity,alignment:.bottom).padding(.bottom,94)
                    .transition(.move(edge:.bottom).combined(with:.opacity)).zIndex(4)
                    .allowsHitTesting(false)
            }
        }
        .fileImporter(isPresented:$app.picking,allowedContentTypes:[UTType.json,UTType.spreadsheet,
            UTType(filenameExtension:"xls") ?? .data,UTType(filenameExtension:"xlsx") ?? .data]) { result in
            if case let .success(url) = result { app.restore(url) }
        }
        .buttonStyle(Press())
        .animation(quiet ? nil : .spring(response:0.35,dampingFraction:0.86),value:data["tab"])
        .animation(quiet ? nil : .spring(response:0.40,dampingFraction:0.88),value:panel["key"])
        .animation(quiet ? nil : .easeOut(duration:0.25),value:app.toast)
    }
}

private struct Landing: View {
    @EnvironmentObject var app: Campus
    @Environment(\.horizontalSizeClass) var size
    let screen: Entry
    var week: Entry { screen.group("week") }
    var body: some View {
        let wk = week
        let boards = wk.items("boards")
        GeometryReader { geo in
            let large = size == .regular && geo.size.width >= 690
            let landscape = large && geo.size.width >= 975 && geo.size.height >= 515 && geo.size.width>geo.size.height
            let split = landscape && boards.count==3 && !wk.flag("daily")
            let margin: CGFloat = large ? 20 : 8
            let paneWidth = min(max(280,geo.size.width*0.255),375)
            VStack(spacing:landscape ? 12:large ? 10:4) {
                TopBar(data:screen,landscape:landscape)
                    .padding(.horizontal,large ? 26:15).padding(.top,landscape ? 9:large ? 12:2)
                HStack(alignment:.top,spacing:17) {
                    ScrollView(showsIndicators:false) {
                        VStack(spacing:large ? 11:7) {
                            if !wk.empty {
                                WeekBanner(week:wk,split:split)
                                SwipeWeek(week:wk,split:split,availableHeight:geo.size.height)
                            }
                            ListRows(rows:screen.items("rows"))
                        }.padding(.top,3).padding(.bottom,landscape ? 22:wk.empty ? 104:18)
                    }
                    .frame(maxWidth:wk.empty && large ? 830:.infinity)
                    .padding(.bottom,landscape || wk.empty ? 0:77)
                    if split {
                        DayInspector(board:boards[1],term:wk["term"],demo:wk.flag("demo"))
                            .frame(width:paneWidth).padding(.top,3)
                            .transition(.move(edge:.trailing).combined(with:.opacity))
                    }
                }
                .padding(.horizontal,wk.empty ? max(15,margin) : margin)
                .frame(maxWidth:.infinity)
            }
        }
    }
}

private struct DayInspector: View {
    @EnvironmentObject var app: Campus
    let board: Entry
    let term: String
    let demo: Bool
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
                    Button { app.tap("newEvent") } label: {
                        Image(systemName:"plus").font(.headline).frame(width:44,height:44)
                    }.bubble().accessibilityLabel("添加日程")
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
                Text("当日安排 · \(items.count)").font(.subheadline.weight(.semibold)).foregroundStyle(.secondary)
                if items.isEmpty {
                    Label("这一天没有安排",systemImage:"sun.max").font(.subheadline).padding(.vertical,18)
                } else {
                    ForEach(items.indices,id:\.self) { i in
                        let item = items[i]
                        Button { app.tap(item["action"]) } label: {
                            HStack(alignment:.top,spacing:12) {
                                RoundedRectangle(cornerRadius:3).fill(item.accent).frame(width:4)
                                VStack(alignment:.leading,spacing:6) {
                                    Text(item["sub"]).font(.system(size:15,weight:.bold,design:.rounded))
                                        .foregroundStyle(.primary).monospacedDigit()
                                    Text(item["title"]).font(.headline).multilineTextAlignment(.leading)
                                    if !item["place"].isEmpty {
                                        Label(item["place"],systemImage:"mappin").font(.subheadline)
                                    }
                                    if !item["teacher"].isEmpty {
                                        Text(item["teacher"]).font(.caption).foregroundStyle(.secondary)
                                    }
                                }.frame(maxWidth:.infinity,alignment:.leading)
                            }.padding(14).background(item.accent.opacity(0.085),in:RoundedRectangle(cornerRadius:19))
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
                }
                Button { app.tap("study:classroom") } label: {
                    Label("找空闲教室",systemImage:"building.2")
                        .font(.subheadline.bold()).foregroundStyle(.blue)
                        .frame(maxWidth:.infinity,minHeight:46)
                }.bubble()
                if demo {
                    Button { app.tap("syncMain") } label: {
                        Text("登录教务").font(.subheadline.bold()).foregroundStyle(.white)
                            .frame(maxWidth:.infinity,minHeight:44)
                            .background(Color(red:0.09,green:0.38,blue:0.82),in:Capsule())
                    }
                }
            }.padding(18).surface(25)
            VStack(alignment:.leading,spacing:16) {
                Text("本周课量").font(.headline)
                CourseLoad(counts:board.raw["load"] as? [Int] ?? [],compact:false)
            }.padding(18).surface(25).padding(.top,6).padding(.bottom,18)
        }
        .id(board["action"])
    }
}

private struct TopBar: View {
    @EnvironmentObject var app: Campus
    let data: Entry
    let landscape: Bool
    @Environment(\.horizontalSizeClass) var size
    var body: some View {
        let wk = data.group("week")
        let tab = data["tab"]
        HStack(spacing:7) {
            if !wk.empty {
                Button { app.tap("weeks") } label: {
                    HStack(spacing:landscape ? 12:7) {
                        if size == .regular || !wk.flag("canToday") {
                            Image(systemName:"calendar").font(.system(size:landscape ? 21:16,weight:.medium))
                                .foregroundStyle(.blue).frame(width:landscape ? 43:31,height:landscape ? 43:33).bubble()
                        }
                        VStack(alignment:.leading,spacing:2) {
                            Text(data["title"]).font(.system(size:landscape ? 23:20,weight:.bold,design:.rounded))
                            Text(data["sub"]).font(.system(size:12)).foregroundStyle(.primary.opacity(0.70)).monospacedDigit()
                        }.lineLimit(1).minimumScaleFactor(0.69)
                    }.accessibilityElement(children:.ignore).accessibilityLabel("选择教学周，当前"+data["title"])
                }.frame(maxWidth:.infinity,alignment:.leading)
                if wk.flag("canToday") {
                    Button("今") { app.tap("today") }.font(.subheadline.bold())
                        .frame(width:39,height:40).bubble().accessibilityLabel("回到今天")
                }
                Picker("课表视图",selection:Binding(get:{ wk.flag("daily") },set:{ app.tap($0 ? "view:day" : "view:week") })) {
                    Text("周").tag(false)
                    Text("日").tag(true)
                }.pickerStyle(.segmented).frame(width:80)
                Button { app.tap("syncMain") } label: {
                    HStack(spacing:4) {
                        if wk.flag("busy") { ProgressView().controlSize(.small) }
                        else { Image(systemName:"arrow.triangle.2.circlepath").font(.system(size:13,weight:.semibold)) }
                        Text("同步").font(.system(size:14,weight:.semibold))
                    }.foregroundStyle(.blue).frame(height:40).padding(.horizontal,10)
                }.bubble().accessibilityLabel(wk.flag("busy") ? "查看同步进度" : "手动同步课表和调停课")
                Button { app.tap("tableMenu") } label: {
                    Image(systemName:"ellipsis").font(.body.bold()).frame(width:40,height:40)
                }.bubble().accessibilityLabel("更多课表操作")
            } else {
                Caption(title:data["title"],sub:data["sub"],size:25)
                Spacer()
                Button { app.tap(data["action"]) } label: {
                    Text(tab=="school" ? "学校原站" : tab=="agenda" ? "＋ 添加" : "外观")
                        .font(.subheadline.bold()).foregroundStyle(.blue).padding(.horizontal,15).frame(height:42)
                }.bubble()
            }
        }.frame(minHeight:landscape ? 66:51)
    }
}

private struct WeekBanner: View {
    @EnvironmentObject var app: Campus
    let week: Entry
    let split: Bool
    var body: some View {
        let boards = week.items("boards")
        let demo = week.flag("demo")
        let busy = week.flag("busy")
        let next = week.group("next")
        if demo && !split || busy || week.flag("problem") {
            HStack {
                Caption(title:busy ? "正在同步" : demo ? "示例课表" : "查看同步状态",
                    sub:demo && !busy ? "" : week["stamp"],size:14)
                Spacer(minLength:5)
                Button { app.tap(demo ? "syncMain" : "syncPanel") } label: {
                    Text(demo && !busy ? "登录教务" : "查看")
                        .font(.subheadline.bold()).foregroundStyle(.blue)
                        .padding(.horizontal,10).frame(height:38)
                }
            }.padding(.leading,14).padding(.trailing,7).padding(.vertical,1).surface()
        }
        if !next.empty && week.flag("overview") { LineItem(item:next) }
        if boards.count == 3 && !boards[1]["change"].isEmpty {
            Button { app.tap("changes") } label: {
                HStack {
                    Image(systemName:"calendar.badge.clock")
                    Text(boards[1]["change"]).lineLimit(1)
                    Spacer()
                    Image(systemName:"chevron.right")
                }
                .font(.subheadline.weight(.medium)).padding(11)
                .background(.orange.opacity(0.16),in:RoundedRectangle(cornerRadius:16))
            }
        }
    }
}

// Keep three pages alive. Horizontal movement never asks the model to render.
private struct SwipeWeek: View {
    @EnvironmentObject var app: Campus
    @Environment(\.accessibilityReduceMotion) var quiet
    let week: Entry
    let split: Bool
    let availableHeight: CGFloat
    @State private var shift: CGFloat = 0
    @State private var settling = false
    @State private var horizontal: Bool?
    @GestureState private var tracking = false
    @Environment(\.horizontalSizeClass) private var size
    private var tall: Bool { size == .regular }
    private var step: CGFloat {
        if week.flag("short") { return tall ? 54:49 }
        if split { return min(94,max(51,(availableHeight-177)/11)) }
        let extra:CGFloat = week.flag("demo") ? 48:0
        if tall { return min(96,max(54,(availableHeight-242-extra)/11)) }
        return max(49,min(63,(availableHeight-205-extra)/11))
    }
    private var daysHeight: CGFloat { tall ? 63 : 52 }
    var body: some View {
        let boards = week.items("boards")
        let daily = week.flag("daily")
        let current = boards.count == 3 ? boards[1]["action"] : ""
        GeometryReader { geo in
            let width = geo.size.width
            ZStack(alignment:.topLeading) {
                ForEach(boards.indices,id:\.self) { i in
                    if !boards[i].empty {
                        Board(data:boards[i],times:week.raw["times"] as? [[String]] ?? [],
                              split:split,daily:daily,short:week.flag("short"),wide:tall,
                              width:width,step:step,head:daysHeight)
                            .frame(width:width,height:geo.size.height,alignment:.topLeading)
                            .offset(x:CGFloat(i-1)*width + shift)
                            .accessibilityHidden(i != 1)
                            .allowsHitTesting(i==1 && !settling)
                    }
                }
            }
            .frame(width:width,height:geo.size.height,alignment:.topLeading)
            .contentShape(Rectangle()).clipped()
            .simultaneousGesture(swipe(width,boards))
        }
        .frame(height:daysHeight+(daily ? 0 : 11*step+4))
        .onChange(of:current) { _ in reset() }
        .onChange(of:tracking) { active in
            if !active && !settling && shift != 0 { snapBack() }
            if !active { horizontal = nil }
        }
        .accessibilityAction(named: Text(daily ? "前一天" : "上一周")) {
            if boards.count == 3 { app.tap(boards[0]["action"]) }
        }
        .accessibilityAction(named: Text(daily ? "后一天" : "下一周")) {
            if boards.count == 3 { app.tap(boards[2]["action"]) }
        }
    }
    func reset() {
        var t = Transaction(animation:nil)
        t.disablesAnimations = true
        withTransaction(t) { shift = 0; settling = false; horizontal = nil }
    }
    func snapBack() {
        withAnimation(quiet ? nil : .spring(response:0.28,dampingFraction:0.80)) { shift = 0 }
    }
    func swipe(_ width: CGFloat, _ boards: [Entry]) -> some Gesture {
        DragGesture(minimumDistance:13)
            .updating($tracking) { _,state,_ in state = true }
            .onChanged { value in
                guard !settling, boards.count == 3, width > 1 else { return }
                let dx = value.translation.width
                if horizontal == nil { horizontal = abs(dx) > 1.14*abs(value.translation.height) }
                guard horizontal == true else { return }
                let gain: CGFloat = boards[dx<0 ? 2:0].empty ? 0.2 : 1
                shift = min(width,max(-width,dx*gain))
            }
            .onEnded { value in
                guard !settling, boards.count==3, horizontal==true else { return }
                horizontal = nil
                let dx = value.translation.width
                let predicted = value.predictedEndTranslation.width
                let target = dx<0 ? 2:0
                let action = boards[target]["action"]
                guard !action.isEmpty, abs(dx)>width*0.23 || (abs(predicted)>width*0.42 && dx*predicted>0)
                else { snapBack(); return }
                settling = true
                let duration = quiet ? 0.0 : min(0.22,max(0.12,0.27*(1-Double(abs(shift)/width))))
                withAnimation(quiet ? nil : .timingCurve(0.18,0.77,0.28,1,duration:duration)) {
                    shift = dx < 0 ? -width : width
                }
                DispatchQueue.main.asyncAfter(deadline:.now()+duration) {
                    guard settling else { return }
                    app.tap(action)
                    DispatchQueue.main.asyncAfter(deadline:.now()+1) {
                        if settling { reset() }
                    }
                }
            }
    }
}

private struct Board: View {
    @EnvironmentObject var app: Campus
    let data: Entry
    let times: [[String]]
    let split, daily, short, wide: Bool
    let width, step, head: CGFloat
    var side: CGFloat { wide ? 52 : 39 }
    var cell: CGFloat { max(1,(width-side-3)/CGFloat(max(1,data.int("cols")))) }
    var body: some View {
        let days = data.items("days")
        let cards = data.items("courses")
        ZStack(alignment:.topLeading) {
            Text(data["month"])
                .font(.system(size:wide ? 13:11,weight:.semibold,design:.rounded)).foregroundStyle(.secondary)
                .frame(width:side,height:head)
            ForEach(days.indices,id:\.self) { i in
                dayLabel(days[i],i+1).offset(x:side+CGFloat(i)*cell)
            }
            if !daily {
                ForEach(days.indices,id:\.self) { i in
                    if (split ? i+1 == data.int("day") : days[i].flag("today")) {
                        RoundedRectangle(cornerRadius:15).fill(Color.blue.opacity(0.055))
                            .frame(width:max(1,cell-3),height:step*11)
                            .offset(x:side+CGFloat(i)*cell+1.5,y:head)
                    }
                }
                ForEach(times.indices,id:\.self) { i in
                    Rectangle().fill(Color.secondary.opacity(i==4 || i==8 ? 0.20:0.105))
                        .frame(width:max(0,width-16),height:i==4 || i==8 ? 0.9:0.6)
                        .offset(x:8,y:head+CGFloat(i)*step)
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
        let selected = day.flag("selected") || (split ? index==data.int("day"):!daily && day.flag("today"))
        return Button { app.tap(split ? "sideDay:"+String(index):day["action"]) } label: {
            VStack(spacing:2) {
                Text(day["title"]).font(.system(size:wide ? 13:11,weight:.medium))
                    .foregroundStyle(selected ? Color.white.opacity(0.9) : Color.secondary)
                Text(day["date"]).font(.system(size:wide ? 21:17,weight:.bold,design:.rounded))
                    .foregroundStyle(selected ? Color.white : day.flag("today") ? Color.blue : Color.primary)
            }
            .frame(width:max(1,cell-5),height:head-9)
            .background(selected ? Color(red:0.09,green:0.38,blue:0.82):Color.clear,in:RoundedRectangle(cornerRadius:16,style:.continuous))
            .frame(width:cell,height:head)
        }.accessibilityAddTraits(selected ? .isSelected : [])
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
        let gap: CGFloat = wide ? 8:thin ? 3.6:5.5
        let w = max(1,cell-gap), h = max(1,step*CGFloat(span)-5)
        let color = row.accent
        let shape = RoundedRectangle(cornerRadius:wide ? 16:thin ? 10:12,style:.continuous)
        let art = LinearGradient(colors:[color.opacity(0.19),color.opacity(0.102)],startPoint:.topLeading,endPoint:.bottomTrailing)
        return Button { app.tap(row["action"]) } label: {
            content(row,span,w,h,thin)
                .frame(width:w,height:h,alignment:.topLeading)
                .background(art,in:shape)
                .overlay(shape.strokeBorder(color.opacity(row.flag("live") ? 0.96:0.10),lineWidth:row.flag("live") ? 2:0.65))
                .clipShape(shape)
        }
        .accessibilityLabel([row["title"],row["flag"],row["time"],row["sub"],row["teacher"]].joined(separator:" "))
        .offset(x:side+CGFloat(row.int("day")-1)*cell+gap/2,y:head+CGFloat(start-1)*step+2.5)
    }
    func content(_ row: Entry,_ span:Int,_ w:CGFloat,_ h:CGFloat,_ thin:Bool) -> some View {
        let single = span==1
        let lines = single ? (short || h<54 ? 1:2):span==2 ? (short ? 3:4):6
        let pad:CGFloat = wide ? 10:thin ? 3:5
        let font:CGFloat = wide ? 15:thin ? 11.7:12.6
        let capacity = Int(max(0,(w-2*pad)/font))
        let names = row.raw["balanced"] as? [String] ?? []
        let title = !wide && names.indices.contains(capacity-2) ? names[capacity-2]:row["title"]
        return VStack(alignment:.leading,spacing:single ? 1:4) {
            if !row["flag"].isEmpty && !single {
                Text(row["flag"]).font(.system(size:wide ? 12:10,weight:.bold))
                    .foregroundStyle(.primary.opacity(0.82)).lineLimit(1).minimumScaleFactor(0.8)
            }
            Text(title).font(.system(size:font,weight:.semibold))
                .lineLimit(lines).minimumScaleFactor(0.86)
                .multilineTextAlignment(.leading).lineSpacing(1.25)
            Spacer(minLength:0)
            if !row["teacher"].isEmpty && (span>2 || wide && span>1 && !short) {
                Text(row["teacher"]).font(.system(size:wide ? 12:10)).foregroundStyle(.primary.opacity(0.70)).lineLimit(1)
            }
            if !row["sub"].isEmpty {
                HStack(alignment:.firstTextBaseline,spacing:3) {
                    if wide && !single && w>85 {
                        Image(systemName:"mappin").font(.system(size:12,weight:.semibold))
                    }
                    Text(row["sub"]).font(.system(size:wide ? 13:thin ? 10:11.25,weight:.medium))
                        .lineLimit(short || single || wide ? 1:2)
                        .minimumScaleFactor(0.82).multilineTextAlignment(.leading)
                }.foregroundStyle(.primary.opacity(0.84))
            }
        }
        .padding(.horizontal,pad).padding(.vertical,single ? 3:wide ? 9:7)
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

private struct StudyFigure: View {
    let data:Entry
    var body:some View {
        let values=data.items("choices")
        VStack(alignment:.leading,spacing:15) {
            Caption(title:data["title"],sub:data["sub"],size:16)
            ForEach(values.indices,id:\.self) { i in
                let metric=values[i]
                VStack(spacing:5) {
                    HStack(alignment:.firstTextBaseline) {
                        Text(metric["title"]).font(.subheadline)
                        Spacer(minLength:6)
                        if !metric["sub"].isEmpty {
                            Text(metric["sub"]).font(.caption).foregroundStyle(.secondary)
                        }
                        Text(metric["value"]).font(.system(size:15,weight:.semibold,design:.rounded))
                            .monospacedDigit()
                    }
                    ProgressView(value:max(0,min(1,metric.number("progress"))))
                        .progressViewStyle(.linear).tint(metric.accent)
                        .accessibilityHidden(true)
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
                        Text(data["sub"]+" · 切换学期").font(.caption).foregroundStyle(.secondary)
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
        let color = data.accent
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
                    Text(field["title"]).font(.subheadline).foregroundStyle(.secondary)
                        .frame(width:78,alignment:.leading)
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

private struct ListRows: View {
    let rows: [Entry]
    var body: some View {
        LazyVStack(alignment:.leading,spacing:9) {
            ForEach(rows.indices,id:\.self) { index in
                let row = rows[index]
                switch row["type"] {
                case "figure":
                    StudyFigure(data:row)
                case "weekPicker":
                    TermCalendar(data:row)
                case "classHero":
                    ClassHero(data:row)
                case "facts":
                    FactList(entry:row)
                case "strip","tiles","tools","stats","picks":
                    Options(data:row)
                case "field":
                    FormInput(data:row).id(row["id"]+"-"+row["input"])
                case "heading":
                    Text(row["title"]).font(.headline).padding(.horizontal,5).padding(.top,10)
                        .accessibilityAddTraits(.isHeader)
                case "warning","note":
                    Note(item:row)
                case "meter":
                    ProgressView(value:min(1,max(0,row.number("progress"))))
                        .padding(.horizontal,12)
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
        VStack(alignment:.leading,spacing:6) {
            Text(item["title"]).font(.subheadline)
                .foregroundStyle(warning ? Color.primary : Color.secondary)
            if !item["sub"].isEmpty { Text(item["sub"]).font(.caption).foregroundStyle(.secondary) }
        }
        .lineSpacing(3).textSelection(.enabled).frame(maxWidth:.infinity,alignment:.leading)
        .padding(.horizontal,10).padding(.vertical,7)
        .background(warning ? Color.orange.opacity(0.13) : Color.clear,in:RoundedRectangle(cornerRadius:15))
    }
}

private struct LineItem: View {
    @EnvironmentObject var app: Campus
    let item: Entry
    var action: String { item["action"] }
    var kind: String { item["type"] }
    var body: some View {
        if kind=="primary" || kind=="danger" {
            Button { app.tap(action) } label: {
                Text(item["title"]).font(.headline).foregroundStyle(kind=="danger" ? Color.red:Color.white)
                    .padding(.horizontal,12).frame(maxWidth:.infinity,minHeight:49)
                    .background(kind=="danger" ? Color.red.opacity(0.075):Color.blue,in:Capsule())
            }
        } else {
            HStack(spacing:12) {
                if kind=="grade" && !item["id"].isEmpty {
                    Button { app.input(item,item.flag("on") ? "0":"1") } label: {
                        Image(systemName:item.flag("on") ? "checkmark.circle.fill":"circle")
                            .font(.title2).foregroundStyle(.blue)
                            .frame(width:33,height:42)
                    }
                    .accessibilityLabel("绩点试算计入"+item["title"])
                    .accessibilityValue(item.flag("on") ? "是":"否")
                }
                if action.isEmpty { inner }
                else {
                    Button { app.tap(action) } label: { inner }
                }
            }.padding(.horizontal,15).padding(.vertical,13).surface()
        }
    }
    var inner: some View {
        VStack(spacing:10) {
            HStack(spacing:10) {
                if kind=="item" {
                    Capsule().fill(item.accent).frame(width:4,height:item["sub"].isEmpty ? 16:32)
                }
                Caption(title:item["title"],sub:item["sub"],size:kind=="metric" ? 17:15.5)
                if !item["value"].isEmpty {
                    Text(item["value"]).font(.system(size:kind=="item" ? 13:19,weight:.semibold,design:.rounded))
                        .lineLimit(2).minimumScaleFactor(0.80).foregroundStyle(.blue)
                        .multilineTextAlignment(.trailing).layoutPriority(0.3)
                }
                if !action.isEmpty {
                    Image(systemName:"chevron.right").font(.caption.bold()).foregroundStyle(.tertiary)
                }
            }.frame(maxWidth:.infinity,minHeight:24)
            if kind=="part" && item.number("progress")>=0 {
                ProgressView(value:min(1,item.number("progress"))).tint(.purple)
            }
        }.contentShape(Rectangle())
    }
}

private struct Options: View {
    @EnvironmentObject var app: Campus
    @Environment(\.horizontalSizeClass) var size
    let data: Entry
    var kind: String { data["type"] }
    var wide: Bool { size == .regular }
    var columns: Int {
        switch kind {
        case "tiles": return wide ? 4:2
        case "tools": return wide ? 8:4
        case "picks": return 5
        default: return min(4,max(1,data.items("choices").count))
        }
    }
    var body: some View {
        let entries = data.items("choices")
        let margin: CGFloat = kind=="tiles" ? 10:4
        let grid = Array(repeating:GridItem(.flexible(minimum:1),spacing:margin),count:columns)
        let contents = LazyVGrid(columns:grid,spacing:margin) {
            ForEach(entries.indices,id:\.self) { i in
                let entry = entries[i]
                if kind=="stats" {
                    VStack(spacing:4) {
                        Text(entry["value"]).font(.system(size:20,weight:.bold,design:.rounded))
                            .foregroundStyle(.blue).minimumScaleFactor(0.74).lineLimit(1)
                        Text(entry["title"]).font(.caption).foregroundStyle(.secondary)
                    }.padding(.vertical,8)
                } else {
                    Button { app.tap(entry["action"]) } label: {
                        if kind=="tiles" || kind=="tools" { tool(entry) }
                        else { chip(entry) }
                    }.accessibilityAddTraits(entry.flag("on") ? .isSelected:[])
                }
            }
        }
        if kind=="tiles" { contents }
        else { contents.padding(kind=="tools" ? 8:4).surface(kind=="strip" ? 24:20) }
    }
    func tool(_ entry: Entry) -> some View {
        let large = kind=="tiles"
        let box = VStack(alignment:large ? .leading:.center,spacing:large ? 9:6) {
            Image(systemName:entry.icon)
                .font(.system(size:large ? 19:17,weight:.semibold)).foregroundStyle(entry.accent)
                .frame(width:large ? 40:36,height:large ? 40:36)
                .background(entry.accent.opacity(0.145),in:RoundedRectangle(cornerRadius:13))
            Text(entry["title"]).font(.system(size:large ? 16:12.5,weight:large ? .semibold:.medium))
                .lineLimit(1).minimumScaleFactor(0.85)
            if large {
                Text(entry["sub"]).font(.caption).foregroundStyle(.secondary)
                    .lineLimit(1).minimumScaleFactor(0.82)
            }
        }.frame(maxWidth:.infinity,alignment:large ? .leading:.center)
        return Group {
            if large { box.padding(15).surface(22) }
            else { box.padding(.vertical,7) }
        }
    }
    func chip(_ entry: Entry) -> some View {
        let selected = entry.flag("on")
        let color = entry["action"].hasPrefix("color:")
        return Text(entry["title"])
            .font(.system(size:color ? 24:13.5,weight:selected ? .bold:.medium))
            .lineLimit(2).minimumScaleFactor(0.78)
            .foregroundStyle(color ? entry.accent : selected ? Color.blue:Color.secondary)
            .frame(maxWidth:.infinity,minHeight:39)
            .background(selected ? Color(uiColor:.tertiarySystemGroupedBackground):Color.clear,in:Capsule())
            .overlay(Capsule().strokeBorder(selected ? Color.blue.opacity(0.15):Color.clear))
    }
}

private struct FormPanel: View {
    @EnvironmentObject var app: Campus
    @Environment(\.horizontalSizeClass) var size
    @Environment(\.accessibilityReduceMotion) var quiet
    @GestureState private var pull: CGFloat = 0
    @State private var contentHeight: CGFloat = 300
    let data: Entry
    var body: some View {
        GeometryReader { geo in
            let tablet = size == .regular
            let available = max(100,geo.size.height*(tablet ? 0.88:0.95)-78)
            VStack(spacing:0) {
                HStack(spacing:11) {
                    if data.flag("back") {
                        Button { app.back() } label: {
                            Image(systemName:"chevron.left").font(.headline).frame(width:40,height:42)
                        }.accessibilityLabel("返回成绩列表")
                    }
                    Text(data["title"]).font(.title3.bold()).lineLimit(3).minimumScaleFactor(0.80)
                        .frame(maxWidth:.infinity,alignment:.leading)
                    Button { app.tap("close") } label: {
                        Image(systemName:"xmark").font(.system(size:15,weight:.semibold))
                            .frame(width:40,height:40)
                            .background(.secondary.opacity(0.12),in:Circle())
                    }.accessibilityLabel("关闭")
                }.padding(.horizontal,19).padding(.vertical,11).frame(minHeight:66)
                .contentShape(Rectangle())
                .simultaneousGesture(DragGesture(minimumDistance:12)
                    .updating($pull) { value,state,_ in
                        if !data.flag("form") { state = max(0,value.translation.height*0.72) }
                    }.onEnded { v in if v.translation.height>93 && !data.flag("form") { app.back() } })
                ScrollView {
                    ListRows(rows:data.items("rows")).padding(.horizontal,15).padding(.bottom,23)
                        .background(GeometryReader { proxy in
                            Color.clear.preference(key:ContentHeight.self,value:proxy.size.height)
                        })
                }
                .scrollDismissesKeyboard(.interactively)
                .frame(height:min(contentHeight,available))
                .onPreferenceChange(ContentHeight.self) { height in
                    if height>0 && abs(contentHeight-height)>1 { contentHeight = height }
                }
            }
            .frame(maxWidth:640)
            .panelGlass().shadow(color:.black.opacity(0.10),radius:22,y:8)
            .padding(.horizontal,8).padding(.bottom,6)
            .offset(y:pull)
            .animation(quiet ? nil : .easeOut(duration:0.2),value:contentHeight)
            .frame(maxWidth:.infinity,maxHeight:.infinity,alignment:tablet ? .center:.bottom)
            .accessibilityAddTraits(.isModal)
            .accessibilityAction(.escape) { app.back() }
        }
    }
}
private struct ContentHeight: PreferenceKey {
    static var defaultValue: CGFloat = 0
    static func reduce(value: inout CGFloat,nextValue: () -> CGFloat) { value = max(value,nextValue()) }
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
    var dateFormatter: DateFormatter {
        let f = DateFormatter()
        f.locale = Locale(identifier:"en_US_POSIX")
        f.dateFormat = kind=="time" ? "HH:mm":"yyyy-MM-dd"
        return f
    }
    var body: some View {
        let name = data["title"]
        VStack(alignment:.leading,spacing:5) {
            if kind != "checkbox" && kind != "search" && !name.isEmpty {
                Text(name).font(.subheadline.weight(.medium)).foregroundStyle(.secondary)
            }
            switch kind {
            case "select":
                let opts = data.items("choices")
                Menu {
                    ForEach(opts.indices,id:\.self) { i in
                        Button { app.input(data,opts[i]["value"]) } label: {
                            if opts[i].flag("on") { Label(opts[i]["title"],systemImage:"checkmark") }
                            else { Text(opts[i]["title"]) }
                        }
                    }
                } label: {
                    HStack {
                        Text(opts.first(where:{ $0.flag("on") })?["title"] ?? data["value"])
                        Spacer()
                        Image(systemName:"chevron.up.chevron.down").font(.caption)
                    }.padding(14).surface(15)
                }
            case "checkbox":
                Toggle(name,isOn:Binding(get:{ data.flag("on") },set:{ app.input(data,$0 ? "1":"0") }))
                    .font(.subheadline).padding(.vertical,6)
            case "date","time":
                let date = Binding<Date>(get:{ dateFormatter.date(from:data["value"]) ?? Date() },
                                         set:{ app.input(data,dateFormatter.string(from:$0)) })
                DatePicker(name,selection:date,displayedComponents:kind=="date" ? .date:.hourAndMinute)
                    .datePickerStyle(.compact).labelsHidden().environment(\.locale,Locale(identifier:"zh_CN"))
            default:
                let binding = Binding<String>(get:{ text },set:{ value in
                    text = String(value.prefix(max(1,data.int("limit"))))
                    app.input(data,text)
                })
                HStack(alignment:.firstTextBaseline) {
                    if kind=="search" { Image(systemName:"magnifyingglass").foregroundStyle(.secondary) }
                    TextField(data["sub"].isEmpty ? name:data["sub"],text:binding,
                              axis:kind=="textarea" ? .vertical:.horizontal)
                        .lineLimit(1...(kind=="textarea" ? 9:1))
                        .focused($focused).textFieldStyle(.plain)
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
